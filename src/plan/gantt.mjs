// Gantt charts from plain text, for the Planning pack.
//   title: Website
//   ## Design                              a section heading (also: section Design)
//   Sketches: 2027-01-05, 10d              start and length
//   Prototype: after Sketches, 2w, 40%     starts when another task ends; 40 % done
//   Testing: 2027-02-01 - 2027-02-12, done start and end (the end day is included)
//   Polish: 1w                             no start: right after the task above
//   milestone Launch: 2027-02-15           a single day (also: ◆ Launch: …)
// parse() never throws; lines it can't read are reported with their number.
import { parseDate, parseDuration } from './dates.mjs';

export const LIMITS = { rows: 150, name: 80, span: 3660 };

export function parse(text, year = new Date().getFullYear()) {
  const out = { title: '', rows: [], errors: [] }, byName = new Map();
  const err = (n, msg) => { if (out.errors.length < 50) out.errors.push({ line: n, msg }); };
  let prevEnd = null, full = false;
  const specsOf = (name, rest) => {
    let start = null, end = null, dur = null, progress = 0, bad = '';
    for (const sp of rest.split(',').map(x => x.trim()).filter(Boolean)) {
      let x;
      if ((x = /^(?:after|efter)\s+(.+)$/i.exec(sp))) {
        const dep = byName.get(x[1].trim().toLowerCase());
        if (!dep) { bad = 'unknown task: ' + x[1].trim(); break; }
        start = Math.max(start ?? -Infinity, dep.end);
      }
      else if ((x = /^(\d{1,3})\s*%$/.exec(sp))) progress = Math.min(100, +x[1]);
      else if (/^(done|klar)$/i.test(sp)) progress = 100;
      else if ((x = /^(.+?)\s+(?:-|–|—|to|till)\s+(.+)$/i.exec(sp)) && parseDate(x[1], year) != null && parseDate(x[2], year) != null) {
        start = parseDate(x[1], year); end = parseDate(x[2], year) + 1;
      }
      else if ((x = parseDuration(sp)) != null) dur = x;
      else if ((x = parseDate(sp, year)) != null) { if (start == null) start = x; else end = x + 1; }
      else { bad = 'not understood: ' + sp; break; }
    }
    return { name, start, end, dur, progress, bad };
  };
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const n = k + 1, line = raw.trim();
    if (!line || /^(\/\/|%%)/.test(line)) return;
    if (out.rows.length >= LIMITS.rows) { if (!full) err(n, 'too many rows'); full = true; return; }
    let m;
    if ((m = /^title\s*:\s*(.*)$/i.exec(line))) { out.title = m[1].trim().slice(0, LIMITS.name); return; }
    if ((m = /^(?:#{1,3}\s*|section\s+)(.+)$/i.exec(line))) { out.rows.push({ type: 'section', name: m[1].trim().slice(0, LIMITS.name), line: n }); return; }
    const ms = /^(?:milestone\s+|◆\s*|\*\s+)(.+)$/i.exec(line), body = ms ? ms[1] : line;
    // the name may itself hold a colon ("Phase 1: Design: 10d", "Ready: after Phase 1: Design"): try each colon, use the first that reads
    const cols = []; for (let i = body.indexOf(':'); i > 0; i = body.indexOf(':', i + 1)) cols.push(i);
    if (!cols.length) { err(n, 'no dates'); return; }
    let r = null;
    for (const c of cols.reverse()) { r = specsOf(body.slice(0, c).trim(), body.slice(c + 1)); if (!r.bad) break; }
    if (r.bad) { err(n, r.bad); return; }
    const name = r.name.slice(0, LIMITS.name);
    if (!name) { err(n, 'no name'); return; }
    let { start, end, dur, progress } = r;
    if (start == null) start = prevEnd;
    if (start == null) { err(n, 'no start date'); return; }
    if (ms) end = start;
    else if (end == null) end = start + Math.max(1, dur ?? 1);
    if (end < start) { err(n, 'ends before it starts'); return; }
    if (end - start > LIMITS.span) { err(n, 'too long'); return; }
    const row = { type: ms ? 'milestone' : 'task', name, start, end, progress: ms ? 0 : progress, line: n };
    out.rows.push(row); byName.set(name.toLowerCase(), row); prevEnd = end;
  });
  const dated = out.rows.filter(r => r.type !== 'section');
  out.min = dated.length ? Math.min(...dated.map(r => r.start)) : null;
  out.max = dated.length ? Math.max(...dated.map(r => Math.max(r.end, r.start + 1))) : null;
  return out;
}

// What to label the time axis with, given how many pixels one day gets: days, weeks or months.
export function scale(dayW) { return dayW >= 18 ? 'day' : dayW * 7 >= 34 ? 'week' : 'month'; }
