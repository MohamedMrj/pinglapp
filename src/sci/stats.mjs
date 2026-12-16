// Data for the Science pack's plot: pairs written as text, simple statistics and a least-squares line.
//   Tid (s); Sträcka (m)        an optional first line with the axis names
//   0; 0
//   1,5; 2,9                    decimal comma: separate with ";" (or a tab, or ", ")
//   3 6.1                       decimal point: a space or a comma works too
export const MAX_POINTS = 500;
const num = s => { const t = String(s).trim(); if (!/^-?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/.test(t)) return null; return Number(t.replace(',', '.')); };
function split(line) {
  if (line.includes(';') || line.includes('\t')) return line.split(/\s*[;\t]\s*/);
  if (/,\s/.test(line)) return line.split(/,\s+/);
  const ws = line.split(/\s+/); if (ws.length >= 2) return ws;
  if (/^-?\d+\.\d+,-?\d/.test(line) || /^-?\d+,-?\d+\.\d/.test(line) || (line.match(/,/g) || []).length === 1 && !/\./.test(line)) return line.split(',');      // "1.5,2" or "3,4" (no point anywhere: a pair)
  return [line];
}

export function parse(text) {
  const points = [], errors = []; let xName = '', yName = '';
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) return;
    const parts = split(line).map(x => x.trim()).filter(Boolean);
    const x = parts.length === 2 ? num(parts[0]) : null, y = parts.length === 2 ? num(parts[1]) : null;
    if (x == null || y == null) {
      if (!points.length && !errors.length && parts.length === 2 && !xName) { xName = parts[0].slice(0, 40); yName = parts[1].slice(0, 40); return; }   // the header
      if (errors.length < 50) errors.push({ line: k + 1 }); return;
    }
    if (points.length < MAX_POINTS) points.push([x, y]);
  });
  return { points, errors, xName, yName };
}

export function describe(values) {
  const v = values.filter(Number.isFinite), n = v.length;
  if (!n) return { n: 0 };
  const mean = v.reduce((a, b) => a + b, 0) / n, s = [...v].sort((a, b) => a - b);
  const median = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;          // sample standard deviation
  return { n, mean, median, sd, min: s[0], max: s[n - 1] };
}

// y = k·x + m by least squares; r² says how well the line fits (1 = perfectly). null when x doesn't vary.
export function regression(points) {
  const n = points.length; if (n < 2) return null;
  const mx = points.reduce((a, p) => a + p[0], 0) / n, my = points.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const [x, y] of points) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; }
  if (sxx === 0) return null;
  const k = sxy / sxx, m = my - k * mx, r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { k, m, r2 };
}
