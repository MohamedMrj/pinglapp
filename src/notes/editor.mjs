// The notes editor: the whole note as one formatted page you type in (ProseMirror). The note is still stored as
// Markdown (markdown.mjs); the page around it (index.html) gives it the app's own parts through `opts`: words,
// code colours, menus, pictures, reminders.
import { EditorState, TextSelection, Plugin, PluginKey, AllSelection } from 'prosemirror-state';
import { EditorView, Decoration, DecorationSet } from 'prosemirror-view';
import { Slice, Fragment } from 'prosemirror-model';
import { keymap } from 'prosemirror-keymap';
import { history, undo, redo, undoDepth } from 'prosemirror-history';
import { baseKeymap, toggleMark, setBlockType, wrapIn, lift, chainCommands, exitCode } from 'prosemirror-commands';
import { inputRules, InputRule, textblockTypeInputRule, wrappingInputRule } from 'prosemirror-inputrules';
import { splitListItem, liftListItem, wrapInList } from 'prosemirror-schema-list';
import { tableEditing, goToNextCell, addRowBefore, addRowAfter, addColumnBefore, addColumnAfter, deleteRow, deleteColumn, deleteTable, isInTable, fixTables } from 'prosemirror-tables';
import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import { schema } from './schema.mjs';
import { parseMarkdown, serializeMarkdown, URL_RE } from './markdown.mjs';

const N = schema.nodes, MK = schema.marks;
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) { if (k === 'text') el.textContent = v; else el.setAttribute(k, v === true ? '' : v); }
  for (const k of kids) el.append(k);
  return el;
};

// ---------------------------------------------------------------- text of a text block, with doc positions
// Each character of the block's inline content: text as itself, a line break as \n, a picture as ￼. mask(node)
// says which text to leave out (blanked with spaces, so positions still line up).
function blockText(block, pos, mask) {
  let s = '';
  block.forEach(ch => {
    if (ch.isText) s += mask && mask(ch) ? ' '.repeat(ch.text.length) : ch.text;
    else s += ch.type === N.hard_break ? '\n' : '￼';
  });
  return { text: s, start: pos + 1 };
}
const textblocks = doc => { const out = []; doc.descendants((n, pos) => { if (n.isTextblock) { out.push([n, pos]); return false; } return true; }); return out; };

// ---------------------------------------------------------------- decorations: #tags, web addresses, code words, find, placeholder
const TAG_RE = /(^|\s)#([\p{L}_][\p{L}\p{N}_\-/]*)/gu;
const findKey = new PluginKey('find');
function findPlugin() {
  return new Plugin({
    key: findKey,
    state: {
      init: () => ({ q: '', cur: 0, hits: [], deco: DecorationSet.empty }),
      apply(tr, st, _old, state) {
        const m = tr.getMeta(findKey);
        if (!m && !tr.docChanged) return st;
        const q = m && 'q' in m ? m.q : st.q;
        let cur = m && 'cur' in m ? m.cur : st.cur;
        const hits = [];
        if (q) {
          const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
          for (const [n, pos] of textblocks(state.doc)) {
            const { text, start } = blockText(n, pos);
            for (const x of text.matchAll(re)) { if (x[0]) hits.push({ from: start + x.index, to: start + x.index + x[0].length }); if (hits.length >= 5000) break; }
          }
        }
        if (cur >= hits.length) cur = 0;
        const deco = DecorationSet.create(state.doc, hits.map((x, k) => Decoration.inline(x.from, x.to, { class: k === cur ? 'find-hit cur' : 'find-hit' })));
        return { q, cur, hits, deco };
      },
    },
    props: { decorations: s => findKey.getState(s).deco },
  });
}

const sugKey = new PluginKey('sugs');
function marksPlugin(opts) {
  // code-word suggestions skip code, links, bold/italic/struck text, headings and #tags (as the old preview did)
  const build = doc => {
    const decos = [], sugs = [];
    for (const [n, pos] of textblocks(doc)) {
      if (n.type === N.code_block) continue;
      const { text, start } = blockText(n, pos);
      for (const x of text.matchAll(TAG_RE)) { const a = start + x.index + x[1].length; decos.push(Decoration.inline(a, a + x[2].length + 1, { class: 'ntag', 'data-ntag': x[2].replace(/[-/]+$/, '').toLowerCase() })); }
      for (const x of text.matchAll(URL_RE)) decos.push(Decoration.inline(start + x.index, start + x.index + x[0].length, { class: 'nurl', 'data-href': x[0] }));
      if (opts.scanSugs && n.type !== N.heading) {
        let plain = blockText(n, pos, plainMask).text;
        plain = plain.replace(TAG_RE, (all, sp, tg) => sp + ' '.repeat(tg.length + 1)).replace(URL_RE, u => ' '.repeat(u.length));
        for (const hit of opts.scanSugs(plain)) {
          const sg = { from: start + hit.from, to: start + hit.to, key: hit.key, kind: hit.kind, word: hit.word };
          sugs.push(sg);
          decos.push(Decoration.inline(sg.from, sg.to, { class: 'sug sug-' + hit.kind, 'data-key': hit.key, title: opts.t(hit.kind === 'known' ? 'sugKnownTitle' : 'sugGuessTitle') }));
        }
      }
    }
    return { sugs, deco: DecorationSet.create(doc, decos) };
  };
  return new Plugin({
    key: sugKey,
    state: { init: (_, s) => build(s.doc), apply: (tr, v, _o, s) => (tr.docChanged || tr.getMeta(sugKey) ? build(s.doc) : v) },
    props: { decorations: s => sugKey.getState(s).deco },
  });
}

// The words to underline as "looks like code" are found in text without formatting only.
function plainMask(ch) { return ch.marks.length > 0; }

function placeholderPlugin(opts) {
  return new Plugin({
    props: {
      decorations(state) {
        const d = state.doc;
        if (d.childCount !== 1 || !d.firstChild.isTextblock || d.firstChild.content.size) return null;
        return DecorationSet.create(d, [Decoration.node(0, d.firstChild.nodeSize, { class: 'is-empty', 'data-placeholder': opts.placeholder() })]);
      },
    },
  });
}

