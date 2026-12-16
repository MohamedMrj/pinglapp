// Handwriting recognition (src/ink/recognize.mjs): characters by $P point clouds, then the layout of a line.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS, classify, read, learn, cleanLearned, split, cloud, match } from '../src/ink/recognize.mjs';

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
// a hand: scale, slant, a slow wobble along each stroke, a little jitter, strokes in any order and direction
const hand = strokes => {
  const sx = 1 + rnd() * 0.4, sy = 1 + rnd() * 0.4, sh = rnd() * 0.35;
  return strokes.map(s => {
    const ph = rnd() * 6, ax = rnd() * 10, ay = rnd() * 10, dx = rnd() * 6, dy = rnd() * 6;
    const q = s.map(([x, y], i) => [x * sx + y * sh + dx + ax * Math.sin(ph + i / 6) + rnd() * 2, y * sy + dy + ay * Math.cos(ph + i / 7) + rnd() * 2]);
    return rnd() > 0 ? q : q.reverse();
  }).sort(() => rnd());
};
const glyph = ch => GLYPHS.find(g => g[0] === ch)[2];
// a character at (x, y), size s (the glyph box is 100)
const put = (ch, x, y, s = 1) => glyph(ch).map(st => st.map(([a, b]) => [x + a * s, y + b * s]));
// written left to right with natural spacing: letters a small gap apart, words a wider one
const writeLine = (text, { x = 0, y = 0, s = 0.4, gap = 6 } = {}) => {
  const out = [];
  for (const ch of text) {
    if (ch === ' ') { x += 100 * s * 0.6; continue; }
    const st = put(ch, 0, y, s), x0 = Math.min(...st.flat().map(p => p[0])), x1 = Math.max(...st.flat().map(p => p[0]));
    out.push(...st.map(s2 => s2.map(([a, b]) => [a - x0 + x, b]))); x += x1 - x0 + gap;
  }
  return out;
};

describe('one character', () => {
  test('every built-in glyph reads as itself', () => {
    for (const [ch, kind, strokes] of GLYPHS) assert.equal(classify(strokes, { mode: kind === 'l' ? 'text' : 'math' })[0].ch, ch, ch);
  });
  test('handwritten (scaled, slanted, wobbly, any stroke order): over 93 % right first time, over 97 % among the top three', () => {
    let ok = 0, top3 = 0, n = 0;
    for (let r = 0; r < 12; r++) for (const [ch, kind, strokes] of GLYPHS) {
      const c = classify(hand(strokes), { mode: kind === 'l' ? 'text' : 'math' }); n++;
      if (c[0].ch === ch) ok++;
      if (c.some(x => x.ch === ch)) top3++;
    }
    assert.ok(ok / n > 0.93, `top 1: ${(ok / n * 100).toFixed(1)} %`);
    assert.ok(top3 / n > 0.97, `top 3: ${(top3 / n * 100).toFixed(1)} %`);
  });
  test('the point cloud does not care about stroke order, direction or size', () => {
    const plus = glyph('+'), other = [[...plus[1]].reverse(), [...plus[0]].reverse()].map(s => s.map(([x, y]) => [x * 3 + 500, y * 3 - 40]));
    assert.ok(match(cloud(plus), cloud(other)) < 0.05);
  });
  test('dots are matched apart from the body: i, j, ä, ö, !', () => {
    assert.deepEqual(split(glyph('i')).sig, 'a');
    assert.deepEqual(split(glyph('ä')).sig, 'aa');
    assert.deepEqual(split(glyph('!')).sig, 'b');
    assert.deepEqual(split(glyph('l')).sig, '');
    for (const ch of ['i', 'j', 'ä', 'ö', 'å', '!', '?']) for (let r = 0; r < 5; r++) assert.equal(classify(hand(glyph(ch)), { mode: 'text' })[0].ch === ch || classify(hand(glyph(ch)))[0].ch === ch, true, ch);
  });
  test('the mode tips the balance between look-alikes: 0 in maths, o in text', () => {
    const ring = [Array.from({ length: 40 }, (_, i) => [50 + 35 * Math.cos(i / 39 * 2 * Math.PI), 50 + 44 * Math.sin(i / 39 * 2 * Math.PI)])];
    assert.equal(classify(ring, { mode: 'math' })[0].ch, '0');
    assert.equal(classify(ring, { mode: 'text' })[0].ch, 'o');
  });
});

