// Pure helpers for function graphs: axis ticks, sampling a function into line pieces, finding roots.
const fin = Number.isFinite;

// A "nice" step (1, 2 or 5 times a power of ten) giving about `target` ticks over `range`.
export function niceStep(range, target = 8) {
  if (!fin(range) || range <= 0) return 1;
  const raw = range / Math.max(1, target), pow = 10 ** Math.floor(Math.log10(raw)), f = raw / pow;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * pow;
}
// Tick positions in [min, max] at multiples of step. Computed from integers so 0.1 steps don't drift (0.30000000000000004).
export function ticks(min, max, step) {
  if (!fin(min) || !fin(max) || !fin(step) || step <= 0 || max < min) return [];
  const first = Math.ceil(min / step - 1e-9), last = Math.floor(max / step + 1e-9), out = [];
  if (last - first > 2000) return [];
  const dec = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  for (let i = first; i <= last; i++) out.push(Number((i * step).toFixed(Math.min(12, dec))) + 0);
  return out;
}
export function tickLabel(v, locale = 'en') {
  let s = Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-4) ? v.toExponential(0).replace('e+', 'e') : String(Number(v.toPrecision(10)));
  if (locale === 'sv') s = s.replace('.', ',');
  return s.replace(/^-/, '−');
}

// Evaluate f over [xmin, xmax] with n+1 samples; returns pieces (arrays of [x, y]) split where f is undefined or jumps
// across the picture (an asymptote such as tan or 1/x), so the line is never drawn through the gap.
export function sample(f, xmin, xmax, n, ymin, ymax) {
  const pieces = []; let cur = [];
  if (!fin(xmin) || !fin(xmax) || xmax <= xmin) return pieces;
  n = Math.max(2, Math.min(4000, Math.floor(n)));
  const span = Math.abs(ymax - ymin) || 1, big = 1e6;
  let prev = null;
  const flush = () => { if (cur.length > 1) pieces.push(cur); cur = []; };
  for (let i = 0; i <= n; i++) {
    const x = xmin + (xmax - xmin) * i / n;
    let y; try { y = f(x); } catch (e) { y = NaN; }
    if (!fin(y) || Math.abs(y) > big) { flush(); prev = null; continue; }
    if (prev !== null) {
      const dy = Math.abs(y - prev);
      // a jump bigger than the whole picture between neighbours, with a change of side: an asymptote, not a steep curve
      if (dy > 1.5 * span && (y > ymax || y < ymin || prev > ymax || prev < ymin) && Math.sign(y) !== Math.sign(prev)) flush();
    }
    cur.push([x, y]); prev = y;
  }
  flush();
  return pieces;
}

// x values where f crosses zero in [xmin, xmax] (sign changes refined by bisection; asymptotes are not roots).
export function roots(f, xmin, xmax, n = 600, max = 12) {
  const out = []; if (!fin(xmin) || !fin(xmax) || xmax <= xmin) return out;
  const g = x => { try { return f(x); } catch (e) { return NaN; } };
  let x0 = xmin, y0 = g(x0);
  for (let i = 1; i <= n && out.length < max; i++) {
    const x1 = xmin + (xmax - xmin) * i / n, y1 = g(x1);
    if (fin(y0) && fin(y1)) {
      if (y0 === 0) { if (!out.length || Math.abs(out[out.length - 1] - x0) > 1e-9) out.push(x0); }
      else if (y0 * y1 < 0) {
        let a = x0, b = x1, ya = y0;
        for (let k = 0; k < 60; k++) { const m = (a + b) / 2, ym = g(m); if (!fin(ym)) break; if (ya * ym <= 0) b = m; else { a = m; ya = ym; } }
        const r = (a + b) / 2, yr = g(r);
        if (fin(yr) && Math.abs(yr) < 1e-6 * Math.max(1, Math.abs(y0), Math.abs(y1))) out.push(r);   // a pole has |f| huge at the crossing
      }
    }
    x0 = x1; y0 = y1;
  }
  if (fin(y0) && y0 === 0 && (!out.length || Math.abs(out[out.length - 1] - x0) > 1e-9) && out.length < max) out.push(x0);
  return out;
}

// Pixel mapping for a graph drawn in a box. Returns functions world <-> box coordinates (y grows upwards in the graph).
export function viewport(box, xmin, xmax, ymin, ymax) {
  const sx = box.w / (xmax - xmin), sy = box.h / (ymax - ymin);
  return { sx, sy, X: x => box.x + (x - xmin) * sx, Y: y => box.y + box.h - (y - ymin) * sy, x: px => xmin + (px - box.x) / sx, y: py => ymin + (box.y + box.h - py) / sy };
}
// Keeps a window valid: min < max, finite, not absurdly large or small.
export function cleanWindow(w) {
  const lim = 1e9, out = Object.assign({}, w);
  for (const [lo, hi, d0, d1] of [['xmin', 'xmax', -10, 10], ['ymin', 'ymax', -6, 6]]) {
    if (!fin(out[lo])) out[lo] = d0; if (!fin(out[hi])) out[hi] = d1;
    out[lo] = Math.max(-lim, Math.min(lim, out[lo])); out[hi] = Math.max(-lim, Math.min(lim, out[hi]));
    if (out[hi] - out[lo] < 1e-6) out[hi] = out[lo] + 1e-6 * 10;
  }
  return out;
}
