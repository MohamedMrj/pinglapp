// Story arcs, flashcard sessions, timelines (src/story, src/learn) and colour harmonies (src/ux/color.mjs).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, tension, parseBeats, MAX_BEATS } from '../src/story/arc.mjs';
import { parseCards, start, clean, answer, firstTime } from '../src/learn/cards.mjs';
import { parseWhen, parseSpan, parseEvents, lanes, yearText, axisTicks, toDate } from '../src/learn/timeline.mjs';
import { toHsl, fromHsl, harmony, hex, parse, HARMONIES } from '../src/ux/color.mjs';

const plain = v => JSON.parse(JSON.stringify(v));
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

describe('story arc', () => {
  test('the curve goes through the template points and stays within 0-1', () => {
    for (const [id, t] of Object.entries(TEMPLATES)) {
      for (const [x, y] of t.curve) assert.ok(near(tension(id, x), y), id + ' at ' + x);
      for (let i = 0; i <= 100; i++) { const v = tension(id, i / 100); assert.ok(v >= 0 && v <= 1, id); }
      assert.ok(t.stages.every((s, i) => s.en && s.sv && (i === 0 || s.at > t.stages[i - 1].at)), id + ' stages in order');
    }
    assert.ok(near(tension('nope', 0.5), tension('three', 0.5)));
    assert.equal(tension('three', -5), tension('three', 0));
  });
  test('beats: titles and notes, places in %, turning points', () => {
    const b = parseBeats('Start: Maja bakes\n! 25% The letter\n# comment\n50,5% Middle');
    assert.deepEqual(plain(b.map(x => [x.title, x.note, x.key])), [['Start', 'Maja bakes', false], ['The letter', '', true], ['Middle', '', false]]);
    assert.ok(near(b[1].at, 0.25) && near(b[2].at, 0.505) && b[0].at < 0.25);
  });
  test('beats without a place are spread evenly, in order, between fixed ones', () => {
    const at = t => parseBeats(t).map(x => Math.round(x.at * 1000) / 1000);
    assert.deepEqual(at('A'), [0.5]);
    assert.deepEqual(at('A\nB\nC'), [0.05, 0.5, 0.95]);
    assert.deepEqual(at('A\n50% B\nC\nD'), [0.05, 0.5, 0.725, 0.95]);
    assert.deepEqual(at('20% A\nB\n80% C'), [0.2, 0.5, 0.8]);
    assert.deepEqual(at('A\nB\n20% C'), [0.05, 0.125, 0.2]);
    for (const s of ['A\n10% B\nC\nD\n90% E\nF', '200% A\nB']) { const v = at(s); assert.ok(v.every((x, i) => x >= 0 && x <= 1 && (i === 0 || x >= v[i - 1])), s); }
    assert.equal(parseBeats('x\n'.repeat(100)).length, MAX_BEATS);
  });
});

describe('flashcards', () => {
  test('separators and comments; lines without a back are named', () => {
    const p = parseCards('Hund :: Dog\nH2O | water\nKatt\tCat\nsol — sun\n# rubrik\nnothing here\n:: no front');
    assert.deepEqual(plain(p.cards), [{ front: 'Hund', back: 'Dog' }, { front: 'H2O', back: 'water' }, { front: 'Katt', back: 'Cat' }, { front: 'sol', back: 'sun' }]);
    assert.deepEqual(plain(p.errors), [{ line: 6 }, { line: 7 }]);
  });
  test('a session: known cards leave, missed ones come back after three others', () => {
    let s = start(6);
    assert.deepEqual(s.queue, [0, 1, 2, 3, 4, 5]);
    s = answer(s, true); s = answer(s, false);
    assert.deepEqual(s.queue, [2, 3, 4, 1, 5]); assert.deepEqual(s.done, [0]); assert.deepEqual(s.missed, [1]);
    while (s.queue.length) s = answer(s, true);
    assert.equal(s.done.length, 6); assert.equal(firstTime(s), 5);
    assert.deepEqual(answer(s, true), s, 'nothing left: nothing changes');
  });
  test('the last card missed comes straight back', () => { let s = answer(start(1), false); assert.deepEqual(s.queue, [0]); });
  test('shuffling uses the random source and keeps every card once', () => {
    const vals = [0.9, 0.1, 0.5, 0.3, 0.7]; let i = 0;
    const s = start(6, () => vals[i++ % vals.length]);
    assert.deepEqual([...s.queue].sort(), [0, 1, 2, 3, 4, 5]); assert.notDeepEqual(s.queue, [0, 1, 2, 3, 4, 5]);
  });
  test('a stored session is cleaned against the cards: gone cards drop, new cards join, duplicates go', () => {
    const s = clean({ queue: [3, 3, 9, 1], done: [0, 1], missed: [7, 3], flipped: true }, 5);
    assert.deepEqual(s.queue, [3, 1, 2, 4]); assert.deepEqual(s.done, [0]); assert.deepEqual(s.missed, [3]); assert.equal(s.flipped, true);
    assert.deepEqual(clean(null, 2), { queue: [0, 1], done: [], missed: [], flipped: false });
    assert.equal(clean({ queue: [], done: [0], flipped: true }, 1).flipped, false);
  });
});

