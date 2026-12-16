// The Personal Learning & Knowledge pack: flashcards to study with, a timeline, and Cornell notes.
import * as cards from '../../learn/cards.mjs';
import * as tl from '../../learn/timeline.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const bool = v => v == null || typeof v === 'boolean';
const intList = (v, max) => v == null || (Array.isArray(v) && v.length <= max && v.every(n => Number.isInteger(n) && n >= 0 && n < cards.MAX_CARDS));
const MAX_TEXT = 12000;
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
// paragraphs (kept) broken into lines that fit; the last line gets "…" when there is more
function wrap(c, s, w, maxLines) {
  const out = [];
  for (const para of String(s == null ? '' : s).replace(/\r\n?/g, '\n').split('\n')) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? cur + ' ' + word : word;
      if (c.measureText(next).width <= w) { cur = next; continue; }
      if (cur) out.push(cur);
      cur = c.measureText(word).width <= w ? word : fitText(c, word, w);
    }
    out.push(cur);
    if (out.length > maxLines) break;
  }
  if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = fitText(c, out[maxLines - 1] + ' …', w); }
  return out;
}

// ---------------------------------------------------------------- flashcards
const CARDS_DEFAULT = 'Hund :: Dog\nKatt :: Cat\nHäst :: Horse\nFågel :: Bird\nFisk :: Fish';
const session = d => cards.clean({ queue: d.queue, done: d.done, missed: d.missed, flipped: d.flipped }, cards.parseCards(d.text).cards.length);
const store = (d, s) => { d.queue = s.queue; d.done = s.done; d.missed = s.missed; d.flipped = s.flipped; };
const cardsKind = {
  id: 'learn.cards', pack: 'learn', version: 1, label: L('Flashcards', 'Glosor & kort'),
  defaults: () => ({ w: 380, h: 250, data: { title: '', text: CARDS_DEFAULT, flipped: false, queue: [0, 1, 2, 3, 4], done: [], missed: [], reverse: false } }),
  fields: [
    { row: 0, key: 'flip', type: 'button', primary: true, label: L('Turn over', 'Vänd') },
    { row: 0, key: 'knew', type: 'button', label: L('✓ I knew it', '✓ Kunde') },
    { row: 0, key: 'again', type: 'button', label: L('✗ Again', '✗ Igen') },
    { row: 0, key: 'shuffle', type: 'button', label: L('Shuffle and start over', 'Blanda och börja om') },
    { row: 1, key: 'title', type: 'text', maxLength: 60, label: L('Title', 'Rubrik') },
    { row: 1, key: 'reverse', type: 'bool', label: L('Back first', 'Baksidan först') },
    { row: 2, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 7, label: L('One card a line: "front :: back" (or "|")', 'Ett kort per rad: "framsida :: baksida" (eller "|")') },
  ],
  validate: d => (d.title == null || str(d.title, 60)) && (d.text == null || str(d.text, MAX_TEXT)) && bool(d.flipped) && bool(d.reverse) &&
    intList(d.queue, cards.MAX_CARDS) && intList(d.done, cards.MAX_CARDS) && intList(d.missed, 1000),
  random: Math.random,       // can be replaced (tests); the order is stored, so everyone studying together sees the same card
  change(it, key) {
    const d = it.data, n = cards.parseCards(d.text).cards.length;
    if (key === 'shuffle' || key === 'reverse') { store(d, cards.start(n, key === 'shuffle' ? cardsKind.random : null)); return; }
    let s = session(d);
    if (key === 'flip') s.flipped = !s.flipped && s.queue.length > 0;
    else if (key === 'knew' || key === 'again') s = cards.answer(s, key === 'knew');
    store(d, s);
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), p = cards.parseCards(d.text), s = session(d), n = p.cards.length, ink = ctx.col('#212529'), mid = ctx.col('#868e96');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    font(c, 13, ctx, '700'); say(c, fitText(c, d.title || (l === 'sv' ? 'Kort' : 'Flashcards'), it.w * 0.5), it.x + 14, it.y + 18, mid);
    font(c, 12, ctx); say(c, n ? (l === 'sv' ? `${s.done.length} av ${n} klara` : `${s.done.length} of ${n} done`) : '', it.x + it.w - 14, it.y + 18, mid, 'right');
    // progress
    c.fillStyle = ctx.col('#e9ecef'); c.fillRect(it.x + 14, it.y + 32, it.w - 28, 4);
    if (n) { c.fillStyle = ctx.col('#2b8a3e'); c.fillRect(it.x + 14, it.y + 32, (it.w - 28) * s.done.length / n, 4); }
    const fx = it.x + 24, fy = it.y + 48, fw = it.w - 48, fh = it.h - 48 - 34;
    if (!n) { font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv kort som "Hund :: Dog"' : 'Write cards like "Hund :: Dog"', it.x + 14, fy + 20, mid); c.restore(); return; }
    if (!s.queue.length) {
      const first = cards.firstTime(s);
      font(c, 22, ctx, '700'); say(c, l === 'sv' ? '🎉 Klart!' : '🎉 All done!', it.x + it.w / 2, fy + fh / 2 - 12, ctx.col('#2b8a3e'), 'center');
      font(c, 13, ctx); say(c, l === 'sv' ? `${first} av ${n} rätt på första försöket` : `${first} of ${n} right the first time`, it.x + it.w / 2, fy + fh / 2 + 16, mid, 'center');
      c.restore(); return;
    }
    const cur = p.cards[s.queue[0]], back = !!s.flipped !== !!d.reverse, side = back ? cur.back : cur.front;
    if (fh > 10) {
      c.fillStyle = back ? ctx.col('#e7f5ff') : ctx.col('#fff9db'); c.strokeStyle = ctx.col('#dee2e6'); rrect(c, fx, fy, fw, fh, 10); c.fill(); c.stroke();
      const size = Math.max(12, Math.min(30, fh / 3.2)); font(c, size, ctx, '600');
      const lines = wrap(c, side, fw - 24, Math.max(1, Math.floor((fh - 10) / (size * 1.25))));
      lines.forEach((ln, i) => say(c, ln, fx + fw / 2, fy + fh / 2 + (i - (lines.length - 1) / 2) * size * 1.25, ink, 'center'));
      font(c, 10, ctx); say(c, back ? (l === 'sv' ? 'baksida' : 'back') : (l === 'sv' ? 'framsida' : 'front'), fx + fw - 8, fy + 10, mid, 'right');
    }
    font(c, 11, ctx); const missed = s.missed.filter(x => x === s.queue[0]).length;
    say(c, (l === 'sv' ? `${s.queue.length} kvar` : `${s.queue.length} left`) + (missed ? (l === 'sv' ? ` · missad ${missed} gång${missed > 1 ? 'er' : ''}` : ` · missed ${missed}×`) : ''), it.x + it.w / 2, it.y + it.h - 16, mid, 'center');
    c.restore();
  },
};

