// A note's Markdown <-> the editor's document. The dialect is the one the app has always shown (renderMarkdown in
// index.html): # headings, - lists, - [ ] checklists, 1. lists, > quotes, ``` code (```flow diagrams), | tables |,
// ---, **bold**, *italic* / _italic_, ~~struck~~, `code`, [links](https://…), bare addresses, ![pictures](ping-img:id)
// and \ escapes. Inside a paragraph a line break is a line break. Two extra things, which older apps show as plain
// lines: lines indented by two spaces continue a list item, and each extra blank line between parts is an empty
// paragraph, so the spacing you typed comes back.
//
// parseMarkdown(text) -> doc, serializeMarkdown(doc) -> text. Pure: no DOM, so it is tested in Node.
import { schema } from './schema.mjs';

export const URL_RE = /\bhttps?:\/\/(?:[^\s<>"'`()[\]\u0000-\u0003]|\([^\s<>"'`()\u0000-\u0003]*\))*(?:[^\s<>"'`()[\]\u0000-\u0003.,;:!?]|\([^\s<>"'`()\u0000-\u0003]*\))/g;
const IMG_RE = /!\[([^\]]*)\]\((ping-img:[\w-]+|https?:\/\/(?:[^()\s\u0000-\u0003]|\([^()\s\u0000-\u0003]*\))+)\)/g;
const LINK_RE = /\[([^\]]+)\]\((https?:\/\/(?:[^()\s\u0000-\u0003]|\([^()\s\u0000-\u0003]*\))+)\)/g;
const ESC_RE = /\\([\\`*_{}[\]()#+\-.!|~<>])/g;
const CTRL = /[\u0000-\u0004\u0010-\u0015]/g;
const M = schema.marks;

// ---------------------------------------------------------------- inline: text -> nodes
// The same steps, in the same order, as inlineMd in index.html, with marks instead of HTML tags.
export function parseInline(text) {
  const codes = [], escs = [], imgs = [], links = [], urls = [];
  let s = String(text).replace(CTRL, '');
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(ESC_RE, (_, c) => { escs.push(c); return `\u0004${escs.length - 1}\u0004`; });
  s = s.replace(IMG_RE, (_, a, u) => { imgs.push([a, u]); return `\u0002${imgs.length - 1}\u0002`; });
  s = s.replace(LINK_RE, (_, t, u) => { links.push([t, u]); return `\u0001${links.length - 1}\u0001`; });
  s = s.replace(URL_RE, u => { urls.push(u); return `\u0003${urls.length - 1}\u0003`; });
  s = s.replace(/\*\*([^*]+)\*\*/g, '\u0010$1\u0011').replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1\u0012$2\u0013')
    .replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1\u0012$2\u0013').replace(/~~([^~]+)~~/g, '\u0014$1\u0015');
  const out = [], on = { strong: 0, em: 0, strike: 0 };
  const marksWith = extra => {
    let set = [];
    for (const k of ['strong', 'em', 'strike']) if (on[k] > 0) set = M[k].create().addToSet(set);
    for (const m of extra) set = m.addToSet(set);
    return set;
  };
  const push = (t, extra = []) => { if (t) out.push(schema.text(t, marksWith(extra))); };
  // plain text that may hold code and escape placeholders (link text, picture text)
  const restore = (t, extra) => {
    const parts = t.split(/(\u0000\d+\u0000|\u0004\d+\u0004)/);
    let buf = '';
    for (const p of parts) {
      if (/^\u0000\d+\u0000$/.test(p)) { push(buf, extra); buf = ''; push(codes[+p.slice(1, -1)], [...extra, M.code.create()]); }
      else if (/^\u0004\d+\u0004$/.test(p)) buf += escs[+p.slice(1, -1)];
      else buf += p.replace(/[\u0010-\u0015]/g, '');
    }
    push(buf, extra);
  };
  const plain = t => t.replace(/\u0000(\d+)\u0000/g, (_, k) => '`' + codes[k] + '`').replace(/\u0004(\d+)\u0004/g, (_, k) => escs[k]).replace(/[\u0010-\u0015]/g, '');
  let buf = '';
  const flush = () => { push(buf); buf = ''; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c >= '\u0010' && c <= '\u0015') {
      flush();
      const k = ['strong', 'strong', 'em', 'em', 'strike', 'strike'][c.charCodeAt(0) - 0x10];
      on[k] += (c.charCodeAt(0) - 0x10) % 2 === 0 ? 1 : -1;
      continue;
    }
    if (c >= '\u0000' && c <= '\u0004') {
      const end = s.indexOf(c, i + 1), n = +s.slice(i + 1, end); i = end;
      if (c === '\u0004') { buf += escs[n]; continue; }
      flush();
      if (c === '\u0000') push(codes[n], [M.code.create()]);
      else if (c === '\u0001') restore(links[n][0], [M.link.create({ href: links[n][1] })]);
      else if (c === '\u0002') { const a = plain(imgs[n][0]), w = a.match(/\|(\d{2,4})$/); out.push(schema.nodes.image.create({ src: imgs[n][1], alt: w ? a.slice(0, -w[0].length) : a, width: w ? Math.min(2000, +w[1]) : null }, null, marksWith([]))); }
      else if (c === '\u0003') push(urls[n]);
      continue;
    }
    buf += c;
  }
  flush();
  return out;
}

// ---------------------------------------------------------------- inline: nodes -> text
const ORDER = ['strong', 'em', 'strike', 'link', 'code'];
const rank = m => ORDER.indexOf(m.type.name);
const sameMark = (a, b) => a.type === b.type && (a.type !== M.link || a.attrs.href === b.attrs.href);
// What a line of inline nodes says, for comparing two of them: runs of text with the same marks, and pictures.
function signature(nodes) {
  const out = [];
  for (const n of nodes) {
    if (n.isText) {
      const key = n.marks.map(m => m.type.name + (m.attrs.href ? '=' + m.attrs.href : '')).sort().join(',');
      const last = out[out.length - 1];
      if (last && last[0] === 't' && last[2] === key) last[1] += n.text; else out.push(['t', n.text, key]);
    } else if (n.type.name === 'image') out.push(['i', n.attrs.src, n.attrs.alt, n.attrs.width]);
  }
  return JSON.stringify(out);
}
const hrefOut = h => h.replace(/\s/g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
function escapeText(t, table) {
  // web addresses keep their letters as they are (an escape inside one would cut it short)
  let out = '', last = 0;
  const esc = x => x.replace(table ? /[\\`*_[\]~|]/g : /[\\`*_[\]~]/g, '\\$&');
  for (const m of t.matchAll(URL_RE)) { out += esc(t.slice(last, m.index)) + m[0]; last = m.index + m[0].length; }
  return out + esc(t.slice(last));
}
function emit(nodes, escaping, table) {
  let out = '', open = [];
  const delim = (m, stack) => m.type === M.strong ? '**' : m.type === M.em ? (stack.some(x => x.type === M.strong) ? '_' : '*') : m.type === M.strike ? '~~' : m.type === M.code ? '`' : '';
  const close = n => {
    while (open.length > n) {
      const m = open.pop();
      out += m.type === M.link ? `](${hrefOut(m.attrs.href)})` : delim(m, open);
    }
  };
  for (const node of nodes) {
    const want = node.marks.filter(m => m.type !== M.code || !(node.isText && node.text.includes('`'))).slice().sort((a, b) => rank(a) - rank(b));
    let k = 0; while (k < open.length && k < want.length && sameMark(open[k], want[k])) k++;
    close(k);
    for (const m of want.slice(k)) { out += m.type === M.link ? '[' : delim(m, open); open.push(m); }
    if (node.isText) {
      const t = node.text.replace(CTRL, '');
      out += open.some(m => m.type === M.code) ? t : escaping ? escapeText(t, table) : table ? t.replace(/\|/g, '\\|') : t;
    } else if (node.type.name === 'image') out += `![${node.attrs.alt.replace(/[[\]\n|]/g, '')}${node.attrs.width ? '|' + node.attrs.width : ''}](${node.attrs.src})`;
  }
  close(0);
  return out;
}
// One line of inline nodes as Markdown: written plainly where that reads back the same, else with \ escapes.
export function serializeInline(nodes, table = false) {
  nodes = nodes.filter(n => n.isText || n.type.name === 'image');
  const plain = emit(nodes, false, table), sig = signature(nodes);
  if (signature(parseInline(plain)) === sig) return plain;
  return emit(nodes, true, table);
}

// ---------------------------------------------------------------- blocks
const FENCE = /^\s*```\s*([\w+#.-]*)(?:\s+([^`]*))?$/, FENCE_END = /^\s*```\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/, TABLE_SEP = /^\s*\|?\s*:?-{2,}/;
// A link to a board on a line of its own (M20): shown as a card. Brackets in the title would end it, so they turn round.
export const BOARD_REF_RE = /^\[([^\]\n]*)\]\(ping-board:([\w-]{1,64})\)$/;
export const boardRefText = (id, title) => `[${String(title || '').replace(/\[/g, '(').replace(/\]/g, ')').replace(/\s+/g, ' ').trim()}](ping-board:${id})`;
const HEADING = /^(#{1,6})\s+(.*)$/, HR = /^\s*([-*_])(?:\s*\1){2,}\s*$/, QUOTE = /^>\s?(.*)$/;
const TASK = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/, BULLET = /^\s*[-*+]\s+(.*)$/, ORDERED = /^\s*(\d{1,9})[.)]\s+(.*)$/;
const CONT = /^(?: {2,}|\t)\s*(\S.*)$/;
const cells = l => l.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1').split(/(?<!\\)\|/).map(c => c.trim());
const lineNodes = lines => { const out = []; lines.forEach((l, k) => { if (k) out.push(schema.nodes.hard_break.create()); out.push(...parseInline(l)); }); return out; };
const para = lines => schema.nodes.paragraph.create(null, lineNodes(lines));

// Where each top-level block of a parsed note came from: { lines, idx, start, end } (lines [start, end) of the text).
// Blocks are never changed in place, so a block that is still the same object when the note is written back is
// unchanged, and is written exactly as it was: editing one paragraph leaves every other line of the note alone.
const SOURCE = new WeakMap();
export function parseMarkdown(src) {
  const lines = String(src == null ? '' : src).replace(/\r\n?/g, '\n').split('\n'), N = schema.nodes;
  const blocks = [];
  let i = 0, blank = 0, paraLines = null, paraStart = 0, list = null, quote = null;
  const add = (node, start, end) => {
    const empties = blocks.length ? Math.max(0, blank - 1) : blank;
    for (let k = 0; k < empties; k++) { const e = N.paragraph.create(), at = start - empties + k; SOURCE.set(e, { lines, idx: blocks.length, start: at, end: at + 1 }); blocks.push(e); }
    SOURCE.set(node, { lines, idx: blocks.length, start, end: Math.min(end, lines.length) });
    blocks.push(node); blank = 0;
  };
  const flushPara = () => { if (paraLines) { const p = paraLines; paraLines = null; add(para(p), paraStart, paraStart + p.length); } };
  const closeList = () => {
    if (!list) return;
    const l = list; list = null;
    const items = l.items.map(it => N.list_item.create({ checked: l.type === 'ul' ? it.checked : null }, para(it.lines)));
    add(l.type === 'ul' ? N.bullet_list.create(null, items) : N.ordered_list.create({ start: l.start }, items), l.from, l.to);
  };
  const closeQuote = () => {
    if (!quote) return;
    const q = quote; quote = null;
    const ps = []; let cur = [];
    for (const l of q.lines) { if (l.trim()) cur.push(l); else if (cur.length) { ps.push(para(cur)); cur = []; } }
    if (cur.length || !ps.length) ps.push(para(cur));
    add(N.blockquote.create(null, ps), q.from, q.from + q.lines.length);
  };
  const closeAll = () => { flushPara(); closeList(); closeQuote(); };
  const item = (type, checked, text, start) => {
    flushPara(); closeQuote();
    if (!list || list.type !== type) { closeList(); list = { type, start, items: [], from: i }; }
    list.items.push({ checked, lines: [text] }); list.to = i + 1;
  };
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if ((m = line.match(FENCE))) {
      closeAll();
      const code = [], from = i; i++;
      while (i < lines.length && !FENCE_END.test(lines[i])) code.push(lines[i++]);
      i++;
      add(N.code_block.create({ lang: m[1] || '', info: (m[2] || '').trim() }, code.length && code.join('\n') ? schema.text(code.join('\n')) : null), from, i);
      continue;
    }
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      closeAll();
      const rows = [cells(line)], from = i; i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i])) rows.push(cells(lines[i++]));
      const w = Math.max(...rows.map(r => r.length));
      const row = (r, k) => N.table_row.create(null, Array.from({ length: w }, (_, c) => (k ? N.table_cell : N.table_header).create(null, para([r[c] || '']))));
      add(N.table.create(null, rows.map(row)), from, i);
      continue;
    }
    if ((m = line.trim().match(BOARD_REF_RE))) { closeAll(); add(N.board_ref.create({ id: m[2], title: m[1] }), i, i + 1); i++; continue; }
    if ((m = line.match(HEADING))) { closeAll(); add(N.heading.create({ level: m[1].length }, parseInline(m[2])), i, i + 1); i++; continue; }
    if (HR.test(line)) { closeAll(); add(N.horizontal_rule.create(), i, i + 1); i++; continue; }
    if ((m = line.match(QUOTE))) { flushPara(); closeList(); (quote = quote || { from: i, lines: [] }).lines.push(m[1]); i++; continue; }
    if ((m = line.match(TASK))) { item('ul', m[1] !== ' ', m[2], 1); i++; continue; }
    if ((m = line.match(BULLET))) { item('ul', null, m[1], 1); i++; continue; }
    if ((m = line.match(ORDERED))) { item('ol', null, m[2], +m[1]); i++; continue; }
    if (!line.trim()) { closeAll(); blank++; i++; continue; }
    if (list && (m = line.match(CONT))) { list.items[list.items.length - 1].lines.push(m[1]); list.to = i + 1; i++; continue; }
    closeList(); closeQuote();
    if (!paraLines) { paraLines = []; paraStart = i; }
    paraLines.push(line);
    i++;
  }
  closeAll();
  if (!blocks.length) blocks.push(N.paragraph.create());
  return N.doc.create(null, blocks);
}

// A line of a paragraph that would read as something else (a heading, a list, a quote, a code fence, a divider, a
// table) gets a \ in front of the sign that makes it so.
function guardLine(l) {
  if (/^\s*#{1,6}(\s|$)/.test(l) || /^\s*[-*+](\s|$)/.test(l) || /^\s*>/.test(l) || /^\s*```/.test(l) || HR.test(l) || TABLE_ROW.test(l))
    return l.replace(/^(\s*)(\S)/, '$1\\$2');
  return l.replace(/^(\s*\d{1,9})([.)])(\s)/, '$1\\$2$3');
}
// The lines of a text block (split at line breaks), each as Markdown.
function textLines(node, table) {
  const lines = [[]];
  node.forEach(ch => { if (ch.type.name === 'hard_break') lines.push([]); else lines[lines.length - 1].push(ch); });
  return lines.map(l => serializeInline(l, table));
}
function block(node) {
  const N = node.type.name;
  if (N === 'paragraph') return textLines(node).map(guardLine).join('\n');
  if (N === 'heading') return '#'.repeat(node.attrs.level) + ' ' + textLines(node).join(' ').trim();
  if (N === 'horizontal_rule') return '---';
  if (N === 'board_ref') return boardRefText(node.attrs.id, node.attrs.title);
  if (N === 'blockquote') {
    const ps = []; node.forEach(p => ps.push(textLines(p).map(l => (l ? '> ' + l : '>')).join('\n')));
    return ps.join('\n>\n');
  }
  if (N === 'code_block') {
    const head = '```' + (node.attrs.lang || '') + (node.attrs.info ? ' ' + node.attrs.info.replace(/`/g, '') : '');
    return head + '\n' + node.textContent + '\n```';
  }
  if (N === 'bullet_list' || N === 'ordered_list') {
    const out = []; let n = N === 'ordered_list' ? node.attrs.start || 1 : 0;
    node.forEach(li => {
      const ls = li.firstChild ? textLines(li.firstChild) : [''];
      const head = N === 'ordered_list' ? (n++) + '. ' : li.attrs.checked == null ? '- ' : li.attrs.checked ? '- [x] ' : '- [ ] ';
      const first = N === 'bullet_list' && li.attrs.checked == null ? ls[0].replace(/^\[([ xX])\]/, '\\[$1]') : ls[0];
      out.push(head + first, ...ls.slice(1).filter(l => l.trim()).map(l => '  ' + guardLine(l)));
    });
    return out.join('\n');
  }
  if (N === 'table') {
    const rows = [];
    node.forEach(row => { const r = []; row.forEach(cell => { for (let k = 0; k < (cell.attrs.colspan || 1); k++) r.push(k ? '' : cell.firstChild ? textLines(cell.firstChild, true).join(' ').trim() : ''); }); rows.push(r); });
    const w = Math.max(1, ...rows.map(r => r.length)), line = r => '| ' + Array.from({ length: w }, (_, k) => r[k] || '').join(' | ') + ' |';
    return [line(rows[0] || []), line(Array(w).fill('---')), ...rows.slice(1).map(line)].join('\n');
  }
  return node.textContent;
}
// Unchanged blocks next to each other are written as they were, with the lines between them. Where a changed block
// meets an unchanged one, the spacing that was there is kept if the two still read back as the same two blocks
// (a list right under its heading line stays right under it); otherwise they get a blank line between them.
export function serializeMarkdown(doc) {
  let out = '', pending = 0, prev = null;
  const own = (node, info) => (info ? info.lines.slice(info.start, info.end).join('\n') : block(node));
  doc.forEach(node => {
    const info = SOURCE.get(node), empty = node.type.name === 'paragraph' && !node.childCount;
    if (info && prev && prev.info && prev.info.lines === info.lines && prev.info.idx + 1 === info.idx && !pending) {
      out += '\n' + info.lines.slice(prev.info.end, info.end).join('\n');
      prev = { node, info, text: own(node, info) }; return;
    }
    if (empty && !info) { pending++; return; }
    const text = own(node, info);
    // after an empty line kept from the text (it is a blank line itself) one line break is enough
    let sep = prev && prev.info && prev.node.type.name === 'paragraph' && !prev.node.childCount ? '\n' : '\n\n';
    if (prev && !pending && !empty && !(prev.node.type.name === 'paragraph' && !prev.node.childCount)) {
      const g = prev.info ? gapAfter(prev.info) : info ? gapBefore(info) : null;
      if (g != null && g !== 1) {
        const cand = '\n' + '\n'.repeat(g), back = parseMarkdown(prev.text + cand + text);
        if (back.childCount === 2 && back.child(0).eq(prev.node) && back.child(1).eq(node)) sep = cand;
      }
    }
    out += (prev ? sep : '') + '\n'.repeat(pending) + text;
    pending = 0; prev = { node, info, text };
  });
  // blank lines at the very end stay when the last block is unchanged
  if (prev && prev.info && !pending) { const tail = prev.info.lines.slice(prev.info.end); if (tail.length && tail.every(l => !l.trim())) out += '\n' + tail.join('\n'); }
  return out;
}
// blank lines after / before a block in its text (up to the next / from the previous non-blank line)
function gapAfter(info) { let k = info.end, n = 0; while (k < info.lines.length && !info.lines[k].trim()) { k++; n++; } return k < info.lines.length ? n : null; }
function gapBefore(info) { let k = info.start - 1, n = 0; while (k >= 0 && !info.lines[k].trim()) { k--; n++; } return k >= 0 ? n : null; }
