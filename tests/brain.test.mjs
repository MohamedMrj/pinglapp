// Brainstorming helpers: word counts and the word-cloud layout, and the priority chart's text.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { count, layout } from '../src/brain/words.mjs';
import { parse, quadrant, PRESETS, MAX_ITEMS } from '../src/brain/priority.mjs';

const measure = (s, px) => String(s).length * px * 0.55;
const plain = x => JSON.parse(JSON.stringify(x));

describe('word counts', () => {
  test('most frequent first, small words left out in both languages, case folded', () => {
    const c = count(['Bättre sökning och snabbare app', 'Snabbare sync', 'the app should be faster', 'App: offline!']);
    assert.deepEqual(plain(c.slice(0, 2)), [{ word: 'app', n: 3 }, { word: 'Snabbare', n: 2 }]);
    assert.ok(!c.some(x => ['och', 'the', 'should', 'be'].includes(x.word.toLowerCase())));
  });
  test('the most common spelling is shown; numbers and one-letter words are not counted', () => {
    assert.deepEqual(plain(count(['Kanban kanban Kanban', 'x 12 3,5 2027'])), [{ word: 'Kanban', n: 3 }]);
  });
  test('Swedish letters, hyphens and apostrophes stay part of words', () => {
    assert.deepEqual(count(['Återkoppling e-post don\'t'], { stop: false }).map(x => x.word).sort(), ["don't", 'e-post', 'Återkoppling'].sort());
  });
  test('max and ties (alphabetical)', () => { assert.deepEqual(count(['b a c d'], { max: 2, min: 1, stop: false }).map(x => x.word), ['a', 'b']); assert.deepEqual(count([null, undefined, '']), []); });
});
describe('word-cloud layout', () => {
  const words = count(['alpha alpha alpha beta beta gamma delta epsilon zeta eta theta iota kappa lambda my ny xi omikron pi rho sigma tau'], { stop: false });
  test('nothing overlaps and everything is inside', () => {
    const p = layout(words, measure, 500, 300);
    assert.ok(p.length >= 15, 'most words fit: ' + p.length);
    for (const a of p) assert.ok(a.x - a.w / 2 >= 0 && a.x + a.w / 2 <= 500 && a.y - a.h / 2 >= 0 && a.y + a.h / 2 <= 300, a.word);
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const a = p[i], b = p[j]; assert.ok(!(Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h), a.word + ' / ' + b.word);
    }
  });
  test('the most frequent word is the biggest and sits in the middle; same input, same picture', () => {
    const p = layout(words, measure, 500, 300);
    assert.equal(p[0].word, 'alpha'); assert.ok(p.every(x => x.size <= p[0].size)); assert.ok(Math.abs(p[0].x - 250) < 30 && Math.abs(p[0].y - 150) < 30);
    assert.deepEqual(layout(words, measure, 500, 300), p);
  });
  test('tiny boxes and empty lists', () => {
    assert.deepEqual(layout([], measure, 500, 300), []); assert.deepEqual(layout(words, measure, 5, 5), []);
    assert.ok(layout(words, measure, 80, 40).length <= 3);
  });
});
describe('priority chart', () => {
  test('scores in several notations, decimal comma included', () => {
    const { items, errors } = parse('Dark mode: 8, 3\nOffline: 6,5; 9\nSearch: 2 7\nExport: 8,3\nPhase 2: Mobile: 1.5, 10\n# comment\nBroken: 11, 2\nNo scores\nOne: 5', 10);
    assert.deepEqual(items.map(i => [i.name, i.x, i.y]), [['Dark mode', 8, 3], ['Offline', 6.5, 9], ['Search', 2, 7], ['Export', 8, 3], ['Phase 2: Mobile', 1.5, 10]]);
    assert.deepEqual(errors.map(e => e.line), [7, 8, 9]);
  });
  test('quadrants: the middle counts as high', () => { assert.equal(quadrant(2, 8), 0); assert.equal(quadrant(5, 5), 1); assert.equal(quadrant(1, 1), 2); assert.equal(quadrant(9, 2), 3); });
  test('presets have both languages and four quadrants', () => { for (const p of Object.values(PRESETS)) for (const l of ['en', 'sv']) { assert.ok(p[l].x && p[l].y); assert.equal(p[l].q.length, 4); } });
  test('limits', () => { assert.equal(parse(Array(100).fill('a: 1, 1').join('\n')).items.length, MAX_ITEMS); assert.doesNotThrow(() => parse(null)); assert.equal(parse('a: -1, 2').items.length, 0); });
});