// ---------------------------------------------------------------- timeline
const TL_DEFAULT = '! 1789: The French Revolution\n1804: Napoleon becomes emperor\n1815: Waterloo\n1848: Revolutions in Europe\n1861–1865: American Civil War\n! 1914–1918: World War I';
const timelineKind = {
  id: 'learn.timeline', pack: 'learn', version: 1, label: L('Timeline', 'Tidslinje'),
  defaults: () => ({ w: 720, h: 260, data: { title: '', text: TL_DEFAULT } }),
  fields: [
    { row: 0, key: 'title', type: 'text', maxLength: 80, label: L('Title', 'Rubrik') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 8, label: L('"1914–1918: text", "500 BC: text", "2027-01-19: text"; "!" for important', '"1914–1918: text", "500 f.Kr.: text", "2027-01-19: text"; "!" för viktiga') },
  ],
  validate: d => (d.title == null || str(d.title, 80)) && (d.text == null || str(d.text, MAX_TEXT)),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), p = tl.parseEvents(d.text), ev = p.events, ink = ctx.col('#212529'), mid = ctx.col('#868e96'), accent = ctx.col('#e8590c'), blue = ctx.col('#1971c2');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    let top = it.y + 8;
    if (d.title) { font(c, 16, ctx, '700'); say(c, fitText(c, d.title, it.w - 28), it.x + 14, top + 12, ink); top += 26; }
    if (!ev.length) { font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv händelser som "1914: text"' : 'Write events like "1914: text"', it.x + 14, top + 16, mid); c.restore(); return; }
    let lo = Math.min(...ev.map(e => e.from)), hi = Math.max(...ev.map(e => e.to ?? e.from));
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    const x0 = it.x + 20, x1 = it.x + it.w - 20, axisY = it.y + it.h - 34 - (p.errors.length ? 14 : 0), X = v => x0 + (v - lo) / (hi - lo) * (x1 - x0);
    // axis: round years, or months / days for short spans
    c.strokeStyle = ctx.col('#495057'); c.lineWidth = 2; c.beginPath(); c.moveTo(x0, axisY); c.lineTo(x1, axisY); c.stroke();
    font(c, 11, ctx); c.lineWidth = 1;
    for (const tk of tl.axisTicks(lo, hi, Math.floor((x1 - x0) / 90), l)) {
      c.beginPath(); c.moveTo(X(tk.v), axisY - 4); c.lineTo(X(tk.v), axisY + 4); c.stroke();
      say(c, tk.label, X(tk.v), axisY + 14, mid, 'center');
    }
    // labels in lanes above the axis
    const boxes = ev.map(e => {
      font(c, 12, ctx, '700'); const ww = c.measureText(e.when).width;
      font(c, 11, ctx); const w = Math.min(200, Math.max(ww, c.measureText(e.text).width)) + 8;
      const x = Math.max(it.x + 6, Math.min(it.x + it.w - 6 - w, X(e.from) - 4)); return [x, x + w];
    });
    const laneH = 34, maxLanes = Math.max(1, Math.floor((axisY - 14 - top) / laneH)), lane = tl.lanes(boxes, 8, maxLanes);
    ev.forEach((e, i) => {
      const xa = X(e.from), col = e.key ? accent : blue, ly = axisY - 22 - lane[i] * laneH;
      if (e.to != null) { c.fillStyle = col; c.globalAlpha = 0.35; c.fillRect(xa, axisY - 5, Math.max(2, X(e.to) - xa), 10); c.globalAlpha = 1; }
      c.fillStyle = col; c.beginPath(); c.arc(xa, axisY, e.key ? 5.5 : 4, 0, Math.PI * 2); c.fill();
      c.strokeStyle = ctx.col('#ced4da'); c.beginPath(); c.moveTo(xa, axisY - 6); c.lineTo(xa, ly + 12); c.stroke();
      const [bx, bxe] = boxes[i];
      font(c, 12, ctx, '700'); say(c, fitText(c, e.when, bxe - bx - 4), bx, ly - 6, col);
      font(c, 11, ctx); say(c, fitText(c, e.text, bxe - bx - 4), bx, ly + 7, ink);
    });
    if (p.errors.length) { font(c, 11, ctx); say(c, (l === 'sv' ? 'Förstås inte, rad ' : 'Not understood, line ') + p.errors.slice(0, 6).map(e => e.line).join(', '), it.x + 14, it.y + it.h - 12, ctx.col('#e03131')); }
    c.restore();
  },
};

