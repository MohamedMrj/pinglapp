// The Business Strategy & Data pack: charts written as text, KPI cards, and strategy canvases (SWOT, PESTLE, Business Model, Lean).
import * as data from '../../biz/data.mjs';
import * as cv from '../../biz/canvas.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const bool = v => v == null || typeof v === 'boolean';
const MAX_TEXT = 8000;
const lang = ctx => (ctx.locale === 'sv' ? 'sv' : 'en');
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function font(c, px, ctx, style = '') { c.font = `${style ? style + ' ' : ''}${px}px ${ctx.font}`; }
function say(c, s, x, y, color, align = 'left', base = 'middle') { c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); }
const card = (c, it, ctx) => { c.fillStyle = ctx.bg; c.strokeStyle = ctx.col('#ced4da'); c.lineWidth = 1.2; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke(); };
function fitText(c, s, w) {
  s = String(s); if (w <= 0) return ''; if (c.measureText(s).width <= w) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (c.measureText(s.slice(0, mid) + '…').width <= w) lo = mid; else hi = mid - 1; }
  return lo ? s.slice(0, lo) + '…' : '';
}
// words broken into lines that fit a width; a word longer than the line is cut
export function wrap(c, s, w, maxLines = 99) {
  const out = []; let cur = '';
  for (const word of String(s).split(/\s+/).filter(Boolean)) {
    const next = cur ? cur + ' ' + word : word;
    if (c.measureText(next).width <= w || !cur) cur = c.measureText(next).width <= w ? next : fitText(c, word, w);
    else { out.push(cur); cur = c.measureText(word).width <= w ? word : fitText(c, word, w); }
    if (out.length >= maxLines) break;
  }
  if (cur && out.length < maxLines) out.push(cur);
  if (out.length === maxLines && maxLines < 99) out[maxLines - 1] = fitText(c, out[maxLines - 1] + ' …', w);
  return out;
}
// numbers as the user's language writes them: "1 234,5" in Swedish, "1,234.5" in English, with a real minus sign
export function fmt(v, l, digits = 2) {
  if (!Number.isFinite(v)) return '—';
  // written out by hand (not toLocaleString) so every browser shows the same thing
  const [int, dec] = Math.abs(v).toFixed(digits).split('.'), d = (dec || '').replace(/0+$/, '');
  const grouped = int.length > 4 || (l !== 'sv' && int.length > 3) ? int.replace(/\B(?=(\d{3})+$)/g, l === 'sv' ? ' ' : ',') : int;
  const s = grouped + (d ? (l === 'sv' ? ',' : '.') + d : '');
  return (v < 0 && /[1-9]/.test(s) ? '−' : '') + s;
}
// short numbers for axes: 1 200 000 → "1,2 mn" / "1.2M"
export function short(v, l) {
  const a = Math.abs(v), sv = l === 'sv';
  if (a >= 1e9) return fmt(v / 1e9, l, 1) + (sv ? ' md' : 'B');
  if (a >= 1e6) return fmt(v / 1e6, l, 1) + (sv ? ' mn' : 'M');
  if (a >= 1e4) return fmt(v / 1e3, l, 1) + (sv ? ' tn' : 'k');
  return fmt(v, l, 2);
}
const PALETTE = ['#1971c2', '#f08c00', '#2f9e44', '#e03131', '#7048e8', '#0c8599'];

