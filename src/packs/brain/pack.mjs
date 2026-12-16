// The Brainstorming pack: a word cloud made from the board's own notes, a random picker, and a priority chart.
import * as words from '../../brain/words.mjs';
import * as prio from '../../brain/priority.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const intIn = (v, a, b) => v == null || (Number.isInteger(v) && v >= a && v <= b);
const bool = v => v == null || typeof v === 'boolean';
const MAX_TEXT = 6000;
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
const lines = s => String(s == null ? '' : s).replace(/\r\n?/g, '\n').split('\n').map(x => x.trim()).filter(Boolean);

// ---------------------------------------------------------------- word cloud
const PALETTE = ['#1971c2', '#e8590c', '#2f9e44', '#9c36b5', '#c2255c', '#0c8599', '#5f3dc4', '#e67700'];
const cloudCache = new Map();
const cloud = {
  id: 'brain.cloud', pack: 'brain', version: 1, label: L('Word cloud', 'Ordmoln'),
  defaults: () => ({ w: 520, h: 320, data: { source: 'board', text: '', max: 40 } }),
  fields: [
    { row: 0, key: 'source', type: 'select', options: ['board', 'text'], labels: { en: { board: 'Words on this board', text: 'My own text' }, sv: { board: 'Orden på tavlan', text: 'Egen text' } }, label: L('Words from', 'Orden från') },
    { row: 0, key: 'max', type: 'number', min: 5, max: 100, int: true, slider: true, label: L('Words', 'Ord') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 5, when: { source: ['text'] }, label: L('Text', 'Text') },
  ],
  validate: d => (d.source == null || d.source === 'board' || d.source === 'text') && (d.text == null || str(d.text, MAX_TEXT)) && intIn(d.max, 5, 100),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, texts = d.source === 'text' ? [d.text || ''] : (ctx.texts ? ctx.texts(it.id) : []);
    const list = words.count(texts, { max: d.max || 40 });
    if (!list.length) {
      font(c, 14, ctx);
      say(c, lang(ctx) === 'sv' ? (d.source === 'text' ? 'Skriv text i inställningarna.' : 'Skriv lappar på tavlan – deras ord hamnar här.') : (d.source === 'text' ? 'Write some text in the settings.' : 'Write notes on the board: their words show up here.'),
        it.x + it.w / 2, it.y + it.h / 2, ctx.col('#868e96'), 'center');
      return;
    }
    const key = [Math.round(it.w), Math.round(it.h), ctx.font, JSON.stringify(list)].join('|');
    let placed = cloudCache.get(key);
    if (!placed) {
      placed = words.layout(list, (s, px) => { font(c, px, ctx, '700'); return c.measureText(s).width; }, it.w - 16, it.h - 16);
      if (cloudCache.size > 30) cloudCache.clear(); cloudCache.set(key, placed);
    }
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    placed.forEach((p, i) => { font(c, p.size, ctx, '700'); say(c, p.word, it.x + 8 + p.x, it.y + 8 + p.y, ctx.col(PALETTE[i % PALETTE.length]), 'center'); });
    c.restore();
  },
};

