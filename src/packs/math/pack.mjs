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

export const KINDS = [formula, graph, numberline, fraction, calc, shape, ruler, protractor, solveKind, systemKind];
export function register(reg) {
  for (const k of KINDS) reg.registerKind(k);
  reg.setHelper('math.symbols', { CATEGORIES: symbols.CATEGORIES, search: symbols.search, insert: symbols.insert, KEYPAD: symbols.KEYPAD, keypress: symbols.keypress });
  return reg;
}
