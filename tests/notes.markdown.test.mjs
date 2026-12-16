// The notes editor's Markdown: notes read into the editor and written back keep what they say.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, serializeMarkdown, parseInline, serializeInline } from '../src/notes/markdown.mjs';
import { schema } from '../src/notes/schema.mjs';

// written from a copy of the document, so every block is written anew (an unchanged block would be written as it was)
const round = md => serializeMarkdown(schema.nodeFromJSON(parseMarkdown(md).toJSON()));
const again = md => { const a = round(md); assert.equal(round(a), a, 'writing it twice gives the same text'); return a; };
const shape = md => parseMarkdown(md).toJSON().content.map(b => b.type + (b.attrs && b.attrs.level ? b.attrs.level : ''));

test('notes written the usual way come back exactly', () => {
  const notes = [
    '# Title\n\nSome text with **bold**, *italic*, ~~struck~~ and `code`.',
    '## Plan\n\n- one\n- two\n- [ ] open task\n- [x] done task\n\n1. first\n2. second',
    '> a quote\n> on two lines\n\n---\n\nAfter the divider',
    '```js\nconst a = 1;\n\nif (a) {\n    go();\n}\n```',
    '```flow\n# Layer\nBox A | detail\n↓\nBox B\n```',
    '| Name | Age |\n| --- | --- |\n| Ann | 31 |\n| Bo | 4 |',
    'A [link](https://example.com/a_b) and https://example.com/x_y_z bare.',
    '![Screenshot](ping-img:abc-123)',
    'Line one\nline two of the same paragraph',
    'Tags #work and #home/kids stay text.',
    'snake_case_words and 2*3*4 and a_b stay as they are.',
    '3. starts at three\n4. four',
    '**bold with _italic_ inside**',
    '[`code` link](https://x.se)',
  ];
  for (const md of notes) assert.equal(again(md), md, md);
});

test('the parts of a note are read as the app has always shown them', () => {
  assert.deepEqual(shape('# H1\n###### H6\ntext\n* * *\n- a\n1. b\n> q\n```\nc\n```'), ['heading1', 'heading6', 'paragraph', 'horizontal_rule', 'bullet_list', 'ordered_list', 'blockquote', 'code_block']);
  const d = parseMarkdown('- [ ] a\n- [X] b\n- c').toJSON().content[0];
  assert.deepEqual(d.content.map(li => li.attrs.checked), [false, true, null]);
  assert.equal(parseMarkdown('```js title="a.js"\nx\n```').firstChild.attrs.lang, 'js');
  assert.equal(parseMarkdown('```js title="a.js"\nx\n```').firstChild.attrs.info, 'title="a.js"');
  assert.equal(parseMarkdown('7) seven').firstChild.attrs.start, 7);
  assert.equal(parseMarkdown('').childCount, 1);
});

test('inline marks, escapes, links and pictures', () => {
  const p = parseInline('a **b** *c* _d_ ~~e~~ `f*g` \\*h\\* [i](https://x.se/(1)) ![j](ping-img:k)');
  const runs = p.map(n => n.isText ? [n.text, n.marks.map(m => m.type.name).join('+')] : [n.type.name, n.attrs.src]);
  assert.deepEqual(runs, [['a ', ''], ['b', 'strong'], [' ', ''], ['c', 'em'], [' ', ''], ['d', 'em'], [' ', ''], ['e', 'strike'], [' ', ''], ['f*g', 'code'], [' *h* ', ''], ['i', 'link'], [' ', ''], ['image', 'ping-img:k']]);
  assert.equal(p.find(n => n.marks.some(m => m.type.name === 'link')).marks[0].attrs.href, 'https://x.se/(1)');
  // a javascript: link is not a link
  assert.ok(parseInline('[x](javascript:alert(1))').every(n => !n.marks.length));
});

