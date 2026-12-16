// Notes and boards (M20): a note links a board with a line of its own, [▦ Title](ping-board:ID), shown as a card.
// And either one can be turned into the other. Pure functions: no browser code, unit-tested in Node
// (tests/notes.boards.test.mjs).
import { parseMarkdown, BOARD_REF_RE, boardRefText } from './markdown.mjs';

export { BOARD_REF_RE, boardRefText };
// Every board a note links to, in order, once each.
export function boardRefs(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) { const m = line.trim().match(BOARD_REF_RE); if (m && !out.includes(m[2])) out.push(m[2]); }
  return out;
}

const TEXT_MAX = 2000;
const cut = s => (s.length > TEXT_MAX ? s.slice(0, TEXT_MAX - 1) + '…' : s);
const FILLS = ['#fff3a3', '#cfe5ff', '#ffd1e1', '#ffd8a8', '#e5d4ff'];   // no green: green means ticked
const COLS = ['#f8f9fa', '#f1f3f5'];

// A board from a note: the note's first heading is the board's title; every other heading makes a column, with a
// sticky note for each paragraph, list item, table row and code block under it. Things before the first heading go in
// a first column with no name. Ticked checklist items are green. Pictures and board links are left out.
// rid() makes ids; returns { title, items }.
export function boardFromNote(text, { rid, author = null, untitled = '' } = {}) {
  const doc = parseMarkdown(String(text || ''));
  let title = '';
  const sections = [];
  let cur = null;
  const section = name => { cur = { name, notes: [] }; sections.push(cur); };
  const add = (s, done) => { s = s.replace(/\s+\n/g, '\n').trim(); if (s) { if (!cur) section(''); cur.notes.push({ text: cut(s), done }); } };
  const textOf = n => {
    let s = '';
    n.descendants(c => { if (c.isText) s += c.text; else if (c.type.name === 'hard_break') s += '\n'; else if (c.type.name === 'image') s += c.attrs.alt ? '🖼 ' + c.attrs.alt : ''; return true; });
    return s;
  };
  const listItems = (list, depth) => list.forEach(li => {
    li.forEach(c => {
      if (c.type.name === 'paragraph') add(('  '.repeat(depth)) + textOf(c), li.attrs.checked === true);
      else if (c.type.name.endsWith('_list')) listItems(c, depth + 1);
    });
  });
  doc.forEach(n => {
    const kind = n.type.name;
    if (kind === 'heading') { const s = textOf(n).trim(); if (!title && !sections.length) title = s; else section(s); return; }
    if (kind === 'paragraph') { const s = textOf(n); if (BOARD_REF_RE.test(s.trim())) return; add(s); return; }
    if (kind === 'bullet_list' || kind === 'ordered_list') { listItems(n, 0); return; }
    if (kind === 'blockquote') { add(textOf(n)); return; }
    if (kind === 'code_block') { add(n.textContent); return; }
    if (kind === 'table') { n.forEach((row, i) => { if (i) add([...Array(row.childCount).keys()].map(k => textOf(row.child(k)).trim()).filter(Boolean).join(' · ')); }); return; }
  });
  if (!title) { const first = sections[0] && sections[0].notes[0]; title = first && !sections[0].name ? first.text.split('\n')[0].slice(0, 80) : untitled; }

  // Layout: columns side by side, a title above them.
  const items = [], W = 220, SW = 190, gap = 30, pad = 15, head = 50;
  let z = 1, x = 0;
  const put = o => { const it = Object.assign({ id: rid(), z: z++, author, stroke: '#1e1e1e', sw: 2 }, o); items.push(it); return it; };
  put({ type: 'text', x: 0, y: -80, w: 700, h: 44, text: title, fs: 30 });
  const colItems = [];
  sections.forEach((sec, i) => {
    let y = head;
    const stickies = sec.notes.map((nt, k) => {
      const lines = nt.text.split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 22)), 0);
      const h = Math.min(320, Math.max(90, 26 + lines * 21));
      const it = { type: 'sticky', x: x + pad, y, w: SW, h, fill: nt.done ? '#c9f2c7' : FILLS[i % FILLS.length], text: nt.text, fs: 16 };
      y += h + 12;
      return it;
    });
    const H = Math.max(200, y + pad - 12);
    colItems.push({ frame: { type: 'rect', x, y: 0, w: W, h: H, fill: COLS[i % 2], text: sec.name, fs: 20, align: 'top', stroke: '#adb5bd' }, stickies });
    x += W + gap;
  });
  for (const c of colItems) put(c.frame);           // columns first, so the stickies are on top
  for (const c of colItems) for (const s of c.stickies) put(s);
  return { title, items };
}

