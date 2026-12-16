// The Software & Systems pack: code with syntax colours, sequence diagrams and UML class boxes / database tables,
// all written as plain text in the object's settings and drawn on the board. Nothing here ever runs the code.
import { tokenize, parseLines, LANGS, LANG_NAMES } from '../../code/highlight.mjs';
import * as seq from '../../code/sequence.mjs';
import { parseClass, parseTable, layoutClass, layoutTable } from '../../code/uml.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const hex = v => v == null || /^#[0-9a-f]{6}$/i.test(v);
const intIn = (v, a, b) => v == null || (Number.isInteger(v) && v >= a && v <= b);
export const MONO = 'ui-monospace, "Cascadia Mono", Consolas, "SF Mono", Menlo, monospace';
const MONO_W = 0.6;                          // a monospace character is about 0.6 em wide (for sizing before drawing)
const MAX_CODE = 20000, MAX_TEXT = 6000;

function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function font(c, px, fam, style = '') { c.font = `${style ? style + ' ' : ''}${px}px ${fam}`; }
function say(c, s, x, y, color, align = 'left', base = 'alphabetic') { c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); }
// the page's measure (sans) for layouts; bold text is a little wider
const measurer = (c, ctx) => (s, px, italic, bold) => {
  if (ctx.measure && !bold) return ctx.measure(s, px, italic);
  font(c, px, ctx.font, [italic ? 'italic' : '', bold ? '700' : ''].filter(Boolean).join(' ')); return c.measureText(s).width;
};
// when there is no canvas (sizing a new object), an estimate
const estimate = (s, px, italic, bold) => String(s).length * px * (bold ? 0.6 : 0.55);