// ---------------------------------------------------------------- chart
const CHART_DEFAULT = 'title: Sales per quarter\nseries: 2025; 2026\nQ1: 120; 135\nQ2: 150; 162\nQ3: 110; 140\nQ4: 180; 205';
const chartKind = {
  id: 'biz.chart', pack: 'biz', version: 1, label: L('Chart', 'Diagram'),
  defaults: () => ({ w: 460, h: 300, data: { type: 'bar', text: CHART_DEFAULT, values: true } }),
  fields: [
    { row: 0, key: 'type', type: 'select', options: ['bar', 'hbar', 'stacked', 'line', 'pie'], labels: { en: { bar: 'Bars', hbar: 'Bars sideways', stacked: 'Stacked bars', line: 'Line', pie: 'Pie' }, sv: { bar: 'Staplar', hbar: 'Liggande staplar', stacked: 'Staplade', line: 'Linje', pie: 'Cirkel' } }, label: L('Type', 'Typ') },
    { row: 0, key: 'values', type: 'bool', label: L('Show values', 'Visa värden') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, code: true, rows: 7, label: L('"Label: value; value" one row a line; "series:" and "title:" optional', '"Etikett: värde; värde" en rad per stapel; "series:" och "title:" valfria') },
  ],
  validate: d => (d.type == null || ['bar', 'hbar', 'stacked', 'line', 'pie'].includes(d.type)) && (d.text == null || str(d.text, MAX_TEXT)) && bool(d.values),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), p = data.parseSeries(d.text), ink = ctx.col('#212529'), mid = ctx.col('#868e96'), grid = ctx.col('#e9ecef');
    const type = d.type || 'bar', ns = Math.max(1, ...p.rows.map(r => r.values.length)), show = d.values !== false;
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    let top = it.y + 12;
    if (p.title) { font(c, 15, ctx, '700'); say(c, fitText(c, p.title, it.w - 24), it.x + 12, top + 8, ink); top += 24; }
    const named = p.series.some(Boolean) && type !== 'pie';
    if (named) {      // legend
      font(c, 12, ctx); let lx = it.x + 12;
      p.series.forEach((s, i) => { const t = s || `#${i + 1}`, w = c.measureText(t).width + 26; c.fillStyle = ctx.col(PALETTE[i % 6]); c.fillRect(lx, top + 2, 10, 10); say(c, t, lx + 14, top + 7, mid); lx += w; });
      top += 20;
    }
    const bottom = it.y + it.h - (p.errors.length ? 22 : 8);
    if (!p.rows.length) { font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv rader som "Q1: 120"' : 'Write rows like "Q1: 120"', it.x + 12, top + 12, mid); }
    else if (type === 'pie') {
      const vals = p.rows.map(r => Math.max(0, r.values[0])), sum = vals.reduce((a, b) => a + b, 0);
      const r = Math.max(4, Math.min((it.w - 24) * 0.45, (bottom - top) / 2 - 4)), cx = it.x + 12 + r, cy = (top + bottom) / 2;
      let a = -Math.PI / 2;
      vals.forEach((v, i) => {
        const da = sum ? v / sum * Math.PI * 2 : 0; if (!da) return;
        c.fillStyle = ctx.col(PALETTE[i % 6]); c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a, a + da); c.closePath(); c.fill();
        c.strokeStyle = ctx.bg; c.lineWidth = 2; c.stroke(); a += da;
      });
      font(c, 12, ctx); const lx = cx + r + 16, rowH = Math.min(22, (bottom - top) / Math.max(1, vals.length));
      p.rows.forEach((row, i) => {
        const y = top + rowH * (i + 0.5); if (y > bottom) return;
        c.fillStyle = ctx.col(PALETTE[i % 6]); c.fillRect(lx, y - 5, 10, 10);
        say(c, fitText(c, `${row.label} ${show ? (sum ? fmt(vals[i] / sum * 100, l, 1) + ' %' : '') : ''}`, it.x + it.w - lx - 24), lx + 16, y, ink);
      });
    } else {
      // value range: stacked bars add up; bars include 0
      const sums = p.rows.map(r => r.values.reduce((a, b) => a + Math.max(0, b), 0)), all = p.rows.flatMap(r => r.values);
      let lo = Math.min(0, ...all), hi = type === 'stacked' ? Math.max(0, ...sums) : Math.max(0, ...all);
      if (type === 'line') { lo = Math.min(...all); hi = Math.max(...all); if (lo > 0 && lo < hi * 0.5) lo = 0; }
      const tk = data.ticks(lo, hi, 5), side = type === 'hbar';
      font(c, 11, ctx); const tickW = Math.max(...tk.values.map(v => c.measureText(short(v, l)).width)) + 8;
      const labW = side ? Math.min(it.w * 0.3, Math.max(...p.rows.map(r => c.measureText(r.label).width)) + 10) : 0;
      const x0 = it.x + 12 + (side ? labW : tickW), x1 = it.x + it.w - 14, y0 = top + 6, y1 = bottom - (side ? 18 : 20);
      if (x1 - x0 < 20 || y1 - y0 < 20) { c.restore(); return; }
      const V = v => side ? x0 + (v - tk.lo) / (tk.hi - tk.lo) * (x1 - x0) : y1 - (v - tk.lo) / (tk.hi - tk.lo) * (y1 - y0);
      c.lineWidth = 1;
      for (const v of tk.values) {
        c.strokeStyle = v === 0 ? ctx.col('#adb5bd') : grid; c.beginPath();
        if (side) { c.moveTo(V(v), y0); c.lineTo(V(v), y1); c.stroke(); say(c, short(v, l), V(v), y1 + 10, mid, 'center'); }
        else { c.moveTo(x0, V(v)); c.lineTo(x1, V(v)); c.stroke(); say(c, short(v, l), x0 - 6, V(v), mid, 'right'); }
      }
      const n = p.rows.length, slot = (side ? y1 - y0 : x1 - x0) / n, z = V(Math.max(tk.lo, Math.min(tk.hi, 0)));
      p.rows.forEach((row, i) => {
        const s0 = (side ? y0 : x0) + slot * i;
        font(c, 11, ctx);
        if (side) say(c, fitText(c, row.label, labW - 8), x0 - 6, s0 + slot / 2, ink, 'right');
        else say(c, fitText(c, row.label, slot - 2), s0 + slot / 2, y1 + 11, ink, 'center');
        if (type === 'line') return;
        const group = slot * 0.75, bw = type === 'stacked' ? group : group / ns; let acc = 0;
        row.values.forEach((v, k) => {
          const a = type === 'stacked' ? acc : 0, b = type === 'stacked' ? acc + Math.max(0, v) : v; acc = b;
          const p0 = type === 'stacked' ? V(a) : z, p1 = V(b), off = s0 + slot * 0.125 + (type === 'stacked' ? 0 : bw * k);
          c.fillStyle = ctx.col(PALETTE[k % 6]);
          if (side) c.fillRect(Math.min(p0, p1), off, Math.abs(p1 - p0), Math.max(1, bw - 2));
          else c.fillRect(off, Math.min(p0, p1), Math.max(1, bw - 2), Math.abs(p1 - p0));
          if (show && type !== 'stacked' && bw >= 18) { font(c, 10, ctx); if (side) say(c, short(v, l), p1 + (v < 0 ? -4 : 4), off + bw / 2 - 1, mid, v < 0 ? 'right' : 'left'); else say(c, short(v, l), off + bw / 2 - 1, p1 + (v < 0 ? 8 : -8), mid, 'center'); }
        });
        if (show && type === 'stacked' && slot >= 24) { font(c, 10, ctx, '700'); if (side) say(c, short(sums[i], l), V(acc) + 4, s0 + slot / 2, ink); else say(c, short(sums[i], l), s0 + slot / 2, V(acc) - 8, ink, 'center'); }
      });
      if (type === 'line') for (let k = 0; k < ns; k++) {
        const pts = p.rows.map((row, i) => row.values[k] == null ? null : [x0 + slot * (i + 0.5), V(row.values[k])]);
        c.strokeStyle = ctx.col(PALETTE[k % 6]); c.lineWidth = 2.2; c.beginPath(); let on = false;
        for (const q of pts) { if (!q) { on = false; continue; } if (on) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); on = true; }
        c.stroke(); c.fillStyle = ctx.col(PALETTE[k % 6]);
        pts.forEach((q, i) => { if (!q) return; c.beginPath(); c.arc(q[0], q[1], 3.2, 0, Math.PI * 2); c.fill(); if (show && slot >= 30) { font(c, 10, ctx); say(c, short(p.rows[i].values[k], l), q[0], q[1] - 10, mid, 'center'); } });
      }
    }
    if (p.errors.length) { font(c, 11, ctx); say(c, (l === 'sv' ? 'Förstås inte, rad ' : 'Not understood, line ') + p.errors.slice(0, 6).map(e => e.line).join(', '), it.x + 12, it.y + it.h - 12, ctx.col('#e03131')); }
    c.restore();
  },
};

