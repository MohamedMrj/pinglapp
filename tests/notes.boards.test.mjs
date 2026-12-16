// Notes and boards: links, and turning one into the other (src/notes/boards.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { boardRefText, boardRefs, BOARD_REF_RE, boardFromNote, noteFromBoard } from '../src/notes/boards.mjs';

let n = 0;
const rid = () => 'i' + (++n);

test('a board link is one line of its own; brackets in the title cannot break it', () => {
  assert.equal(boardRefText('abc', 'Plan [v2]'), '[Plan (v2)](ping-board:abc)');
  assert.ok(BOARD_REF_RE.test(boardRefText('abc', 'Plan [v2]')));
  assert.deepEqual(boardRefs('x\n[A](ping-board:a1)\n  [B](ping-board:b2)  \n[A again](ping-board:a1)\ntext [C](ping-board:c3) in a line'), ['a1', 'b2'], 'only lines of their own, once each');
});

test('a note becomes a board: the first heading is the title, each heading a column, each line a sticky note', () => {
  n = 0;
  const { title, items } = boardFromNote('# Retro\n\nIntro text\n\n## Bra\n\n- Snabb demo\n- [x] Klart i tid\n\n## Bättre\n\n1. Fler tester\n   \n[Tavla](ping-board:zz)\n\n| a | b |\n| --- | --- |\n| 1 | 2 |', { rid, author: 'me' });
  assert.equal(title, 'Retro');
  const cols = items.filter(i => i.type === 'rect').map(i => i.text);
  assert.deepEqual(cols, ['', 'Bra', 'Bättre'], 'text before the first section gets a column with no name');
  const st = items.filter(i => i.type === 'sticky');
  assert.deepEqual(st.map(i => i.text), ['Intro text', 'Snabb demo', 'Klart i tid', 'Fler tester', '1 · 2']);
  assert.equal(st.find(i => i.text === 'Klart i tid').fill, '#c9f2c7', 'a ticked item is green');
  assert.ok(items.every(i => i.author === 'me' && /^i\d+$/.test(i.id)));
  const z = Object.fromEntries(items.map(i => [i.text, i.z]));
  assert.ok(z['Bra'] < z['Snabb demo'], 'columns are below their notes');
  // each sticky is inside its column
  const bra = items.find(i => i.text === 'Bra'), s1 = items.find(i => i.text === 'Snabb demo');
  assert.ok(s1.x > bra.x && s1.x + s1.w < bra.x + bra.w && s1.y + s1.h < bra.y + bra.h);
});

test('a note with no heading: its first line is the title; an empty note gives an empty board with the fallback name', () => {
  assert.equal(boardFromNote('Inköp\n\n- mjölk', { rid }).title, 'Inköp');
  const e = boardFromNote('', { rid, untitled: 'Namnlös' });
  assert.equal(e.title, 'Namnlös');
  assert.deepEqual(e.items.map(i => i.type), ['text']);
});

test('a board becomes a note: frames are headings, what is in them a list (top to bottom), votes counted, connections listed', () => {
  const items = {
    t: { id: 't', type: 'text', x: 0, y: -80, w: 600, h: 40, text: 'Retro' },
    c1: { id: 'c1', type: 'rect', x: 0, y: 0, w: 300, h: 500, text: 'Bra' },
    c2: { id: 'c2', type: 'rect', x: 400, y: 0, w: 300, h: 500, text: 'Bättre' },
    s2: { id: 's2', type: 'sticky', x: 20, y: 200, w: 150, h: 100, text: 'Andra' },
    s1: { id: 's1', type: 'sticky', x: 20, y: 60, w: 150, h: 100, text: 'Första\nmed två rader', votes: { a: 2, b: 1 } },
    s3: { id: 's3', type: 'sticky', x: 420, y: 60, w: 150, h: 100, text: 'Mer test' },
    lone: { id: 'lone', type: 'sticky', x: 900, y: 0, w: 150, h: 100, text: 'Lös lapp' },
    empty: { id: 'empty', type: 'sticky', x: 20, y: 330, w: 150, h: 100, text: '  ' },
    hid: { id: 'hid', type: 'sticky', x: 20, y: 330, w: 150, h: 100, text: 'hemlig', hidden: true },
    a: { id: 'a', type: 'arrow', from: 's1', to: 's3', x1: 0, y1: 0, x2: 1, y2: 1, text: 'leder till' },
    p: { id: 'p', type: 'stroke', pts: [[0, 0]] },
  };
  const md = noteFromBoard({ id: 'B1', title: 'Retro', items }, { words: { other: 'Övrigt', links: 'Kopplingar', votes: n => n + ' röster' } });
  assert.equal(md, ['# Retro', '[Retro](ping-board:B1)', '## Bra', '- Första (3 röster)\n  med två rader\n- Andra', '## Bättre', '- Mer test',
    '## Övrigt', '- Lös lapp', '## Kopplingar', '- Första → Mer test (leder till)'].join('\n\n'));
});

test('a board with no frames is a plain list; nested frames are nested headings', () => {
  const items = {
    s1: { id: 's1', type: 'sticky', x: 0, y: 0, w: 100, h: 100, text: 'A' },
    s2: { id: 's2', type: 'sticky', x: 200, y: 0, w: 100, h: 100, text: 'B' },
  };
  assert.equal(noteFromBoard({ id: 'x', title: '', items }, { link: false }), '- A\n- B');
  const nest = {
    big: { id: 'big', type: 'rect', x: 0, y: 0, w: 1000, h: 1000, text: 'Hela' },
    small: { id: 'small', type: 'rect', x: 50, y: 50, w: 400, h: 400, text: 'Del' },
    s: { id: 's', type: 'sticky', x: 100, y: 100, w: 100, h: 100, text: 'Inne' },
    s2: { id: 's2', type: 'sticky', x: 600, y: 600, w: 100, h: 100, text: 'Ute' },
  };
  assert.equal(noteFromBoard({ id: 'x', title: 'T', items: nest }, { link: false }), '# T\n\n## Hela\n\n- Ute\n\n### Del\n\n- Inne');
});