// ---------------------------------------------------------------- code
const COLORS = { kw: '#cf222e', type: '#953800', fn: '#8250df', str: '#0a3069', num: '#0550ae', com: '#6e7781', op: '#cf222e', meta: '#8250df', tag: '#116329', attr: '#0550ae', var: '#953800', plain: '#1f2328' };
const LANG_LABELS = { en: LANG_NAMES, sv: Object.assign({}, LANG_NAMES, { plain: 'Text', sh: 'Skal (shell)' }) };
const lineCount = s => String(s || '').split('\n').length;
const codeLines = s => String(s || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
function codeBox(d) {
  const size = d.size || 14, lines = codeLines(d.code).split('\n').slice(0, 400), lh = Math.round(size * 1.5);
  const gutter = d.numbers === false ? 0 : Math.ceil(String(lines.length).length * size * MONO_W + size * 1.2);
  const head = d.title ? Math.round(size * 2.1) : 0;
  const longest = Math.max(10, ...lines.map(l => l.length));
  return { size, lh, gutter, head, lines, w: Math.ceil(Math.min(2400, gutter + longest * size * MONO_W + size * 2)), h: Math.ceil(head + lines.length * lh + size * 1.2) };
}
const code = {
  id: 'code.block', pack: 'code', version: 1, label: L('Code', 'Kod'),
  defaults: () => ({ w: 420, h: 200, data: { code: 'function greet(name) {\n  // say hello\n  return `Hello, ${name}!`;\n}', lang: 'js', title: '', size: 14, numbers: true, mark: '' } }),
  fields: [
    { row: 0, key: 'lang', type: 'select', options: LANGS, labels: LANG_LABELS, label: L('Language', 'Språk') },
    { row: 0, key: 'title', type: 'text', maxLength: 80, label: L('File name', 'Filnamn') },
    { row: 0, key: 'mark', type: 'text', maxLength: 60, label: L('Highlight lines', 'Markera rader') },
    { row: 1, key: 'code', type: 'textarea', maxLength: MAX_CODE, code: true, rows: 8, label: L('Code', 'Kod') },
    { row: 2, key: 'size', type: 'number', min: 8, max: 40, int: true, slider: true, label: L('Size', 'Storlek') },
    { row: 2, key: 'numbers', type: 'bool', label: L('Line numbers', 'Radnummer') },
  ],
  validate: d => (d.code == null || str(d.code, MAX_CODE)) && (d.lang == null || LANGS.includes(d.lang)) && (d.title == null || str(d.title, 80)) && (d.mark == null || str(d.mark, 60)) &&
    intIn(d.size, 8, 40) && (d.numbers == null || typeof d.numbers === 'boolean'),
  fitKeys: ['code', 'lang', 'size', 'numbers', 'title'], fitAnchor: 'topleft',
  fit(it) { const b = codeBox(it.data); return { w: Math.max(160, b.w), h: Math.max(48, b.h) }; },
  draw(c, it, ctx) {
    const d = it.data, b = codeBox(d), size = b.size, marks = parseLines(d.mark, 400);
    c.save();
    c.fillStyle = ctx.col('#f6f8fa'); c.strokeStyle = ctx.col('#d0d7de'); c.lineWidth = 1.2; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke();
    c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    if (b.head) {
      c.fillStyle = ctx.col('#eaeef2'); c.fillRect(it.x, it.y, it.w, b.head);
      c.strokeStyle = ctx.col('#d0d7de'); c.beginPath(); c.moveTo(it.x, it.y + b.head); c.lineTo(it.x + it.w, it.y + b.head); c.stroke();
      font(c, Math.round(size * 0.9), ctx.font, '600'); say(c, d.title, it.x + size * 0.8, it.y + b.head / 2, ctx.col('#57606a'), 'left', 'middle');
    }
    const lines = tokenize(b.lines.join('\n'), d.lang || 'plain'), top = it.y + b.head + size * 0.6;
    for (let n = 0; n < lines.length; n++) {
      const y = top + n * b.lh; if (y > it.y + it.h) break;
      if (marks.has(n + 1)) { c.fillStyle = ctx.col('#fff8c5'); c.fillRect(it.x + 1, y, it.w - 2, b.lh); }
      if (b.gutter) { font(c, size, MONO); say(c, String(n + 1), it.x + b.gutter - size * 0.6, y + b.lh / 2, ctx.col('#8c959f'), 'right', 'middle'); }
      let x = it.x + b.gutter + size * 0.6;
      for (const tk of lines[n]) {
        font(c, size, MONO, tk.t === 'com' ? 'italic' : tk.t === 'kw' ? '600' : '');
        say(c, tk.s, x, y + b.lh / 2, ctx.col(COLORS[tk.t] || COLORS.plain), 'left', 'middle');
        x += c.measureText(tk.s).width; if (x > it.x + it.w) break;
      }
    }
    if (lineCount(d.code) > 400) { font(c, size * 0.85, ctx.font, 'italic'); say(c, `… ${lineCount(d.code) - 400}`, it.x + it.w - 8, it.y + it.h - 6, ctx.col('#8c959f'), 'right'); }
    c.restore();
  },
};

// ---------------------------------------------------------------- sequence diagram
const SEQ_DEFAULT = 'title: Log in\nactor U as User\nparticipant App\nparticipant API\nU -> App: email + password\nApp -> API: POST /login\nAPI -> API: check password\nAPI --> App: token\nApp --> U: welcome!';
const seqModel = new Map();
function seqLayout(d, measure) {
  const key = (d.size || 14) + '|' + (d.text || '');
  if (measure === estimate && seqModel.has(key)) return seqModel.get(key);
  const m = seq.parse(d.text), g = seq.layout(m, measure, d.size || 14);
  const r = { m, g, errH: m.errors.length ? Math.min(3, m.errors.length) * g.lh + g.size * 0.6 : 0 };
  if (measure === estimate) { if (seqModel.size > 50) seqModel.clear(); seqModel.set(key, r); }
  return r;
}
function arrowHead(c, x, y, dir, size, open) {
  const k = size * 0.55;
  c.beginPath(); c.moveTo(x - dir * k, y - k * 0.6); c.lineTo(x, y); c.lineTo(x - dir * k, y + k * 0.6);
  if (open) c.stroke(); else { c.closePath(); c.fill(); }
}
const sequence = {
  id: 'code.sequence', pack: 'code', version: 1, label: L('Sequence diagram', 'Sekvensdiagram'),
  defaults: () => ({ w: 560, h: 380, data: { text: SEQ_DEFAULT, size: 14 } }),
  fields: [
    { row: 0, key: 'text', type: 'textarea', maxLength: MAX_TEXT, code: true, rows: 9, help: true, label: L('Diagram (A -> B: message)', 'Diagram (A -> B: meddelande)') },
    { row: 1, key: 'size', type: 'number', min: 9, max: 32, int: true, slider: true, label: L('Size', 'Storlek') },
  ],
  validate: d => (d.text == null || str(d.text, MAX_TEXT)) && intIn(d.size, 9, 32),
  fitKeys: ['text', 'size'], fitAnchor: 'topleft',
  fit(it, measure) { const { g, errH } = seqLayout(it.data, measure ? (s, px) => measure(s, px) : estimate); return { w: Math.max(160, g.w + 16), h: Math.max(80, g.h + errH + 16) }; },
  draw(c, it, ctx) {
    const d = it.data, { m, g, errH } = seqLayout(d, measurer(c, ctx)), ink = ctx.col('#1f2328'), mid = ctx.col('#57606a'), size = g.size;
    c.save();
    c.fillStyle = ctx.bg; c.strokeStyle = ctx.col('#d0d7de'); c.lineWidth = 1; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke();
    c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const k = Math.min(1, (it.w - 16) / Math.max(1, g.w), (it.h - 16 - errH) / Math.max(1, g.h));         // shrink to fit, never grow
    c.translate(it.x + 8, it.y + 8); c.scale(k, k);
    if (g.title) { font(c, Math.round(size * 1.1), ctx.font, '700'); say(c, g.title, g.w / 2, g.lh, ink, 'center', 'middle'); }
    const boxY = g.top, lifeTop = boxY + g.boxH;
    // lifelines
    c.strokeStyle = ctx.col('#8c959f'); c.lineWidth = 1; c.setLineDash([5, 4]);
    for (const col of g.cols) { c.beginPath(); c.moveTo(col.x, lifeTop); c.lineTo(col.x, g.h - size * 0.3); c.stroke(); }
    c.setLineDash([]);
    // participants (actors as stick figures)
    for (const col of g.cols) {
      if (col.kind === 'actor') {
        const cx = col.x, top = boxY + 1, fig = g.boxH - size * 1.25, r = fig * 0.17;           // the figure above, the name below
        c.strokeStyle = ink; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, top + r, r, 0, Math.PI * 2);
        c.moveTo(cx, top + 2 * r); c.lineTo(cx, top + fig * 0.68); c.moveTo(cx - r * 1.7, top + fig * 0.45); c.lineTo(cx + r * 1.7, top + fig * 0.45);
        c.moveTo(cx, top + fig * 0.68); c.lineTo(cx - r * 1.4, top + fig); c.moveTo(cx, top + fig * 0.68); c.lineTo(cx + r * 1.4, top + fig); c.stroke();
        font(c, size, ctx.font, '600'); say(c, col.label, cx, boxY + g.boxH - 1, ink, 'center', 'bottom');
      } else {
        c.fillStyle = ctx.col('#ddf4ff'); c.strokeStyle = ctx.col('#54aeff'); c.lineWidth = 1.5; rrect(c, col.x - col.w / 2, boxY, col.w, g.boxH, 6); c.fill(); c.stroke();
        font(c, size, ctx.font, '600'); say(c, col.label, col.x, boxY + g.boxH / 2, ink, 'center', 'middle');
      }
    }
    // steps
    for (const s of g.items) {
      font(c, size, ctx.font);
      if (s.type === 'msg' || s.type === 'self') {
        c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.5; c.setLineDash(s.dashed ? [6, 4] : []);
        if (s.type === 'msg') {
          c.beginPath(); c.moveTo(s.x1, s.y); c.lineTo(s.x2, s.y); c.stroke(); c.setLineDash([]);
          arrowHead(c, s.x2, s.y, Math.sign(s.x2 - s.x1) || 1, size, s.open);
          s.text.forEach((t, i) => say(c, t, (s.x1 + s.x2) / 2, s.y - size * 0.35 - (s.text.length - 1 - i) * g.lh, ink, 'center', 'bottom'));
        } else {
          c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x + s.w, s.y); c.lineTo(s.x + s.w, s.y + s.h); c.lineTo(s.x + 2, s.y + s.h); c.stroke(); c.setLineDash([]);
          arrowHead(c, s.x, s.y + s.h, -1, size, s.open);
          s.text.forEach((t, i) => say(c, t, s.x + s.w + size * 0.4, s.y - size * 0.35 - (s.text.length - 1 - i) * g.lh + s.h / 2, ink, 'left', 'bottom'));
        }
      } else if (s.type === 'note') {
        c.fillStyle = ctx.col('#fff8c5'); c.strokeStyle = ctx.col('#d4a72c'); c.lineWidth = 1; c.fillRect(s.x, s.y, s.w, s.h); c.strokeRect(s.x, s.y, s.w, s.h);
        s.text.forEach((t, i) => say(c, t, s.x + s.w / 2, s.y + size * 0.4 + g.lh * (i + 0.5), ink, 'center', 'middle'));
      } else if (s.type === 'divider') {
        c.strokeStyle = mid; c.lineWidth = 1; c.beginPath(); c.moveTo(0, s.y); c.lineTo(g.w, s.y); c.stroke();
        if (s.text) { font(c, size * 0.9, ctx.font, '600'); const w = c.measureText(s.text).width + size; c.fillStyle = ctx.bg; c.fillRect(g.w / 2 - w / 2, s.y - g.lh / 2, w, g.lh); say(c, s.text, g.w / 2, s.y, mid, 'center', 'middle'); }
      } else if (s.type === 'space') {
        font(c, size, ctx.font); for (const col of g.cols) say(c, '⋮', col.x, s.y + size, mid, 'center', 'middle');
      }
    }
    c.restore();
    if (m.errors.length) {
      font(c, 12, ctx.font); const red = ctx.col('#cf222e'), sv = ctx.locale === 'sv';
      m.errors.slice(0, 3).forEach((e, i) => say(c, (sv ? `Rad ${e.line}: ` : `Line ${e.line}: `) + (sv ? { 'not understood': 'förstås inte', 'too many participants': 'för många deltagare', 'too many steps': 'för många steg', 'note without a participant': 'anteckning utan deltagare' }[e.msg] || e.msg : e.msg),
        it.x + 10, it.y + it.h - 8 - (Math.min(3, m.errors.length) - 1 - i) * 16, red));
    }
  },
};

