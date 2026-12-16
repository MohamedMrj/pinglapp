// The Math & Teaching pack, phase 1: formula, function graph, number line, fraction visual, calculator, geometry figure, ruler, protractor.
// Every kind keeps its state as plain data (so it saves, syncs, undoes and exports like any board object) and draws
// itself from that data with the canvas context the page gives it. ctx = { col(c), ink, bg, font, locale }.
import { compile, evaluate, fmt, toFraction, MathError } from '../../math/eval.mjs';
import { niceStep, ticks, tickLabel, sample, roots, viewport, cleanWindow } from './graph.mjs';
import { parseTex, layout, drawOps, TexError } from '../../math/tex.mjs';
import * as symbols from '../../math/symbols.mjs';
import * as geo from '../../math/geometry.mjs';
import { solve as solveEq, SolveError } from '../../math/solve.mjs';
import { solveSystem } from '../../math/system.mjs';
import * as con from '../../math/construct.mjs';
import * as stats from '../../math/stats.mjs';
import * as tree from '../../math/tree.mjs';

const fin = Number.isFinite, str = (v, n) => typeof v === 'string' && v.length <= n;
const num = (v, lim = 1e9) => fin(v) && Math.abs(v) <= lim;
const L = (en, sv) => ({ en, sv });
const ANGLE_LABELS = { en: { rad: 'Radians', deg: 'Degrees' }, sv: { rad: 'Radianer', deg: 'Grader' } };
const FN_COLORS = ['#1971c2', '#e03131', '#2f9e44'];

// compiled expressions are kept per text and angle mode (drawing happens many times a second)
const cache = new Map();
function fn(expr, angle) {
  const key = angle + '|' + expr;
  if (cache.has(key)) return cache.get(key);
  let f = null;
  try { f = compile(expr, { angle }); } catch (e) { f = e instanceof MathError ? { error: e.message } : { error: 'error' }; }
  if (cache.size > 300) cache.clear();
  cache.set(key, f);
  return f;
}
const okFn = f => typeof f === 'function';