describe('timeline', () => {
  test('years, before Christ, months and dates as decimal years', () => {
    assert.equal(parseWhen('1789'), 1789); assert.equal(parseWhen('-500'), -500);
    for (const s of ['500 f.Kr.', '500 f Kr', '500 BC', '500 bce', '500 B.C.']) assert.equal(parseWhen(s), -500, s);
    assert.equal(parseWhen('79 e.Kr.'), 79); assert.equal(parseWhen('ca 1200'), 1200); assert.equal(parseWhen('AD 79'), null);
    assert.ok(near(parseWhen('2027-07'), 2027 + 181 / 365)); assert.ok(near(parseWhen('jul 2027'), parseWhen('2027-07')));
    assert.ok(near(parseWhen('2024-12-31'), 2024 + 365 / 366)); assert.ok(near(parseWhen('19 jan 2027'), 2027 + 18 / 365));
    for (const s of ['', 'soon', '2027-13', '19 jan', '2027-02-30']) assert.equal(parseWhen(s), null, s);
  });
  test('spans', () => {
    assert.deepEqual(parseSpan('1914–1918'), [1914, 1918]); assert.deepEqual(parseSpan('1914-1918'), [1914, 1918]); assert.deepEqual(parseSpan('1939 - 1945'), [1939, 1945]);
    assert.deepEqual(parseSpan('500–400 f.Kr.'), [-500, -400]); assert.deepEqual(parseSpan('27 BC – 476'), [-27, 476]); assert.deepEqual(parseSpan('1918 till 1914'), [1914, 1918]);
    const d = parseSpan('2027-01-19 till 2027-02-03'); assert.ok(d[0] < d[1] && d[0] > 2027);
    assert.deepEqual(parseSpan('2027-01')[1], null, 'a month is not a span');
    assert.equal(parseSpan('then – now'), null);
  });
  test('events: sorted, important ones, bad lines named', () => {
    const p = parseEvents('1815: Waterloo\n! 1789: Revolution\n1861–1865: Civil war\nsoon: later\nNo colon 1900\n1900:');
    assert.deepEqual(plain(p.events.map(e => [e.when, e.from, e.to, e.key])), [['1789', 1789, null, true], ['1815', 1815, null, false], ['1861–1865', 1861, 1865, false], ['1900', 1900, null, false]]);
    assert.deepEqual(plain(p.errors), [{ line: 4 }, { line: 5 }]);
  });
  test('lanes: no two labels overlap in one lane', () => {
    const items = [[0, 50], [20, 70], [60, 120], [130, 160], [65, 90]].sort((a, b) => a[0] - b[0]), ln = lanes(items, 5);
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (ln[i] === ln[j]) assert.ok(items[i][1] + 5 <= items[j][0] || items[j][1] + 5 <= items[i][0], i + ',' + j);
    assert.equal(Math.max(...lanes([[0, 10], [1, 10], [2, 10], [3, 10]], 0, 2)), 1, 'never more lanes than allowed');
  });
  test('axis ticks: years for long spans, months for a year or two, days for weeks', () => {
    assert.deepEqual(axisTicks(1789, 1920, 8).map(t => t.label), ['1800', '1820', '1840', '1860', '1880', '1900', '1920']);
    assert.deepEqual(axisTicks(-800, -100, 8, 'sv').map(t => t.label).slice(0, 2), ['800 f.Kr.', '700 f.Kr.']);
    assert.deepEqual(axisTicks(parseWhen('2026-12-15'), parseWhen('2027-07-15'), 8, 'sv').map(t => t.label), ['jan 2027', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul']);
    assert.deepEqual(axisTicks(parseWhen('2027-01-01'), parseWhen('2027-01-22'), 8).map(t => t.label), ['1 Jan', '8 Jan', '15 Jan', '22 Jan']);
    for (const [a, b] of [[0, 1e6], [2027, 2027.001], [-5000, 2027]]) { const t = axisTicks(a, b, 8); assert.ok(t.length >= 1 && t.length <= 60 && t.every(x => x.v >= a && x.v <= b), a + '..' + b); }
    assert.deepEqual(toDate(parseWhen('2024-12-31')), [2024, 12, 31]); assert.deepEqual(toDate(parseWhen('2027-03-01')), [2027, 3, 1]);
  });
  test('years as text', () => { assert.equal(yearText(-500, 'sv'), '500 f.Kr.'); assert.equal(yearText(-500), '500 BC'); assert.equal(yearText(1914.4), '1914'); });
});

describe('colour harmonies', () => {
  test('HSL round trip', () => {
    for (const h of ['#1971c2', '#ff0000', '#000000', '#ffffff', '#808080', '#2a9d8f', '#e76f51']) assert.equal(hex(fromHsl(...toHsl(parse(h)))), h);
  });
  test('the base comes first; complementary is across the wheel', () => {
    for (const k of HARMONIES) { const p = harmony([25, 113, 194], k); if (k !== 'scale') assert.deepEqual(p[0], [25, 113, 194], k); assert.ok(p.every(c => c.every(v => v >= 0 && v <= 255)), k); }
    assert.equal(hex(harmony([255, 0, 0], 'complementary')[1]), '#00ffff');
    assert.deepEqual(harmony([255, 0, 0], 'triad').map(hex), ['#ff0000', '#00ff00', '#0000ff']);
    assert.equal(harmony([10, 20, 30], 'scale').length, 7);
  });
});