test('text typed with Markdown signs in it is written with escapes, so it reads back the same', () => {
  const t = (text, marks = []) => schema.text(text, marks.map(m => schema.marks[m].create()));
  const cases = [
    [[t('price *2* each')], 'price \\*2\\* each'],
    [[t('a [b] c')], 'a [b] c'],
    [[t('~~not struck~~')], '\\~\\~not struck\\~\\~'],
    [[t('bold', ['strong']), t(' and '), t('it*al', ['em'])], null],
    [[t('x', ['strong', 'em'])], null],
    [[t('back`tick', ['code'])], null],
  ];
  for (const [nodes, want] of cases) {
    const md = serializeInline(nodes);
    if (want) assert.equal(md, want);
    const back = parseInline(md).map(n => [n.text, n.marks.map(m => m.type.name).sort().join('+')]);
    const exp = nodes.map(n => [n.text, n.marks.filter(m => !(m.type.name === 'code' && n.text.includes('`'))).map(m => m.type.name).sort().join('+')]);
    const merge = a => a.reduce((o, x) => { const l = o[o.length - 1]; if (l && l[1] === x[1]) l[0] += x[0]; else o.push([...x]); return o; }, []);
    assert.deepEqual(merge(back), merge(exp), md);
  }
});

test('lines that would turn into something else are guarded', () => {
  const N = schema.nodes;
  const doc = N.doc.create(null, [N.paragraph.create(null, [schema.text('# not a heading'), N.hard_break.create(), schema.text('- not a list'), N.hard_break.create(), schema.text('1. not numbered'), N.hard_break.create(), schema.text('> not a quote'), N.hard_break.create(), schema.text('---')])]);
  const md = serializeMarkdown(doc);
  assert.deepEqual(shape(md), ['paragraph']);
  assert.equal(parseMarkdown(md).textContent, '# not a heading- not a list1. not numbered> not a quote---');
  // a plain list item whose text starts like a checkbox stays a plain item
  const li = N.doc.create(null, [N.bullet_list.create(null, [N.list_item.create(null, N.paragraph.create(null, [schema.text('[ ] text')]))])]);
  assert.equal(parseMarkdown(serializeMarkdown(li)).firstChild.firstChild.attrs.checked, null);
});

test('empty lines between parts are kept; line breaks in list items and quotes survive', () => {
  assert.equal(again('a\n\n\n\nb'), 'a\n\n\n\nb');
  assert.deepEqual(shape('a\n\n\n\nb'), ['paragraph', 'paragraph', 'paragraph', 'paragraph']);
  assert.equal(again('- item\n  more of it\n- next'), '- item\n  more of it\n- next');
  assert.equal(again('> one\n>\n> two'), '> one\n>\n> two');
});

test('tables: pipes in cells, short rows, and cells with formatting', () => {
  assert.equal(again('| a \\| b | **c** |\n| --- | --- |\n| 1 |'), '| a \\| b | **c** |\n| --- | --- |\n| 1 |  |');
  const tbl = parseMarkdown('| h |\n| --- |\n| x |').firstChild;
  assert.equal(tbl.firstChild.firstChild.type.name, 'table_header');
  assert.equal(tbl.lastChild.firstChild.type.name, 'table_cell');
});

test('normalising: other list signs and numbers become the usual ones, nothing is lost', () => {
  assert.equal(again('* a\n+ b'), '- a\n- b');
  assert.equal(again('1) a\n1) b'), '1. a\n2. b');
  assert.equal(again('___'), '---');
  const messy = 'Text **with *odd* nesting** and `a`b` and [x](https://y.se "t") here\n\n- [ ]   spaced';
  const once = round(messy);
  assert.equal(round(once), once);
  assert.equal(parseMarkdown(once).textContent.replace(/\s+/g, ''), parseMarkdown(messy).textContent.replace(/\s+/g, ''));
});

test('a picture keeps the width it was given', () => {
  assert.equal(again('![Screenshot|320](ping-img:a1)'), '![Screenshot|320](ping-img:a1)');
  const img = parseMarkdown('![Screenshot|320](ping-img:a1)').firstChild.firstChild;
  assert.deepEqual([img.attrs.alt, img.attrs.width], ['Screenshot', 320]);
  assert.equal(parseMarkdown('![A|b](ping-img:a1)').firstChild.firstChild.attrs.width, null);
});