describe('a line: characters, spaces, exponents, fractions', () => {
  test('2+3=5 is maths, with a formula', () => {
    const r = read(writeLine('2+3=5'));
    assert.equal(r.text, '2+3=5'); assert.equal(r.tex, '2+3=5'); assert.equal(r.mode, 'math'); assert.equal(r.groups.length, 5);
  });
  test('words with a space are text', () => {
    const r = read(writeLine('hej då'));
    assert.equal(r.text, 'hej då'); assert.equal(r.mode, 'text');
  });
  test('a small raised character is an exponent', () => {
    const r = read([...put('x', 0, 20, 0.5), ...put('2', 58, 0, 0.25), ...put('+', 100, 25, 0.4), ...put('1', 150, 20, 0.5)]);
    assert.equal(r.text, 'x^2+1'); assert.equal(r.tex, 'x^{2}+1');
  });
  test('a bar with something above and below is a fraction', () => {
    const r = read([...put('1', 20, 0, 0.4), ...put('-', -10, -5, 1), ...put('2', 20, 80, 0.4)]);
    assert.equal(r.tex, '\\frac{1}{2}'); assert.equal(r.text, '(1)/(2)'); assert.equal(r.mode, 'math');
  });
  test('two lines are read top to bottom', () => {
    const r = read([...writeLine('ab', { y: 0 }), ...writeLine('cd', { y: 80 })], { mode: 'text' });
    assert.equal(r.text, 'ab\ncd');
  });
  test('a tiny mark on the line is a full stop in text, a dot for multiplication in maths', () => {
    const dotAt = (x, y) => [Array.from({ length: 6 }, (_, i) => [x + Math.cos(i) * 1.5, y + Math.sin(i) * 1.5])];
    assert.equal(read([...writeLine('ab'), ...dotAt(115, 38)], { mode: 'text' }).text, 'ab.');
    assert.equal(read([...put('2', 0, 0, 0.4), ...dotAt(62, 20), ...put('3', 80, 0, 0.4)], { mode: 'math' }).tex, '2\\cdot 3');
  });
  test('nothing, or broken input, reads as nothing', () => {
    assert.deepEqual(read([]).groups, []);
    assert.equal(read([[[NaN, 1]], 'x', null]).text, '');
  });
});

describe('learning the user\'s handwriting', () => {
  // an unusual "4" that the built-in templates take for something else
  const myFour = [[[0, 0], [0, 60], [60, 60], [60, 0], [60, 100]]];
  test('a corrected reading teaches the templates, which then win', () => {
    const before = read(myFour, { mode: 'math' });
    const learned = learn(before, '4', []);
    assert.equal(learned.length, 1); assert.equal(learned[0].ch, '4');
    assert.equal(read(myFour.map(s => s.map(([x, y]) => [x * 1.1 + 300, y * 0.95])), { mode: 'math', learned }).text, '4');
  });
  test('learning needs one character per written group; spaces are ignored', () => {
    const r = read(writeLine('ab'), { mode: 'text' });
    assert.equal(learn(r, 'abc', []), null);
    assert.equal(learn(r, 'a b', []).length, 2);
  });
  test('stored templates are checked and kept to the last 400', () => {
    const one = learn(read(myFour), 'X', [])[0];
    assert.deepEqual(cleanLearned([one, { ch: 'ab', cloud: one.cloud }, { ch: 'y', cloud: [] }, null, { ch: 'z', cloud: one.cloud.map(() => [NaN, 0]) }]).map(t => t.ch), ['X']);
    assert.equal(cleanLearned(Array.from({ length: 450 }, () => one)).length, 400);
    assert.deepEqual(cleanLearned('nope'), []);
  });
});

test('the plain reading becomes TeX for a formula', async () => {
  const { toTex } = await import('../src/ink/recognize.mjs');
  assert.equal(toTex('x^2+1'), 'x^{2}+1');
  assert.equal(toTex('2^10'), '2^{10}');
  assert.equal(toTex('(1)/(2)+3'), '\\frac{1}{2}+3');
  assert.equal(toTex('2·3'), '2\\cdot 3');
  assert.equal(toTex('a = b\nc'), 'a=b \\\\ c');
  for (const s of ['2+3=5', 'x^2+1']) assert.equal(toTex(read(writeLine(s.replace('^', ''))).text) === read(writeLine(s.replace('^', ''))).tex, true, s);
});
