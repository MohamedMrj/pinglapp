// The notes editor's document model (ProseMirror). It mirrors what a note's Markdown can say (see markdown.mjs), so
// a note can go from text to the editor and back without losing anything.
import { Schema } from 'prosemirror-model';
import { tableNodes } from 'prosemirror-tables';

const safeHref = h => /^https?:\/\//i.test(h || '') ? h : null;

const tables = tableNodes({ tableGroup: 'block', cellContent: 'paragraph', cellAttributes: {} });

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    heading: {
      group: 'block', content: 'inline*', defining: true, attrs: { level: { default: 2 } },
      parseDOM: [1, 2, 3, 4, 5, 6].map(level => ({ tag: 'h' + level, attrs: { level } })),
      toDOM: n => ['h' + n.attrs.level, 0],
    },
    blockquote: { group: 'block', content: 'paragraph+', defining: true, parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    horizontal_rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    // a link to a board, shown as a card (M20)
    board_ref: {
      group: 'block', atom: true, selectable: true, draggable: true, attrs: { id: {}, title: { default: '' } },
      parseDOM: [{ tag: 'div[data-board-ref]', getAttrs: el => (/^[\w-]{1,64}$/.test(el.getAttribute('data-board-ref') || '') ? { id: el.getAttribute('data-board-ref'), title: el.getAttribute('data-title') || '' } : false) }],
      toDOM: n => ['div', { 'data-board-ref': n.attrs.id, 'data-title': n.attrs.title, class: 'board-ref' }, '▦ ' + n.attrs.title],
    },
    code_block: {
      group: 'block', content: 'text*', marks: '', code: true, defining: true,
      attrs: { lang: { default: '' }, info: { default: '' } },
      parseDOM: [{ tag: 'pre', preserveWhitespace: 'full', getAttrs: el => { const c = el.querySelector('code'), m = ((c && c.className) || el.className || '').match(/language-([\w+#.-]+)/); return { lang: m ? m[1] : '' }; } }],
      toDOM: n => ['pre', { 'data-lang': n.attrs.lang }, ['code', 0]],
    },
    bullet_list: { group: 'block', content: 'list_item+', parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: {
      group: 'block', content: 'list_item+', attrs: { start: { default: 1 } },
      parseDOM: [{ tag: 'ol', getAttrs: el => ({ start: +el.getAttribute('start') || 1 }) }],
      toDOM: n => n.attrs.start === 1 ? ['ol', 0] : ['ol', { start: n.attrs.start }, 0],
    },
    // checked: null for a plain item, false or true for a checklist item ("- [ ] " / "- [x] ")
    list_item: {
      content: 'paragraph', defining: true, attrs: { checked: { default: null } },
      parseDOM: [{ tag: 'li', getAttrs: el => { const b = el.querySelector(':scope > input[type=checkbox]'); return { checked: b ? b.checked : el.classList.contains('task') ? el.classList.contains('checked') : null }; } }],
      toDOM: n => ['li', n.attrs.checked == null ? {} : { class: 'task' + (n.attrs.checked ? ' checked' : ''), 'data-checked': String(n.attrs.checked) }, 0],
    },
    table: Object.assign({}, tables.table, { parseDOM: [{ tag: 'table' }] }),
    table_row: tables.table_row,
    table_cell: tables.table_cell,
    table_header: tables.table_header,
    image: {
      inline: true, group: 'inline', draggable: true, attrs: { src: { default: '' }, alt: { default: '' }, width: { default: null } },
      parseDOM: [{ tag: 'img[data-src]', getAttrs: el => ({ src: el.getAttribute('data-src'), alt: el.getAttribute('alt') || '', width: +el.getAttribute('width') || null }) },
        { tag: 'img[src]', getAttrs: el => { const s = el.getAttribute('src') || ''; return /^https?:\/\//i.test(s) ? { src: s, alt: el.getAttribute('alt') || '' } : false; } }],
      toDOM: n => ['img', { 'data-src': n.attrs.src, alt: n.attrs.alt, width: n.attrs.width }],
    },
    hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    text: { group: 'inline' },
  },
  marks: {
    strong: { parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: el => el.style.fontWeight !== 'normal' && null }, { style: 'font-weight', getAttrs: v => /^(bold(er)?|[6-9]\d{2})$/.test(v) && null }], toDOM: () => ['strong', 0] },
    em: { parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
    strike: { parseDOM: [{ tag: 'del' }, { tag: 's' }, { tag: 'strike' }], toDOM: () => ['del', 0] },
    link: {
      attrs: { href: {} }, inclusive: false,
      parseDOM: [{ tag: 'a[href]', getAttrs: el => { const h = safeHref(el.getAttribute('href')); return h ? { href: h } : false; } }],
      toDOM: m => ['a', { href: m.attrs.href, target: '_blank', rel: 'noopener' }, 0],
    },
    code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
  },
});
