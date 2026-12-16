// A month calendar for the Planning pack: the grid of days with ISO week numbers, and events written as text.
//   19: Meeting about KMD data          a day of the shown month
//   19-21: Trip                         several days
//   2027-02-03: Deadline                a full date (shown when it falls in the month)
//   1 feb - 3 feb: Conference           a range of dates
import { dayOf, ymd, weekday, isoWeek, daysInMonth, parseDate } from './dates.mjs';

export const MAX_EVENTS = 200;

// "2027-01" → { y, m } (null when it isn't a month this app can show)
export function parseMonth(s) {
  const m = /^(\d{4})-(\d{1,2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2];
  return y >= 1900 && y <= 2200 && mo >= 1 && mo <= 12 ? { y, m: mo } : null;
}
export const monthKey = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
export function addMonths(key, k) {
  const p = parseMonth(key); if (!p) return key;
  const t = p.y * 12 + (p.m - 1) + k, y = Math.floor(t / 12), m = t - y * 12 + 1;
  return y < 1900 || y > 2200 ? key : monthKey(y, m);
}

// Six weeks of days, Monday first (Sunday first when sundayFirst), with the ISO week of each row.
export function grid(y, m, sundayFirst = false) {
  const first = dayOf(y, m, 1), lead = sundayFirst ? (weekday(first) + 1) % 7 : weekday(first), start = first - lead;
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const days = []; for (let d = 0; d < 7; d++) days.push(start + w * 7 + d);
    weeks.push({ week: isoWeek(days[sundayFirst ? 1 : 0]), days });
  }
  return { first, last: first + daysInMonth(y, m) - 1, weeks };
}

// Events from text; each has a first and last day (both included). Lines that can't be read are reported.
export function parseEvents(text, y, m) {
  const out = [], errors = [], dim = daysInMonth(y, m);
  const day = s => { s = s.trim(); if (/^\d{1,2}$/.test(s)) { const d = +s; return d >= 1 && d <= dim ? dayOf(y, m, d) : null; } return parseDate(s, y); };
  const range = s => {
    const one = day(s); if (one != null) return [one, one];
    const r = /^(.+?)\s*(?:-|–|—|till|to)\s*(.+)$/i.exec(s.trim()); if (!r) return null;
    const a = day(r[1]), b = day(r[2]);
    return a != null && b != null && b >= a && b - a <= 366 ? [a, b] : null;
  };
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) return;
    if (out.length >= MAX_EVENTS) return;
    let when = null, what = '';
    const c = line.indexOf(':');
    // "19: text" (a colon after the date); a time like 10:30 in the text is fine because the date comes first
    if (c > 0) { const r = range(line.slice(0, c)); if (r) { when = r; what = line.slice(c + 1).trim(); } }
    if (!when) {
      // "2027-01-19 text" or "19 jan text": the longest leading date that reads
      const words = line.split(/\s+/);
      // (not when the text goes on with a dash: that was a range that didn't read, e.g. one that is too long)
      for (let n = Math.min(7, words.length - 1); n >= 1 && !when; n--) {
        if (/^(-|–|—|till|to)/i.test(words[n])) continue;
        const r = range(words.slice(0, n).join(' ')); if (r) { when = r; what = words.slice(n).join(' '); }
      }
    }
    if (!when) { if (errors.length < 50) errors.push({ line: k + 1 }); return; }
    out.push({ first: when[0], last: when[1], text: what.slice(0, 120), line: k + 1 });
  });
  return { events: out, errors };
}

// The events on one day, in the order written (several-day events first, so their bars line up).
export function onDay(events, d) {
  return events.filter(e => e.first <= d && d <= e.last).sort((a, b) => (b.last - b.first) - (a.last - a.first) || a.line - b.line);
}
export { ymd };