// ---------------------------------------------------------------- random picker
const MAX_ITEMS = 200;
const picker = {
  id: 'brain.picker', pack: 'brain', version: 1, label: L('Random picker', 'Slumpväljare'),
  defaults: () => ({ w: 300, h: 260, data: { items: 'Anna\nBo\nCecilia\nDavid\nEmma', current: -1, picked: [], norepeat: true } }),
  fields: [
    { row: 0, key: 'spin', type: 'button', primary: true, label: L('🎲 Pick one', '🎲 Välj en') },
    { row: 0, key: 'reset', type: 'button', label: L('Start over', 'Börja om') },
    { row: 0, key: 'norepeat', type: 'bool', label: L('Each only once', 'Var och en bara en gång') },
    { row: 1, key: 'items', type: 'textarea', maxLength: MAX_TEXT, rows: 6, label: L('Names or ideas, one a line', 'Namn eller idéer, en per rad') },
  ],
  validate: d => (d.items == null || str(d.items, MAX_TEXT)) && intIn(d.current, -1, MAX_ITEMS) && bool(d.norepeat) &&
    (d.picked == null || (Array.isArray(d.picked) && d.picked.length <= MAX_ITEMS && d.picked.every(n => Number.isInteger(n) && n >= 0 && n < MAX_ITEMS))),
  // `random` can be replaced (tests); the pick is stored, so everyone sees the same result
  random: Math.random,
  change(it, key) {
    const d = it.data, list = lines(d.items).slice(0, MAX_ITEMS);
    if (key === 'items') { d.picked = (d.picked || []).filter(i => i < list.length); if (d.current >= list.length) d.current = -1; return; }
    if (key === 'reset') { d.picked = []; d.current = -1; return; }
    if (key !== 'spin' || !list.length) return;
    let pool = list.map((_, i) => i);
    if (d.norepeat !== false) { pool = pool.filter(i => !(d.picked || []).includes(i)); if (!pool.length) { d.picked = []; pool = list.map((_, i) => i); } }
    if (pool.length > 1 && d.current >= 0) pool = pool.filter(i => i !== d.current);          // never the same twice in a row
    const pick = pool[Math.floor(picker.random() * pool.length) % pool.length];
    d.current = pick; d.picked = [...(d.picked || []).filter(i => i !== pick), pick].slice(-MAX_ITEMS);
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, list = lines(d.items).slice(0, MAX_ITEMS), ink = ctx.col('#212529'), mid = ctx.col('#adb5bd'), accent = ctx.col('#1971c2'), l = lang(ctx);
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const bigH = Math.min(70, it.h * 0.35), cur = d.current >= 0 && d.current < list.length ? list[d.current] : null;
    c.fillStyle = ctx.col('#e7f5ff'); rrect(c, it.x + 10, it.y + 10, it.w - 20, bigH, 8); c.fill();
    let px = Math.min(34, bigH * 0.5); font(c, px, ctx, '700');
    while (cur && px > 12 && c.measureText(cur).width > it.w - 40) { px -= 2; font(c, px, ctx, '700'); }
    say(c, cur ? fitText(c, cur, it.w - 40) : (l === 'sv' ? 'Tryck på 🎲 Välj en' : 'Press 🎲 Pick one'), it.x + it.w / 2, it.y + 10 + bigH / 2, cur ? accent : ctx.col('#868e96'), 'center');
    const left = list.length - (d.norepeat !== false ? (d.picked || []).filter(i => i < list.length).length : 0);
    font(c, 12, ctx); say(c, d.norepeat !== false ? (l === 'sv' ? `${left} av ${list.length} kvar` : `${left} of ${list.length} left`) : (l === 'sv' ? `${list.length} att välja bland` : `${list.length} to choose from`), it.x + it.w / 2, it.y + bigH + 24, ctx.col('#868e96'), 'center');
    // the list in columns; picked ones greyed and struck through
    const top = it.y + bigH + 40, rowH = 20, colsN = Math.max(1, Math.min(4, Math.floor((it.w - 20) / 110))), perCol = Math.max(1, Math.floor((it.h - (top - it.y) - 8) / rowH)), cw = (it.w - 20) / colsN;
    font(c, 13, ctx);
    list.slice(0, perCol * colsN).forEach((name, i) => {
      const x = it.x + 10 + Math.floor(i / perCol) * cw, y = top + (i % perCol) * rowH + rowH / 2, done = (d.picked || []).includes(i) && d.norepeat !== false;
      const s = fitText(c, name, cw - 8); say(c, s, x, y, i === d.current ? accent : done ? mid : ink);
      if (done) { const w = c.measureText(s).width; c.strokeStyle = mid; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); }
    });
    if (list.length > perCol * colsN) { font(c, 12, ctx); say(c, '+' + (list.length - perCol * colsN), it.x + it.w - 12, it.y + it.h - 10, ctx.col('#868e96'), 'right'); }
    c.restore();
  },
};