// ---------------------------------------------------------------- UML class or database table
const CLASS_DEFAULT = '<<entity>> Order\n---\n- id: UUID\n- total: Money\n- status: Status\n---\n+ addItem(item: Item): void\n+ submit(): void\n+ static create(): Order';
const TABLE_DEFAULT = 'orders\nid uuid PK\ncustomer_id uuid FK\ntotal numeric(10,2) NN\nstatus text NN\ncreated_at timestamptz';
const klass = {
  id: 'code.class', pack: 'code', version: 1, label: L('Class / table', 'Klass / tabell'),
  defaults: () => ({ w: 260, h: 220, data: { mode: 'class', text: CLASS_DEFAULT, size: 14, color: '#0969da' } }),
  fields: [
    { row: 0, key: 'mode', type: 'select', options: ['class', 'table'], labels: { en: { class: 'UML class', table: 'Database table' }, sv: { class: 'UML-klass', table: 'Databastabell' } }, label: L('Kind', 'Typ') },
    { row: 0, key: 'size', type: 'number', min: 9, max: 32, int: true, slider: true, label: L('Size', 'Storlek') },
    { row: 0, key: 'color', type: 'color', label: L('Colour', 'Färg') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, code: true, rows: 8, when: { mode: ['class'] }, label: L('Name, then members (--- between parts)', 'Namn, sedan medlemmar (--- mellan delarna)') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, code: true, rows: 8, when: { mode: ['table'] }, label: L('Table name, then "column type PK/FK"', 'Tabellnamn, sedan "kolumn typ PK/FK"') },
  ],
  validate: d => (d.mode == null || d.mode === 'class' || d.mode === 'table') && (d.text == null || str(d.text, MAX_TEXT)) && intIn(d.size, 9, 32) && hex(d.color),
  fitKeys: ['text', 'size', 'mode'], fitAnchor: 'topleft',
  // switching to a table with the class example still in place gives the table example (and back), so the user sees how to write it
  change(it, key) {
    if (key !== 'mode') return;
    if (it.data.mode === 'table' && it.data.text === CLASS_DEFAULT) it.data.text = TABLE_DEFAULT;
    else if (it.data.mode === 'class' && it.data.text === TABLE_DEFAULT) it.data.text = CLASS_DEFAULT;
  },
  fit(it, measure) {
    const ms = measure ? (s, px, italic, bold) => measure(s, px, italic) * (bold ? 1.08 : 1) : estimate, d = it.data;
    const g = d.mode === 'table' ? layoutTable(parseTable(d.text), ms, d.size || 14) : layoutClass(parseClass(d.text), ms, d.size || 14);
    return { w: Math.max(100, g.w + 4), h: Math.max(48, g.h + 2) };
  },
  draw(c, it, ctx) {
    const d = it.data, size = d.size || 14, ink = ctx.col('#1f2328'), accent = ctx.col(d.color || '#0969da'), line = ctx.col('#8c959f');
    c.save();
    c.fillStyle = ctx.bg; c.strokeStyle = accent; c.lineWidth = 1.6; rrect(c, it.x, it.y, it.w, it.h, 6); c.fill(); c.stroke();
    c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const ms = measurer(c, ctx);
    if (d.mode === 'table') {
      const m = parseTable(d.text), g = layoutTable(m, ms, size);
      c.fillStyle = accent; c.fillRect(it.x, it.y, it.w, g.lh + g.pad / 2);
      font(c, size, ctx.font, '700'); say(c, m.name, it.x + it.w / 2, it.y + (g.lh + g.pad / 2) / 2, ctx.col('#ffffff'), 'center', 'middle');
      m.cols.forEach((col, i) => {
        const y = it.y + g.lh + g.pad / 2 + g.pad / 2 + i * g.lh + g.lh / 2;
        if (i) { c.strokeStyle = ctx.col('#eaeef2'); c.lineWidth = 1; c.beginPath(); c.moveTo(it.x + 4, y - g.lh / 2); c.lineTo(it.x + it.w - 4, y - g.lh / 2); c.stroke(); }
        if (col.pk || col.fk) { font(c, Math.round(size * 0.7), ctx.font, '700'); say(c, col.pk ? 'PK' : 'FK', it.x + g.pad, y, col.pk ? ctx.col('#9a6700') : accent, 'left', 'middle'); }
        font(c, size, ctx.font, col.pk ? '700' : ''); say(c, col.name, it.x + g.pad + g.key, y, ink, 'left', 'middle');
        font(c, Math.round(size * 0.9), ctx.font); say(c, [col.type, ...col.flags].filter(Boolean).join(' '), it.x + it.w - g.pad, y, ctx.col('#57606a'), 'right', 'middle');
      });
    } else {
      const m = parseClass(d.text), g = layoutClass(m, ms, size);
      c.save(); c.globalAlpha = 0.12; c.fillStyle = accent; c.fillRect(it.x, it.y, it.w, g.headH); c.restore();
      let y = it.y + g.pad / 2;
      if (m.stereo) { font(c, Math.round(size * 0.85), ctx.font); say(c, '«' + m.stereo + '»', it.x + it.w / 2, y + g.lh / 2, ctx.col('#57606a'), 'center', 'middle'); y += g.lh; }
      font(c, size, ctx.font, (m.abstract ? 'italic ' : '') + '700'); say(c, m.name, it.x + it.w / 2, y + g.lh / 2, ink, 'center', 'middle');
      y = it.y + g.headH;
      m.sections.forEach((sec, k) => {
        c.strokeStyle = line; c.lineWidth = 1; c.beginPath(); c.moveTo(it.x, y); c.lineTo(it.x + it.w, y); c.stroke();
        let yy = y + g.pad / 2;
        for (const mem of sec) {
          font(c, size, ctx.font, mem.abstract ? 'italic' : ''); say(c, mem.text, it.x + g.pad, yy + g.lh / 2, ink, 'left', 'middle');
          if (mem.static) { const w = c.measureText(mem.text).width; c.strokeStyle = ink; c.beginPath(); c.moveTo(it.x + g.pad, yy + g.lh / 2 + size * 0.55); c.lineTo(it.x + g.pad + w, yy + g.lh / 2 + size * 0.55); c.stroke(); }
          yy += g.lh;
        }
        y += g.secH[k];
      });
    }
    c.restore();
  },
};

export const KINDS = [code, sequence, klass];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
