// The Science & Engineering pack: chemistry (formulas, molar mass, balanced reactions), unit conversion, and data plots with a fitted line.
import * as chem from '../../sci/chem.mjs';
import * as units from '../../sci/units.mjs';
import * as stats from '../../sci/stats.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const hex = v => v == null || /^#[0-9a-f]{6}$/i.test(v);
const intIn = (v, a, b) => v == null || (Number.isInteger(v) && v >= a && v <= b);
const bool = v => v == null || typeof v === 'boolean';
const lang = ctx => (ctx.locale === 'sv' ? 'sv' : 'en');
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function font(c, px, ctx, style = '') { c.font = `${style ? style + ' ' : ''}${px}px ${ctx.font}`; }
function say(c, s, x, y, color, align = 'left', base = 'middle') { c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); }
const card = (c, it, ctx) => { c.fillStyle = ctx.bg; c.strokeStyle = ctx.col('#ced4da'); c.lineWidth = 1.2; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke(); };
// numbers the way the user's language writes them (decimal comma in Swedish), with `sig` significant digits
export function num(v, locale, sig = 6) {
  if (!Number.isFinite(v)) return '—';
  let s = Math.abs(v) >= 1e9 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(Math.max(0, sig - 1)).replace(/\.?0+e/, 'e').replace(/e\+?(-?)(\d+)/, (_, a, b) => `·10^${a}${b}`) : String(Number(v.toPrecision(sig)));
  if (locale === 'sv') s = s.replace('.', ',');
  return s.replace(/^-/, '−');
}

// ---------------------------------------------------------------- chemistry
const CHEM_ERR = { sv: { empty: 'tomt', 'too long': 'för långt', 'no arrow': 'ingen pil (->)', 'one side is empty': 'en sida är tom', 'too many substances': 'för många ämnen',
  impossible: 'går inte att balansera', ambiguous: 'kan balanseras på flera sätt', 'unbalanced brackets': 'parenteserna går inte ihop', 'bad number': 'konstigt tal', 'empty part': 'tom del' } };