// ---------------------------------------------------------------- KPI card
const kpiKind = {
  id: 'biz.kpi', pack: 'biz', version: 1, label: L('KPI', 'Nyckeltal'),
  defaults: () => ({ w: 260, h: 170, data: { name: 'Monthly revenue', value: '412 000', unit: 'kr', target: '450 000', previous: '380 000', history: '310; 330; 365; 352; 380; 412', higher: true } }),
  fields: [
    { row: 0, key: 'name', type: 'text', maxLength: 60, label: L('Name', 'Namn') },
    { row: 0, key: 'value', type: 'text', maxLength: 30, label: L('Value', 'Värde') },
    { row: 0, key: 'unit', type: 'text', maxLength: 12, label: L('Unit', 'Enhet') },
    { row: 1, key: 'previous', type: 'text', maxLength: 30, label: L('Previous', 'Föregående') },
    { row: 1, key: 'target', type: 'text', maxLength: 30, label: L('Target', 'Mål') },
    { row: 1, key: 'higher', type: 'bool', label: L('Higher is better', 'Högre är bättre') },
    { row: 2, key: 'history', type: 'text', maxLength: 600, label: L('History for the trend line, e.g. "12; 15; 14"', 'Historik för trendlinjen, t.ex. "12; 15; 14"') },
  ],
  validate: d => ['name', 'value', 'unit', 'previous', 'target', 'history'].every(k => d[k] == null || str(d[k], { name: 60, value: 30, unit: 12, previous: 30, target: 30, history: 600 }[k])) && bool(d.higher),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), v = data.parseNumber(d.value), prev = data.parseNumber(d.previous), tgt = data.parseNumber(d.target), hist = data.parseList(d.history);
    const k = data.kpi({ value: v, previous: prev, target: tgt, higherBetter: d.higher !== false }), ink = ctx.col('#212529'), mid = ctx.col('#868e96');
    const good = ctx.col('#2b8a3e'), bad = ctx.col('#c92a2a');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    font(c, 13, ctx, '600'); say(c, fitText(c, d.name || '', it.w - 24), it.x + 14, it.y + 20, mid);
    const big = Math.max(16, Math.min(40, it.h * 0.22, it.w / 7));
    font(c, big, ctx, '700'); const vs = v == null ? (d.value ? '?' : '—') : short(v, l) + (d.unit ? ' ' + d.unit : '');
    say(c, fitText(c, vs, it.w - 28), it.x + 14, it.y + 26 + big * 0.75, v == null && d.value ? bad : ink);
    let y = it.y + 34 + big * 1.4;
    if (k.delta != null) {
      const arrow = k.delta > 0 ? '▲' : k.delta < 0 ? '▼' : '■', col = k.good == null ? mid : k.good ? good : bad;
      font(c, 13, ctx, '700'); const pct = k.pct == null ? '' : ` ${k.pct > 0 ? '+' : ''}${fmt(k.pct, l, 1)} %`;
      say(c, `${arrow}${pct}`, it.x + 14, y, col);
      font(c, 12, ctx); say(c, (l === 'sv' ? 'mot ' : 'vs ') + short(prev, l), it.x + 14 + c.measureText(`${arrow}${pct}`).width + 26, y, mid);
      y += 20;
    }
    if (k.progress != null) {
      const bw = it.w - 28, p = Math.max(0, Math.min(1, k.progress));
      c.fillStyle = ctx.col('#e9ecef'); rrect(c, it.x + 14, y - 4, bw, 8, 4); c.fill();
      c.fillStyle = k.met ? good : ctx.col('#1971c2'); if (p > 0) { rrect(c, it.x + 14, y - 4, Math.max(8, bw * p), 8, 4); c.fill(); }
      font(c, 11, ctx); say(c, (k.met ? '✓ ' : '') + (l === 'sv' ? 'Mål ' : 'Target ') + short(tgt, l) + ` · ${fmt(k.progress * 100, l, 0)} %`, it.x + 14, y + 14, k.met ? good : mid);
      y += 30;
    }
    if (hist.length >= 2 && it.y + it.h - 10 - y >= 16) {      // sparkline
      const lo = Math.min(...hist), hi = Math.max(...hist), sx = it.x + 14, sw = it.w - 28, sy = y, sh = it.y + it.h - 10 - y;
      const P = (h, i) => [sx + sw * i / (hist.length - 1), sy + sh - (hi === lo ? 0.5 : (h - lo) / (hi - lo)) * sh];
      c.strokeStyle = ctx.col('#1971c2'); c.lineWidth = 1.8; c.beginPath(); hist.forEach((h, i) => { const [a, b] = P(h, i); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.stroke();
      const [ex, ey] = P(hist[hist.length - 1], hist.length - 1); c.fillStyle = ctx.col('#1971c2'); c.beginPath(); c.arc(ex, ey, 3, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- strategy canvas
const TPL_LABELS = { en: { swot: 'SWOT', pestle: 'PESTLE', bmc: 'Business Model Canvas', lean: 'Lean Canvas' }, sv: { swot: 'SWOT', pestle: 'PESTLE', bmc: 'Affärsmodellkanvas', lean: 'Lean Canvas' } };
const canvasKind = {
  id: 'biz.canvas', pack: 'biz', version: 1, label: L('Strategy canvas', 'Strategikanvas'),
  defaults: () => ({ w: 640, h: 440, data: { template: 'swot', title: '', text: '## Strengths\n- Loyal customers\n- Fast team\n\n## Weaknesses\n- Small marketing budget\n\n## Opportunities\n- New market in Norway\n\n## Threats\n- Big competitor launching' } }),
  fields: [
    { row: 0, key: 'template', type: 'select', options: Object.keys(cv.TEMPLATES), labels: TPL_LABELS, label: L('Canvas', 'Kanvas') },
    { row: 0, key: 'title', type: 'text', maxLength: 80, label: L('Title', 'Rubrik') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 9, label: L('"## Box name" then one note a line', '"## Rutans namn" och sedan en anteckning per rad') },
  ],
  validate: d => (d.template == null || d.template in cv.TEMPLATES) && (d.title == null || str(d.title, 80)) && (d.text == null || str(d.text, MAX_TEXT)),
  // a new canvas type gets its empty headings, unless notes have been written
  change(it, key) {
    if (key !== 'template') return;
    const was = it.data.text || '';
    if (cv.isBlank(was) || was === canvasKind.defaults().data.text) it.data.text = cv.blank(it.data.template, /Styrkor|Politiska|Nyckel|Problem\n/.test(was) ? 'sv' : 'en');
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), p = cv.parseSections(d.text, d.template), t = p.template, ink = ctx.col('#212529'), mid = ctx.col('#868e96');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    let top = it.y + 8;
    if (d.title) { font(c, 16, ctx, '700'); say(c, fitText(c, d.title, it.w - 24), it.x + 12, top + 12, ink); top += 28; }
    const errH = p.errors.length ? 18 : 0, gw = (it.w - 16) / t.cols, gh = (it.y + it.h - 8 - errH - top) / t.rows;
    for (const b of t.boxes) {
      const x = it.x + 8 + b.col * gw, y = top + b.row * gh, w = b.w * gw, h = b.h * gh;
      c.fillStyle = b.tint ? ctx.col(b.tint) : ctx.col('#f8f9fa'); c.strokeStyle = ctx.col('#dee2e6'); c.lineWidth = 1;
      rrect(c, x + 3, y + 3, w - 6, h - 6, 6); c.fill(); c.stroke();
      const fs = Math.max(9, Math.min(14, gh * 0.09, w / 12));
      font(c, fs, ctx, '700'); say(c, fitText(c, b[l], w - 20), x + 11, y + 6 + fs, ink);
      font(c, fs * 0.9, ctx); let ly = y + 12 + fs * 2.3; const lh = fs * 1.3;
      for (const note of p.notes[b.key]) {
        const lines = wrap(c, note, w - 32, 3);
        if (ly + lh * lines.length > y + h - 6) { say(c, '…', x + 11, ly, mid); break; }
        say(c, '•', x + 11, ly, mid);
        lines.forEach((ln, i) => say(c, ln, x + 22, ly + i * lh, ink)); ly += lh * lines.length + 3;
      }
    }
    if (p.errors.length) {
      const e = p.errors[0]; font(c, 11, ctx);
      say(c, fitText(c, e.heading ? (l === 'sv' ? `Rad ${e.line}: okänd ruta "${e.heading}"` : `Line ${e.line}: unknown box "${e.heading}"`) : (l === 'sv' ? `Rad ${e.line}: skriv en rubrik (## Namn) först` : `Line ${e.line}: write a heading (## Name) first`), it.w - 24), it.x + 12, it.y + it.h - 12, ctx.col('#e03131'));
    }
    c.restore();
  },
};

export const KINDS = [chartKind, kpiKind, canvasKind];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
