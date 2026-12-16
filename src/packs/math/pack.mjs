// The Math & Teaching pack, phase 1: function graph, number line, fraction visual, calculator.
// Every kind keeps its state as plain data (so it saves, syncs, undoes and exports like any board object) and draws
// itself from that data with the canvas context the page gives it. ctx = { col(c), ink, bg, font, locale }.
import { compile, evaluate, fmt, toFraction, MathError } from '../../math/eval.mjs';
import { niceStep, ticks, tickLabel, sample, roots, viewport, cleanWindow } from './graph.mjs';
import { parseTex, layout, drawOps, TexError } from '../../math/tex.mjs';
import * as symbols from '../../math/symbols.mjs';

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

export const KINDS = [formula, graph, numberline, fraction, calc];
export function register(reg) {
  for (const k of KINDS) reg.registerKind(k);
  reg.setHelper('math.symbols', { CATEGORIES: symbols.CATEGORIES, search: symbols.search, insert: symbols.insert, KEYPAD: symbols.KEYPAD, keypress: symbols.keypress });
  return reg;
}