// ---------------------------------------------------------------- code blocks: colours, language, copy, diagrams
const hlCache = new Map();
function codeTokens(opts, text, lang) {
  const key = lang + '\u0000' + text;
  if (hlCache.has(key)) return hlCache.get(key);
  const Hl = opts.hl, id = Hl && (Hl.resolve(lang) || (!lang && text.trim() ? Hl.detect(text) : null));
  const out = [];
  if (id) {
    const tpl = document.createElement('template'); tpl.innerHTML = Hl.html(text, id);
    let off = 0;
    const walk = (node, cls) => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { if (cls && c.data.length) out.push([off, off + c.data.length, cls]); off += c.data.length; }
        else if (c.nodeType === 1) walk(c, [...c.classList].find(x => x.startsWith('tk-')) || cls);
      }
    };
    walk(tpl.content, null);
  }
  if (hlCache.size > 300) hlCache.clear();
  hlCache.set(key, out);
  return out;
}
function codeColours(opts) {
  const build = doc => {
    const decos = [];
    doc.descendants((n, pos) => {
      if (n.type !== N.code_block) return true;
      if (n.attrs.lang === 'flow') return false;
      for (const [a, b, cls] of codeTokens(opts, n.textContent, n.attrs.lang)) decos.push(Decoration.inline(pos + 1 + a, pos + 1 + b, { class: cls }));
      return false;
    });
    return DecorationSet.create(doc, decos);
  };
  return new Plugin({
    state: { init: (_, s) => build(s.doc), apply: (tr, v, _o, s) => (tr.docChanged ? build(s.doc) : v.map(tr.mapping, tr.doc)) },
    props: { decorations(s) { return this.getState(s); } },
  });
}
class CodeView {
  constructor(node, view, getPos, opts) {
    this.node = node; this.view = view; this.getPos = getPos; this.opts = opts;
    this.lang = h('button', { type: 'button', class: 'code-lang', contenteditable: 'false', title: opts.t('changeLang') });
    this.copy = h('button', { type: 'button', class: 'btn ghost', contenteditable: 'false', text: opts.t('copy') });
    const bar = h('div', { class: 'code-bar', contenteditable: 'false' }, this.lang, h('span', { class: 'spacer' }), this.copy);
    this.contentDOM = h('code');
    this.flow = h('div', { class: 'flow-preview', contenteditable: 'false' });
    this.dom = h('div', { class: 'code pm-code' }, bar, h('pre', {}, this.contentDOM), this.flow);
    this.lang.addEventListener('mousedown', e => e.preventDefault());
    this.copy.addEventListener('mousedown', e => e.preventDefault());
    this.lang.addEventListener('click', () => opts.pickLang && opts.pickLang(this.lang, this.node.attrs.lang, lang => {
      const pos = this.getPos(); if (pos == null) return;
      view.dispatch(view.state.tr.setNodeMarkup(pos, null, Object.assign({}, this.node.attrs, { lang })));
    }));
    this.copy.addEventListener('click', () => opts.copy && opts.copy(this.node.textContent));
    this.render();
  }
  render() {
    const { lang } = this.node.attrs, Hl = this.opts.hl, text = this.node.textContent;
    const id = Hl && Hl.resolve(lang), guess = !lang && Hl && text.trim() ? Hl.detect(text) : null;
    this.lang.textContent = (lang === 'flow' ? this.opts.t('flowName') : id ? Hl.name(id) : guess ? Hl.name(guess) + ' · ' + this.opts.t('guessed') : lang || this.opts.t('plainText')) + ' ▾';
    this.dom.classList.toggle('is-flow', lang === 'flow');
    if (lang === 'flow' && this.opts.flowHtml) {
      if (this.flowText !== text) { this.flowText = text; this.flow.innerHTML = this.opts.flowHtml(text); }
      this.flow.hidden = false;
    } else { this.flow.hidden = true; this.flow.textContent = ''; this.flowText = null; }
  }
  update(node) { if (node.type !== this.node.type) return false; this.node = node; this.render(); return true; }
  stopEvent(e) { return !!(e.target && e.target.closest && e.target.closest('.code-bar, .flow-preview')); }
  ignoreMutation(m) { return !this.contentDOM.contains(m.target) || m.type === 'attributes' && m.target === this.dom; }
}

// ---------------------------------------------------------------- checklist items, pictures
class ItemView {
  constructor(node, view, getPos, opts) {
    this.node = node;
    if (node.attrs.checked == null) { this.dom = this.contentDOM = h('li'); return; }
    this.box = h('input', { type: 'checkbox', contenteditable: 'false', 'aria-label': opts.t('fmtTask') });
    this.box.checked = !!node.attrs.checked;
    this.box.addEventListener('mousedown', e => e.preventDefault());
    this.box.addEventListener('click', e => {
      e.preventDefault();
      if (!view.editable) { opts.readOnly && opts.readOnly(); return; }
      const pos = getPos(); if (pos == null) return;
      view.dispatch(view.state.tr.setNodeMarkup(pos, null, Object.assign({}, this.node.attrs, { checked: !this.node.attrs.checked })));
    });
    const remind = h('button', { type: 'button', class: 'task-remind', contenteditable: 'false', title: opts.t('remindLine'), 'aria-label': opts.t('remindLine'), text: '⏰' });
    remind.addEventListener('mousedown', e => e.preventDefault());
    remind.addEventListener('click', () => opts.remindItem && opts.remindItem(this.node.textContent, true));
    this.contentDOM = h('div', { class: 'task-text' });
    this.dom = h('li', { class: 'task' + (node.attrs.checked ? ' checked' : '') }, this.box, this.contentDOM, remind);
  }
  update(node) {
    if (node.type !== this.node.type || (node.attrs.checked == null) !== (this.node.attrs.checked == null)) return false;
    this.node = node;
    if (this.box) { this.box.checked = !!node.attrs.checked; this.dom.classList.toggle('checked', !!node.attrs.checked); }
    return true;
  }
  stopEvent(e) { return !!(e.target && e.target.closest && e.target.closest('input, .task-remind')); }
  ignoreMutation(m) { return m.type === 'attributes' || !this.contentDOM.contains(m.target); }
}
class ImageView {
  constructor(node, view, getPos, opts) {
    this.node = node; this.view = view; this.getPos = getPos; this.opts = opts;
    this.img = h('img', { class: 'nimg', draggable: 'false' });
    this.missing = h('span', { class: 'nimg-missing' });
    this.grip = h('span', { class: 'nimg-grip', title: opts.t('imgResize'), 'aria-hidden': 'true' });
    this.dom = h('span', { class: 'nimg-box', 'data-img': node.attrs.src }, this.img, this.missing, this.grip);
    this.grip.addEventListener('pointerdown', e => this.resize(e));
    this.render();
  }
  render() {
    const src = this.opts.imageSrc ? this.opts.imageSrc(this.node.attrs.src) : this.node.attrs.src;
    this.img.hidden = !src; this.missing.hidden = !!src;
    if (src) { if (this.img.getAttribute('src') !== src) this.img.src = src; this.img.alt = this.node.attrs.alt; }
    else this.missing.textContent = '🖼 ' + (this.node.attrs.alt || this.opts.t('imgAlt'));
    this.img.style.width = this.node.attrs.width ? this.node.attrs.width + 'px' : '';
  }
  resize(e) {
    if (!this.view.editable) return;
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, w0 = this.img.getBoundingClientRect().width, max = this.view.dom.clientWidth;
    const move = ev => { this.img.style.width = Math.round(Math.max(40, Math.min(max, w0 + ev.clientX - x0))) + 'px'; };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      const pos = this.getPos(); if (pos == null) return;
      const w = Math.round(parseFloat(this.img.style.width));
      this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, null, Object.assign({}, this.node.attrs, { width: w >= max - 2 ? null : w })));
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  update(node) { if (node.type !== this.node.type) return false; this.node = node; this.dom.dataset.img = node.attrs.src; this.render(); return true; }
  selectNode() { this.dom.classList.add('selected'); }
  deselectNode() { this.dom.classList.remove('selected'); }
  stopEvent(e) { return e.target === this.grip; }
  ignoreMutation() { return true; }
}

