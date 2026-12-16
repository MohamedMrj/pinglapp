import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, search, insert, KEYPAD, keypress } from '../src/math/symbols.mjs';
import { parseTex, layout } from '../src/math/tex.mjs';
import { evaluate, MathError } from '../src/math/eval.mjs';
const measure = (s, px) => s.length * px * 0.55;
const MARK = '‸';
const all = CATEGORIES.flatMap(c => c.items.map(i => [c.id, i]));

describe('palette data', () => {
  test('ids unique, names in both languages, no empty categories', () => {
    assert.equal(new Set(CATEGORIES.map(c => c.id)).size, CATEGORIES.length);
    for (const c of CATEGORIES) { assert.ok(c.name.en && c.name.sv, c.id); assert.ok(c.items.length > 3, c.id); }
  });
  test('every button types something that typesets (marker removed, empty slots filled)', () => {
    for (const [cat, it] of all) {
      assert.ok(it.ch && it.tex, cat + ' ' + JSON.stringify(it));
      assert.ok(it.tex.split(MARK).length <= 2, 'one cursor mark at most: ' + it.tex);
      const filled = it.tex.replace(MARK, '').replace(/\{\}/g, '{x}').replace(/\[\]/g, '[x]');
      const withBase = /^[_^]/.test(filled) ? 'x' + filled : filled;
      assert.doesNotThrow(() => layout(parseTex(withBase), 20, measure), cat + ': ' + it.tex + ' -> ' + withBase);
    }
  });
  test('no duplicate buttons inside a category', () => { for (const c of CATEGORIES) { const seen = new Set(c.items.map(i => i.tex)); assert.equal(seen.size, c.items.length, c.id); } });
  test('there are enough symbols to teach with', () => assert.ok(all.length >= 140, String(all.length)));
});
describe('search', () => {
  test('by name in English and Swedish, by character and by LaTeX', () => {
    assert.ok(search('integral').some(i => i.ch === '∫')); assert.ok(search('summa').some(i => i.ch === '∑')); assert.ok(search('alfa').some(i => i.ch === 'α')); assert.ok(search('α').some(i => i.tex === '\\alpha'));
    assert.ok(search('\\leq').some(i => i.ch === '≤')); assert.ok(search('kvadratrot').some(i => i.ch === '√')); assert.ok(search('SQUARE ROOT').some(i => i.ch === '√'));
  });
  test('all words must match; empty or nonsense finds nothing; limit respected', () => {
    assert.deepEqual(search(''), []); assert.deepEqual(search('   '), []); assert.deepEqual(search(null), []); assert.deepEqual(search('zzzzqq'), []);
    assert.ok(search('greater equal').every(i => /greater/.test((i.names + i.ch + i.tex).toLowerCase()) && /equal/.test((i.names + i.ch + i.tex).toLowerCase())));
    assert.ok(search('a', 5).length <= 5);
  });
});
describe('inserting at the cursor', () => {
  test('template with a mark puts the caret there', () => { assert.deepEqual(insert('x=', 2, 2, '\\frac{‸}{}'), { text: 'x=\\frac{}{}', caret: 8 }); });
  test('plain symbol goes after itself', () => { assert.deepEqual(insert('ab', 1, 1, '\\alpha'), { text: 'a\\alphab', caret: 7 }); });
  test('a selection is wrapped into the first slot', () => { assert.deepEqual(insert('1+2', 0, 3, '\\sqrt{‸}'), { text: '\\sqrt{1+2}', caret: 9 }); });
  test('selection with a plain symbol is replaced', () => assert.deepEqual(insert('abc', 1, 2, '\\pi'), { text: 'a\\pic', caret: 4 }));
  test('out-of-range cursors are clamped', () => { assert.equal(insert('ab', -5, 99, 'x').text, 'x'); assert.equal(insert('ab', 99, 99, 'x').text, 'abx'); assert.equal(insert('ab', 'q', 1, 'x').text, 'xb'); assert.equal(insert('', 0, 0, '‸').text, ''); });
  test('the absolute-value template keeps its own bars', () => { const t = CATEGORIES[0].items.find(i => i.ch === '| |').tex; const r = insert('', 0, 0, t); assert.equal(r.text, '\\left|  \\right|'); assert.equal(r.caret, 7); });
});
describe('calculator keypad', () => {
  const press = (text, ...keys) => keys.reduce((s, k) => keypress(s.text, s.caret, s.caret, k), { text, caret: text.length });
  test('typing a sum', () => { const r = press('', '2', '×', '3', '+', '1', ',', '5'); assert.equal(r.text, '2×3+1,5'); assert.equal(evaluate(r.text), 7.5); });
  test('every key types something the engine can read once completed', () => {
    for (const [label, type, kind] of [...KEYPAD.basic, ...KEYPAD.scientific]) {
      if (kind === 'ctl') continue;
      const closes = (type.match(/\(/g) || []).length - (type.match(/\)/g) || []).length;
      const probe = kind === 'fn' && type.endsWith('(') ? type + '1' + ')'.repeat(Math.max(1, closes)) + '' : kind === 'op' && /^[\^!%]|^\^2$/.test(type) ? '2' + type : kind === 'op' && /^[÷×−+]$/.test(type) ? '4' + type + '2' : kind === 'op' && type === ';' ? 'max(1;2)' : kind === 'op' && type === '(' ? '(1)' : kind === 'op' && type === ')' ? '(1)' : type;
      let ok = true; try { evaluate(probe, { x: 1 }); } catch (e) { ok = e instanceof MathError && !(probe === type && /^[a-z]+\($/.test(type)); }
      assert.ok(ok, `${label}: ${type} -> ${probe}`);
    }
  });
  test('backspace and clear', () => {
    assert.equal(press('12', 'back').text, '1'); assert.equal(press('', 'back').text, ''); assert.equal(press('12', 'clear').text, '');
    assert.deepEqual(keypress('abcd', 1, 3, 'back'), { text: 'ad', caret: 1 }); assert.deepEqual(keypress('abcd', 2, 2, 'back'), { text: 'acd', caret: 1 });
  });
  test('typing in the middle', () => assert.deepEqual(keypress('13', 1, 1, '2'), { text: '123', caret: 2 }));
  test('unicode operators evaluate', () => { assert.equal(evaluate(press('', '8', '÷', '2', '−', '1').text), 3); assert.equal(evaluate('5!'), 120); });
});
