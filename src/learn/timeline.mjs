// A timeline written as text. Times are decimal years, so ancient history and this week's dates share one axis.
//   1789: The French Revolution          a year
//   500 f.Kr.: Athens' golden age        before Christ: "f.Kr.", "BC", "BCE" or a minus sign ("-500")
//   1914–1918: World War I               a span (with "–", " - ", " till " or " to ")
//   2027-01-19: Kick-off                 a date (or "19 jan 2027", "jan 2027", "2027-01")
//   ! 1969: Moon landing                 "!" marks an important event
import { parseDate, ymd, dayOf } from '../plan/dates.mjs';

export const MAX_EVENTS = 80;
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dec: 12 };
const BC = /\s*(f\.?\s?kr\.?|bce?|b\.c\.)$/i, AD = /\s*(e\.?\s?kr\.?|ad|ce|a\.d\.)$/i;
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const frac = (y, m, d) => y + (dayOf(y, m, d) - dayOf(y, 1, 1)) / (leap(y) ? 366 : 365);

// One point in time → a decimal year, or null. `bc` forces "before Christ" (used for "500–400 f.Kr.").
export function parseWhen(s, bc = false) {
  let t = String(s || '').trim().toLowerCase().replace(/−/g, '-');
  if (BC.test(t)) { bc = true; t = t.replace(BC, ''); } else t = t.replace(AD, '');
  t = t.replace(/^(ca\.?|c\.|omkring|about|circa)\s*/, '').trim();
  let m;
  if ((m = /^-?\d{1,6}$/.exec(t))) { const y = Number(t); return bc ? -Math.abs(y) : y; }
  // the year 0 does not exist, but astronomers' numbering is fine for drawing: 1 BC is -1
  if (bc) return null;
  if ((m = /^(\d{4})-(\d{1,2})$/.exec(t)) && +m[2] >= 1 && +m[2] <= 12) return frac(+m[1], +m[2], 1);
  if ((m = /^([a-zåä]{3})[a-zåä]*\.?\s+(\d{4})$/.exec(t)) && MON[m[1]]) return frac(+m[2], MON[m[1]], 1);
  const d = parseDate(t);
  if (d != null) { const [y, mo, da] = ymd(d); return frac(y, mo, da); }
  return null;
}
// "1914–1918", "1914 - 1918", "500–400 f.Kr.", "2027-01-19 till 2027-02-03" → [from, to], or [at, null] for a single time.
export function parseSpan(s) {
  const t = String(s || '').trim();
  const parts = t.split(/\s+(?:-|–|—|till|to|until)\s+|\s*[–—]\s*/i);
  if (parts.length === 2) {
    const bc = BC.test(parts[1]) && !BC.test(parts[0]);
    const a = parseWhen(parts[0], bc), b = parseWhen(parts[1]);
    if (a != null && b != null) return a <= b ? [a, b] : [b, a];
  }
  const m = /^(-?\d{1,4})-(\d{3,4})$/.exec(t);           // "1914-1918" (but not "2027-01", a month)
  if (m) { const a = +m[1], b = +m[2]; if (b > a) return [a, b]; }
  const one = parseWhen(t); return one == null ? null : [one, null];
}

export function parseEvents(text) {
  const events = [], errors = [];
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    let line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) return;
    if (events.length >= MAX_EVENTS) return;
    let key = false; if (/^!\s*/.test(line)) { key = true; line = line.replace(/^!\s*/, ''); }
    const m = /^(.+?):\s+(.*)$|^(.+?):$/.exec(line);
    const span = m ? parseSpan(m[1] || m[3]) : null;
    if (!span) { if (errors.length < 50) errors.push({ line: k + 1 }); return; }
    events.push({ when: (m[1] || m[3]).trim().slice(0, 30), text: (m[2] || '').trim().slice(0, 120), from: span[0], to: span[1], key });
  });
  events.sort((a, b) => a.from - b.from);
  return { events, errors };
}

// Labels in lanes so they never overlap: items are [x0, x1] (sorted by x0); returns a lane number for each (0, 1, 2, …).
export function lanes(items, gap = 8, max = 6) {
  const ends = [], out = [];
  for (const [x0, x1] of items) {
    let lane = ends.findIndex(e => e + gap <= x0);
    if (lane < 0) { if (ends.length < max) lane = ends.length; else lane = ends.indexOf(Math.min(...ends)); }
    ends[lane] = x1; out.push(lane);
  }
  return out;
}

// A year as people write it: "500 f.Kr." / "500 BC", "1914", "19 jan 2027" when it has a day.
export function yearText(y, lang = 'en') {
  if (y < 0) return `${Math.round(-y)} ${lang === 'sv' ? 'f.Kr.' : 'BC'}`;
  return String(Math.round(y));
}

// A decimal year back to a calendar date [y, m, d] (for spans of days and months).
export function toDate(v) {
  const y = Math.floor(v), n = Math.round((v - y) * (leap(y) ? 366 : 365));
  return ymd(dayOf(y, 1, 1) + n);
}
const MONTHS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], sv: ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'] };
// Axis ticks for a span: whole years (BC aware), or for three years and less, month starts, or for two months and less, days.
export function axisTicks(lo, hi, max = 8, lang = 'en') {
  const l = lang === 'sv' ? 'sv' : 'en', span = hi - lo, out = [];
  max = Math.max(2, max);
  if (span > 3) {
    const raw = span / max, p10 = 10 ** Math.floor(Math.log10(raw)), m = raw / p10;
    const step = Math.max(1, (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p10);
    for (let v = Math.ceil(lo / step) * step; v <= hi && out.length < 60; v += step) out.push({ v, label: yearText(v, l) });
    return out;
  }
  if (span > 2 / 12) {
    const months = span * 12, step = [1, 2, 3, 6, 12].find(s => months / s <= max) || 12;
    let [y, mo] = toDate(lo); mo = Math.ceil(mo / step) * step - step + 1; if (mo < 1) mo = 1;
    for (let i = 0; i < 80; i++) {
      const v = frac(y, mo, 1);
      if (v > hi) break;
      if (v >= lo) out.push({ v, label: mo === 1 || !out.length ? `${MONTHS[l][mo - 1]} ${y}` : MONTHS[l][mo - 1] });
      mo += step; while (mo > 12) { mo -= 12; y++; }
    }
    return out;
  }
  const days = span * 365, step = [1, 2, 7, 14].find(s => days / s <= max) || 14, [y0, m0, d0] = toDate(lo);
  for (let n = dayOf(y0, m0, d0), i = 0; i < 80; n += step, i++) {
    const [y, m, d] = ymd(n), v = frac(y, m, d);
    if (v > hi) break;
    if (v >= lo) out.push({ v, label: `${d} ${MONTHS[l][m - 1]}` });
  }
  return out;
}