const chemErr = (e, ctx) => { const m = String(e.message), l = lang(ctx); if (l !== 'sv') return m; const [k, ...r] = m.split(': '); return ({ 'unknown element': 'okänt grundämne', 'not understood': 'förstås inte' }[k] ? ({ 'unknown element': 'okänt grundämne', 'not understood': 'förstås inte' }[k] + ': ' + r.join(': ')) : CHEM_ERR.sv[m] || m); };
// one species drawn as text pieces with sub- and superscripts; returns the width (draws only when `draw`)
function species(c, ctx, parts, x, y, size, color, draw) {
  let w = 0;
  for (const p of parts) {
    const small = p.t !== 'n', px = small ? Math.round(size * 0.62) : size;
    font(c, px, ctx); const pw = c.measureText(p.s).width;
    if (draw) say(c, p.s, x + w, y + (p.t === 'sub' ? size * 0.28 : p.t === 'sup' ? -size * 0.38 : 0), color);
    w += pw;
  }
  return w;
}
function chemLayout(d) {
  try {
    if (d.mode === 'reaction') {
      const rx = chem.parseReaction(d.text), given = [...rx.left, ...rx.right].map(s => s.given || 1);
      const coef = chem.isBalanced(rx, given) ? given : chem.balance(rx);
      return { rx, coef, given: chem.isBalanced(rx, given) };
    }
    const sp = chem.parseFormula(d.text);
    return { sp, M: chem.molarMass(sp), comp: chem.composition(sp) };
  } catch (e) { return { error: e }; }
}
const chemKind = {
  id: 'sci.chem', pack: 'sci', version: 1, label: L('Chemistry', 'Kemi'),
  defaults: () => ({ w: 420, h: 200, data: { mode: 'reaction', text: 'C3H8 + O2 -> CO2 + H2O', size: 28, color: '#1e1e1e' } }),
  fields: [
    { row: 0, key: 'mode', type: 'select', options: ['formula', 'reaction'], labels: { en: { formula: 'Formula and molar mass', reaction: 'Balance a reaction' }, sv: { formula: 'Formel och molmassa', reaction: 'Balansera en reaktion' } }, label: L('Show', 'Visa') },
    { row: 0, key: 'text', type: 'text', maxLength: 300, when: { mode: ['formula'] }, label: L('Formula, e.g. CuSO4·5H2O or SO4^2-', 'Formel, t.ex. CuSO4·5H2O eller SO4^2-') },
    { row: 0, key: 'text', type: 'text', maxLength: 300, when: { mode: ['reaction'] }, label: L('Reaction, e.g. Fe + O2 -> Fe2O3', 'Reaktion, t.ex. Fe + O2 -> Fe2O3') },
    { row: 1, key: 'size', type: 'number', min: 12, max: 72, int: true, slider: true, label: L('Size', 'Storlek') },
    { row: 1, key: 'color', type: 'color', label: L('Colour', 'Färg') },
  ],
  validate: d => (d.mode == null || d.mode === 'formula' || d.mode === 'reaction') && (d.text == null || str(d.text, 300)) && intIn(d.size, 12, 72) && hex(d.color),
  change(it, key) {
    if (key !== 'mode') return;
    if (it.data.mode === 'formula' && it.data.text === 'C3H8 + O2 -> CO2 + H2O') it.data.text = 'CuSO4·5H2O';
    else if (it.data.mode === 'reaction' && it.data.text === 'CuSO4·5H2O') it.data.text = 'C3H8 + O2 -> CO2 + H2O';
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, size = d.size || 28, ink = ctx.col(d.color || '#1e1e1e'), mid = ctx.col('#868e96'), l = lang(ctx), r = chemLayout(d);
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const y = it.y + size * 1.25 + 8;
    if (r.error) { font(c, 14, ctx); say(c, chemErr(r.error, ctx), it.x + 14, it.y + 24, ctx.col('#e03131')); font(c, 13, ctx); say(c, String(d.text || ''), it.x + 14, it.y + 46, mid); c.restore(); return; }
    if (r.rx) {
      // "4 Fe + 3 O₂ → 2 Fe₂O₃", shrunk to the width
      const all = [...r.rx.left, ...r.rx.right], pieces = [];
      all.forEach((s, i) => {
        if (i === r.rx.left.length) pieces.push({ op: ' ' + r.rx.arrow + ' ' }); else if (i) pieces.push({ op: ' + ' });
        pieces.push({ coef: r.coef[i] > 1 ? String(r.coef[i]) : '', sp: s });
      });
      const measure = k => { let w = 0; for (const p of pieces) { if (p.op) { font(c, k, ctx); w += c.measureText(p.op).width; } else { font(c, k, ctx, '700'); w += c.measureText(p.coef).width + (p.coef ? k * 0.15 : 0); w += species(c, ctx, p.sp.parts, 0, 0, k, ink, false); } } return w; };
      let k = size; while (k > 10 && measure(k) > it.w - 28) k -= 1;
      let x = it.x + 14;
      for (const p of pieces) {
        if (p.op) { font(c, k, ctx); say(c, p.op, x, y, ink); x += c.measureText(p.op).width; continue; }
        if (p.coef) { font(c, k, ctx, '700'); say(c, p.coef, x, y, ctx.col('#1971c2')); x += c.measureText(p.coef).width + k * 0.15; }
        x += species(c, ctx, p.sp.parts, x, y, k, ink, true);
      }
      font(c, 13, ctx, '600');
      say(c, r.given ? (l === 'sv' ? '✓ Balanserad' : '✓ Balanced') : (l === 'sv' ? '✓ Balanserad (koefficienterna i blått)' : '✓ Balanced (coefficients in blue)'), it.x + 14, y + k * 0.9 + 14, ctx.col('#2f9e44'));
    } else {
      species(c, ctx, r.sp.parts, it.x + 14, y, size, ink, true);
      font(c, 15, ctx, '600'); say(c, `M = ${num(r.M, l, 6)} g/mol`, it.x + 14, y + size * 0.9 + 14, ink);
      // composition as a bar of element shares
      const bx = it.x + 14, bw = it.w - 28, by = y + size * 0.9 + 34, cols = ['#4dabf7', '#ff8787', '#69db7c', '#ffd43b', '#da77f2', '#ffa94d', '#38d9a9', '#a9e34b'];
      let x = bx;
      r.comp.forEach((e, i) => { const w = bw * e.pct / 100; c.fillStyle = ctx.col(cols[i % cols.length]); c.fillRect(x, by, w, 12); x += w; });
      font(c, 12, ctx);
      let ly = by + 28, lx = bx;
      for (const [i, e] of r.comp.entries()) {
        const s = `${e.el}: ${num(e.pct, l, 4)} %`; const w = c.measureText(s).width + 22;
        if (lx + w > it.x + it.w - 10) { lx = bx; ly += 18; }
        c.fillStyle = ctx.col(cols[i % cols.length]); c.fillRect(lx, ly - 5, 10, 10); say(c, s, lx + 14, ly, mid); lx += w;
      }
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- unit converter
const CAT = { en: { length: 'length', mass: 'mass', time: 'time', speed: 'speed', area: 'area', volume: 'volume', temp: 'temperature', pressure: 'pressure', energy: 'energy', power: 'power', data: 'data', angle: 'angle', freq: 'frequency' },
  sv: { length: 'längd', mass: 'massa', time: 'tid', speed: 'hastighet', area: 'area', volume: 'volym', temp: 'temperatur', pressure: 'tryck', energy: 'energi', power: 'effekt', data: 'data', angle: 'vinkel', freq: 'frekvens' } };
const convertKind = {
  id: 'sci.convert', pack: 'sci', version: 1, label: L('Unit converter', 'Enhetsomvandlare'),
  defaults: () => ({ w: 340, h: 200, data: { q: '100 km/h i m/s' } }),
  fields: [{ key: 'q', type: 'text', maxLength: 80, label: L('e.g. "5 km in mi", "100 °F to °C", "2 dl"', 't.ex. "5 km i mi", "100 °F till °C", "2 dl"') }],
  validate: d => d.q == null || str(d.q, 80),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), ink = ctx.col('#212529'), mid = ctx.col('#868e96');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    let a; try { a = units.answer(d.q); } catch (e) {
      const m = String(e.message), [k, ...r] = m.split(': ');
      font(c, 14, ctx); say(c, l === 'sv' ? ({ 'unknown unit': 'okänd enhet: ' + r.join(': '), 'not a number': 'inte ett tal' }[k] || 'Skriv t.ex. "5 km i mi"') : m, it.x + 14, it.y + 26, ctx.col('#e03131'));
      c.restore(); return;
    }
    font(c, 13, ctx); say(c, `${num(a.value, l)} ${a.from}  ·  ${CAT[l][a.cat]}`, it.x + 14, it.y + 22, mid);
    let y = it.y + 56;
    for (const row of a.rows.slice(0, 6)) {
      const big = a.rows.length === 1;
      font(c, big ? 30 : 18, ctx, '700'); say(c, `${num(row.value, l)} ${row.unit}`, it.x + 14, y, ink);
      y += big ? 44 : 28;
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- data plot
const plotKind = {
  id: 'sci.plot', pack: 'sci', version: 1, label: L('Data plot', 'Mätdata'),
  defaults: () => ({ w: 460, h: 340, data: { text: 'Tid (s); Sträcka (m)\n0; 0,1\n1; 2,1\n2; 3,9\n3; 6,2\n4; 7,8\n5; 10,1', line: true, join: false, color: '#1971c2' } }),
  fields: [
    { row: 0, key: 'text', type: 'textarea', maxLength: 20000, code: true, rows: 7, label: L('Data: "x; y" one pair a line (first line may name the axes)', 'Data: "x; y" ett par per rad (första raden får namnge axlarna)') },
    { row: 1, key: 'line', type: 'bool', label: L('Fitted line', 'Anpassad linje') },
    { row: 1, key: 'join', type: 'bool', label: L('Join the points', 'Förbind punkterna') },
    { row: 1, key: 'color', type: 'color', label: L('Colour', 'Färg') },
  ],
  validate: d => (d.text == null || str(d.text, 20000)) && bool(d.line) && bool(d.join) && hex(d.color),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), p = stats.parse(d.text), ink = ctx.col('#212529'), mid = ctx.col('#868e96'), col = ctx.col(d.color || '#1971c2');
    const pl = 52, pr = 16, pt = 16, pb = 46 + (p.errors.length ? 16 : 0), x0 = it.x + pl, y0 = it.y + pt, w = it.w - pl - pr, h = it.h - pt - pb;
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    if (!p.points.length || w < 30 || h < 30) {
      font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv mätvärden, t.ex. "1; 2,5"' : 'Write measurements, e.g. "1; 2.5"', it.x + 14, it.y + 24, mid); c.restore(); return;
    }
    const xs = p.points.map(q => q[0]), ys = p.points.map(q => q[1]);
    const nice = (lo, hi) => { if (lo === hi) { lo -= 1; hi += 1; } const pad = (hi - lo) * 0.06; return [lo - pad, hi + pad]; };
    let [xa, xb] = nice(Math.min(...xs), Math.max(...xs)), [ya, yb] = nice(Math.min(...ys), Math.max(...ys));
    if (Math.min(...xs) >= 0 && xa < 0) xa = 0; if (Math.min(...ys) >= 0 && ya < 0) ya = 0;
    const X = v => x0 + (v - xa) / (xb - xa) * w, Y = v => y0 + h - (v - ya) / (yb - ya) * h;
    const step = span => { const raw = span / 5, p10 = 10 ** Math.floor(Math.log10(raw)), m = raw / p10; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p10; };
    c.strokeStyle = ctx.col('#e9ecef'); c.lineWidth = 1; font(c, 11, ctx);
    const sx = step(xb - xa), sy = step(yb - ya);
    for (let v = Math.ceil(xa / sx) * sx; v <= xb + 1e-9; v += sx) { c.beginPath(); c.moveTo(X(v), y0); c.lineTo(X(v), y0 + h); c.stroke(); say(c, num(v, l, 4), X(v), y0 + h + 10, mid, 'center'); }
    for (let v = Math.ceil(ya / sy) * sy; v <= yb + 1e-9; v += sy) { c.beginPath(); c.moveTo(x0, Y(v)); c.lineTo(x0 + w, Y(v)); c.stroke(); say(c, num(v, l, 4), x0 - 6, Y(v), mid, 'right'); }
    c.strokeStyle = ctx.col('#adb5bd'); c.strokeRect(x0, y0, w, h);
    font(c, 12, ctx, '600'); if (p.xName) say(c, p.xName, x0 + w / 2, y0 + h + 28, ink, 'center');
    if (p.yName) { c.save(); c.translate(it.x + 12, y0 + h / 2); c.rotate(-Math.PI / 2); say(c, p.yName, 0, 0, ink, 'center'); c.restore(); }
    if (d.join) { const s = [...p.points].sort((a, b) => a[0] - b[0]); c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath(); s.forEach(([a, b], i) => i ? c.lineTo(X(a), Y(b)) : c.moveTo(X(a), Y(b))); c.stroke(); }
    c.fillStyle = col; for (const [a, b] of p.points) { c.beginPath(); c.arc(X(a), Y(b), 3.5, 0, Math.PI * 2); c.fill(); }
    const r = d.line !== false ? stats.regression(p.points) : null;
    if (r) {
      c.strokeStyle = ctx.col('#e8590c'); c.lineWidth = 1.8; c.setLineDash([6, 4]);
      c.beginPath(); c.moveTo(X(xa), Y(r.k * xa + r.m)); c.lineTo(X(xb), Y(r.k * xb + r.m)); c.stroke(); c.setLineDash([]);
      // Swedish schools write y = kx + m; elsewhere y = mx + b is common, so the English label says it in words
      const k = num(r.k, l, 4), m = num(Math.abs(r.m), l, 4), sign = r.m < 0 ? '−' : '+';
      const eq = `y = ${k}x ${sign} ${m}   R² = ${num(r.r2, l, 4)}`;
      font(c, 12, ctx, '600'); const tw = c.measureText(eq).width;
      c.save(); c.globalAlpha = 0.85; c.fillStyle = ctx.bg; c.fillRect(x0 + 4, y0 + 4, tw + 10, 20); c.restore();
      say(c, eq, x0 + 9, y0 + 14, ctx.col('#e8590c'));
    }
    if (p.errors.length) { font(c, 11, ctx); say(c, (l === 'sv' ? 'Förstås inte, rad ' : 'Not understood, line ') + p.errors.slice(0, 6).map(e => e.line).join(', '), it.x + 10, it.y + it.h - 10, ctx.col('#e03131')); }
    c.restore();
  },
};

export const KINDS = [chemKind, convertKind, plotKind];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