// A note from a board's text: the board's title as the heading and a link back to the board; then every shape with
// text that holds other things (a column, a frame) as a heading with what is in it, top to bottom, as a list; then
// the rest (under "Other" when there are frames). Connections between named shapes are listed, and votes are counted.
export function noteFromBoard(board, { link = true, words = {} } = {}) {
  const W = Object.assign({ other: 'Other', links: 'Connections', votes: n => n + (n === 1 ? ' vote' : ' votes') }, words);
  const items = Object.values((board && board.items) || {}).filter(it => it && !it.hidden);
  const txt = it => (typeof it.text === 'string' ? it.text.trim() : '');
  const isShape = it => ['rect', 'ellipse', 'diamond', 'triangle'].includes(it.type);
  const box = it => (typeof it.x === 'number' ? { x: it.x, y: it.y, w: it.w || 0, h: it.h || 0 } : null);
  const textual = items.filter(it => (it.type === 'sticky' || it.type === 'text' || isShape(it)) && txt(it) && box(it));
  const center = it => [it.x + it.w / 2, it.y + it.h / 2];
  const holds = (a, b) => { const [cx, cy] = center(b); return a !== b && cx > a.x && cx < a.x + a.w && cy > a.y && cy < a.y + a.h && a.w * a.h > b.w * b.h; };
  const containers = textual.filter(a => isShape(a) && textual.some(b => holds(a, b)));
  const byPlace = (a, b) => (Math.round(a.y / 40) - Math.round(b.y / 40)) || (a.x - b.x) || (a.y - b.y);
  const title = String((board && board.title) || '').trim();
  const owner = it => containers.filter(c => holds(c, it)).sort((a, b) => a.w * a.h - b.w * b.h)[0] || null;   // the smallest frame around it
  const line = it => {
    const v = Object.values(it.votes || {}).reduce((a, b) => a + b, 0);
    const [first, ...more] = txt(it).split('\n').map(s => s.trim()).filter(Boolean);
    return '- ' + first + (v ? ' (' + W.votes(v) + ')' : '') + more.map(m => '\n  ' + m).join('');
  };
  const out = [];
  if (title) out.push('# ' + title);
  if (link && board && board.id) out.push(boardRefText(board.id, title));
  const loose = textual.filter(it => !containers.includes(it) && !owner(it) && !(it.type === 'text' && txt(it) === title)).sort(byPlace);
  const groups = containers.filter(c => !owner(c)).sort(byPlace);
  const section = (c, level) => {
    out.push('#'.repeat(Math.min(6, level)) + ' ' + txt(c).split('\n')[0]);
    const inside = textual.filter(it => owner(it) === c).sort(byPlace);
    const lines = inside.filter(it => !containers.includes(it)).map(line);
    if (lines.length) out.push(lines.join('\n'));
    for (const sub of inside.filter(it => containers.includes(it))) section(sub, level + 1);
  };
  for (const g of groups) section(g, 2);
  if (loose.length) { if (groups.length) out.push('## ' + W.other); out.push(loose.map(line).join('\n')); }
  const named = new Map(textual.map(it => [it.id, txt(it).split('\n')[0]]));
  const links = items.filter(it => (it.type === 'arrow' || it.type === 'line') && named.has(it.from) && named.has(it.to))
    .map(it => `- ${named.get(it.from)} ${it.type === 'arrow' ? '→' : '—'} ${named.get(it.to)}${txt(it) ? ' (' + txt(it) + ')' : ''}`);
  if (links.length) out.push('## ' + W.links, links.join('\n'));
  return out.join('\n\n');
}