test('editing one part leaves every other line of the note exactly as it was', () => {
  const md = 'Lista\n- [ ] a\n* b\n\n\n\nText *with* __odd__ marks\n1) one\n1) two\n\n> q';
  const doc = parseMarkdown(md);
  assert.equal(serializeMarkdown(doc), md, 'nothing changed: the same text');
  // tick the first item: only the list is written anew, and it stays right under "Lista"
  const list = doc.child(1), li = list.firstChild;
  const swap = (n, i, c) => n.copy(n.content.replaceChild(i, c));
  const d2 = swap(doc, 1, swap(list, 0, li.type.create({ checked: true }, li.content)));
  assert.equal(serializeMarkdown(d2), 'Lista\n- [x] a\n- b\n\n\n\nText *with* __odd__ marks\n1) one\n1) two\n\n> q');
  // change the paragraph's text: the numbered list below keeps its 1) 1)
  const p = d2.child(4), p2 = p.type.create(null, schema.text('Changed'));
  const out = serializeMarkdown(swap(d2, 4, p2));
  assert.ok(out.endsWith('Changed\n1) one\n1) two\n\n> q') || out.endsWith('Changed\n\n1) one\n1) two\n\n> q'), out);
  assert.equal(parseMarkdown(out).childCount, d2.childCount);
  // a changed paragraph right after a paragraph would merge with it: they get a blank line instead
  const two = parseMarkdown('# H\npara');
  const changed = swap(two, 1, two.child(1).type.create(null, schema.text('new')));
  assert.deepEqual(parseMarkdown(serializeMarkdown(changed)).toJSON(), changed.toJSON());
});

test('random notes with random parts changed always read back as the same document', () => {
  let seed = 7;
  const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const PIECES = ['# Head', '## Sub *x*', 'para one', 'para **two**\nsecond line', '- a\n- b', '- [ ] t\n- [x] u', '1. x\n2. y', '3) z',
    '> quote', '---', '```js\nlet a;\n```', '| a | b |\n| --- | --- |\n| 1 | 2 |', 'text with #tag and https://x.se/a_b', '![p|200](ping-img:q)', '', '* star', 'a\\*b', '  indented', '[Tavla](ping-board:b1)'];
  const swap = (n, i, c) => n.copy(n.content.replaceChild(i, c));
  for (let k = 0; k < 400; k++) {
    const parts = Array.from({ length: 2 + rnd(7) }, () => PIECES[rnd(PIECES.length)]);
    const md = parts.map((p, i) => (i ? (rnd(3) ? '\n\n' : rnd(2) ? '\n' : '\n\n\n') : '') + p).join('');
    let doc = parseMarkdown(md);
    assert.equal(serializeMarkdown(doc), md, 'unchanged: the same text');
    // change some blocks: a fresh copy, or new text in a paragraph
    for (let c = 0; c < 1 + rnd(3); c++) {
      const i = rnd(doc.childCount), b = doc.child(i);
      const nb = b.type.name === 'paragraph' && rnd(2) ? b.type.create(null, rnd(2) ? schema.text('new **text** ' + k) : null) : schema.nodeFromJSON(b.toJSON());
      doc = swap(doc, i, nb);
    }
    const out = serializeMarkdown(doc);
    assert.deepEqual(parseMarkdown(out).toJSON(), doc.toJSON(), JSON.stringify(md) + ' -> ' + JSON.stringify(out));
  }
});

test('a board link on its own line is a board card, and is written back the same; inside text it stays text', () => {
  const md = 'Före\n\n[Retro (v2)](ping-board:abc-123)\n\nEfter [x](ping-board:zz) här';
  const doc = parseMarkdown(md);
  assert.deepEqual(doc.toJSON().content.map(b => b.type), ['paragraph', 'board_ref', 'paragraph']);
  assert.deepEqual({ ...doc.child(1).attrs }, { id: 'abc-123', title: 'Retro (v2)' });
  assert.equal(round(md), md);
  const typed = schema.node('doc', null, [schema.node('board_ref', { id: 'q1', title: 'Plan [ny]' })]);
  assert.equal(serializeMarkdown(typed), '[Plan (ny)](ping-board:q1)');
  assert.equal(serializeMarkdown(parseMarkdown('Lista\n[B](ping-board:b1)\nmer')), 'Lista\n[B](ping-board:b1)\nmer', 'right under a paragraph too');
});