// A link to a board, shown as a card: the board's name, how much is on it, a small picture of it, and Open.
// opts.boardInfo(id) -> { title, meta, missing }; opts.boardThumb(id) -> Promise of an SVG string; opts.openBoard(id).
class BoardRefView {
  constructor(node, view, getPos, opts) {
    this.node = node; this.view = view; this.opts = opts;
    this.thumb = h('span', { class: 'bc-thumb', 'aria-hidden': 'true' });
    this.kind = h('span', { class: 'bc-kind', text: '▦ ' + opts.t('boardCardKind') });
    this.title = h('span', { class: 'bc-title' });
    this.meta = h('span', { class: 'bc-meta' });
    this.open = h('button', { type: 'button', class: 'btn sm bc-open', text: opts.t('boardOpen') });
    this.dom = h('div', { class: 'board-card', contenteditable: 'false', 'data-board-ref': node.attrs.id }, this.thumb, h('span', { class: 'bc-body' }, this.kind, this.title, this.meta), this.open);
    this.open.addEventListener('click', e => { e.preventDefault(); if (opts.openBoard) opts.openBoard(this.node.attrs.id); });
    this.dom.addEventListener('dblclick', e => { e.preventDefault(); if (opts.openBoard) opts.openBoard(this.node.attrs.id); });
    (view.boardCards || (view.boardCards = new Set())).add(this);
    this.render();
  }
  render() {
    const id = this.node.attrs.id, info = (this.opts.boardInfo && this.opts.boardInfo(id)) || {};
    this.title.textContent = info.title || this.node.attrs.title || this.opts.t('wbUntitled');
    this.meta.textContent = info.missing ? this.opts.t('boardMissing') : info.meta || '';
    this.dom.classList.toggle('missing', !!info.missing);
    this.open.hidden = !!info.missing;
    this.dom.dataset.boardRef = id;
    const want = info.missing ? '' : id + ':' + (info.modified || 0);
    if (this.thumbKey === want) return;
    this.thumbKey = want; this.thumb.innerHTML = '';
    if (want && this.opts.boardThumb) Promise.resolve(this.opts.boardThumb(id)).then(svg => { if (this.thumbKey === want) this.thumb.innerHTML = svg || ''; }, () => { });
  }
  update(node) { if (node.type !== this.node.type) return false; this.node = node; this.render(); return true; }
  selectNode() { this.dom.classList.add('selected'); }
  deselectNode() { this.dom.classList.remove('selected'); }
  stopEvent(e) { return e.target === this.open; }
  ignoreMutation() { return true; }
  destroy() { if (this.view.boardCards) this.view.boardCards.delete(this); }
}

// ---------------------------------------------------------------- commands
const markActive = (state, type) => { const { from, $from, to, empty } = state.selection; return empty ? !!type.isInSet(state.storedMarks || $from.marks()) : state.doc.rangeHasMark(from, to, type); };
const parentOf = (state, type) => { const $f = state.selection.$from; for (let d = $f.depth; d > 0; d--) if ($f.node(d).type === type) return { node: $f.node(d), pos: $f.before(d), depth: d }; return null; };
const listOf = state => { const li = parentOf(state, N.list_item); if (!li) return null; const $f = state.selection.$from; return { li, list: $f.node(li.depth - 1), listPos: $f.before(li.depth - 1) }; };
// Heading: a paragraph becomes ## (as the old button did), then ###, then a paragraph again.
function cycleHeading(state, dispatch) {
  const $f = state.selection.$from, n = $f.parent;
  if (n.type === N.heading) return n.attrs.level >= 3 ? setBlockType(N.paragraph)(state, dispatch) : setBlockType(N.heading, { level: n.attrs.level + 1 })(state, dispatch);
  return setBlockType(N.heading, { level: 2 })(state, dispatch);
}
function setHeading(level) { return (state, dispatch) => setBlockType(level ? N.heading : N.paragraph, level ? { level } : null)(state, dispatch); }
// Lists: the same button turns a list off again; switching kinds changes the list in place.
function toggleList(kind) {
  return (state, dispatch) => {
    const cur = listOf(state);
    const want = kind === 'ol' ? N.ordered_list : N.bullet_list, checked = kind === 'task' ? false : null;
    if (cur) {
      const isKind = cur.list.type === want && (kind === 'task' ? cur.li.node.attrs.checked != null : kind === 'ul' ? cur.li.node.attrs.checked == null : true);
      if (isKind) return liftListItem(N.list_item)(state, dispatch);
      if (!dispatch) return true;
      const tr = state.tr;
      if (cur.list.type !== want) tr.setNodeMarkup(cur.listPos, want, want === N.ordered_list ? { start: 1 } : null);
      cur.list.forEach((li, off) => tr.setNodeMarkup(cur.listPos + 1 + off, null, { checked: want === N.ordered_list ? null : checked == null ? null : li.attrs.checked == null ? false : li.attrs.checked }));
      dispatch(tr); return true;
    }
    if (!wrapInList(want)(state)) return false;
    if (!dispatch) return true;
    let tr = null;
    wrapInList(want)(state, t => { tr = t; });
    if (checked != null) tr.doc.nodesBetween(tr.mapping.map(state.selection.from), tr.mapping.map(state.selection.to), (n, pos) => { if (n.type === N.list_item) tr.setNodeMarkup(pos, null, { checked }); });
    dispatch(tr); return true;
  };
}
function toggleQuote(state, dispatch) { return parentOf(state, N.blockquote) ? lift(state, dispatch) : wrapIn(N.blockquote)(state, dispatch); }
function insertBlock(node, selectInside) {
  return (state, dispatch, view) => {
    if (!dispatch) return true;
    // in an empty list item (Enter at the end of a list): out of the list first, so no empty item is left behind
    if (view) {
      for (let i = 0; i < 6 && listOf(view.state) && !view.state.selection.$from.parent.content.size; i++) if (!liftListItem(N.list_item)(view.state, view.dispatch)) break;
      state = view.state;
    }
    const { $from } = state.selection;
    let tr = state.tr;
    const empty = $from.parent.isTextblock && !$from.parent.content.size && $from.depth === 1;
    if (empty) tr = tr.replaceWith($from.before(), $from.after(), node);
    else tr = tr.replaceSelectionWith(node);
    const at = empty ? $from.before() : tr.selection.from - node.nodeSize;
    const after = at + node.nodeSize;
    if (after >= tr.doc.content.size || !tr.doc.resolve(after).nodeAfter) tr.insert(after, N.paragraph.create());
    if (selectInside) { const p = Math.min(at + 1 + (typeof selectInside === 'number' ? selectInside : 0), tr.doc.content.size); try { tr.setSelection(TextSelection.near(tr.doc.resolve(p))); } catch (e) { }
      // a new table: its first heading is selected, so typing replaces "Kolumn 1"
      if (node.type.spec.tableRole === 'table') { const $p = tr.selection.$from; tr.setSelection(TextSelection.create(tr.doc, $p.start(), $p.end())); } }
    else tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(after + 1, tr.doc.content.size))));
    dispatch(tr.scrollIntoView()); return true;
  };
}
const tableNode = (cols = 3, rows = 3, head = 'Col') => N.table.create(null, Array.from({ length: rows }, (_, r) => N.table_row.create(null,
  Array.from({ length: cols }, (_, c) => (r ? N.table_cell : N.table_header).create(null, N.paragraph.create(null, r ? null : schema.text(head + ' ' + (c + 1))))))));
