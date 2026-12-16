// Business numbers written as text: a chart's rows, a KPI's values, and axis steps.
//
//   title: Sales 2026                a title (optional)
//   series: Sweden; Norway           the names of the series (optional)
//   Q1: 120; 80                      a label and one value per series, separated by ";" (or a tab or "|")
//   Q2: 1 250,5; 95                  numbers may have spaces between thousands and a decimal comma
//
// Numbers: "1 234,5" "1234.5" "1,234.5" "1.234,5" "12 %" "300 kr" "$40" "-5". With only one separator the app is Swedish-first:
// one comma is a decimal comma ("1,5" = 1.5), as is one point; several of the same are thousands ("1.234.567", "1,234,567").
export const MAX_ROWS = 60, MAX_SERIES = 6;

export function parseNumber(s) {
  let t = String(s == null ? '' : s).trim().replace(/[−–]/g, '-').replace(/ | /g, ' ');
  t = t.replace(/^[$€£¥]\s*/, '').replace(/\s*(%|kr|sek|nok|dkk|eur|usd|€|\$|£|st|pcs|h|tim)\.?$/i, '');
  t = t.replace(/(\d)[ '](?=\d{3}(\D|$))/g, '$1');
  if (!/^[-+]?(\d[\d.,]*|[.,]\d+)$/.test(t)) return null;
  const c = (t.match(/,/g) || []).length, p = (t.match(/\./g) || []).length;
  if (c && p) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (c > 1) { if (!/^[-+]?\d{1,3}(,\d{3})+$/.test(t)) return null; t = t.replace(/,/g, ''); }
  else if (p > 1) { if (!/^[-+]?\d{1,3}(\.\d{3})+$/.test(t)) return null; t = t.replace(/\./g, ''); }
  else t = t.replace(',', '.');
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

const splitValues = s => s.split(/\s*[;\t|]\s*/).map(x => x.trim()).filter(x => x !== '');
export function parseSeries(text) {
  const rows = [], errors = []; let title = '', series = [];
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) return;
    let m;
    if ((m = /^(?:title|titel|rubrik)\s*:\s*(.*)$/i.exec(line))) { title = m[1].trim().slice(0, 80); return; }
    if ((m = /^(?:series|serier|serie)\s*:\s*(.*)$/i.exec(line))) { series = splitValues(m[1]).map(s => s.slice(0, 30)).slice(0, MAX_SERIES); return; }
    // the label ends at the last ":" that is followed by numbers (labels may contain colons: "Kl 10:00: 5")
    let label = null, values = null;
    for (let i = line.lastIndexOf(':'); i > 0; i = line.lastIndexOf(':', i - 1)) {
      const vs = splitValues(line.slice(i + 1)).map(parseNumber);
      if (vs.length && vs.every(v => v != null)) { label = line.slice(0, i).trim(); values = vs; break; }
    }
    if (values == null) {
      // no colon: all numbers, or a label in the first cell (rows pasted from a spreadsheet: "Jan<tab>1,5<tab>2")
      const parts = splitValues(line), vs = parts.map(parseNumber);
      if (vs.length && vs.every(v => v != null)) { label = ''; values = vs; }
      else if (parts.length >= 2 && vs[0] == null && vs.slice(1).every(v => v != null)) { label = parts[0]; values = vs.slice(1); }
    }
    if (values == null) { if (errors.length < 50) errors.push({ line: k + 1 }); return; }
    if (rows.length < MAX_ROWS) rows.push({ label: label.slice(0, 40), values: values.slice(0, MAX_SERIES) });
  });
  const n = Math.max(0, ...rows.map(r => r.values.length));
  for (let i = series.length; i < n; i++) series.push('');
  return { title, series: series.slice(0, Math.max(n, 1)), rows, errors };
}

// Round steps for an axis from lo to hi (0 is always included for bars).
export function ticks(lo, hi, count = 5) {
  if (!(Number.isFinite(lo) && Number.isFinite(hi))) return { lo: 0, hi: 1, step: 0.2, values: [0, 0.2, 0.4, 0.6, 0.8, 1] };
  if (lo === hi) { if (lo === 0) hi = 1; else if (lo > 0) lo = 0; else hi = 0; }
  const raw = (hi - lo) / count, p10 = 10 ** Math.floor(Math.log10(raw)), m = raw / p10;
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p10;
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, values = [];
  for (let v = a, i = 0; v <= b + step * 1e-6 && i < 50; v += step, i++) values.push(Math.round(v / step) * step);
  return { lo: a, hi: b, step, values };
}

// How a KPI moved: the change against the previous value and how far it is to the target.
export function kpi({ value, previous, target, higherBetter = true }) {
  const out = { value };
  if (previous != null && value != null) {
    out.delta = value - previous;
    out.pct = previous !== 0 ? (value - previous) / Math.abs(previous) * 100 : null;
    out.good = out.delta === 0 ? null : (out.delta > 0) === !!higherBetter;
  }
  if (target != null && value != null) {
    out.progress = target !== 0 ? value / target : null;
    out.met = higherBetter ? value >= target : value <= target;
  }
  return out;
}
export const parseList = text => String(text == null ? '' : text).split(/[;\n\t|]|,\s+|\s{2,}/).map(parseNumber).filter(v => v != null).slice(-60);