function card(c, it, ctx) {
  c.fillStyle = ctx.bg; c.strokeStyle = ctx.col('#adb5bd'); c.lineWidth = 1.5;
  c.beginPath(); if (c.roundRect) c.roundRect(it.x, it.y, it.w, it.h, 10); else c.rect(it.x, it.y, it.w, it.h);
  c.fill(); c.stroke();
}
function text(c, s, x, y, size, color, ctx, align = 'left', base = 'alphabetic', weight = '') {
  c.font = `${weight ? weight + ' ' : ''}${size}px ${ctx.font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y);
}

// ---------------------------------------------------------------- function graph
const graph = {
  id: 'math.graph', pack: 'math', version: 1, label: L('Function graph', 'Funktionsgraf'),
  defaults: () => ({ w: 480, h: 360, data: { f1: 'sin(x)', f2: '', f3: '', xmin: -10, xmax: 10, ymin: -6, ymax: 6, a: 1, b: 1, c: 0, grid: true, roots: false, angle: 'rad' } }),
  fields: [
    { row: 0, key: 'f1', type: 'text', maxLength: 200, label: L('y₁ =', 'y₁ =') }, { row: 0, key: 'f2', type: 'text', maxLength: 200, label: L('y₂ =', 'y₂ =') }, { row: 0, key: 'f3', type: 'text', maxLength: 200, label: L('y₃ =', 'y₃ =') },
    { row: 1, key: 'a', type: 'number', min: -100, max: 100, slider: true, step: 0.1, label: L('a', 'a') }, { row: 1, key: 'b', type: 'number', min: -100, max: 100, slider: true, step: 0.1, label: L('b', 'b') }, { row: 1, key: 'c', type: 'number', min: -100, max: 100, slider: true, step: 0.1, label: L('c', 'c') },
    { row: 2, key: 'xmin', type: 'number', min: -1e9, max: 1e9, label: L('x min', 'x min') }, { row: 2, key: 'xmax', type: 'number', min: -1e9, max: 1e9, label: L('x max', 'x max') },
    { row: 2, key: 'ymin', type: 'number', min: -1e9, max: 1e9, label: L('y min', 'y min') }, { row: 2, key: 'ymax', type: 'number', min: -1e9, max: 1e9, label: L('y max', 'y max') },
    { row: 3, key: 'grid', type: 'bool', label: L('Grid', 'Rutnät') }, { row: 3, key: 'roots', type: 'bool', label: L('Show zeros of y₁', 'Visa nollställen för y₁') },
    { row: 3, key: 'angle', type: 'select', options: ['rad', 'deg'], labels: ANGLE_LABELS, label: L('Angles', 'Vinklar') },
  ],
  validate: d => ['f1', 'f2', 'f3'].every(k => d[k] == null || str(d[k], 200)) && ['xmin', 'xmax', 'ymin', 'ymax', 'a', 'b', 'c'].every(k => d[k] == null || num(d[k])) &&
    (d.angle == null || d.angle === 'rad' || d.angle === 'deg'),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, win = cleanWindow({ xmin: d.xmin, xmax: d.xmax, ymin: d.ymin, ymax: d.ymax }), pad = { l: 34, r: 12, t: 12, b: 24 };
    const box = { x: it.x + pad.l, y: it.y + pad.t, w: Math.max(10, it.w - pad.l - pad.r), h: Math.max(10, it.h - pad.t - pad.b) };
    const vp = viewport(box, win.xmin, win.xmax, win.ymin, win.ymax), ink = ctx.col('#1e1e1e'), faint = ctx.col('#dee2e6'), mid = ctx.col('#868e96');
    const sx = niceStep(win.xmax - win.xmin, box.w / 70), sy = niceStep(win.ymax - win.ymin, box.h / 50);
    const tx = ticks(win.xmin, win.xmax, sx), ty = ticks(win.ymin, win.ymax, sy);
    c.save(); c.beginPath(); c.rect(box.x, box.y, box.w, box.h); c.clip();
    if (d.grid !== false) {
      c.strokeStyle = faint; c.lineWidth = 1; c.beginPath();
      for (const v of tx) { c.moveTo(vp.X(v), box.y); c.lineTo(vp.X(v), box.y + box.h); }
      for (const v of ty) { c.moveTo(box.x, vp.Y(v)); c.lineTo(box.x + box.w, vp.Y(v)); }
      c.stroke();
    }
    const ax = Math.max(box.x, Math.min(box.x + box.w, vp.X(0))), ay = Math.max(box.y, Math.min(box.y + box.h, vp.Y(0)));
    c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath(); c.moveTo(box.x, ay); c.lineTo(box.x + box.w, ay); c.moveTo(ax, box.y); c.lineTo(ax, box.y + box.h); c.stroke();
    const env = { a: d.a ?? 1, b: d.b ?? 1, c: d.c ?? 0 }, angle = d.angle === 'deg' ? 'deg' : 'rad';
    ['f1', 'f2', 'f3'].forEach((k, i) => {
      const src = (d[k] || '').trim(); if (!src) return;
      const f = fn(src, angle); if (!okFn(f)) return;
      const g = x => f(Object.assign({ x }, env));
      c.strokeStyle = ctx.col(FN_COLORS[i]); c.lineWidth = 2.4; c.lineJoin = 'round';
      for (const piece of sample(g, win.xmin, win.xmax, Math.min(1200, Math.round(box.w)), win.ymin, win.ymax)) {
        c.beginPath(); piece.forEach(([x, y], j) => j ? c.lineTo(vp.X(x), Math.max(-1e5, Math.min(1e5, vp.Y(y)))) : c.moveTo(vp.X(x), Math.max(-1e5, Math.min(1e5, vp.Y(y))))); c.stroke();
      }
      if (d.roots && i === 0) {
        c.fillStyle = ctx.col(FN_COLORS[0]);
        for (const r of roots(g, win.xmin, win.xmax)) { c.beginPath(); c.arc(vp.X(r), vp.Y(0), 4.5, 0, Math.PI * 2); c.fill(); }
      }
    });
    c.restore();
    for (const v of tx) if (Math.abs(v) > 1e-12) text(c, tickLabel(v, ctx.locale), vp.X(v), box.y + box.h + 5, 11, mid, ctx, 'center', 'top');
    for (const v of ty) if (Math.abs(v) > 1e-12) text(c, tickLabel(v, ctx.locale), box.x - 5, vp.Y(v), 11, mid, ctx, 'right', 'middle');
    // a function that can't be read is named, so the empty graph isn't a mystery
    const legend = [];
    ['f1', 'f2', 'f3'].forEach((k, i) => {
      const src = (d[k] || '').trim(); if (!src) return;
      const f = fn(src, angle);
      legend.push(okFn(f) ? [`y${i + 1} = ${src}`, FN_COLORS[i]] : [`y${i + 1}: ${f.error}`, '#e03131']);
    });
    if (legend.length) {
      c.font = `12px ${ctx.font}`;
      const lw = Math.min(box.w - 8, Math.max(...legend.map(l => c.measureText(l[0]).width)) + 12);
      c.save(); c.globalAlpha = 0.85; c.fillStyle = ctx.bg; c.fillRect(box.x + 2, box.y + 2, lw, legend.length * 15 + 6); c.restore();
      legend.forEach((l, n) => text(c, l[0], box.x + 7, box.y + 15 + 15 * n, 12, ctx.col(l[1]), ctx));
    }
  },
};

// ---------------------------------------------------------------- number line
// points are numbers or small expressions ("1/2; -3"), separated by ";" (or a comma followed by a space)
export function parsePoints(s) {
  const out = [];
  for (const part of String(s || '').split(/;|,\s/)) {
    const p = part.trim(); if (!p) continue;
    try { const v = evaluate(p); if (fin(v)) out.push({ v, label: p }); } catch (e) { /* not a number: skipped */ }
    if (out.length >= 50) break;
  }
  return out;
}
const numberline = {
  id: 'math.numberline', pack: 'math', version: 1, label: L('Number line', 'Tallinje'),
  defaults: () => ({ w: 520, h: 110, data: { min: -5, max: 5, step: 1, points: '', labels: true } }),
  fields: [
    { key: 'min', type: 'number', min: -1e9, max: 1e9, label: L('From', 'Från') }, { key: 'max', type: 'number', min: -1e9, max: 1e9, label: L('To', 'Till') },
    { key: 'step', type: 'number', min: 1e-6, max: 1e9, label: L('Step', 'Steg') },
    { key: 'points', type: 'text', maxLength: 200, label: L('Points (e.g. 2; 3,5; 1/2)', 'Punkter (t.ex. 2; 3,5; 1/2)') }, { key: 'labels', type: 'bool', label: L('Numbers', 'Siffror') },
  ],
  validate: d => num(d.min ?? 0) && num(d.max ?? 0) && num(d.step ?? 1) && (d.step == null || d.step > 0) && (d.points == null || str(d.points, 200)),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, lo = fin(d.min) ? d.min : -5; let hi = fin(d.max) ? d.max : 5; if (hi <= lo) hi = lo + 1;
    const x0 = it.x + 28, x1 = it.x + it.w - 28, y = it.y + it.h * 0.55, ink = ctx.col('#1e1e1e');
    const X = v => x0 + (v - lo) / (hi - lo) * (x1 - x0);
    c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(it.x + 12, y); c.lineTo(it.x + it.w - 12, y);
    c.moveTo(it.x + it.w - 20, y - 5); c.lineTo(it.x + it.w - 12, y); c.lineTo(it.x + it.w - 20, y + 5);
    c.moveTo(it.x + 20, y - 5); c.lineTo(it.x + 12, y); c.lineTo(it.x + 20, y + 5); c.stroke();
    const step = fin(d.step) && d.step > 0 ? d.step : 1;
    const eff = Math.max(step, niceStep(hi - lo, (x1 - x0) / 38));        // never more ticks than fit
    for (const v of ticks(lo, hi, eff)) {
      c.beginPath(); c.moveTo(X(v), y - 7); c.lineTo(X(v), y + 7); c.stroke();
      if (d.labels !== false) text(c, tickLabel(v, ctx.locale), X(v), y + 12, 13, ctx.col('#495057'), ctx, 'center', 'top');
    }
    const pts = parsePoints(d.points), red = ctx.col('#e03131');
    for (const p of pts) {
      if (p.v < lo || p.v > hi) continue;
      c.fillStyle = red; c.beginPath(); c.arc(X(p.v), y, 6, 0, Math.PI * 2); c.fill();
      text(c, fmt(p.v, { locale: ctx.locale, digits: 6 }), X(p.v), y - 12, 13, red, ctx, 'center', 'bottom', '600');
    }
  },
};

// ---------------------------------------------------------------- fractions
const fraction = {
  id: 'math.fraction', pack: 'math', version: 1, label: L('Fraction', 'Bråk'),
  defaults: () => ({ w: 360, h: 150, data: { n: 3, d: 4, style: 'bar', color: '#1971c2' } }),
  fields: [
    { key: 'n', type: 'number', min: 0, max: 100, int: true, label: L('Numerator', 'Täljare') }, { key: 'd', type: 'number', min: 1, max: 24, int: true, label: L('Denominator', 'Nämnare') },
    { key: 'style', type: 'select', options: ['bar', 'circle'], labels: { en: { bar: 'Bars', circle: 'Circles' }, sv: { bar: 'Staplar', circle: 'Cirklar' } }, label: L('Picture', 'Bild') }, { key: 'color', type: 'color', label: L('Colour', 'Färg') },
  ],
  validate: d => Number.isInteger(d.n ?? 0) && d.n >= 0 && d.n <= 100 && Number.isInteger(d.d ?? 1) && d.d >= 1 && d.d <= 24 && (d.style == null || d.style === 'bar' || d.style === 'circle') && (d.color == null || /^#[0-9a-f]{6}$/i.test(d.color)),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, n = Math.max(0, Math.min(100, Math.floor(d.n ?? 0))), den = Math.max(1, Math.min(24, Math.floor(d.d ?? 1))), col = ctx.col(d.color || '#1971c2'), ink = ctx.col('#1e1e1e');
    const wholes = Math.max(1, Math.ceil(n / den)), shown = Math.min(wholes, 4);        // up to four wholes drawn; the text tells the rest
    const area = { x: it.x + 14, y: it.y + 14, w: it.w - 28, h: it.h - 58 };
    const cell = Math.min(area.w / shown - 8, area.h);
    for (let k = 0; k < shown; k++) {
      const filled = Math.max(0, Math.min(den, n - k * den)), ox = area.x + k * (cell + 8);
      if (d.style === 'circle') {
        const cx = ox + cell / 2, cy = area.y + cell / 2, r = cell / 2 - 2;
        for (let i = 0; i < den; i++) {
          const a0 = -Math.PI / 2 + i * 2 * Math.PI / den, a1 = a0 + 2 * Math.PI / den;
          c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a0, a1); c.closePath();
          if (i < filled) { c.fillStyle = col; c.fill(); }
          c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
        }
      } else {
        const bw = cell, bh = Math.min(48, area.h), by = area.y + (area.h - bh) / 2;
        for (let i = 0; i < den; i++) {
          if (i < filled) { c.fillStyle = col; c.fillRect(ox + i * bw / den, by, bw / den, bh); }
          c.strokeStyle = ink; c.lineWidth = 1.5; c.strokeRect(ox + i * bw / den, by, bw / den, bh);
        }
      }
    }
    const v = n / den, whole = Math.floor(n / den), rest = n % den;
    const mixed = whole > 0 && rest > 0 ? `${whole} ${rest}/${den} = ` : '';
    const dec = fmt(v, { locale: ctx.locale, digits: 6 }), pct = fmt(v * 100, { locale: ctx.locale, digits: 6 });
    text(c, `${n}/${den} = ${mixed}${dec} = ${pct} %`, it.x + it.w / 2, it.y + it.h - 12, 15, ink, ctx, 'center', 'alphabetic', '600');
  },
};

// ---------------------------------------------------------------- calculator
// The result of an expression for the calculator card: { text } or { error }.
export function calcResult(expr, angle = 'rad', locale = 'en') {
  const src = String(expr || '').trim();
  if (!src) return { text: '' };
  try {
    const v = evaluate(src, {}, { angle });
    let t = fmt(v, { locale });
    const fr = Number.isInteger(v) ? null : toFraction(v, 1000);
    if (fr && fr.d <= 1000) t += `   (${fmt(fr.n).replace('−', '-')}/${fr.d})`.replace('-', '−');
    return { text: t, value: v };
  } catch (e) { return { error: e instanceof MathError ? e.message : 'error' }; }
}
const calc = {
  id: 'math.calc', pack: 'math', version: 1, label: L('Calculator', 'Kalkylator'),
  defaults: () => ({ w: 340, h: 120, data: { expr: '2(3 + 4)^2', angle: 'rad' } }),
  fields: [{ key: 'expr', type: 'text', maxLength: 300, keypad: true, label: L('Calculation', 'Beräkning') }, { key: 'angle', type: 'select', options: ['rad', 'deg'], labels: ANGLE_LABELS, label: L('Angles', 'Vinklar') }],
  validate: d => (d.expr == null || str(d.expr, 300)) && (d.angle == null || d.angle === 'rad' || d.angle === 'deg'),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, r = calcResult(d.expr, d.angle === 'deg' ? 'deg' : 'rad', ctx.locale);
    c.save(); c.beginPath(); c.rect(it.x + 4, it.y + 4, it.w - 8, it.h - 8); c.clip();
    text(c, String(d.expr || ''), it.x + 16, it.y + it.h * 0.38, 18, ctx.col('#495057'), ctx, 'left', 'middle');
    if (r.error) text(c, r.error, it.x + 16, it.y + it.h * 0.72, 15, ctx.col('#e03131'), ctx, 'left', 'middle');
    else text(c, '= ' + r.text, it.x + 16, it.y + it.h * 0.72, 26, ctx.col('#1e1e1e'), ctx, 'left', 'middle', '700');
    c.restore();
  },
};

// ---------------------------------------------------------------- formula (LaTeX subset, typeset by our own engine)
// Typesetting is kept per text, size and font; `measure(text, px, italic)` comes from the page (or the canvas).
const texCache = new Map();
function typeset(tex, size, measure) {
  const key = size + '|' + tex;
  if (texCache.has(key)) return texCache.get(key);
  let r;
  try { r = layout(parseTex(tex), size, measure); } catch (e) { r = { error: e instanceof TexError ? e.message : 'error' }; }
  if (texCache.size > 200) texCache.clear();
  texCache.set(key, r);
  return r;
}
const measureWith = (c, ctx) => ctx.measure || ((s, px, it) => { c.font = `${it ? 'italic ' : ''}${px}px ${ctx.font}`; return c.measureText(s).width; });
const formula = {
  id: 'math.formula', pack: 'math', version: 1, label: L('Formula', 'Formel'),
  defaults: () => ({ w: 440, h: 110, data: { tex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', size: 30, color: '#1e1e1e' } }),
  fields: [
    { key: 'tex', type: 'text', maxLength: 600, symbols: true, label: L('Formula (LaTeX)', 'Formel (LaTeX)') },
    { key: 'size', type: 'number', min: 10, max: 120, int: true, slider: true, label: L('Size', 'Storlek') },
    { key: 'color', type: 'color', label: L('Colour', 'Färg') },
  ],
  validate: d => (d.tex == null || str(d.tex, 600)) && (d.size == null || (Number.isInteger(d.size) && d.size >= 8 && d.size <= 200)) && (d.color == null || /^#[0-9a-f]{6}$/i.test(d.color)),
  // the box that just fits the formula (the page applies it when the text or the size changes)
  fit(it, measure) {
    const b = typeset(it.data.tex || '', it.data.size || 30, measure);
    return b.error ? null : { w: Math.max(80, Math.ceil(b.w + 28)), h: Math.max(48, Math.ceil(b.a + b.d + 24)) };
  },
  draw(c, it, ctx) {
    const d = it.data, size = d.size || 30, color = ctx.col(d.color || '#1e1e1e'), box = typeset(d.tex || '', size, measureWith(c, ctx));
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    if (box.error) {
      text(c, box.error, it.x + 8, it.y + 18, 13, ctx.col('#e03131'), ctx);
      text(c, String(d.tex || ''), it.x + 8, it.y + 36, 13, ctx.col('#868e96'), ctx);
    } else {
      const k = Math.min(1, (it.w - 12) / Math.max(1, box.w), (it.h - 8) / Math.max(1, box.a + box.d));      // shrink to fit the box, never grow
      c.translate(it.x + it.w / 2, it.y + it.h / 2); c.scale(k, k);
      drawOps(c, box, -box.w / 2, (box.a - box.d) / 2, color, ctx.font);
    }
    c.restore();
  },
};


// ---------------------------------------------------------------- geometry
const SHAPE_LABELS = { en: { triangle: 'Triangle (3 sides)', right: 'Right triangle (legs)', rect: 'Rectangle', circle: 'Circle (radius)', polygon: 'Regular polygon' },
  sv: { triangle: 'Triangel (3 sidor)', right: 'Rätvinklig triangel (kateter)', rect: 'Rektangel', circle: 'Cirkel (radie)', polygon: 'Regelbunden månghörning' } };
const ROW_NAMES = { en: { perimeter: 'Perimeter', area: 'Area', angleA: '∠A', angleB: '∠B', angleC: '∠C', hyp: 'Hypotenuse', diagonal: 'Diagonal', diameter: 'Diameter', circumference: 'Circumference', interior: 'Interior angle', diagonals: 'Diagonals' },
  sv: { perimeter: 'Omkrets', area: 'Area', angleA: '∠A', angleB: '∠B', angleC: '∠C', hyp: 'Hypotenusa', diagonal: 'Diagonal', diameter: 'Diameter', circumference: 'Omkrets', interior: 'Inre vinkel', diagonals: 'Diagonaler' } };
const unitStr = s => String(s == null ? 'cm' : s).trim();
const hex = v => v == null || /^#[0-9a-f]{6}$/i.test(v);
const shape = {
  id: 'math.shape', pack: 'math', version: 1, label: L('Geometry figure', 'Geometrifigur'),
  defaults: () => ({ w: 460, h: 250, data: { shape: 'triangle', a: 5, b: 4, c: 3, n: 6, unit: 'cm', color: '#1971c2' } }),
  fields: [
    { row: 0, key: 'shape', type: 'select', options: geo.SHAPES, labels: SHAPE_LABELS, label: L('Figure', 'Figur') },
    ...[['triangle', 'a', 'b', 'c'], ['right', 'a (leg)', 'b (leg)'], ['rect', 'a (width)', 'b (height)'], ['circle', 'r (radius)'], ['polygon', 's (side)']].flatMap(([sh, ...ls]) => ls.map((l, i) => ({
      row: 0, key: 'abc'[i], type: 'number', min: 0.000001, max: geo.MAX_SIDE, when: { shape: [sh] },
      label: L(l, l.replace('leg', 'katet').replace('width', 'bredd').replace('height', 'höjd').replace('radius', 'radie').replace('side', 'sida')) }))),
    { row: 0, key: 'n', type: 'number', min: 3, max: 30, int: true, when: { shape: ['polygon'] }, label: L('Sides', 'Antal sidor') },
    { row: 0, key: 'unit', type: 'text', maxLength: 8, label: L('Unit', 'Enhet') }, { row: 0, key: 'color', type: 'color', label: L('Colour', 'Färg') },
  ],
  validate: d => (d.shape == null || geo.SHAPES.includes(d.shape)) && ['a', 'b', 'c'].every(k => d[k] == null || (num(d[k], geo.MAX_SIDE) && d[k] > 0)) &&
    (d.n == null || (Number.isInteger(d.n) && d.n >= 3 && d.n <= 30)) && (d.unit == null || str(d.unit, 8)) && hex(d.color),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, ink = ctx.col('#1e1e1e'), col = ctx.col(d.color || '#1971c2'), loc = ctx.locale, u = unitStr(d.unit), nm = ROW_NAMES[loc] || ROW_NAMES.en;
    const m = geo.measure(d), pad = 16, split = Math.min(it.w * 0.55, it.w - 150);
    const box = { x: it.x + pad + 44, y: it.y + pad + 14, w: split - 2 * pad - 70, h: it.h - 2 * pad - 30 };
    const f2 = v => fmt(v, { locale: loc, digits: 5 }), len = v => f2(v) + (u ? ' ' + u : ''), ar = v => f2(v) + (u ? ' ' + u + '²' : ''), deg = v => f2(v) + '°';
    if (m.error) {
      text(c, loc === 'sv' ? (m.error === 'triangle' ? 'Sidorna kan inte bilda en triangel' : 'Ogiltiga mått') : (m.error === 'triangle' ? "These sides can't form a triangle" : 'Invalid measurements'), it.x + it.w / 2, it.y + it.h / 2, 15, ctx.col('#e03131'), ctx, 'center', 'middle');
      return;
    }
    const fig = m.fig; c.lineWidth = 2.2; c.lineJoin = 'round'; c.strokeStyle = ink; c.fillStyle = col;
    const tint = () => { c.save(); c.globalAlpha = 0.18; c.fill(); c.restore(); };
    const poly = pts => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); tint(); c.stroke(); };
    const sideLabel = (p, q, s, cx, cy) => { const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; let nx = dy / l, ny = -dx / l; if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; } c.font = `600 12px ${ctx.font}`; const off = 6 + Math.abs(nx) * c.measureText(s).width / 2 + Math.abs(ny) * 8; text(c, s, mx + nx * off, my + ny * off, 12, col, ctx, 'center', 'middle', '600'); };
    const centre = pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
    const shown = d.shape || 'triangle';
    if (shown === 'circle') {
      const r = Math.min(box.w, box.h) / 2, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); tint(); c.stroke();
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + r, cy); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(cx, cy, 3, 0, Math.PI * 2); c.fill();
      text(c, 'r = ' + len(fig.radius), cx + r / 2, cy - 9, 12, col, ctx, 'center', 'middle', '600');
    } else {
      const { pts } = geo.fitPoints(fig.points, box); poly(pts); const ctr = centre(pts);
      if (shown === 'triangle') {
        const [A, B, C] = pts, s = fig.sides; // a opposite A, so a = BC, b = CA, c = AB
        sideLabel(B, C, 'a = ' + f2(s[0]), ...ctr); sideLabel(C, A, 'b = ' + f2(s[1]), ...ctr); sideLabel(A, B, 'c = ' + f2(s[2]), ...ctr);
        pts.forEach((p, i) => { const q = [ctr[0] - p[0], ctr[1] - p[1]], l = Math.hypot(q[0], q[1]) || 1; text(c, 'ABC'[i], p[0] - q[0] / l * 13, p[1] - q[1] / l * 13, 13, ink, ctx, 'center', 'middle', '700'); });
      } else if (shown === 'right') {
        const [O, P, Q] = pts, k = 12, ux = Math.sign(P[0] - O[0]), uy = Math.sign(Q[1] - O[1]);
        c.beginPath(); c.moveTo(O[0] + ux * k, O[1]); c.lineTo(O[0] + ux * k, O[1] + uy * k); c.lineTo(O[0], O[1] + uy * k); c.stroke();
        sideLabel(O, P, 'b = ' + f2(fig.legs[1]), ...ctr); sideLabel(O, Q, 'a = ' + f2(fig.legs[0]), ...ctr); sideLabel(P, Q, 'c = ' + f2(fig.hyp), ...ctr);
      } else if (shown === 'rect') {
        sideLabel(pts[0], pts[1], 'a = ' + f2(fig.sides[0]), ...ctr); sideLabel(pts[1], pts[2], 'b = ' + f2(fig.sides[1]), ...ctr);
      } else sideLabel(pts[0], pts[1], 's = ' + f2(fig.side) + `  (n = ${fig.n})`, ...ctr);
    }
    // the measurements, one per line, on the right
    const x0 = it.x + split, name = shown === 'triangle' && fig.kind ? (loc === 'sv' ? { right: 'rätvinklig', acute: 'spetsvinklig', obtuse: 'trubbvinklig' }[fig.kind] + ', ' + { equilateral: 'liksidig', isosceles: 'likbent', scalene: 'oliksidig' }[fig.sideKind]
      : fig.kind + ', ' + fig.sideKind) : '';
    let y = it.y + 30;
    if (name) { text(c, name, x0, y, 12, ctx.col('#868e96'), ctx, 'left', 'middle'); y += 24; }
    c.save(); c.beginPath(); c.rect(x0 - 4, it.y + 4, it.w - split, it.h - 8); c.clip();
    for (const [k, v, kind] of m.rows) {
      const s = kind === 'len' ? len(v) : kind === 'area' ? ar(v) : kind === 'deg' ? deg(v) : f2(v);
      text(c, (nm[k] || k) + ':', x0, y, 13, ctx.col('#495057'), ctx, 'left', 'middle'); text(c, s, it.x + it.w - 14, y, 14, ink, ctx, 'right', 'middle', '700'); y += 26;
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- ruler and protractor (instruments, drawn at real size on a 96 dpi screen at 100 %)
const PX_CM = 96 / 2.54;
// per unit: pixels per tick, ticks per unit, ticks between numbers, ticks per number step
const TICKS = { cm: { px: PX_CM / 10, per: 10, major: 10, div: 10 }, mm: { px: PX_CM / 10, per: 1, major: 10, div: 1 }, in: { px: 12, per: 8, major: 8, div: 8 } };
const rulerLen = d => { const T = TICKS[d.unit in TICKS ? d.unit : 'cm'], n = Math.max(1, Math.min(100, d.len || 15)); return Math.round(n * T.per * T.px + 28); };
const ruler = {
  id: 'math.ruler', pack: 'math', version: 1, label: L('Ruler', 'Linjal'),
  defaults: () => ({ w: rulerLen({ len: 15, unit: 'cm' }), h: 56, data: { len: 15, unit: 'cm', vertical: false } }),
  fields: [
    { key: 'len', type: 'number', min: 1, max: 100, int: true, label: L('Length', 'Längd') },
    { key: 'unit', type: 'select', options: ['cm', 'mm', 'in'], labels: { en: { cm: 'cm', mm: 'mm', in: 'inches' }, sv: { cm: 'cm', mm: 'mm', in: 'tum' } }, label: L('Unit', 'Enhet') },
    { key: 'vertical', type: 'bool', label: L('Upright', 'Stående') },
  ],
  validate: d => (d.len == null || (Number.isInteger(d.len) && d.len >= 1 && d.len <= 100)) && (d.unit == null || d.unit in TICKS) && (d.vertical == null || typeof d.vertical === 'boolean'),
  fitKeys: ['len', 'unit', 'vertical'],
  fit(it) { const l = rulerLen(it.data); return it.data.vertical ? { w: 56, h: l } : { w: l, h: 56 }; },
  draw(c, it, ctx) {
    const d = it.data, vert = !!d.vertical, unit = d.unit in TICKS ? d.unit : 'cm', T = TICKS[unit], n = Math.max(1, Math.min(100, d.len || 15)), ink = ctx.col('#1e1e1e');
    const W = vert ? it.h : it.w, H = vert ? it.w : it.h;
    c.save();
    if (vert) { c.translate(it.x + it.w, it.y); c.rotate(Math.PI / 2); } else c.translate(it.x, it.y);
    c.fillStyle = ctx.col('#ffe8a3'); c.strokeStyle = ctx.col('#c9a227'); c.lineWidth = 1.5;
    c.beginPath(); if (c.roundRect) c.roundRect(0, 0, W, H, 6); else c.rect(0, 0, W, H); c.fill(); c.stroke();
    c.strokeStyle = ink; c.lineWidth = 1; c.beginPath();
    const total = n * T.per, half = T.major / 2;
    for (let i = 0; i <= total; i++) { const x = 14 + i * T.px, h = i % T.major === 0 ? 16 : i % half === 0 && Number.isInteger(half) ? 11 : 7; c.moveTo(x, 0); c.lineTo(x, h); }
    c.stroke();
    for (let i = 0; i <= total; i += T.major) text(c, String(i / T.div), 14 + i * T.px, 20, 12, ink, ctx, 'center', 'top');
    text(c, unit === 'in' ? (ctx.locale === 'sv' ? 'tum' : 'in') : unit, W - 6, H - 6, 12, ink, ctx, 'right', 'alphabetic', '600');
    c.restore();
  },
};
const protractor = {
  id: 'math.protractor', pack: 'math', version: 1, label: L('Protractor', 'Gradskiva'),
  defaults: () => ({ w: 300, h: 168, data: { flip: false } }),
  fields: [{ key: 'flip', type: 'bool', label: L('Upside down', 'Upp och ner') }],
  validate: d => d.flip == null || typeof d.flip === 'boolean',
  draw(c, it, ctx) {
    const d = it.data, ink = ctx.col('#1e1e1e'), R = Math.max(20, Math.min(it.w / 2 - 6, it.h - 18)), cx = it.x + it.w / 2, flip = !!d.flip;
    const cy = flip ? it.y + 8 : it.y + it.h - 8, sgn = flip ? 1 : -1;
    c.beginPath(); c.arc(cx, cy, R, flip ? 0 : Math.PI, flip ? Math.PI : 2 * Math.PI, false); c.closePath();
    c.save(); c.globalAlpha = 0.4; c.fillStyle = ctx.col('#a5d8ff'); c.fill(); c.restore();
    c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
    c.lineWidth = 1; c.beginPath();
    for (let a = 0; a <= 180; a++) {
      const th = a * Math.PI / 180, len = a % 10 === 0 ? 14 : a % 5 === 0 ? 10 : 6;
      c.moveTo(cx + Math.cos(th) * R, cy + sgn * Math.sin(th) * R); c.lineTo(cx + Math.cos(th) * (R - len), cy + sgn * Math.sin(th) * (R - len));
    }
    c.moveTo(cx - 6, cy); c.lineTo(cx + 6, cy); c.moveTo(cx, cy - 6); c.lineTo(cx, cy + 6); c.stroke();
    for (let a = 0; a <= 180; a += 10) { const th = a * Math.PI / 180, r = R - 26; text(c, String(a), cx + Math.cos(th) * r, cy + sgn * Math.sin(th) * r, 10, ink, ctx, 'center', 'middle'); }
  },
};

// ---------------------------------------------------------------- equation solver with steps
// What each step does, in words. {by} is the term or number moved; the equation itself is drawn as a formula.
const RULES = {
  en: { start: 'Equation', simplify: 'Expand and simplify', swap: 'Swap the sides', sub: 'Subtract {by} from both sides', add: 'Add {by} to both sides', div: 'Divide both sides by {by}',
    negate: 'Multiply both sides by −1', check: 'Check', zero: 'Everything on one side', isolate: 'Get x² alone', root: 'Take the square root: two signs', factor: 'Factor out {v}',
    zeroprod: 'A product is 0 when a factor is 0', pq: 'pq formula', formula: 'Quadratic formula', pqd: 'Under the root', disc: 'Discriminant', roots: 'Solutions', double: 'One (double) root',
    noreal: 'No real solutions', always: 'True for every {v}', never: 'No solution', numeric: 'Solved numerically' },
  sv: { start: 'Ekvation', simplify: 'Förenkla', swap: 'Byt plats på leden', sub: 'Subtrahera {by} i båda leden', add: 'Addera {by} i båda leden', div: 'Dividera båda leden med {by}',
    negate: 'Multiplicera båda leden med −1', check: 'Kontroll', zero: 'Samla allt i ett led', isolate: 'Isolera x²', root: 'Dra roten ur: två tecken', factor: 'Bryt ut {v}',
    zeroprod: 'Nollproduktmetoden', pq: 'pq-formeln', formula: 'Lösningsformeln', pqd: 'Under rottecknet', disc: 'Diskriminanten', roots: 'Lösningar', double: 'En dubbelrot',
    noreal: 'Saknar reella lösningar', always: 'Gäller för alla {v}', never: 'Saknar lösning', numeric: 'Löst numeriskt' },
};
const SOLVE_ERR = { sv: { 'more than one unknown': 'mer än en obekant', 'function': 'funktioner kan inte lösas här', 'unknown in a denominator': 'den obekanta står i en nämnare', 'only whole powers': 'bara heltalsexponenter',
  'degree too high': 'för hög grad', 'no "="': 'inget "="', 'more than one "="': 'mer än ett "="', 'not understood': 'förstås inte', 'too long': 'för lång', 'division by zero': 'division med noll', 'constant': 'konstant', 'numbers too large': 'för stora tal' } };
const solveErr = (e, l) => { const m = String(e.message), [k, ...r] = m.split(': '); return l === 'sv' && SOLVE_ERR.sv[k] ? SOLVE_ERR.sv[k] + (r.length && k !== 'not understood' ? ': ' + r.join(': ') : '') : m; };
const solveCache = new Map();
function solved(eq, method) {
  const key = method + '|' + eq; if (solveCache.has(key)) return solveCache.get(key);
  let r; try { r = solveEq(eq, { method }); } catch (e) { r = { error: e instanceof SolveError ? e : new SolveError('not understood') }; }
  if (solveCache.size > 100) solveCache.clear(); solveCache.set(key, r); return r;
}
// the lines to draw: [{ say: words, tex }]; a hidden solution shows only the equation
function solveLines(d, l) {
  const r = solved(String(d.eq || ''), d.method === 'formula' ? 'formula' : 'pq'), W = RULES[l];
  if (r.error) return { error: solveErr(r.error, l), lines: [] };
  const v = r.variable, lines = [];
  for (const s of r.steps) {
    const say = W[s.rule].replace('{by}', s.by ? s.by.text : '').replace('{v}', v);
    let tex = s.tex;
    if (s.rule === 'check') tex = `${l === 'sv' ? '\\text{VL}' : '\\text{LHS}'} = ${s.left.replace(/^(-?)(\d+)\/(\d+)$/, '$1\\frac{$2}{$3}')}, \\quad ${l === 'sv' ? '\\text{HL}' : '\\text{RHS}'} = ${s.right.replace(/^(-?)(\d+)\/(\d+)$/, '$1\\frac{$2}{$3}')}${s.ok ? ' \\quad ✓' : ''}`;
    if (s.rule === 'zeroprod' && l === 'sv') tex = tex.replace('\\text{or}', '\\text{eller}');
    if (s.rule === 'numeric') tex = r.solutions.length ? r.solutions.map((z, i) => `${v}_{${i + 1}} \\approx ${fmt(z.value, { locale: l, digits: 6 })}`).join(' \\quad ') : (l === 'sv' ? '\\text{inga reella lösningar}' : '\\text{no real solutions}');
    if (s.rule === 'roots' && s.approx) tex += ` \\quad (${s.approx.map(a => '\\approx ' + fmt(a, { locale: l, digits: 5 })).join(', \\; ')})`;
    lines.push({ rule: s.rule, say, tex });           // the typesetter reads "0,5" as one number (decimal comma)
    if (d.hide && !d.shown) break;
  }
  // the line that gives the answer is drawn in blue: for a linear equation the one before the check
  const hidden = !!(d.hide && !d.shown);
  if (!hidden) lines.forEach((x, i) => { x.answer = ANSWER.has(x.rule) || (r.kind === 'linear' && i === lines.length - 2 && lines[i + 1].rule === 'check'); });
  return { lines, hidden, r };
}
const SOLVE_SIZE = 20, SAY_W = 0.34, ANSWER = new Set(['roots', 'double', 'root', 'zeroprod', 'numeric', 'noreal', 'always', 'never']);
// shared by the equation and the system solver: lines of { say, tex, answer } typeset and stacked
function stepsGeo(res, d, measure) {
  const { lines, error, hidden } = res, rows = lines.map(x => { const b = typeset(x.tex, SOLVE_SIZE, measure); return { ...x, box: b, h: b.error ? 26 : Math.max(26, b.a + b.d + 10) }; });
  return { rows, error, hidden, h: 16 + rows.reduce((a, r) => a + r.h, 0) + (error ? 30 : 0) + (hidden ? 40 : 0) + 10 };
}
function fitSteps(it, measure, linesOf) {
  const m = measure || ((s, px) => String(s).length * px * 0.55);
  const g = stepsGeo(linesOf(it.data, 'sv'), it.data, m), e = stepsGeo(linesOf(it.data, 'en'), it.data, m);
  const widest = Math.max(...[...g.rows, ...e.rows].map(r => (r.box.error ? 0 : r.box.w)), 0);
  return { w: Math.max(it.w, Math.min(1400, Math.ceil(widest / (1 - SAY_W) + 40))), h: Math.ceil(Math.max(g.h, e.h, 80)) };
}
function drawSteps(c, it, ctx, linesOf, source) {
  card(c, it, ctx);
  const l = ctx.locale === 'sv' ? 'sv' : 'en', d = it.data, g = stepsGeo(linesOf(d, l), d, measureWith(c, ctx)), ink = ctx.col('#1e1e1e'), mid = ctx.col('#868e96');
  c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
  const fx = it.x + it.w * SAY_W;
  let y = it.y + 12;
  if (g.error) { text(c, g.error, it.x + 14, y + 16, 14, ctx.col('#e03131'), ctx); text(c, String(source || '').split('\n')[0], it.x + 14, y + 36, 13, mid, ctx); c.restore(); return; }
  g.rows.forEach((row, i) => {
    if (i > 0) { c.strokeStyle = ctx.col('#f1f3f5'); c.lineWidth = 1; c.beginPath(); c.moveTo(it.x + 10, y); c.lineTo(it.x + it.w - 10, y); c.stroke(); }
    text(c, row.say, it.x + 14, y + row.h / 2, 12, i === 0 ? ink : mid, ctx, 'left', 'middle', i === 0 ? '600' : '');
    if (row.box.error) text(c, row.tex, fx, y + row.h / 2, 13, mid, ctx, 'left', 'middle');
    else {
      const k = Math.min(1, (it.x + it.w - 12 - fx) / Math.max(1, row.box.w));
      c.save(); c.translate(fx, y + row.h / 2); c.scale(k, k); drawOps(c, row.box, 0, (row.box.a - row.box.d) / 2, row.answer ? ctx.col('#1864ab') : ink, ctx.font); c.restore();
    }
    y += row.h;
  });
  if (g.hidden) {
    c.fillStyle = ctx.col('#f8f9fa'); c.strokeStyle = ctx.col('#dee2e6'); c.setLineDash([5, 4]);
    c.beginPath(); if (c.roundRect) c.roundRect(it.x + 12, y + 4, it.w - 24, 30, 6); else c.rect(it.x + 12, y + 4, it.w - 24, 30); c.fill(); c.stroke(); c.setLineDash([]);
    text(c, l === 'sv' ? 'Lösningen är dold – försök själv först' : 'The solution is hidden – try it yourself first', it.x + it.w / 2, y + 19, 13, mid, ctx, 'center', 'middle');
  }
  c.restore();
}
const HIDE_FIELDS = [
  { row: 1, key: 'hide', type: 'bool', label: L('Exercise: hide the solution', 'Övning: dölj lösningen') },
  { row: 1, key: 'reveal', type: 'button', primary: true, when: { hide: [true] }, label: L('Show / hide solution', 'Visa / dölj lösningen') },
];
const bool = v => v == null || typeof v === 'boolean';
const solveKind = {
  id: 'math.solve', pack: 'math', version: 1, label: L('Solve an equation', 'Lös en ekvation'),
  defaults: () => ({ w: 560, h: 320, data: { eq: '2x^2 + 3x - 2 = 0', method: 'pq', hide: false, shown: false } }),
  fields: [
    { row: 0, key: 'eq', type: 'text', maxLength: 300, keypad: true, label: L('Equation, e.g. 3x + 5 = 2x − 7', 'Ekvation, t.ex. 3x + 5 = 2x − 7') },
    { row: 1, key: 'method', type: 'select', options: ['pq', 'formula'], labels: { en: { pq: 'pq formula', formula: 'Quadratic formula' }, sv: { pq: 'pq-formeln', formula: 'Lösningsformeln (abc)' } }, label: L('Second degree', 'Andragrads') },
    ...HIDE_FIELDS,
  ],
  validate: d => (d.eq == null || str(d.eq, 300)) && (d.method == null || d.method === 'pq' || d.method === 'formula') && bool(d.hide) && bool(d.shown),
  change(it, key) {
    if (key === 'reveal') it.data.shown = !it.data.shown;
    else if (key === 'hide' || key === 'eq') it.data.shown = false;            // a new exercise starts hidden
  },
  fitKeys: ['eq', 'method', 'hide', 'shown', 'reveal'], fitAnchor: 'topleft',
  fit(it, measure) { return fitSteps(it, measure, solveLines); },
  draw(c, it, ctx) { drawSteps(c, it, ctx, solveLines, it.data.eq); },
};

// ---------------------------------------------------------------- systems of linear equations
const SYS_RULES = {
  en: { start: 'System of equations', tidy: 'Unknowns to the left', swap: 'Swap ({a}) and ({b})', scale: 'Multiply ({row}) by {by}', elimSub: '({row}) − {by} · ({from})', elimAdd: '({row}) + {by} · ({from})',
    drop: 'Remove 0 = 0', never: 'Impossible: no solution', infinite: 'Infinitely many solutions', answer: 'Solution', check: 'Check: every equation holds' },
  sv: { start: 'Ekvationssystem', tidy: 'Obekanta till vänster', swap: 'Byt plats på ({a}) och ({b})', scale: 'Multiplicera ({row}) med {by}', elimSub: '({row}) − {by} · ({from})', elimAdd: '({row}) + {by} · ({from})',
    drop: 'Stryk 0 = 0', never: 'Omöjligt: saknar lösning', infinite: 'Oändligt många lösningar', answer: 'Lösning', check: 'Kontroll: alla ekvationer stämmer' },
};
const sysCache = new Map();
function sysSolved(text) {
  if (sysCache.has(text)) return sysCache.get(text);
  let r; try { r = solveSystem(text); } catch (e) { r = { error: e instanceof SolveError ? e : new SolveError('not understood') }; }
  if (sysCache.size > 100) sysCache.clear(); sysCache.set(text, r); return r;
}
function systemLines(d, l) {
  const r = sysSolved(String(d.eqs || '')), W = SYS_RULES[l];
  if (r.error) {
    const m = String(r.error.message), n = /^equation (\d+): (.*)$/.exec(m), inner = n ? n[2] : m;
    const sv = { 'not linear': 'inte linjär', 'no equations': 'inga ekvationer', 'no unknowns': 'inga obekanta', 'too many equations': 'högst 6 ekvationer', 'too many unknowns': 'högst 6 obekanta' };
    const word = l === 'sv' ? (sv[inner] || solveErr({ message: inner }, 'sv')) : inner;
    return { error: n ? (l === 'sv' ? `Ekvation ${n[1]}: ${word}` : `Equation ${n[1]}: ${word}`) : word, lines: [] };
  }
  const lines = [], hidden = !!(d.hide && !d.shown);
  for (const s of r.steps) {
    const say = (s.rule === 'elim' ? W[s.sign < 0 ? 'elimAdd' : 'elimSub'] : W[s.rule])
      .replace('{a}', s.a).replace('{b}', s.b).replace('{row}', s.row).replace('{from}', s.from).replace('{by}', s.rule === 'elim' ? String(s.byText).replace(/^−/, '') : s.byText);
    const tex = s.rule === 'check' ? (s.ok ? '✓' : '✗') : s.tex;
    lines.push({ rule: s.rule, say, tex, answer: !hidden && (s.rule === 'answer' || s.rule === 'infinite' || s.rule === 'never') });
    if (hidden) break;
  }
  return { lines, hidden };
}
const systemKind = {
  id: 'math.system', pack: 'math', version: 1, label: L('System of equations', 'Ekvationssystem'),
  defaults: () => ({ w: 560, h: 420, data: { eqs: '2x + 3y = 7\nx - y = 1', hide: false, shown: false } }),
  fields: [
    { row: 0, key: 'eqs', type: 'textarea', maxLength: 1200, rows: 4, label: L('One equation a line, e.g. 2x + 3y = 7', 'En ekvation per rad, t.ex. 2x + 3y = 7') },
    ...HIDE_FIELDS,
  ],
  validate: d => (d.eqs == null || str(d.eqs, 1200)) && bool(d.hide) && bool(d.shown),
  change(it, key) {
    if (key === 'reveal') it.data.shown = !it.data.shown;
    else if (key === 'hide' || key === 'eqs') it.data.shown = false;           // a new exercise starts hidden
  },
  fitKeys: ['eqs', 'hide', 'shown', 'reveal'], fitAnchor: 'topleft',
  fit(it, measure) { return fitSteps(it, measure, systemLines); },
  draw(c, it, ctx) { drawSteps(c, it, ctx, systemLines, it.data.eqs); },
};

// ---------------------------------------------------------------- geometry construction (drag the free points)
const CON_ERRORS = {
  en: { syntax: 'can’t read “{a}”', func: 'unknown command “{a}”', unknown: 'unknown name {a}', type: '{a} is the wrong sort of object here', args: 'needs {a} names',
    dup: '{a} is already used', coords: 'write a point as (x, y), not “{a}”', radius: 'the radius must be above 0', which: 'choose intersection point 1 or 2',
    needname: 'give the point a name, e.g. M = {a}(…)', nested: 'name each step on its own line, e.g. l = line(A, B)', limit: 'at most {a} objects' },
  sv: { syntax: 'kan inte läsa ”{a}”', func: 'okänt kommando ”{a}”', unknown: 'okänt namn {a}', type: '{a} är fel sorts objekt här', args: 'behöver {a} namn',
    dup: '{a} används redan', coords: 'skriv en punkt som (x, y), inte ”{a}”', radius: 'radien måste vara större än 0', which: 'välj skärningspunkt 1 eller 2',
    needname: 'ge punkten ett namn, t.ex. M = {a}(…)', nested: 'namnge varje steg på en egen rad, t.ex. l = linje(A, B)', limit: 'högst {a} objekt' },
};
const CON_TEXT = { en: { line: 'Line', none: 'Not there now: ', area: 'Area ' }, sv: { line: 'Rad', none: 'Finns inte just nu: ', area: 'Area ' } };
const D_ = 180 / Math.PI, SNAPS = ['0', '0.1', '0.5', '1'];
const CON_PAD = { l: 10, r: 10, t: 10, b: 10 };
const conCache = new Map();
function conBuild(src) {
  src = src || '';
  if (conCache.has(src)) return conCache.get(src);
  const r = con.build(src);
  if (conCache.size > 100) conCache.clear();
  conCache.set(src, r); return r;
}
// The figure's box on the board and the mapping to it. Both axes use one scale (circles stay round): the window the
// user chose is centred and the shorter direction gets more room.
function conView(it) {
  const d = it.data, box = { x: it.x + CON_PAD.l, y: it.y + CON_PAD.t, w: Math.max(10, it.w - CON_PAD.l - CON_PAD.r), h: Math.max(10, it.h - CON_PAD.t - CON_PAD.b) };
  const win = cleanWindow({ xmin: d.xmin, xmax: d.xmax, ymin: d.ymin, ymax: d.ymax });
  const s = Math.min(box.w / (win.xmax - win.xmin), box.h / (win.ymax - win.ymin));
  const cx = (win.xmin + win.xmax) / 2, cy = (win.ymin + win.ymax) / 2, hw = box.w / s / 2, hh = box.h / s / 2;
  const w = { xmin: cx - hw, xmax: cx + hw, ymin: cy - hh, ymax: cy + hh };
  return { box, win: w, vp: viewport(box, w.xmin, w.xmax, w.ymin, w.ymax) };
}
const conNum = (v, locale, dp = 2) => { const s = String(Math.round(v * 10 ** dp) / 10 ** dp); return (locale === 'sv' ? s.replace('.', ',') : s).replace(/^-/, '−'); };

const construct = {
  id: 'math.construct', pack: 'math', version: 1, label: L('Geometry construction', 'Geometrisk konstruktion'),
  defaults: () => ({ w: 520, h: 420, data: {
    src: 'A = (0, 0)\nB = (4, 0)\nC = (1, 3)\ntriangle(A, B, C)\nM = midpoint(A, B)\nsegment(M, C)\nangle(B, A, C)',
    labels: true, lengths: true, areas: false, grid: true, axes: false, snap: '0.5', xmin: -1, xmax: 6, ymin: -1, ymax: 4 } }),
  fields: [
    { row: 0, key: 'src', type: 'textarea', code: true, rows: 7, maxLength: con.MAX_SRC,
      label: L('Construction, one step a line, e.g. C = (1, 3) or triangle(A, B, C). Drag the blue points.', 'Konstruktion, ett steg per rad, t.ex. C = (1, 3) eller triangel(A, B, C). Dra i de blå punkterna.') },
    { row: 1, key: 'labels', type: 'bool', label: L('Names', 'Namn') }, { row: 1, key: 'lengths', type: 'bool', label: L('Lengths', 'Längder') },
    { row: 1, key: 'areas', type: 'bool', label: L('Areas', 'Areor') }, { row: 1, key: 'grid', type: 'bool', label: L('Grid', 'Rutnät') }, { row: 1, key: 'axes', type: 'bool', label: L('Axes', 'Axlar') },
    { row: 2, key: 'snap', type: 'select', options: SNAPS, labels: { en: { 0: 'Free', 0.1: '0.1', 0.5: '0.5', 1: '1' }, sv: { 0: 'Fritt', 0.1: '0,1', 0.5: '0,5', 1: '1' } }, label: L('Points snap to', 'Punkter fäster mot') },
    { row: 2, key: 'xmin', type: 'number', min: -1e6, max: 1e6, label: L('x min', 'x min') }, { row: 2, key: 'xmax', type: 'number', min: -1e6, max: 1e6, label: L('x max', 'x max') },
    { row: 2, key: 'ymin', type: 'number', min: -1e6, max: 1e6, label: L('y min', 'y min') }, { row: 2, key: 'ymax', type: 'number', min: -1e6, max: 1e6, label: L('y max', 'y max') },
  ],
  validate: d => (d.src == null || str(d.src, con.MAX_SRC)) && ['labels', 'lengths', 'areas', 'grid', 'axes'].every(k => bool(d[k])) &&
    (d.snap == null || SNAPS.includes(d.snap)) && ['xmin', 'xmax', 'ymin', 'ymax'].every(k => d[k] == null || num(d[k], 1e6)),
  // The free points that can be dragged, where they are on the board.
  handles(it) {
    const { box, vp } = conView(it), out = [];
    for (const o of con.freePoints(conBuild(it.data.src))) {
      const x = vp.X(o.p[0]), y = vp.Y(o.p[1]);
      if (x >= box.x - 0.5 && x <= box.x + box.w + 0.5 && y >= box.y - 0.5 && y <= box.y + box.h + 0.5) out.push({ id: o.name, x, y });
    }
    return out;
  },
  // Point `id` dragged to board position (x, y): kept inside the figure, snapped, written back into its own line.
  moveHandle(it, id, x, y, opts = {}) {
    const { box, win, vp } = conView(it), step = Number(it.data.snap ?? '0.5') || 0;
    x = Math.max(box.x, Math.min(box.x + box.w, x)); y = Math.max(box.y, Math.min(box.y + box.h, y));
    // snapped to the nearest step that is still inside the figure, so a point dragged to the edge can be grabbed again
    const inside = (v, lo, hi) => (step ? Math.max(Math.ceil(lo / step - 1e-9) * step, Math.min(Math.floor(hi / step + 1e-9) * step, con.snapTo(v, step))) : v);
    let px = inside(vp.x(x), win.xmin, win.xmax), py = inside(vp.y(y), win.ymin, win.ymax);
    if (step) { px = +px.toFixed(4); py = +py.toFixed(4); } else { px = +px.toFixed(2); py = +py.toFixed(2); }
    const src = con.movePoint(it.data.src, id, px, py, opts.locale);
    if (src == null || src.length > con.MAX_SRC) return false;
    it.data.src = src;
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, loc = ctx.locale === 'sv' ? 'sv' : 'en', { box, win, vp } = conView(it), res = conBuild(d.src);
    const ink = ctx.col('#1e1e1e'), faint = ctx.col('#e9ecef'), mid = ctx.col('#868e96'), blue = ctx.col('#1971c2'), green = ctx.col('#2f9e44'), orange = ctx.col('#e8590c');
    const P = p => [vp.X(p[0]), vp.Y(p[1])];
    c.save(); c.beginPath(); c.rect(box.x, box.y, box.w, box.h); c.clip();
    if (d.grid !== false) {
      const st = niceStep(win.xmax - win.xmin, box.w / 40);
      c.strokeStyle = faint; c.lineWidth = 1; c.beginPath();
      for (const v of ticks(win.xmin, win.xmax, st)) { c.moveTo(vp.X(v), box.y); c.lineTo(vp.X(v), box.y + box.h); }
      for (const v of ticks(win.ymin, win.ymax, st)) { c.moveTo(box.x, vp.Y(v)); c.lineTo(box.x + box.w, vp.Y(v)); }
      c.stroke();
    }
    if (d.axes) {
      c.strokeStyle = mid; c.lineWidth = 1.2; c.beginPath(); c.moveTo(box.x, vp.Y(0)); c.lineTo(box.x + box.w, vp.Y(0)); c.moveTo(vp.X(0), box.y); c.lineTo(vp.X(0), box.y + box.h); c.stroke();
    }
    const reach = box.w + box.h + Math.hypot(box.w, box.h) * 2;
    const labelAt = (s, x, y, color, size = 13, align = 'center', base = 'middle') => {
      c.font = `${size}px ${ctx.font}`; const w = c.measureText(s).width;
      c.fillStyle = ctx.bg; c.globalAlpha = 0.85; c.fillRect(align === 'center' ? x - w / 2 - 2 : align === 'left' ? x - 2 : x - w - 2, y - size / 2 - 1, w + 4, size + 2); c.globalAlpha = 1;
      text(c, s, x, y, size, color, ctx, align, base);
    };
    const live = res.objects.filter(o => !o.undef);
    // filled shapes first, then curves and lines, then angles, then points on top
    for (const o of live) if (o.t === 'G') {
      const q = o.pts.map(P); c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
      c.fillStyle = blue; c.globalAlpha = 0.1; c.fill(); c.globalAlpha = 1; c.strokeStyle = blue; c.lineWidth = 2; c.stroke();
    }
    for (const o of live) if (o.t === 'C') { const [x, y] = P(o.c); c.strokeStyle = green; c.lineWidth = 2; c.beginPath(); c.arc(x, y, o.r * vp.sx, 0, Math.PI * 2); c.stroke(); }
    for (const o of live) if (o.t === 'L') {
      const a = P(o.a), b = P(o.b), L0 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L0, (b[1] - a[1]) / L0];
      const from = o.mode === 'line' ? [a[0] - u[0] * reach, a[1] - u[1] * reach] : a, to = o.mode === 'seg' ? b : [a[0] + u[0] * reach, a[1] + u[1] * reach];
      c.strokeStyle = o.mode === 'seg' ? ink : mid; c.lineWidth = o.mode === 'seg' ? 2 : 1.5; c.beginPath(); c.moveTo(from[0], from[1]); c.lineTo(to[0], to[1]); c.stroke();
    }
    // lengths: of segments and of polygon sides, each side once
    if (d.lengths !== false) {
      const seen = new Set(), side = (p, q, key) => {
        if (seen.has(key)) return; seen.add(key);
        const a = P(p), b = P(q), n = [b[1] - a[1], a[0] - b[0]], nl = Math.hypot(n[0], n[1]) || 1;
        labelAt(conNum(con.dist(p, q), loc), (a[0] + b[0]) / 2 + n[0] / nl * 12, (a[1] + b[1]) / 2 + n[1] / nl * 12, mid, 12);
      };
      const key = (x, y) => [x, y].sort().join('|');
      for (const o of live) {
        if (o.t === 'L' && o.mode === 'seg') side(o.a, o.b, key(...o.ends));
        if (o.t === 'G') o.pts.forEach((p, i) => side(p, o.pts[(i + 1) % o.pts.length], key(o.names[i], o.names[(i + 1) % o.names.length])));
      }
    }
    if (d.areas) for (const o of live) if (o.t === 'G') {
      const q = o.pts.map(P), cx = q.reduce((s, p) => s + p[0], 0) / q.length, cy = q.reduce((s, p) => s + p[1], 0) / q.length;
      labelAt(CON_TEXT[loc].area + conNum(Math.abs(con.area(o.pts)), loc), cx, cy, blue, 12);
    }
    for (const o of live) if (o.t === 'A') {
      const [x, y] = P(o.b), a1 = -Math.atan2(o.a[1] - o.b[1], o.a[0] - o.b[0]), r = 22;
      c.strokeStyle = orange; c.fillStyle = orange; c.lineWidth = 1.6;
      if (Math.abs(o.deg - 90) < 1e-6 || Math.abs(o.deg - 270) < 1e-6) {
        const s = 11, ua = [Math.cos(a1), Math.sin(a1)], dir = o.deg < 180 ? -1 : 1, ub = [Math.cos(a1 + dir * Math.PI / 2), Math.sin(a1 + dir * Math.PI / 2)];
        c.beginPath(); c.moveTo(x + ua[0] * s, y + ua[1] * s); c.lineTo(x + (ua[0] + ub[0]) * s, y + (ua[1] + ub[1]) * s); c.lineTo(x + ub[0] * s, y + ub[1] * s); c.stroke();
      } else {
        c.globalAlpha = 0.15; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, a1, a1 - o.deg / D_, true); c.closePath(); c.fill(); c.globalAlpha = 1;
        c.beginPath(); c.arc(x, y, r, a1, a1 - o.deg / D_, true); c.stroke();
      }
      const mid1 = a1 - o.deg / D_ / 2;
      labelAt(conNum(o.deg, loc, 1) + '°', x + Math.cos(mid1) * (r + 16), y + Math.sin(mid1) * (r + 16), orange, 12);
    }
    for (const o of live) if (o.t === 'P') {
      const [x, y] = P(o.p);
      c.beginPath(); c.arc(x, y, o.free ? 5.5 : 4, 0, Math.PI * 2);
      c.fillStyle = o.free ? blue : ink; c.fill(); c.strokeStyle = ctx.bg; c.lineWidth = 1.5; c.stroke();
      if (d.labels !== false && !o.name.startsWith('#')) labelAt(o.name, x + 8, y - 10, o.free ? blue : ink, 15, 'left');
    }
    c.restore();
    // what can't be shown: errors by line, then the named points that don't exist right now (e.g. circles that don't meet)
    const notes = res.errors.slice(0, 3).map(e => ({ s: `${CON_TEXT[loc].line} ${e.line}: ${(CON_ERRORS[loc][e.code] || e.code).replace('{a}', e.arg)}`, col: ctx.col('#e03131') }));
    if (res.errors.length > 3) notes.push({ s: `+${res.errors.length - 3}`, col: ctx.col('#e03131') });
    const gone = res.objects.filter(o => o.undef && !o.name.startsWith('#')).map(o => o.name);
    if (gone.length) notes.push({ s: CON_TEXT[loc].none + gone.slice(0, 8).join(', ') + (gone.length > 8 ? ' …' : ''), col: mid });
    notes.reverse().forEach((n, i) => labelAt(n.s, box.x + 4, box.y + box.h - 9 - i * 16, n.col, 12, 'left'));
  },
};

// ---------------------------------------------------------------- statistics (measures and a chart from a list of numbers)
const ST = {
  en: { title: 'Statistics', n: 'Number of values', sum: 'Sum', mean: 'Mean', meanG: 'Mean (class midpoints)', median: 'Median', medianG: 'Median (interpolated)',
    mode: 'Mode', modeG: 'Modal class', none: 'none', min: 'Smallest value', max: 'Largest value', range: 'Range', q1: 'Lower quartile', q3: 'Upper quartile',
    iqr: 'Interquartile range', sdS: 'Standard deviation (sample)', sdP: 'Standard deviation (population)', count: 'Frequency', noBox: 'A box plot needs the single values',
    errors: { empty: 'Write some numbers, e.g. 3 5 5 7', value: '“{a}” is not a number', count: 'a frequency must be a whole number: {a}',
      mixed: 'use either numbers or “value: frequency” lines, not both', class: 'a class goes from low to high: {a}', overlap: 'the classes overlap after {a}', many: 'at most {a} values' } },
  sv: { title: 'Statistik', n: 'Antal värden', sum: 'Summa', mean: 'Medelvärde', meanG: 'Medelvärde (klassmitt)', median: 'Median', medianG: 'Median (interpolerad)',
    mode: 'Typvärde', modeG: 'Typintervall', none: 'inget', min: 'Minsta värde', max: 'Största värde', range: 'Variationsbredd', q1: 'Nedre kvartil', q3: 'Övre kvartil',
    iqr: 'Kvartilavstånd', sdS: 'Standardavvikelse (stickprov)', sdP: 'Standardavvikelse (population)', count: 'Frekvens', noBox: 'Lådagram kräver enskilda värden',
    errors: { empty: 'Skriv några tal, t.ex. 3 5 5 7', value: '”{a}” är inte ett tal', count: 'en frekvens måste vara ett heltal: {a}',
      mixed: 'skriv antingen tal eller rader med ”värde: frekvens”, inte båda', class: 'en klass går från lägre till högre: {a}', overlap: 'klasserna överlappar efter {a}', many: 'högst {a} värden' } },
};
const CHARTS = ['auto', 'box', 'hist', 'bar', 'dot', 'none'];
const CHART_LABELS = { en: { auto: 'Automatic', box: 'Box plot', hist: 'Histogram', bar: 'Bar chart', dot: 'Dot plot', none: 'None' },
  sv: { auto: 'Automatiskt', box: 'Lådagram', hist: 'Histogram', bar: 'Stapeldiagram', dot: 'Prickdiagram', none: 'Inget' } };
const statCache = new Map();
function statsOf(src, quart) {
  const key = quart + '|' + src;
  if (statCache.has(key)) return statCache.get(key);
  let r;
  try { const data = stats.parseData(src); r = { data, m: stats.describe(data, { method: quart }) }; } catch (e) { if (!(e instanceof stats.StatsError)) throw e; r = { error: e }; }
  if (statCache.size > 100) statCache.clear();
  statCache.set(key, r); return r;
}
// A value rounded for showing, "≈" in front when rounding changed it.
function statNum(v, dp, loc) {
  if (!fin(v)) return '–';
  const k = 10 ** dp, r = Math.round(v * k) / k, exact = Math.abs(r - v) <= 1e-9 * Math.max(1, Math.abs(v));
  let s = String(r); if (s === '-0') s = '0';
  if (/e/.test(s)) s = fmt(r, { locale: loc });
  if (loc === 'sv') s = s.replace('.', ',');
  return (exact ? '' : '≈ ') + s.replace(/^-/, '−');
}
// Which chart "automatic" means: classes as a histogram, a few different values as bars, many as a histogram.
function chartFor(data, chart) {
  if (chart !== 'auto') return data.kind === 'grouped' && chart !== 'none' ? 'hist' : chart;      // classes have no single values to plot
  if (data.kind === 'grouped') return 'hist';
  return new Set(data.values).size <= 15 ? 'bar' : 'hist';
}

const statsKind = {
  id: 'math.stats', pack: 'math', version: 1, label: L('Statistics', 'Statistik'),
  defaults: () => ({ w: 600, h: 360, data: { src: '4 7 7 8 9 10 12 12 12 15', title: '', chart: 'auto', sd: 'sample', quart: 'school', decimals: 2, bins: 0 } }),
  fields: [
    { row: 0, key: 'src', type: 'textarea', rows: 4, maxLength: stats.MAX_SRC, label: L('Numbers (3 5 5 7), a table (value: frequency) or classes (0–10: 4)', 'Tal (3 5 5 7), en tabell (värde: frekvens) eller klasser (0–10: 4)') },
    { row: 1, key: 'title', type: 'text', maxLength: 80, label: L('Title', 'Rubrik') },
    { row: 1, key: 'chart', type: 'select', options: CHARTS, labels: CHART_LABELS, label: L('Chart', 'Diagram') },
    { row: 1, key: 'bins', type: 'number', int: true, min: 0, max: 50, when: { chart: ['hist'] }, label: L('Classes (0 = automatic)', 'Klasser (0 = automatiskt)') },
    { row: 2, key: 'sd', type: 'select', options: ['sample', 'population'], labels: { en: { sample: 'Sample (n − 1)', population: 'Population (n)' }, sv: { sample: 'Stickprov (n − 1)', population: 'Population (n)' } }, label: L('Standard deviation', 'Standardavvikelse') },
    { row: 2, key: 'quart', type: 'select', options: ['school', 'inclusive'], labels: { en: { school: 'Halves without the median', inclusive: 'Halves with the median' }, sv: { school: 'Halvor utan medianen', inclusive: 'Halvor med medianen' } }, label: L('Quartiles', 'Kvartiler') },
    { row: 2, key: 'decimals', type: 'number', int: true, min: 0, max: 6, label: L('Decimals', 'Decimaler') },
  ],
  validate: d => (d.src == null || str(d.src, stats.MAX_SRC)) && (d.title == null || str(d.title, 80)) && (d.chart == null || CHARTS.includes(d.chart)) &&
    (d.sd == null || ['sample', 'population'].includes(d.sd)) && (d.quart == null || ['school', 'inclusive'].includes(d.quart)) &&
    (d.decimals == null || (Number.isInteger(d.decimals) && d.decimals >= 0 && d.decimals <= 6)) && (d.bins == null || (Number.isInteger(d.bins) && d.bins >= 0 && d.bins <= 50)),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, loc = ctx.locale === 'sv' ? 'sv' : 'en', T = ST[loc], dp = d.decimals ?? 2, ink = ctx.col('#1e1e1e'), mid = ctx.col('#868e96'), blue = ctx.col('#1971c2');
    const x0 = it.x + 16, y0 = it.y + 16;
    text(c, (d.title || '').trim() || T.title, x0, y0 + 14, 16, ink, ctx, 'left', 'alphabetic', '600');
    const r = statsOf(d.src || '', d.quart === 'inclusive' ? 'inclusive' : 'school');
    if (r.error) { text(c, (T.errors[r.error.code] || r.error.code).replace('{a}', r.error.arg ?? ''), x0, y0 + 42, 13, ctx.col('#e03131'), ctx); return; }
    const m = r.m, data = r.data, n = v => statNum(v, dp, loc), list = xs => xs.map(n).join('; ');
    const rows = [[T.n, String(m.n)], [m.grouped ? T.meanG : T.mean, n(m.mean)], [m.grouped ? T.medianG : T.median, n(m.median)]];
    if (m.grouped) rows.push([T.modeG, m.modalClasses.length ? m.modalClasses.slice(0, 3).map(k => `${n(k.lo)}–${n(k.hi)}`).join('; ') : T.none]);
    else rows.push([T.mode, m.modes.length ? list(m.modes.slice(0, 4)) + (m.modes.length > 4 ? ' …' : '') : T.none]);
    rows.push([T.min, n(m.min)], [T.max, n(m.max)], [T.range, n(m.range)]);
    if (!m.grouped) rows.push([T.q1, n(m.q1)], [T.q3, n(m.q3)], [T.iqr, n(m.iqr)]);
    rows.push([d.sd === 'population' ? T.sdP : T.sdS, n(d.sd === 'population' ? m.sdPop : m.sdSample)]);
    // the measures as a two-column table, the chart beside it (or below on a narrow card)
    const chart = chartFor(data, d.chart || 'auto'), side = chart !== 'none' && it.w >= 460;
    c.font = `13px ${ctx.font}`;
    const lw = Math.max(...rows.map(([a]) => c.measureText(a).width)), vw = Math.max(...rows.map(([, b]) => c.measureText(b).width));
    let y = y0 + 40;
    for (const [a, b] of rows) { text(c, a, x0, y, 13, mid, ctx); text(c, b, x0 + lw + 14, y, 13, ink, ctx, 'left', 'alphabetic', '600'); y += 20; }
    if (chart === 'none') return;
    const box = side ? { x: x0 + lw + vw + 40, y: y0 + 28, w: it.x + it.w - 16 - (x0 + lw + vw + 40), h: it.y + it.h - 16 - (y0 + 28) }
      : { x: x0, y: y + 6, w: it.w - 32, h: it.y + it.h - 16 - (y + 6) };
    if (box.w < 80 || box.h < 60) return;
    statsChart(c, box, chart, data, m, d, ctx, loc, T);
  },
};

function statsChart(c, box, chart, data, m, d, ctx, loc, T) {
  const ink = ctx.col('#1e1e1e'), mid = ctx.col('#868e96'), faint = ctx.col('#dee2e6'), blue = ctx.col('#1971c2'), lab = v => tickLabel(v, loc);
  const axisY = box.y + box.h - 18;
  const xAxis = (lo, hi, X, at) => {
    c.strokeStyle = ink; c.lineWidth = 1.2; c.beginPath(); c.moveTo(box.x, axisY); c.lineTo(box.x + box.w, axisY); c.stroke();
    for (const v of at || ticks(lo, hi, niceStep(hi - lo, box.w / 60))) { c.beginPath(); c.moveTo(X(v), axisY); c.lineTo(X(v), axisY + 4); c.stroke(); text(c, lab(v), X(v), axisY + 15, 11, mid, ctx, 'center'); }
  };
  const yAxis = (top, Y) => {
    const st = Math.max(1, niceStep(top, Math.max(2, (axisY - box.y) / 30)));
    for (const v of ticks(0, top, st)) { if (!Number.isInteger(v)) continue; c.strokeStyle = faint; c.lineWidth = 1; c.beginPath(); c.moveTo(box.x + 26, Y(v)); c.lineTo(box.x + box.w, Y(v)); c.stroke(); text(c, String(v), box.x + 20, Y(v), 11, mid, ctx, 'right', 'middle'); }
  };
  if (chart === 'box') {
    const pad = (m.max - m.min) * 0.06 || 1, lo = m.min - pad, hi = m.max + pad, X = v => box.x + (v - lo) / (hi - lo) * box.w;
    xAxis(lo, hi, X);
    const cy = box.y + (axisY - box.y) / 2, bh = Math.min(46, (axisY - box.y) * 0.5);
    c.strokeStyle = blue; c.lineWidth = 2;
    c.beginPath(); c.moveTo(X(m.min), cy); c.lineTo(X(m.q1), cy); c.moveTo(X(m.q3), cy); c.lineTo(X(m.max), cy);
    c.moveTo(X(m.min), cy - bh / 4); c.lineTo(X(m.min), cy + bh / 4); c.moveTo(X(m.max), cy - bh / 4); c.lineTo(X(m.max), cy + bh / 4); c.stroke();
    c.fillStyle = blue; c.globalAlpha = 0.12; c.fillRect(X(m.q1), cy - bh / 2, X(m.q3) - X(m.q1), bh); c.globalAlpha = 1;
    c.strokeRect(X(m.q1), cy - bh / 2, X(m.q3) - X(m.q1), bh);
    c.lineWidth = 3; c.beginPath(); c.moveTo(X(m.median), cy - bh / 2); c.lineTo(X(m.median), cy + bh / 2); c.stroke();
    c.fillStyle = ctx.col('#e8590c'); c.beginPath(); c.moveTo(X(m.mean), cy - 5); c.lineTo(X(m.mean) + 5, cy); c.lineTo(X(m.mean), cy + 5); c.lineTo(X(m.mean) - 5, cy); c.closePath(); c.fill();
    return;
  }
  if (chart === 'hist') {
    const cls = data.kind === 'grouped' ? data.classes : stats.histogram(data.values, d.bins || 0);
    const lo = cls[0].lo, hi = cls.at(-1).hi, X = v => box.x + 26 + (v - lo) / (hi - lo) * (box.w - 26);
    const top = Math.max(...cls.map(k => k.n)), Y = v => axisY - v / top * (axisY - box.y - 6);
    yAxis(top, Y);
    for (const k of cls) { c.fillStyle = blue; c.globalAlpha = 0.25; c.fillRect(X(k.lo), Y(k.n), X(k.hi) - X(k.lo), axisY - Y(k.n)); c.globalAlpha = 1; c.strokeStyle = blue; c.lineWidth = 1.5; c.strokeRect(X(k.lo), Y(k.n), X(k.hi) - X(k.lo), axisY - Y(k.n)); }
    const bounds = [lo, ...cls.map(k => k.hi)];
    xAxis(lo, hi, X, bounds.length <= 13 ? bounds : null);
    return;
  }
  // bars or dots: one per different value
  const counts = []; for (const v of data.values) { const last = counts.at(-1); if (last && last.v === v) last.n++; else counts.push({ v, n: 1 }); }
  const top = Math.max(...counts.map(k => k.n));
  if (chart === 'dot' && top <= 40 && counts.length <= 40) {
    const lo = counts[0].v, hi = counts.at(-1).v, pad = (hi - lo) * 0.06 || 1, X = v => box.x + (v - lo + pad) / (hi - lo + 2 * pad) * box.w;
    xAxis(lo - pad, hi + pad, X, counts.length <= 15 ? counts.map(k => k.v) : null);
    const rr = Math.max(2, Math.min(7, (axisY - box.y - 8) / top / 2.2));
    c.fillStyle = blue; for (const k of counts) for (let i = 0; i < k.n; i++) { c.beginPath(); c.arc(X(k.v), axisY - 4 - rr - i * rr * 2.2, rr, 0, Math.PI * 2); c.fill(); }
    return;
  }
  const shown = counts.slice(0, 40), slot = (box.w - 26) / shown.length, Y = v => axisY - v / top * (axisY - box.y - 16);
  yAxis(top, Y);
  c.strokeStyle = ink; c.lineWidth = 1.2; c.beginPath(); c.moveTo(box.x + 26, axisY); c.lineTo(box.x + box.w, axisY); c.stroke();
  shown.forEach((k, i) => {
    const x = box.x + 26 + i * slot + slot * 0.15, w = slot * 0.7;
    c.fillStyle = blue; c.fillRect(x, Y(k.n), w, axisY - Y(k.n));
    if (shown.length <= 20) text(c, lab(k.v), x + w / 2, axisY + 15, 11, mid, ctx, 'center');
  });
}
// ---------------------------------------------------------------- probability tree (exact fractions, marked outcomes)
const TR = {
  en: { title: 'Probability tree', marked: 'marked outcomes', total: 'All outcomes together: ', line: 'Line',
    errors: { syntax: 'write a branch as “name: probability”', prob: '“{a}” is not a probability (write 3/5, 0.6 or 60 %)', range: 'a probability is at most 1: {a}',
      deep: 'at most {a} levels', many: 'at most {a} branches', empty: 'Write branches, e.g. Red: 3/5 (indent the next step)', rests: 'only one “?” from each point',
      over: 'the other branches already add up to {a}' },
    sum: 'the branches from one point add up to {a}, not 1' },
  sv: { title: 'Träddiagram', marked: 'markerade utfall', total: 'Alla utfall tillsammans: ', line: 'Rad',
    errors: { syntax: 'skriv en gren som ”namn: sannolikhet”', prob: '”{a}” är ingen sannolikhet (skriv 3/5, 0,6 eller 60 %)', range: 'en sannolikhet är högst 1: {a}',
      deep: 'högst {a} nivåer', many: 'högst {a} grenar', empty: 'Skriv grenar, t.ex. Röd: 3/5 (dra in nästa steg)', rests: 'bara ett ”?” från varje punkt',
      over: 'de andra grenarna blir redan {a}' },
    sum: 'grenarna från en punkt blir {a}, inte 1' },
};
const TREE_ROW = 30, TREE_HEAD = 46;
const treeCache = new Map();
function treeOf(src) {
  if (treeCache.has(src)) return treeCache.get(src);
  let r; try { r = { t: tree.parseTree(src) }; } catch (e) { if (!(e instanceof tree.TreeError)) throw e; r = { error: e }; }
  if (treeCache.size > 100) treeCache.clear();
  treeCache.set(src, r); return r;
}
// A probability shown as a fraction, a decimal or a percentage ("≈" when the decimal is rounded).
function probText(q, show, loc) {
  if (show === 'fraction') return q.text();
  const dp = show === 'percent' ? 100 : 10000, v = q.num() * (show === 'percent' ? 100 : 1), r = Math.round(v * dp) / dp, exact = Math.abs(r - v) <= 1e-12 * Math.max(1, v);
  let s = String(r); if (loc === 'sv') s = s.replace('.', ',');
  return (exact ? '' : '≈ ') + s + (show === 'percent' ? ' %' : '');
}
function treeFooter(r, d) {
  const n = (r.t ? r.t.warnings.length : 0) + (String(d.mark || '').trim() ? 1 : 0) + 1;
  return 14 + n * 22;
}

const treeKind = {
  id: 'math.tree', pack: 'math', version: 1, label: L('Probability tree', 'Träddiagram'),
  defaults: () => ({ w: 640, h: 260, data: { src: 'Red: 3/5\n  Red: 2/4\n  Blue: 2/4\nBlue: 2/5\n  Red: 3/4\n  Blue: ?', title: '', mark: 'Red Red; Blue Blue', name: '', show: 'fraction' } }),
  fields: [
    { row: 0, key: 'src', type: 'textarea', code: true, rows: 6, maxLength: tree.MAX_SRC, label: L('Branches, one a line: name: probability (indent the next step; ? = the rest)', 'Grenar, en per rad: namn: sannolikhet (dra in nästa steg; ? = resten)') },
    { row: 1, key: 'mark', type: 'text', maxLength: 300, label: L('Mark outcomes, e.g. Red Red; Blue * (* = any)', 'Markera utfall, t.ex. Röd Röd; Blå * (* = vilken som helst)') },
    { row: 1, key: 'name', type: 'text', maxLength: 60, label: L('Event name', 'Händelsens namn') },
    { row: 2, key: 'title', type: 'text', maxLength: 80, label: L('Title', 'Rubrik') },
    { row: 2, key: 'show', type: 'select', options: ['fraction', 'decimal', 'percent'], labels: { en: { fraction: 'Fractions', decimal: 'Decimals', percent: 'Percent' }, sv: { fraction: 'Bråk', decimal: 'Decimaltal', percent: 'Procent' } }, label: L('Results as', 'Resultat som') },
  ],
  validate: d => (d.src == null || str(d.src, tree.MAX_SRC)) && (d.mark == null || str(d.mark, 300)) && (d.name == null || str(d.name, 60)) && (d.title == null || str(d.title, 80)) &&
    (d.show == null || ['fraction', 'decimal', 'percent'].includes(d.show)),
  fitKeys: ['src', 'mark', 'name', 'show', 'title'], fitAnchor: 'topleft',
  fit(it) {
    const r = treeOf(it.data.src || '');
    const rows = r.t ? r.t.leaves.length : 1;
    return { w: Math.max(it.w, 520), h: Math.max(140, TREE_HEAD + rows * TREE_ROW + treeFooter(r, it.data)) };
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, loc = ctx.locale === 'sv' ? 'sv' : 'en', T = TR[loc], show = d.show || 'fraction';
    const ink = ctx.col('#1e1e1e'), mid = ctx.col('#868e96'), blue = ctx.col('#1971c2'), hot = ctx.col('#e8590c'), red = ctx.col('#e03131'), green = ctx.col('#2f9e44');
    const x0 = it.x + 16;
    text(c, (d.title || '').trim() || T.title, x0, it.y + 28, 16, ink, ctx, 'left', 'alphabetic', '600');
    const r = treeOf(d.src || '');
    if (r.error) {
      const e = r.error, msg = (T.errors[e.code] || e.code).replace('{a}', e.arg ?? '');
      text(c, e.line ? `${T.line} ${e.line}: ${msg}` : msg, x0, it.y + 56, 13, red, ctx); return;
    }
    const t = r.t, mk = tree.marked(t, d.mark || ''), depth = Math.max(...t.leaves.map(l => l.path.length));
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    // where things go: the tree on the left, one row per outcome on the right
    c.font = `14px ${ctx.font}`;
    const labelW = Array.from({ length: depth }, () => 0);
    (function widths(n) { for (const ch of n.children) { labelW[ch.depth] = Math.max(labelW[ch.depth], c.measureText(ch.label).width); widths(ch); } })(t.root);
    const eqText = q => { const v = probText(q, show, loc); return v.startsWith('≈') ? ' ' + v : ' = ' + v; };     // "≈ 8,33 %", not "= ≈ 8,33 %"
    const rowText = l => l.raws.join(' · ') + eqText(l.p);
    c.font = `13px ${ctx.font}`;
    const rightW = Math.max(...t.leaves.map(l => c.measureText(rowText(l)).width + c.measureText(l.path.join(', ')).width + 24));
    const treeW = Math.max(160, it.w - 32 - rightW - 20), gap = Math.max(40, (treeW - labelW.reduce((a, b) => a + b, 0) - depth * 10) / depth);
    const colX = []; let x = x0; for (let k = 0; k < depth; k++) { x += gap; colX.push(x); x += labelW[k] + 10; }
    const leafY = new Map(); t.leaves.forEach((l, i) => leafY.set(l.node, it.y + TREE_HEAD + i * TREE_ROW + TREE_ROW / 2));
    const yOf = n => { if (leafY.has(n)) return leafY.get(n); const ys = n.children.map(yOf); const y = (Math.min(...ys) + Math.max(...ys)) / 2; leafY.set(n, y); return y; };
    const hotNodes = new Set(); t.leaves.forEach((l, i) => { if (mk.hit[i]) { let path = [t.root]; (function find(n, acc) { if (n === l.node) { path = acc; return true; } return n.children.some(ch => find(ch, acc.concat(ch))); })(t.root, [t.root]); path.forEach(n => hotNodes.add(n)); } });
    (function drawNode(n, px, py) {
      for (const ch of n.children) {
        const cx = colX[ch.depth], cy = yOf(ch), on = hotNodes.has(ch);
        c.strokeStyle = on ? hot : mid; c.lineWidth = on ? 2.5 : 1.5; c.beginPath(); c.moveTo(px, py); c.lineTo(cx - 4, cy); c.stroke();
        // the probability beside its branch: above a branch going up, below one going down, so siblings never collide
        const mx = px + (cx - px) * 0.5, my = py + (cy - py) * 0.5, below = cy > py + 0.5, ly = below ? my + 9 : my - 9;
        c.font = `12px ${ctx.font}`; const w = c.measureText(ch.raw).width;
        c.fillStyle = ctx.bg; c.fillRect(mx - w / 2 - 2, ly - 7, w + 4, 14);
        text(c, ch.raw, mx, ly, 12, ch.rest ? blue : ink, ctx, 'center', 'middle');
        text(c, ch.label, cx, cy, 14, on ? hot : ink, ctx, 'left', 'middle', on ? '600' : '');
        drawNode(ch, cx + labelW[ch.depth] + 6, cy);
      }
    })(t.root, x0, yOf(t.root));
    // the outcomes: path and product
    const rx = it.x + it.w - 16;
    t.leaves.forEach((l, i) => {
      const y = leafY.get(l.node), on = mk.hit[i];
      if (on) { c.fillStyle = hot; c.globalAlpha = 0.1; c.fillRect(rx - rightW, y - TREE_ROW / 2 + 3, rightW + 6, TREE_ROW - 6); c.globalAlpha = 1; }
      text(c, rowText(l), rx, y, 13, on ? hot : ink, ctx, 'right', 'middle', on ? '600' : '');
      c.font = `13px ${ctx.font}`;
      text(c, l.path.join(', '), rx - c.measureText(rowText(l)).width - 14, y, 13, mid, ctx, 'right', 'middle');
    });
    c.restore();
    // what it adds up to, the marked event, and branches that don't make 1
    let y = it.y + TREE_HEAD + t.leaves.length * TREE_ROW + 20;
    const ok = t.total.eq(1);
    text(c, T.total + probText(t.total, show, loc) + (ok ? ' ✓' : ''), x0, y, 13, ok ? green : red, ctx); y += 22;
    if (mk.any) { text(c, `P(${(d.name || '').trim() || T.marked})` + eqText(mk.p), x0, y, 14, hot, ctx, 'left', 'alphabetic', '600'); y += 22; }
    for (const w of t.warnings.slice(0, 4)) { text(c, `${T.line} ${w.line}: ${T.sum.replace('{a}', w.arg)}`, x0, y, 13, red, ctx); y += 22; }
  },
};

export const KINDS = [formula, graph, numberline, fraction, calc, shape, ruler, protractor, solveKind, systemKind, construct, statsKind, treeKind];
export function register(reg) {
  for (const k of KINDS) reg.registerKind(k);
  reg.setHelper('math.symbols', { CATEGORIES: symbols.CATEGORIES, search: symbols.search, insert: symbols.insert, KEYPAD: symbols.KEYPAD, keypress: symbols.keypress });
  return reg;
}