// ---------------------------------------------------------------- Cornell notes
const cornellKind = {
  id: 'learn.cornell', pack: 'learn', version: 1, label: L('Cornell notes', 'Cornell-anteckningar'),
  defaults: () => ({ w: 560, h: 420, data: { title: 'Photosynthesis', cues: 'What goes in?\nWhat comes out?\nWhere does it happen?', notes: 'Plants turn light, water and carbon dioxide into sugar and oxygen.\n6 CO2 + 6 H2O → C6H12O6 + 6 O2\nIt happens in the chloroplasts, mostly in the leaves.', summary: 'Plants store the energy of sunlight as sugar and give off oxygen.' } }),
  fields: [
    { row: 0, key: 'title', type: 'text', maxLength: 80, label: L('Topic', 'Ämne') },
    { row: 1, key: 'cues', type: 'textarea', maxLength: 3000, rows: 4, label: L('Questions and key words (left)', 'Frågor och nyckelord (vänster)') },
    { row: 1, key: 'notes', type: 'textarea', maxLength: 8000, rows: 6, label: L('Notes (right)', 'Anteckningar (höger)') },
    { row: 2, key: 'summary', type: 'textarea', maxLength: 2000, rows: 3, label: L('Summary (bottom)', 'Sammanfattning (nederst)') },
  ],
  validate: d => (d.title == null || str(d.title, 80)) && (d.cues == null || str(d.cues, 3000)) && (d.notes == null || str(d.notes, 8000)) && (d.summary == null || str(d.summary, 2000)),
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), ink = ctx.col('#212529'), mid = ctx.col('#868e96'), red = ctx.col('#e03131'), rule = ctx.col('#e7f5ff');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const head = 40, sumH = Math.max(60, it.h * 0.22), cueW = Math.max(80, it.w * 0.3), x = it.x, y = it.y, lh = 20;
    font(c, 17, ctx, '700'); say(c, fitText(c, d.title || '', it.w - 28), x + 14, y + 22, ink);
    // ruled paper
    c.strokeStyle = rule; c.lineWidth = 1;
    for (let ry = y + head + lh; ry < y + it.h - sumH; ry += lh) { c.beginPath(); c.moveTo(x + 1, ry); c.lineTo(x + it.w - 1, ry); c.stroke(); }
    c.strokeStyle = ctx.col('#adb5bd'); c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y + head); c.lineTo(x + it.w, y + head); c.moveTo(x, y + it.h - sumH); c.lineTo(x + it.w, y + it.h - sumH); c.stroke();
    c.strokeStyle = red; c.beginPath(); c.moveTo(x + cueW, y + head); c.lineTo(x + cueW, y + it.h - sumH); c.stroke();
    const rows = Math.max(1, Math.floor((it.h - sumH - head - 6) / lh));
    font(c, 12, ctx, '600'); wrap(c, d.cues, cueW - 20, rows).forEach((ln, i) => say(c, ln, x + 10, y + head + lh * i + lh / 2 + 1, ctx.col('#1864ab')));
    font(c, 12, ctx); wrap(c, d.notes, it.w - cueW - 20, rows).forEach((ln, i) => say(c, ln, x + cueW + 10, y + head + lh * i + lh / 2 + 1, ink));
    font(c, 10, ctx, '700'); say(c, l === 'sv' ? 'SAMMANFATTNING' : 'SUMMARY', x + 10, y + it.h - sumH + 12, mid);
    font(c, 12, ctx); wrap(c, d.summary, it.w - 20, Math.max(1, Math.floor((sumH - 26) / 17))).forEach((ln, i) => say(c, ln, x + 10, y + it.h - sumH + 30 + i * 17, ink));
    c.restore();
  },
};

export const KINDS = [cardsKind, timelineKind, cornellKind];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