const codeNode = (lang, text) => N.code_block.create({ lang: lang || '' }, text ? schema.text(text) : null);

// Inside code: Tab indents, Enter keeps the indentation (and adds a level after { [ ( or a Python colon).
function codeIndent(dir) {
  return (state, dispatch) => {
    const { $from, from, to } = state.selection;
    if ($from.parent.type !== N.code_block) return false;
    if (!dispatch) return true;
    const start = $from.start(), text = $from.parent.textContent, a = from - start, b = to - start;
    if (a === b && dir > 0) { dispatch(state.tr.insertText('    ')); return true; }
    const ls = text.lastIndexOf('\n', a - 1) + 1;
    let le = text.indexOf('\n', b > a && text[b - 1] === '\n' ? b - 1 : b); if (le < 0) le = text.length;
    const lines = text.slice(ls, le).split('\n'), tr = state.tr;
    let off = 0;
    lines.forEach(l => {
      const at = start + ls + off;
      if (dir > 0) { tr.insertText('    ', tr.mapping.map(at)); }
      else { const m = l.match(/^(?: {1,4}|\t)/); if (m) tr.delete(tr.mapping.map(at), tr.mapping.map(at + m[0].length)); }
      off += l.length + 1;
    });
    dispatch(tr); return true;
  };
}
function codeEnter(state, dispatch) {
  const { $from, empty } = state.selection;
  if ($from.parent.type !== N.code_block || !empty) return false;
  const text = $from.parent.textContent, a = $from.parentOffset;
  // two empty lines at the end of the block: leave it
  if (a === text.length && /\n\n$/.test(text)) {
    if (!dispatch) return true;
    const tr = state.tr.delete($from.pos - 2, $from.pos), after = tr.mapping.map($from.after());
    tr.insert(after, N.paragraph.create()).setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
    dispatch(tr.scrollIntoView()); return true;
  }
  const ls = text.lastIndexOf('\n', a - 1) + 1, ind = text.slice(ls, a).match(/^[ \t]*/)[0], prev = text[a - 1], next = text[a];
  const opens = !!prev && ('{[('.includes(prev) || (prev === ':' && /^py(thon)?$/i.test($from.parent.attrs.lang)));
  if (!dispatch) return true;
  if (opens && ({ '{': '}', '[': ']', '(': ')' })[prev] === next) {
    const tr = state.tr.insertText('\n' + ind + '    \n' + ind);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.pos + 1 + ind.length + 4)).scrollIntoView()); return true;
  }
  dispatch(state.tr.insertText('\n' + ind + (opens ? '    ' : '')).scrollIntoView()); return true;
}
// "```js" then Enter: a code block in that language.
function fenceEnter(state, dispatch) {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type !== N.paragraph) return false;
  const m = $from.parent.textContent.match(/^```([\w+#.-]*)$/);
  if (!m || $from.parentOffset !== $from.parent.content.size) return false;
  if (dispatch) { const tr = state.tr.delete($from.start(), $from.end()); tr.setBlockType(tr.mapping.map($from.before()), tr.mapping.map($from.before()) + 1, N.code_block, { lang: m[1] }); tr.setSelection(TextSelection.near(tr.doc.resolve(tr.mapping.map($from.before()) + 1))); dispatch(tr); }
  return true;
}
// Enter in a table cell: the same column one row down; from the last row, out to a line under the table (made if there is none).
function tableEnter(state, dispatch) {
  const { $from } = state.selection;
  let d = $from.depth; while (d > 0 && $from.node(d).type.spec.tableRole !== 'cell' && $from.node(d).type.spec.tableRole !== 'header_cell') d--;
  if (!d) return false;
  const row = $from.node(d - 1), table = $from.node(d - 2), col = $from.index(d - 1), r = $from.index(d - 2);
  if (!dispatch) return true;
  const tr = state.tr;
  if (r + 1 < table.childCount) {
    let pos = $from.before(d - 2) + 1;
    for (let i = 0; i <= r; i++) pos += table.child(i).nodeSize;
    const next = table.child(r + 1); pos += 1;
    for (let i = 0; i < Math.min(col, next.childCount - 1); i++) pos += next.child(i).nodeSize;
    tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
  } else {
    const after = $from.after(d - 2), $a = state.doc.resolve(after);
    if (!$a.nodeAfter || $a.nodeAfter.type !== N.paragraph) tr.insert(after, N.paragraph.create());
    tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
  }
  dispatch(tr.scrollIntoView()); void row;
  return true;
}
// Enter in a list: a new item of the same kind (an empty checklist item makes an unticked one); on an empty item it ends the list.
function listEnter(state, dispatch) {
  const cur = listOf(state); if (!cur) return false;
  if (!cur.li.node.textContent && cur.li.node.childCount <= 1 && !cur.li.node.firstChild.childCount) return liftListItem(N.list_item)(state, dispatch);
  return splitListItem(N.list_item, cur.li.node.attrs.checked == null ? null : { checked: false })(state, dispatch);
}
// Backspace at the very start of a heading, list item or quote turns it back into a plain paragraph first.
function backToParagraph(state, dispatch) {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset > 0) return false;
  if ($from.parent.type === N.heading) return setBlockType(N.paragraph)(state, dispatch);
  const cur = listOf(state);
  if (cur && $from.index(cur.li.depth) === 0) {
    if (cur.li.node.attrs.checked != null) { if (dispatch) dispatch(state.tr.setNodeMarkup(cur.li.pos, null, { checked: null })); return true; }
    return liftListItem(N.list_item)(state, dispatch);
  }
  if (parentOf(state, N.blockquote)) return lift(state, dispatch);
  return false;
}
function hardBreak(state, dispatch) {
  const { $from } = state.selection;
  if ($from.parent.type === N.code_block) { if (dispatch) dispatch(state.tr.insertText('\n').scrollIntoView()); return true; }
  if (dispatch) dispatch(state.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView());
  return true;
}

// ---------------------------------------------------------------- typing Markdown signs
function markRule(re, type) {
  return new InputRule(re, (state, m, start, end) => {
    const inner = m[2], lead = m[1] || '';
    if (!inner || state.selection.$from.parent.type === N.code_block) return null;
    const a = start + lead.length, tr = state.tr;
    tr.replaceWith(a, end, schema.text(inner, [...state.doc.resolve(a).marks(), type.create()]));
    tr.removeStoredMark(type);
    return tr;
  });
}
function rules() {
  const notInCode = r => new InputRule(r.match, (state, m, a, b) => state.selection.$from.parent.type === N.code_block ? null : r.handler(state, m, a, b));
  const task = new InputRule(/^\[([ xX])\]\s$/, (state, m, start, end) => {
    const { $from } = state.selection;
    if ($from.parent.type !== N.paragraph) return null;
    const checked = m[1] !== ' ';
    const cur = listOf(state);
    if (cur && cur.list.type === N.bullet_list) return state.tr.delete(start, end).setNodeMarkup(cur.li.pos, null, { checked });
    if (cur) return null;
    let tr = state.tr.delete(start, end);
    const $s = tr.doc.resolve(tr.mapping.map(start)), range = $s.blockRange();
    if (!range) return null;
    tr.wrap(range, [{ type: N.bullet_list }, { type: N.list_item, attrs: { checked } }]);
    return tr;
  });
  const hr = new InputRule(/^(?:---|\*\*\*|___)$/, (state, m, start, end) => {
    const $s = state.doc.resolve(start);
    if ($s.parent.type !== N.paragraph || $s.depth !== 1 || $s.parent.textContent.length !== m[0].length - 1) return null;
    const tr = state.tr.replaceWith($s.before(), $s.after(), [N.horizontal_rule.create(), N.paragraph.create()]);
    return tr.setSelection(TextSelection.near(tr.doc.resolve($s.before() + 2)));
  });
  return inputRules({ rules: [
    textblockTypeInputRule(/^(#{1,6})\s$/, N.heading, m => ({ level: m[1].length })),
    wrappingInputRule(/^\s*([-+*])\s$/, N.bullet_list),
    wrappingInputRule(/^(\d+)[.)]\s$/, N.ordered_list, m => ({ start: +m[1] }), (m, n) => n.childCount + n.attrs.start === +m[1]),
    wrappingInputRule(/^\s*>\s$/, N.blockquote),
    textblockTypeInputRule(/^```([\w+#.-]*)\s$/, N.code_block, m => ({ lang: m[1] })),
    task, hr,
    notInCode(markRule(/(^|[^*])\*\*([^*\s][^*]*)\*\*$/, MK.strong)),
    notInCode(markRule(/(^|[^*\w])\*([^*\s][^*]*)\*$/, MK.em)),
    notInCode(markRule(/(^|\W)_([^_\s][^_]*)_$/, MK.em)),
    notInCode(markRule(/(^|[^~])~~([^~\s][^~]*)~~$/, MK.strike)),
    notInCode(markRule(/(^|[^`])`([^`]+)`$/, MK.code)),
  ] });
}

// ---------------------------------------------------------------- floating menus: / menu, selection bar, table bar
function floatAt(el, rect, above) {
  el.hidden = false;
  const w = el.offsetWidth, hgt = el.offsetHeight, vw = innerWidth, vh = innerHeight;
  let x = Math.max(8, Math.min(rect.left, vw - w - 8));
  let y = above ? rect.top - hgt - 8 : rect.bottom + 6;
  if (above && y < (typeof above === 'number' ? above : 8)) y = rect.bottom + 8;
  if (!above && y + hgt > vh - 8) y = Math.max(8, rect.top - hgt - 6);
  el.style.left = (x + scrollX) + 'px'; el.style.top = (y + scrollY) + 'px';
}

const slashKey = new PluginKey('slash');
function slashPlugin(api) {
  const menu = h('div', { class: 'pm-menu pm-slash', role: 'listbox', hidden: true });
  let st = null;     // { from, q, k, items }
  const close = view => { st = null; menu.hidden = true; if (view) view.dispatch(view.state.tr.setMeta(slashKey, 'close')); };
  const run = (view, it) => {
    const s = st; close(null);
    const tr = view.state.tr.delete(s.from, view.state.selection.from);
    view.dispatch(tr);
    view.focus();
    // a block (heading, table, code ...) chosen in an empty list item: out of the list first, so no empty item is left
    if (it.block) for (let i = 0; i < 6 && listOf(view.state) && !view.state.selection.$from.parent.content.size; i++)
      if (!liftListItem(N.list_item)(view.state, view.dispatch)) break;
    it.run();
  };
  const render = view => {
    const items = api.slashItems().filter(it => !st.q || (it.label + ' ' + it.keys).toLowerCase().includes(st.q.toLowerCase()));
    st.items = items; st.k = Math.min(st.k, Math.max(0, items.length - 1));
    if (!items.length) { menu.hidden = true; return; }
    menu.replaceChildren(...items.map((it, k) => {
      const b = h('button', { type: 'button', role: 'option', 'aria-selected': String(k === st.k) }, h('span', { class: 'ic', text: it.icon }), h('span', { text: it.label }));
      b.addEventListener('mousedown', e => { e.preventDefault(); run(view, it); });
      return b;
    }));
    const r = view.coordsAtPos(st.from);
    floatAt(menu, { left: r.left, top: r.top, bottom: r.bottom }, false);
    const cur = menu.children[st.k]; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  };
  return new Plugin({
    key: slashKey,
    view: () => {
      document.body.append(menu);
      return {
      update(view) {
        if (!st) return;
        const { $from, empty, from } = view.state.selection;
        const text = $from.parent.textBetween(0, $from.parentOffset, '\n', '￼');
        const at = st.from - $from.start();
        if (!empty || !view.hasFocus() || at < 0 || from < st.from + 1 || text[at] !== '/' || /\s/.test(text.slice(at + 1))) { close(null); return; }
        st.q = text.slice(at + 1); render(view);
      },
      destroy() { st = null; menu.hidden = true; menu.remove(); },
      };
    },
    props: {
      handleTextInput(view, from, to, text) {
        if (text !== '/' || !view.editable) return false;
        const $f = view.state.doc.resolve(from);
        if ($f.parent.type === N.code_block) return false;
        const before = $f.parent.textBetween(0, $f.parentOffset, '\n', '￼');
        if (before && !/\s$/.test(before)) return false;
        st = { from, q: '', k: 0, items: [] };
        return false;
      },
      handleKeyDown(view, e) {
        if (!st || menu.hidden) return false;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { st.k = (st.k + (e.key === 'ArrowDown' ? 1 : -1) + st.items.length) % st.items.length; render(view); return true; }
        if (e.key === 'Enter' || e.key === 'Tab') { const it = st.items[st.k]; if (it) { run(view, it); return true; } }
        if (e.key === 'Escape') { close(null); return true; }
        return false;
      },
      handleDOMEvents: { blur: () => { setTimeout(() => { if (st && !menu.matches(':hover')) { st = null; menu.hidden = true; } }, 150); return false; } },
    },
  });
}

function bubblePlugin(api) {
  const bar = h('div', { class: 'pm-menu pm-bubble', role: 'toolbar', hidden: true });
  const tbar = h('div', { class: 'pm-menu pm-tablebar', role: 'toolbar', hidden: true });
  const btn = (label, title, fn, cls) => { const b = h('button', { type: 'button', title, 'aria-label': title, class: cls || null }); b.innerHTML = label; b.addEventListener('mousedown', e => { e.preventDefault(); fn(); }); return b; };
  let view = null;
  const C = cmd => () => { cmd(view.state, view.dispatch, view); view.focus(); };
  const t = api.opts.t;
  const marks = [['strong', '<b>B</b>', 'fmtBold'], ['em', '<i>I</i>', 'fmtItalic'], ['strike', '<s>S</s>', 'fmtStrike'], ['code', '<code>&lt;/&gt;</code>', 'fmtCode']];
  const markBtns = marks.map(([m, l, k]) => { const b = btn(l, t(k), C(toggleMark(MK[m]))); b.dataset.mark = m; return b; });
  bar.append(...markBtns,
    btn('🔗', t('fmtLink'), () => api.opts.link && api.opts.link()),
    h('span', { class: 'sep' }),
    btn('H', t('fmtHeading'), C(cycleHeading)),
    btn('•', t('fmtUl'), C(toggleList('ul'))),
    btn('☑', t('fmtTask'), C(toggleList('task'))),
    btn('❝', t('fmtQuote'), C(toggleQuote)));
  tbar.append(
    btn('↑＋', t('tblRowAbove'), C(addRowBefore)), btn('↓＋', t('tblRowBelow'), C(addRowAfter)),
    btn('←＋', t('tblColLeft'), C(addColumnBefore)), btn('→＋', t('tblColRight'), C(addColumnAfter)),
    h('span', { class: 'sep' }),
    btn('−↕', t('tblDelRow'), C(deleteRow)), btn('−↔', t('tblDelCol'), C(deleteColumn)), btn('🗑', t('tblDelete'), C(deleteTable), 'danger'));
  let hideTimer = null;
  const update = () => {
    const s = view.state, sel = s.selection;
    clearTimeout(hideTimer);
    const focused = view.hasFocus();
    const text = focused && view.editable && !sel.empty && sel instanceof TextSelection && sel.$from.parent.type !== N.code_block && sel.$to.parent.type !== N.code_block && !(sel instanceof AllSelection);
    if (text && !api.dragging) {
      markBtns.forEach(b => b.setAttribute('aria-pressed', String(markActive(s, MK[b.dataset.mark]))));
      const a = view.coordsAtPos(sel.from), b = view.coordsAtPos(sel.to);
      floatAt(bar, { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) }, api.opts.topInset ? api.opts.topInset() + 8 : 8);
    } else bar.hidden = true;
    if (focused && view.editable && isInTable(s)) {
      let $p = sel.$from, d = $p.depth; while (d > 0 && $p.node(d).type !== N.table) d--;
      const dom = d > 0 ? view.nodeDOM($p.before(d)) : null;
      if (dom && dom.getBoundingClientRect) { const r = dom.getBoundingClientRect(); floatAt(tbar, { left: r.left, top: r.top, bottom: r.top }, api.opts.topInset ? api.opts.topInset() + 8 : 8); }
    } else tbar.hidden = true;
  };
  return new Plugin({
    view(v) {
      view = v;
      document.body.append(bar, tbar);
      const onScroll = () => { if (!bar.hidden || !tbar.hidden) update(); };
      addEventListener('scroll', onScroll, { passive: true });
      return { update, destroy() { removeEventListener('scroll', onScroll); bar.hidden = tbar.hidden = true; bar.remove(); tbar.remove(); } };
    },
    props: {
      handleDOMEvents: {
        blur() { hideTimer = setTimeout(() => { bar.hidden = true; tbar.hidden = true; }, 120); return false; },
        focus() { setTimeout(update, 0); return false; },
        mousedown() { api.dragging = true; bar.hidden = true; const up = () => { api.dragging = false; removeEventListener('mouseup', up, true); setTimeout(update, 0); }; addEventListener('mouseup', up, true); return false; },
      },
    },
  });
}

// ---------------------------------------------------------------- the editor
export function createNoteEditor(mount, opts) {
  const api = { opts, dragging: false };
  const plugins = [
    slashPlugin(api),       // first: while its menu is open it has the arrow keys, Enter and Esc
    rules(),
    keymap({
      'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo,
      'Mod-b': toggleMark(MK.strong), 'Mod-i': toggleMark(MK.em), 'Mod-e': toggleMark(MK.code), 'Mod-Shift-x': toggleMark(MK.strike),
      'Mod-Shift-7': toggleList('ol'), 'Mod-Shift-8': toggleList('ul'), 'Mod-Shift-9': toggleList('task'),
      'Mod-Alt-1': setHeading(1), 'Mod-Alt-2': setHeading(2), 'Mod-Alt-3': setHeading(3), 'Mod-Alt-0': setHeading(0),
      'Mod-k': () => { if (opts.link) opts.link(); return true; },
      Tab: chainCommands(codeIndent(1), goToNextCell(1)),
      'Shift-Tab': chainCommands(codeIndent(-1), goToNextCell(-1)),
      Enter: chainCommands(codeEnter, fenceEnter, tableEnter, listEnter),
      'Shift-Enter': hardBreak, 'Mod-Enter': chainCommands(exitCode, hardBreak),
      Backspace: backToParagraph,
      Escape: (state, dispatch, view) => { if (opts.escape) { opts.escape(); return true; } view.dom.blur(); return true; },
    }),
    keymap(baseKeymap),
    history(),
    dropCursor({ color: 'var(--accent)', width: 2 }), gapCursor(),
    tableEditing(),
    marksPlugin({ t: opts.t, scanSugs: opts.scanSugs }),
    findPlugin(),
    codeColours(opts),
    placeholderPlugin(opts),
    bubblePlugin(api),
  ];
  const stateFor = text => { let doc = parseMarkdown(text); const st = EditorState.create({ doc, plugins }); const fix = fixTables(st); return fix ? st.apply(fix) : st; };
  let ignoreNext = false;
  const view = new EditorView(mount, {
    state: stateFor(opts.text || ''),
    editable: () => !(opts.readOnlyNow && opts.readOnlyNow()),
    attributes: { class: 'md pm', spellcheck: 'false', 'aria-label': opts.t('noteAria'), 'aria-multiline': 'true', role: 'textbox' },
    nodeViews: {
      code_block: (n, v, g) => new CodeView(n, v, g, opts),
      list_item: (n, v, g) => new ItemView(n, v, g, opts),
      image: (n, v, g) => new ImageView(n, v, g, opts),
      board_ref: (n, v, g) => new BoardRefView(n, v, g, opts),
    },
    dispatchTransaction(tr) {
      const st = view.state.apply(tr);
      view.updateState(st);
      if (tr.docChanged && !tr.getMeta('external')) opts.onChange && opts.onChange();
      if (tr.selectionSet || tr.docChanged) opts.onSelection && opts.onSelection();
    },
    handleScrollToSelection: v => !!(opts.scrollToSelection && opts.scrollToSelection(v)),
    handleClickOn(v, pos, node, nodePos, e, direct) {
      // Ctrl+click opens a link or a web address; a click on a #tag with Ctrl filters the list by it
      if (!(e.ctrlKey || e.metaKey)) return false;
      const a = e.target.closest && e.target.closest('a[href], .nurl, .ntag');
      if (!a) return false;
      if (a.classList.contains('ntag')) { opts.tagClick && opts.tagClick(a.dataset.ntag); return true; }
      const href = a.getAttribute('href') || a.dataset.href;
      if (href && /^https?:\/\//i.test(href)) window.open(href, '_blank', 'noopener');
      return true;
    },
    handleDOMEvents: {
      click(v, e) { const a = e.target.closest && e.target.closest('a[href]'); if (a) e.preventDefault(); return false; },
      mouseover(v, e) { const s = e.target.closest && e.target.closest('.sug'); if (s) s.style.cursor = 'pointer'; return false; },
    },
    handlePaste(v, e) {
      const files = opts.pastedFiles ? opts.pastedFiles(e.clipboardData) : [];
      if (files.length) { e.preventDefault(); opts.onFiles(files); return true; }
      // text that is already Markdown (written elsewhere) pastes as what it says, even when the clipboard also has HTML
      const plain = e.clipboardData && e.clipboardData.getData('text/plain'), html = e.clipboardData && e.clipboardData.getData('text/html');
      if (plain && (!html || !/data-pm-slice/.test(html)) && /^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|```|\|.*\||>\s)|\*\*.+\*\*|`[^`\n]+`|\[[^\]]+\]\(https?:/m.test(plain) && (!html || !/<(strong|b|h[1-6]|li|table|pre)[\s>]/i.test(html))) {
        insertMarkdown(plain); return true;
      }
      return false;
    },
    handleDrop(v, e, slice, moved) {
      if (moved) return false;
      const files = opts.pastedFiles ? opts.pastedFiles(e.dataTransfer) : [];
      if (!files.length) return false;
      e.preventDefault();
      const at = v.posAtCoords({ left: e.clientX, top: e.clientY });
      if (at) v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(at.pos))));
      opts.onFiles(files); return true;
    },
    clipboardTextSerializer(slice) {
      try {
        let content = slice.content;
        if (content.firstChild && content.firstChild.isInline) content = Fragment.from(N.paragraph.create(null, content));
        return serializeMarkdown(N.doc.create(null, content));
      } catch (e) { return slice.content.textBetween(0, slice.content.size, '\n\n'); }
    },
    clipboardTextParser(text) {
      const doc = parseMarkdown(text);
      return doc.childCount === 1 && doc.firstChild.type === N.paragraph ? new Slice(doc.firstChild.content, 0, 0) : new Slice(doc.content, 0, 0);
    },
  });
  mount.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.sug') && !(e.ctrlKey || e.metaKey) && opts.sugClick) { const el = e.target.closest('.sug'); setTimeout(() => opts.sugClick(el, el.dataset.key), 0); } });

  // ---- what the page uses
  function insertMarkdown(md) {
    const doc = parseMarkdown(md);
    const slice = doc.childCount === 1 && doc.firstChild.type === N.paragraph ? new Slice(doc.firstChild.content, 0, 0) : new Slice(doc.content, 0, 0);
    view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
  }
  const run = cmd => { const r = cmd(view.state, view.dispatch, view); view.focus(); return r; };
  const cmds = {
    bold: () => run(toggleMark(MK.strong)), italic: () => run(toggleMark(MK.em)), strike: () => run(toggleMark(MK.strike)), code: () => run(toggleMark(MK.code)),
    heading: level => run(level == null ? cycleHeading : setHeading(level)), paragraph: () => run(setHeading(0)),
    ul: () => run(toggleList('ul')), ol: () => run(toggleList('ol')), task: () => run(toggleList('task')), quote: () => run(toggleQuote),
    table: () => run(insertBlock(tableNode(3, 3, opts.t('col')), 2)),
    hr: () => run(insertBlock(N.horizontal_rule.create())),
    codeBlock: (lang, text) => run(insertBlock(codeNode(lang, text), 1)),
    flow: text => run(insertBlock(codeNode('flow', text), 1)),
  };
  const ed = {
    view, schema, cmds, insertMarkdown,
    getText: () => serializeMarkdown(view.state.doc),
    // put a note in the editor: a new note starts a fresh undo history; the same note changed elsewhere keeps the cursor near where it was
    setText(text, { keep = false } = {}) {
      if (!keep) { view.updateState(stateFor(text)); return; }
      const doc = parseMarkdown(text);
      if (doc.eq(view.state.doc)) return;
      const head = view.state.selection.head;
      const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content).setMeta('external', true).setMeta('addToHistory', false);
      try { tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(head, tr.doc.content.size)))); } catch (e) { }
      view.dispatch(tr);
    },
    focus(where) {
      view.focus();
      if (where === 'end') view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)).scrollIntoView());
      else if (where === 'start') view.dispatch(view.state.tr.setSelection(TextSelection.atStart(view.state.doc)));
    },
    hasFocus: () => view.hasFocus(),
    // a card for a board, where the cursor is (on an empty line, or after the current block)
    insertBoard(id, title) { run(insertBlock(N.board_ref.create({ id, title: title || '' }))); },
    // the names and pictures of the boards changed (the list of boards loaded, a board saved)
    refreshBoards() { for (const c of view.boardCards || []) c.render(); },
    refreshImages() {
      view.state.doc.descendants((n, pos) => { if (n.type === N.image) { const dv = view.nodeDOM(pos); if (dv && dv.classList && dv.classList.contains('nimg-box')) { const img = dv.querySelector('img'), miss = dv.querySelector('.nimg-missing'), src = opts.imageSrc(n.attrs.src); img.hidden = !src; miss.hidden = !!src; if (src && img.getAttribute('src') !== src) img.src = src; } } });
    },
    active: name => markActive(view.state, MK[name]),
    // what the cursor is in, for the toolbar
    blockKind() {
      const st = view.state, $f = st.selection.$from, li = listOf(st);
      return { heading: $f.parent.type === N.heading ? $f.parent.attrs.level : 0, code: $f.parent.type === N.code_block, quote: !!parentOf(st, N.blockquote),
        list: li ? (li.list.type === N.ordered_list ? 'ol' : li.li.node.attrs.checked != null ? 'task' : 'ul') : null };
    },
    selectedText() { const { from, to } = view.state.selection; return view.state.doc.textBetween(from, to, '\n', ' '); },
    // the text block the cursor is in (for a reminder made from it), as plain words
    currentLine() {
      const { $from } = view.state.selection, li = listOf(view.state);
      return { text: $from.parent.textContent, task: !!(li && li.li.node.attrs.checked != null) };
    },
    insertText(s) { view.dispatch(view.state.tr.insertText(s).scrollIntoView()); view.focus(); },
    insertImages(list) {
      const nodes = list.map(x => N.image.create({ src: x.src, alt: x.alt || '' }));
      const { $from } = view.state.selection;
      const tr = view.state.tr;
      if ($from.parent.type === N.code_block) return;
      if ($from.parent.content.size) tr.split(tr.selection.from);
      const parts = []; nodes.forEach(n => parts.push(N.paragraph.create(null, n)));
      tr.replaceSelectionWith(parts.length === 1 ? parts[0] : parts[0]);
      for (let k = 1; k < parts.length; k++) tr.insert(tr.selection.to, parts[k]);
      view.dispatch(tr.scrollIntoView()); view.focus();
    },
    // a link on the selected words, or the link's own text where nothing is selected
    link(href, text) {
      const { from, to, empty } = view.state.selection, mark = MK.link.create({ href });
      const tr = view.state.tr;
      if (empty || text) { const words = text || href; tr.replaceWith(from, to, schema.text(words, [mark])); tr.setSelection(TextSelection.create(tr.doc, from + words.length)); tr.removeStoredMark(MK.link); }
      else tr.addMark(from, to, mark);
      view.dispatch(tr.scrollIntoView()); view.focus();
    },
    linkAt() { const { $from, from, to } = view.state.selection, m = MK.link.isInSet($from.marks()); return { href: m ? m.attrs.href : '', text: view.state.doc.textBetween(from, to, ' ') }; },
    // find in the note
    find(q) { view.dispatch(view.state.tr.setMeta(findKey, { q, cur: 0 }).setMeta('external', true)); return findKey.getState(view.state).hits.length; },
    findInfo() { const s = findKey.getState(view.state); return { n: s.hits.length, cur: s.cur, hits: s.hits }; },
    findGo(k, from) {
      const s = findKey.getState(view.state); if (!s.hits.length) return;
      if (from != null) { k = s.hits.findIndex(x => x.from >= from); if (k < 0) k = 0; }
      view.dispatch(view.state.tr.setMeta(findKey, { cur: ((k % s.hits.length) + s.hits.length) % s.hits.length }).setMeta('external', true));
      const cur = mount.querySelector('.find-hit.cur'); if (cur && opts.reveal) opts.reveal(cur);
    },
    findSelect() { const s = findKey.getState(view.state), x = s.hits[s.cur]; if (!x) return; view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, x.from, x.to)).scrollIntoView()); view.focus(); },
    // code-word suggestions
    sugs: () => sugKey.getState(view.state).sugs,
    rescanSugs() { view.dispatch(view.state.tr.setMeta(sugKey, true).setMeta('external', true)); },
    markCode(list) {
      if (!list.length) return 0;
      const tr = view.state.tr;
      [...list].sort((a, b) => b.from - a.from).forEach(sg => tr.addMark(sg.from, sg.to, MK.code.create()));
      view.dispatch(tr); return list.length;
    },
    selectAll() { view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc))); view.focus(); },
    undoDepth: () => undoDepth(view.state),
    caretRect() { try { return view.coordsAtPos(view.state.selection.head); } catch (e) { return null; } },
    blur() { view.dom.blur(); },
    destroy() { view.destroy(); },
  };
  api.slashItems = () => (opts.slashItems ? opts.slashItems(ed) : []);
  return ed;
}

export { parseMarkdown, serializeMarkdown, schema, plainMask };
