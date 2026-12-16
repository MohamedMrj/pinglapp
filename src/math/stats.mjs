// Descriptive statistics for the Math pack: a list of numbers, a frequency table or grouped data, written as text.
// Pure functions, no canvas. Results are plain numbers; the pack formats them in the user's language.
//
//   3 5 5 7 9            numbers separated by spaces, new lines, ";" or ", "   (1,5 is one and a half: a decimal comma)
//   2: 4                 a frequency table: the value 2 occurs 4 times (one pair a line; also "2 | 4" or a tab)
//   0–10: 4              grouped data: 4 values in the class 0–10 (classes are [lower, upper))
//   # a comment
const fin = Number.isFinite;
export const MAX_VALUES = 100000, MAX_LINES = 400, MAX_SRC = 8000;
export class StatsError extends Error { constructor(code, arg) { super(code + (arg != null ? ': ' + arg : '')); this.name = 'StatsError'; this.code = code; this.arg = arg; } }

// One number as typed: "1.5", "1,5", "−2", "1 000" is not accepted here (spaces separate values).
export function num(s) {
  const t = String(s).trim().replace(/[−–]/g, '-').replace(/^\+/, '');
  if (/^-?\d+,\d+$/.test(t)) return Number(t.replace(',', '.'));
  if (/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return Number(t);
  return NaN;
}
// Split a line of values: "1,5 2" -> [1.5, 2]; "1, 2, 3" and "1,2,3" -> [1, 2, 3]; "1.5,2.5" -> [1.5, 2.5].
function values(line) {
  const out = [];
  for (const tok of line.split(/[\s;]+/).filter(Boolean)) {
    const parts = /^-?\d+,\d+$/.test(tok) ? [tok] : tok.split(',').filter(Boolean);
    for (const p of parts) { const v = num(p); if (!fin(v)) throw new StatsError('value', p.slice(0, 20)); out.push(v); }
  }
  return out;
}
const PAIR = { exec: l => /[:|]/.test(l) ? /^(.+?)\s*[:|]\s*(.+)$/.exec(l) : /^[^\s;]+\t[^\s;]+$/.test(l) ? /^(.+?)\t(.+)$/.exec(l) : null }, RANGE = /^(-?[\d.,]+)\s*(?:–|—|-|\.\.)\s*(-?[\d.,]+)$/;

// Text -> { kind: 'list' | 'table' | 'grouped', values?: sorted numbers, table?: [{ v, n }], classes?: [{ lo, hi, n }] }
export function parseData(src) {
  const lines = String(src || '').slice(0, MAX_SRC).split('\n').slice(0, MAX_LINES).map(l => l.replace(/#.*$/, '').trim()).filter(Boolean);
  if (!lines.length) throw new StatsError('empty');
  const pairs = lines.map(l => PAIR.exec(l));
  if (pairs.every(Boolean)) {
    const grouped = pairs.map(m => RANGE.exec(m[1].trim()));
    const count = (m, i) => { const n = num(m[2]); if (!(Number.isInteger(n) && n >= 0)) throw new StatsError('count', lines[i].slice(0, 30)); return n; };
    if (grouped.every(Boolean)) {
      const classes = grouped.map((g, i) => {
        const lo = num(g[1]), hi = num(g[2]);
        if (!fin(lo) || !fin(hi) || !(hi > lo)) throw new StatsError('class', lines[i].slice(0, 30));
        return { lo, hi, n: count(pairs[i], i) };
      }).sort((a, b) => a.lo - b.lo);
      for (let i = 1; i < classes.length; i++) if (classes[i].lo < classes[i - 1].hi - 1e-12) throw new StatsError('overlap', `${classes[i - 1].lo}–${classes[i - 1].hi}`);
      const total = classes.reduce((s, c) => s + c.n, 0);
      if (!total) throw new StatsError('empty'); if (total > MAX_VALUES) throw new StatsError('many', MAX_VALUES);
      return { kind: 'grouped', classes, n: total };
    }
    const map = new Map();
    pairs.forEach((m, i) => { const v = num(m[1]); if (!fin(v)) throw new StatsError('value', m[1].trim().slice(0, 20)); map.set(v, (map.get(v) || 0) + count(m, i)); });
    const table = [...map].map(([v, n]) => ({ v, n })).sort((a, b) => a.v - b.v);
    const total = table.reduce((s, r) => s + r.n, 0);
    if (!total) throw new StatsError('empty'); if (total > MAX_VALUES) throw new StatsError('many', MAX_VALUES);
    const vals = []; for (const r of table) for (let k = 0; k < r.n; k++) vals.push(r.v);
    return { kind: 'table', table, values: vals, n: total };
  }
  if (pairs.some(Boolean)) throw new StatsError('mixed');
  const vals = lines.flatMap(values);
  if (!vals.length) throw new StatsError('empty'); if (vals.length > MAX_VALUES) throw new StatsError('many', MAX_VALUES);
  vals.sort((a, b) => a - b);
  return { kind: 'list', values: vals, n: vals.length };
}

// Sum without float drift for typical school data: values are scaled to integers by their decimals when that is exact.
function exactSum(vals) {
  let dp = 0;
  for (const v of vals) { const s = String(v); if (/e/.test(s)) return vals.reduce((a, b) => a + b, 0); const i = s.indexOf('.'); if (i >= 0) dp = Math.max(dp, s.length - i - 1); }
  if (dp > 8) return vals.reduce((a, b) => a + b, 0);
  const k = 10 ** dp; let s = 0; for (const v of vals) s += Math.round(v * k);
  return Number.isSafeInteger(s) ? s / k : vals.reduce((a, b) => a + b, 0);
}
const median = (v, a = 0, b = v.length) => { const n = b - a, m = a + (n >> 1); return n % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };

// The measures. method: 'school' (Swedish textbooks: the quartiles are the medians of the lower and upper half, the
// median itself left out when n is odd) or 'inclusive' (the median included in both halves).
export function describe(data, { method = 'school' } = {}) {
  if (data.kind === 'grouped') return describeGrouped(data);
  const v = data.values, n = v.length, sum = exactSum(v), mean = sum / n;
  const ss = v.reduce((s, x) => s + (x - mean) ** 2, 0);
  const counts = new Map(); for (const x of v) counts.set(x, (counts.get(x) || 0) + 1);
  const top = Math.max(...counts.values()), modes = top > 1 ? [...counts].filter(([, c]) => c === top).map(([x]) => x) : [];
  const half = n >> 1, upFrom = method === 'inclusive' || n % 2 === 0 ? half : half + 1, loTo = method === 'inclusive' && n % 2 ? half + 1 : half;
  const q1 = n >= 2 ? median(v, 0, loTo) : v[0], q3 = n >= 2 ? median(v, upFrom, n) : v[0];
  return {
    n, sum, mean, median: median(v), modes, min: v[0], max: v[n - 1], range: v[n - 1] - v[0], q1, q3, iqr: q3 - q1,
    sdPop: Math.sqrt(ss / n), sdSample: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN,
  };
}
// Grouped data: the mean from the class midpoints; the median class and an interpolated median; the modal class.
function describeGrouped({ classes, n }) {
  const mids = classes.map(c => (c.lo + c.hi) / 2), sum = classes.reduce((s, c, i) => s + c.n * mids[i], 0), mean = sum / n;
  const ss = classes.reduce((s, c, i) => s + c.n * (mids[i] - mean) ** 2, 0);
  let acc = 0, medianClass = null, med = NaN;
  for (const c of classes) { if (acc + c.n >= n / 2 && c.n) { medianClass = c; med = c.lo + (n / 2 - acc) / c.n * (c.hi - c.lo); break; } acc += c.n; }
  const top = Math.max(...classes.map(c => c.n)), modal = classes.filter(c => c.n === top);
  return { n, sum, mean, median: med, medianClass, modalClasses: modal.length < classes.length ? modal : [], min: classes[0].lo, max: classes.at(-1).hi,
    range: classes.at(-1).hi - classes[0].lo, sdPop: Math.sqrt(ss / n), sdSample: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN, grouped: true };
}

// Classes for a histogram of raw values: Sturges' rule with a nice width, or `bins` equal classes when given.
export function histogram(values, bins = 0) {
  const lo = values[0], hi = values.at(-1);
  if (lo === hi) return [{ lo: lo - 0.5, hi: hi + 0.5, n: values.length }];
  const k = bins > 0 ? Math.min(50, Math.round(bins)) : Math.max(3, Math.min(20, Math.ceil(Math.log2(values.length) + 1)));
  let w = (hi - lo) / k;
  if (!(bins > 0)) { const p = 10 ** Math.floor(Math.log10(w)), f = w / p; w = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  const start = bins > 0 ? lo : Math.floor(lo / w) * w, out = [];
  for (let x = start, i = 0; i < 60 && (x <= hi || !out.length); x = start + (++i) * w) out.push({ lo: +x.toPrecision(12), hi: +(x + w).toPrecision(12), n: 0 });
  if (bins > 0) while (out.length > k) out.pop();
  for (const v of values) { let i = Math.floor((v - start) / w + 1e-9); if (i >= out.length) i = out.length - 1; out[Math.max(0, i)].n++; }
  return out;
}
