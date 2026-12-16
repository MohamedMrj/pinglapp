// The Creative Design & Storytelling pack: a storyboard to draw in, a story arc with beats, and a colour palette.
import * as arc from '../../story/arc.mjs';
import * as color from '../../ux/color.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const hex = v => v == null || /^#[0-9a-f]{6}$/i.test(v);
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
function wrap(c, s, w, maxLines) {
  const out = []; let cur = '';
  for (const word of String(s).split(/\s+/).filter(Boolean)) {
    const next = cur ? cur + ' ' + word : word;
    if (c.measureText(next).width <= w) { cur = next; continue; }
    if (cur) out.push(cur);
    cur = fitText(c, word, w);
    if (out.length >= maxLines) break;
  }
  if (cur && out.length < maxLines) out.push(cur);
  if (out.length > maxLines) out.length = maxLines;
  return out;
}

// ---------------------------------------------------------------- storyboard
export const ASPECTS = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16, '2.39:1': 2.39 };
const lines = t => String(t == null ? '' : t).replace(/\r\n?/g, '\n').split('\n').map(s => s.trim());
// captions: one per line, in order; "3: text" puts a caption on frame 3
export function captions(text, n) {
  const out = new Array(n).fill(''); let next = 0;
  for (const line of lines(text)) {
    if (!line) continue;
    const m = /^(\d{1,2})\s*[:.)]\s*(.*)$/.exec(line);
    if (m && +m[1] >= 1 && +m[1] <= n) { out[+m[1] - 1] = m[2].slice(0, 200); next = +m[1]; } else if (next < n) out[next++] = line.slice(0, 200);
  }
  return out;
}
function boardGeo(d, w) {
  const n = d.frames || 6, cols = Math.max(1, Math.min(n, d.cols || 3)), rows = Math.ceil(n / cols), ar = ASPECTS[d.aspect] || ASPECTS['16:9'];
  const pad = 14, gap = 14, fw = (w - pad * 2 - gap * (cols - 1)) / cols, fh = fw / ar, capH = d.captions === false ? 0 : 50, head = d.title ? 34 : 6;
  return { n, cols, rows, fw, fh, capH, pad, gap, head, h: head + pad + rows * (fh + capH + gap) - gap + pad };
}
const boardKind = {
  id: 'story.board', pack: 'story', version: 1, label: L('Storyboard', 'Storyboard'), under: true,
  defaults: () => ({ w: 720, h: 400, data: { title: 'Storyboard', frames: 6, cols: 3, aspect: '16:9', captions: true, text: 'Wide shot: the city at dawn\nClose-up: the alarm clock\nShe runs for the bus' } }),
  fields: [
    { row: 0, key: 'title', type: 'text', maxLength: 80, label: L('Title', 'Rubrik') },
    { row: 0, key: 'frames', type: 'number', min: 1, max: 24, int: true, label: L('Frames', 'Rutor') },
    { row: 0, key: 'cols', type: 'number', min: 1, max: 8, int: true, label: L('Per row', 'Per rad') },
    { row: 0, key: 'aspect', type: 'select', options: Object.keys(ASPECTS), label: L('Format', 'Format') },
    { row: 0, key: 'captions', type: 'bool', label: L('Captions', 'Bildtexter') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 6, when: { captions: [true] }, label: L('One caption a line ("4: …" for frame 4)', 'En bildtext per rad ("4: …" för ruta 4)') },
  ],
  validate: d => (d.title == null || str(d.title, 80)) && intIn(d.frames, 1, 24) && intIn(d.cols, 1, 8) && (d.aspect == null || d.aspect in ASPECTS) && bool(d.captions) && (d.text == null || str(d.text, MAX_TEXT)),
  fitKeys: ['frames', 'cols', 'aspect', 'captions', 'title'], fitAnchor: 'topleft',
  fit(it) { return { w: it.w, h: Math.round(boardGeo(it.data, it.w).h) }; },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, g = boardGeo(d, it.w), caps = captions(d.text, g.n), ink = ctx.col('#212529'), mid = ctx.col('#868e96');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    if (d.title) { font(c, 16, ctx, '700'); say(c, fitText(c, d.title, it.w - 28), it.x + g.pad, it.y + 20, ink); }
    for (let i = 0; i < g.n; i++) {
      const col = i % g.cols, row = Math.floor(i / g.cols), x = it.x + g.pad + col * (g.fw + g.gap), y = it.y + g.head + g.pad + row * (g.fh + g.capH + g.gap);
      c.fillStyle = ctx.bg; c.strokeStyle = ctx.col('#495057'); c.lineWidth = 1.6; c.fillRect(x, y, g.fw, g.fh); c.strokeRect(x, y, g.fw, g.fh);
      font(c, 11, ctx, '700'); c.fillStyle = ctx.col('#495057'); c.fillRect(x, y, 24, 18); say(c, String(i + 1), x + 12, y + 9, ctx.bg, 'center');
      if (g.capH) {
        c.strokeStyle = ctx.col('#dee2e6'); c.lineWidth = 1;
        for (let k = 1; k <= 2; k++) { c.beginPath(); c.moveTo(x, y + g.fh + k * 20); c.lineTo(x + g.fw, y + g.fh + k * 20); c.stroke(); }
        font(c, 12, ctx); wrap(c, caps[i], g.fw - 4, 2).forEach((ln, k) => say(c, ln, x + 2, y + g.fh + k * 20 + 12, caps[i] ? ink : mid));
      }
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- story arc
const ARC_LABELS = { en: { three: 'Three acts', freytag: "Freytag's pyramid", hero: "Hero's journey", free: 'Free' }, sv: { three: 'Tre akter', freytag: 'Freytags pyramid', hero: 'Hjältens resa', free: 'Fri' } };
const ARC_DEFAULT = 'The ordinary world: Maja runs a bakery\n! 25% The letter: the bakery will be sold\nShe looks for help\nThe market: everything goes wrong\n! 75% Rescue: the town bakes together\nA new beginning';
const arcKind = {
  id: 'story.arc', pack: 'story', version: 1, label: L('Story arc', 'Berättelsekurva'),
  defaults: () => ({ w: 680, h: 340, data: { template: 'three', text: ARC_DEFAULT, stages: true } }),
  fields: [
    { row: 0, key: 'template', type: 'select', options: Object.keys(arc.TEMPLATES), labels: ARC_LABELS, label: L('Structure', 'Struktur') },
    { row: 0, key: 'stages', type: 'bool', label: L('Show stages', 'Visa delar') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 7, label: L('One beat a line; "30% Beat" to place it, "!" for a turning point', 'En händelse per rad; "30% Händelse" för att placera den, "!" för en vändpunkt') },
  ],
  validate: d => (d.template == null || d.template in arc.TEMPLATES) && (d.text == null || str(d.text, MAX_TEXT)) && bool(d.stages),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), tpl = arc.TEMPLATES[d.template] ? d.template : 'three', T = arc.TEMPLATES[tpl], beats = arc.parseBeats(d.text);
    const ink = ctx.col('#212529'), mid = ctx.col('#868e96'), accent = ctx.col('#e8590c');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const showSt = d.stages !== false && T.stages.length, x0 = it.x + 24, x1 = it.x + it.w - 24, y0 = it.y + (showSt ? 40 : 18), y1 = it.y + it.h - 26;
    if (x1 - x0 < 30 || y1 - y0 < 30) { c.restore(); return; }
    const X = t => x0 + t * (x1 - x0), Y = t => y1 - arc.tension(tpl, t) * (y1 - y0) * 0.8;
    if (showSt) T.stages.forEach((s, i) => {
      const a = s.at, b = i + 1 < T.stages.length ? T.stages[i + 1].at : 1;
      if (i % 2) { c.fillStyle = ctx.col('#f8f9fa'); c.fillRect(X(a), it.y + 8, X(b) - X(a), y1 - it.y - 8); }
      c.strokeStyle = ctx.col('#e9ecef'); c.lineWidth = 1; c.beginPath(); c.moveTo(X(a), it.y + 8); c.lineTo(X(a), y1); c.stroke();
      font(c, 11, ctx, '600'); say(c, fitText(c, s[l], X(b) - X(a) - 8), X(a) + 4, it.y + 20, mid);
    });
    // the curve, then the time arrow
    c.strokeStyle = ctx.col('#adb5bd'); c.lineWidth = 3; c.beginPath();
    for (let i = 0; i <= 100; i++) { const t = i / 100; if (i) c.lineTo(X(t), Y(t)); else c.moveTo(X(t), Y(t)); }
    c.stroke();
    c.strokeStyle = mid; c.lineWidth = 1; c.beginPath(); c.moveTo(x0, y1 + 8); c.lineTo(x1, y1 + 8); c.lineTo(x1 - 6, y1 + 4); c.moveTo(x1, y1 + 8); c.lineTo(x1 - 6, y1 + 12); c.stroke();
    font(c, 10, ctx); say(c, l === 'sv' ? 'tid →' : 'time →', x1, y1 + 18, mid, 'right');
    // beats: a dot on the curve and a label above or below, alternating, kept inside the card
    beats.forEach((b, i) => {
      const x = X(b.at), y = Y(b.at), up = i % 2 === 0, r = b.key ? 7 : 5;
      c.fillStyle = b.key ? accent : ctx.col('#1971c2'); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      font(c, 11, ctx, '700'); const tw = Math.min(160, Math.max(c.measureText(b.title).width, b.note ? 60 : 0));
      const lx = Math.max(it.x + 6, Math.min(it.x + it.w - 6 - tw, x - tw / 2)), ly = up ? Math.max(it.y + (showSt ? 36 : 14), y - 34) : Math.min(y1 - 22, y + 18);
      c.strokeStyle = ctx.col('#dee2e6'); c.beginPath(); c.moveTo(x, y + (up ? -r : r)); c.lineTo(x, ly + (up ? 18 : -8)); c.stroke();
      say(c, fitText(c, b.title, 160), lx, ly, b.key ? accent : ink);
      if (b.note) { font(c, 10, ctx); say(c, fitText(c, b.note, 160), lx, ly + 13, mid); }
    });
    if (!beats.length) { font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv händelser, en per rad' : 'Write the beats, one a line', x0, y1 - 10, mid); }
    c.restore();
  },
};

// ---------------------------------------------------------------- colour palette
const HARM_LABELS = { en: { scale: 'Light to dark', complementary: 'Complementary', analogous: 'Analogous', triad: 'Triad', split: 'Split complementary', tetrad: 'Square', own: 'My own colours' },
  sv: { scale: 'Ljust till mörkt', complementary: 'Komplementfärger', analogous: 'Närliggande', triad: 'Triad', split: 'Delad komplement', tetrad: 'Kvadrat', own: 'Egna färger' } };
export function paletteColors(d) {
  if (d.harmony === 'own') return String(d.own || '').split(/[\s,;]+/).map(color.parse).filter(Boolean).slice(0, 12);
  return color.harmony(color.parse(d.base) || [25, 113, 194], d.harmony || 'scale');
}
const paletteKind = {
  id: 'story.palette', pack: 'story', version: 1, label: L('Colour palette', 'Färgpalett'),
  defaults: () => ({ w: 460, h: 170, data: { base: '#1971c2', harmony: 'complementary', own: '#264653 #2a9d8f #e9c46a #f4a261 #e76f51', name: '' } }),
  fields: [
    { row: 0, key: 'harmony', type: 'select', options: [...color.HARMONIES, 'own'], labels: HARM_LABELS, label: L('Palette', 'Palett') },
    { row: 0, key: 'base', type: 'color', when: { harmony: color.HARMONIES }, label: L('Base colour', 'Grundfärg') },
    { row: 0, key: 'own', type: 'text', maxLength: 200, when: { harmony: ['own'] }, label: L('Colours, e.g. "#264653 #e9c46a"', 'Färger, t.ex. "#264653 #e9c46a"') },
    { row: 0, key: 'name', type: 'text', maxLength: 60, label: L('Name', 'Namn') },
  ],
  validate: d => hex(d.base) && (d.harmony == null || [...color.HARMONIES, 'own'].includes(d.harmony)) && (d.own == null || str(d.own, 200)) && (d.name == null || str(d.name, 60)),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), cols = paletteColors(d), mid = ctx.col('#868e96');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    let top = it.y + 10;
    if (d.name) { font(c, 14, ctx, '700'); say(c, fitText(c, d.name, it.w - 24), it.x + 12, top + 9, ctx.col('#212529')); top += 24; }
    if (!cols.length) { font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv färger som #264653' : 'Write colours like #264653', it.x + 12, top + 12, mid); c.restore(); return; }
    // swatches are drawn in their real colours (also in dark mode): that is what a palette is for
    const n = cols.length, sw = (it.w - 24) / n, sh = Math.max(10, it.y + it.h - 34 - top);
    cols.forEach((rgb, i) => {
      const x = it.x + 12 + i * sw, hx = color.hex(rgb), on = color.textOn(rgb), ratio = color.contrast(rgb, on);
      c.fillStyle = hx; rrect(c, x + 2, top, sw - 4, sh, 6); c.fill();
      font(c, Math.max(9, Math.min(14, sw / 5)), ctx, '700'); say(c, 'Aa', x + sw / 2, top + sh / 2, color.hex(on), 'center');
      font(c, Math.max(8, Math.min(11, sw / 7)), ctx); say(c, (ratio >= 4.5 ? '' : '! ') + (l === 'sv' ? ratio.toFixed(1).replace('.', ',') : ratio.toFixed(1)), x + sw / 2, top + sh / 2 + 16, color.hex(on), 'center');
      font(c, Math.max(8, Math.min(12, sw / 6.5)), ctx); say(c, fitText(c, hx.toUpperCase(), sw - 2), x + sw / 2, top + sh + 14, mid, 'center');
    });
    c.restore();
  },
};

export const KINDS = [boardKind, arcKind, paletteKind];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