// ---------------------------------------------------------------- priority chart
const PRESET_LABELS = { en: { value: 'Value / effort', urgent: 'Important / urgent', risk: 'Risks', custom: 'My own' }, sv: { value: 'Värde / insats', urgent: 'Viktigt / brådskande', risk: 'Risker', custom: 'Egna' } };
const QCOL = ['#ebfbee', '#e7f5ff', '#f8f9fa', '#fff5f5'];
const priority = {
  id: 'brain.priority', pack: 'brain', version: 1, label: L('Priority chart', 'Prioriteringsmatris'),
  defaults: () => ({ w: 460, h: 420, data: { preset: 'value', text: 'Dark mode: 2, 8\nOffline sync: 8, 9\nNew logo: 3, 2\nRewrite everything: 9, 3', xLabel: '', yLabel: '', quads: '' } }),
  fields: [
    { row: 0, key: 'preset', type: 'select', options: ['value', 'urgent', 'risk', 'custom'], labels: PRESET_LABELS, label: L('Chart', 'Matris') },
    { row: 0, key: 'xLabel', type: 'text', maxLength: 40, when: { preset: ['custom'] }, label: L('Across (x)', 'Vågrätt (x)') },
    { row: 0, key: 'yLabel', type: 'text', maxLength: 40, when: { preset: ['custom'] }, label: L('Up (y)', 'Lodrätt (y)') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 6, label: L('Ideas: "Name: x, y" (0–10)', 'Idéer: "Namn: x, y" (0–10)') },
    { row: 1, key: 'quads', type: 'textarea', maxLength: 400, rows: 4, when: { preset: ['custom'] }, label: L('Quadrant names (top left, top right, bottom left, bottom right)', 'Rutornas namn (uppe vänster, uppe höger, nere vänster, nere höger)') },
  ],
  validate: d => (d.preset == null || ['value', 'urgent', 'risk', 'custom'].includes(d.preset)) && ['text', 'xLabel', 'yLabel', 'quads'].every(k => d[k] == null || str(d[k], k === 'text' ? MAX_TEXT : k === 'quads' ? 400 : 40)),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), pre = prio.PRESETS[d.preset] ? prio.PRESETS[d.preset][l] : null, q4 = lines(d.quads);
    const xl = pre ? pre.x : d.xLabel || 'x', yl = pre ? pre.y : d.yLabel || 'y', qn = pre ? pre.q : [0, 1, 2, 3].map(i => q4[i] || '');
    const { items, errors } = prio.parse(d.text), ink = ctx.col('#212529'), mid = ctx.col('#868e96');
    const pl = 40, pr = 14, pt = 14, pb = 40 + (errors.length ? 16 : 0), x0 = it.x + pl, y0 = it.y + pt, w = it.w - pl - pr, h = it.h - pt - pb;
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    if (w < 40 || h < 40) { c.restore(); return; }
    [0, 1, 2, 3].forEach(i => { c.fillStyle = ctx.col(QCOL[i]); c.fillRect(x0 + (i % 2) * w / 2, y0 + Math.floor(i / 2) * h / 2, w / 2, h / 2); });
    font(c, 13, ctx, '700'); qn.forEach((n, i) => { if (n) say(c, fitText(c, n, w / 2 - 12), x0 + (i % 2) * w / 2 + 8, y0 + Math.floor(i / 2) * h / 2 + 14, ctx.col('#495057')); });
    c.strokeStyle = ctx.col('#adb5bd'); c.lineWidth = 1; c.strokeRect(x0, y0, w, h);
    c.beginPath(); c.moveTo(x0 + w / 2, y0); c.lineTo(x0 + w / 2, y0 + h); c.moveTo(x0, y0 + h / 2); c.lineTo(x0 + w, y0 + h / 2); c.stroke();
    font(c, 11, ctx); for (const v of [0, 5, 10]) { say(c, String(v), x0 + w * v / 10, y0 + h + 10, mid, 'center'); say(c, String(v), x0 - 8, y0 + h - h * v / 10, mid, 'right'); }
    font(c, 13, ctx, '600'); say(c, xl + ' →', x0 + w / 2, y0 + h + 26, ink, 'center');
    c.save(); c.translate(it.x + 13, y0 + h / 2); c.rotate(-Math.PI / 2); say(c, yl + ' →', 0, 0, ink, 'center'); c.restore();
    // the ideas: a dot and a name; names move down a little when they would cover each other
    const taken = [];
    font(c, 12, ctx, '600');
    for (const p of items) {
      const px = x0 + w * p.x / 10, py = y0 + h - h * p.y / 10;
      c.fillStyle = ctx.col('#1971c2'); c.beginPath(); c.arc(px, py, 5, 0, Math.PI * 2); c.fill();
      const s = fitText(c, p.name, 140), tw = c.measureText(s).width, right = px + 8 + tw < x0 + w;
      let ly = py;
      for (let k = 0; k < 6 && taken.some(t => Math.abs(t.y - ly) < 14 && Math.abs(t.x - px) < (t.w + tw) / 2 + 10); k++) ly += 14;
      taken.push({ x: px, y: ly, w: tw });
      say(c, s, right ? px + 8 : px - 8, ly, ink, right ? 'left' : 'right');
    }
    if (errors.length) { font(c, 11, ctx); say(c, (l === 'sv' ? 'Förstås inte, rad ' : 'Not understood, line ') + errors.slice(0, 6).map(e => e.line).join(', '), it.x + 10, it.y + it.h - 10, ctx.col('#e03131')); }
    c.restore();
  },
};

export const KINDS = [cloud, picker, priority];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
