// Meetings: an agenda with timeboxes, and a list of decisions and action points, both written as text.
//
// Agenda (start time in its own field):      Actions:
//   10 Welcome                                 Decision: We go with plan B
//   20 min Status round (Anna)                 Anna: Send the minutes, 2027-01-20
//   Decisions: 15                              [x] Bo: Book the room, 18 jan
//   0:30 Workshop — Bo                         Prepare the demo
//   Paus 10                                    Beslut: Nästa möte 3 feb
import { parseDate } from '../plan/dates.mjs';

export const MAX_ROWS = 100;
const BREAK = /^(paus|break|fika|lunch|rast)\b/i;

// "09:00", "9.30", "9" → minutes after midnight, or null
export function parseClock(s) {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(String(s || '').trim());
  if (!m) return null;
  const h = +m[1], mi = m[2] ? +m[2] : 0;
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}
export const clock = mins => { const t = ((Math.round(mins) % 1440) + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };

function minutes(s) {
  let m;
  if ((m = /^(\d{1,2}):(\d{2})$/.exec(s))) return +m[1] * 60 + +m[2];
  if ((m = /^(\d{1,3})\s*(?:min|minuter|minutes|m|')?$/i.exec(s))) return +m[1];
  if ((m = /^(\d{1,2}(?:[.,]\d+)?)\s*(?:h|tim|timme|timmar|hours?)$/i.exec(s))) return Math.round(Number(m[1].replace(',', '.')) * 60);
  return null;
}
// Agenda rows with their clock times: [{ title, owner, mins, start, end, pause }], plus the total and the lines not understood.
export function parseAgenda(text, start = 9 * 60) {
  const rows = [], errors = []; let t = start;
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) return;
    if (rows.length >= MAX_ROWS) return;
    let mins = null, title = line, m;
    // "10 Title", "10 min Title", "0:30 Title", "1 h Title"
    if ((m = /^(\d{1,2}:\d{2}|\d{1,3}\s*(?:min|minuter|minutes|m|')?|\d{1,2}(?:[.,]\d+)?\s*(?:h|tim|timme|timmar|hours?))\s+(.+)$/i.exec(line)) && minutes(m[1]) != null) { mins = minutes(m[1]); title = m[2]; }
    // "Title: 10", "Title 10 min", "Paus 10"
    else if ((m = /^(.+?)[:\s]\s*(\d{1,2}:\d{2}|\d{1,3}\s*(?:min|minuter|minutes|m|')?|\d{1,2}(?:[.,]\d+)?\s*(?:h|tim|timme|timmar|hours?))$/i.exec(line)) && minutes(m[2]) != null) { mins = minutes(m[2]); title = m[1].replace(/[:\s]+$/, ''); }
    if (mins == null || mins <= 0 || mins > 24 * 60) { if (errors.length < 50) errors.push({ line: k + 1 }); return; }
    let owner = '';
    if ((m = /^(.*?)\s*\(([^()]{1,40})\)$/.exec(title))) { title = m[1]; owner = m[2].trim(); }
    else if ((m = /^(.*?)\s+[—–-]\s+([^—–-]{1,40})$/.exec(title))) { title = m[1]; owner = m[2].trim(); }
    rows.push({ title: title.trim().slice(0, 120), owner, mins, start: t, end: t + mins, pause: BREAK.test(title.trim()) });
    t += mins;
  });
  return { rows, errors, start, end: t, total: t - start };
}
// The row going on at `now` (minutes after midnight), or -1.
export const current = (agenda, now) => agenda.rows.findIndex(r => now >= r.start && now < r.end);

// Decisions and action points.
export function parseActions(text, year = new Date().getFullYear()) {
  const out = [];
  for (const raw of String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n')) {
    let line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) continue;
    if (out.length >= MAX_ROWS) break;
    let m;
    if ((m = /^(?:decision|decided|beslut|beslutat)\s*:\s*(.+)$/i.exec(line))) { out.push({ type: 'decision', text: m[1].slice(0, 160) }); continue; }
    let done = false;
    if ((m = /^(?:[-*]\s*)?\[( |x|X|✓)?\]\s*(.*)$/.exec(line))) { done = !!m[1] && m[1] !== ' '; line = m[2]; }
    else line = line.replace(/^[-*]\s+/, '');
    let owner = '', due = null;
    const c = /^([^:,]{1,40}):\s*(.+)$/.exec(line); if (c) { owner = c[1].trim(); line = c[2]; }
    const d = /,\s*([^,]+)$/.exec(line); if (d) { const n = parseDate(d[1], year); if (n != null) { due = n; line = line.slice(0, d.index); } }
    out.push({ type: 'action', text: line.trim().slice(0, 160), owner, due, done });
  }
  return out;
}
