// Systems of linear equations (src/math/system.mjs): exact elimination with steps.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { solveSystem } from '../src/math/system.mjs';
import { SolveError } from '../src/math/solve.mjs';
import { parseTex } from '../src/math/tex.mjs';

const plain = v => JSON.parse(JSON.stringify(v));
const why = e => { try { solveSystem(e); return 'no error'; } catch (x) { assert.ok(x instanceof SolveError, String(x)); return x.message; } };

describe('one solution', () => {
  test('two and three unknowns, with a check that agrees', () => {
    const a = solveSystem(['2x + 3y = 7', 'x - y = 1']);
    assert.equal(a.kind, 'unique'); assert.deepEqual(plain(a.solution), { x: '2', y: '1' }); assert.equal(a.steps.at(-1).ok, true);
    assert.deepEqual(plain(solveSystem(['x + y + z = 6', '2x - y + z = 3', 'x + 2y - z = 2']).solution), { x: '1', y: '2', z: '3' });
    assert.deepEqual(plain(solveSystem(['2(x + y) = 10', 'x/2 - y = -1']).solution), { x: '8/3', y: '7/3' });
    assert.deepEqual(plain(solveSystem(['0,5x = 2y', 'x + y = 5']).solution), { x: '4', y: '1' });
  });
  test('equations as text: one a line, or separated by ";"', () => {
    assert.deepEqual(plain(solveSystem('x + y = 10\nx - y = 2').solution), { x: '6', y: '4' });
    assert.deepEqual(plain(solveSystem('x + y = 10; x - y = 2').solution), { x: '6', y: '4' });
    assert.deepEqual(plain(solveSystem('\n  x + y = 10 \n\n x - y = 2 \n').solution), { x: '6', y: '4' });
  });
  test('unknowns in the usual order, whatever order they are written in', () => {
    assert.deepEqual(solveSystem(['z + y + x = 3', 'x = 1', 'y = 1']).vars, ['x', 'y', 'z']);
    assert.deepEqual(solveSystem(['b + a = 3', 'a - b = 1']).vars, ['a', 'b']);
    assert.deepEqual(solveSystem(['q + p = 3', 'p - q = 1']).vars, ['p', 'q']);
  });
  test('row operations are named: swap to get a 1 first, eliminate, scale', () => {
    const r = solveSystem(['2x + 3y = 7', 'x - y = 1']);
    assert.deepEqual(r.steps.map(s => s.rule), ['start', 'swap', 'elim', 'scale', 'elim', 'answer', 'check']);
    assert.deepEqual([r.steps[2].row, r.steps[2].from, r.steps[2].byText], [2, 1, '2']);
    assert.equal(r.steps[3].byText, '1/5');
    assert.equal(r.steps.find(s => s.rule === 'answer').text, 'x = 2, y = 1');
  });
  test('"y = 2x + 1" forms are tidied to unknowns on the left first', () => {
    const r = solveSystem(['y = 2x + 1', 'y = -x + 4']);
    assert.equal(r.steps[1].rule, 'tidy'); assert.equal(r.steps[1].text, '−2x + y = 1  |  x + y = 4');
    assert.deepEqual(plain(r.solution), { x: '1', y: '3' });
    assert.notEqual(solveSystem(['x + y = 2', 'x - y = 0']).steps[1].rule, 'tidy', 'nothing to tidy');
  });
  test('every step can be typeset', () => {
    for (const e of [['2x + 3y = 7', 'x - y = 1'], ['x + y + z = 1', 'x - y = 0'], ['x + y = 2', 'x + y = 3'], ['0,5x = 2y', 'x + y = 5'], ['3x = 6']])
      for (const s of solveSystem(e).steps) if (s.tex) assert.doesNotThrow(() => parseTex(s.tex), s.tex);
  });
});
describe('none, or infinitely many', () => {
  test('parallel lines: no solution, shown as 0 = 1', () => {
    const r = solveSystem(['x + y = 2', 'x + y = 3']);
    assert.equal(r.kind, 'none'); assert.equal(r.solution, null); assert.equal(r.steps.at(-1).text, '0 = 1');
  });
  test('the same line twice: infinitely many, in terms of the free unknown', () => {
    const r = solveSystem(['x + y = 2', '2x + 2y = 4']);
    assert.equal(r.kind, 'infinite'); assert.deepEqual(r.free, ['y']); assert.deepEqual(plain(r.general), { x: '2 − y' });
    assert.ok(r.steps.some(s => s.rule === 'drop'));
    const p = solveSystem(['x + y + z = 1', 'x - y = 0']);
    assert.deepEqual(p.free, ['z']); assert.deepEqual(plain(p.general), { x: '1/2 − (1/2)z', y: '1/2 − (1/2)z' });
    assert.deepEqual(plain(solveSystem(['x - y = 0', '2x = 2y']).general), { x: 'y' });
  });
});
describe('what it refuses, and says why', () => {
  test('clear messages, naming the equation', () => {
    assert.equal(why(['x*y = 1', 'x = 2']), 'equation 1: not linear'); assert.equal(why(['x = 1', 'x^2 + y = 1']), 'equation 2: not linear');
    assert.equal(why(['x + y']), 'equation 1: no "="'); assert.equal(why(['sin(x) = 1']), 'equation 1: function: sin');
    assert.equal(why(['x/y = 2']), 'equation 1: unknown in a denominator'); assert.equal(why(['1 = 2']), 'no unknowns'); assert.equal(why(''), 'no equations');
    assert.equal(why(Array(7).fill('x = 1')), 'too many equations'); assert.equal(why(['a+b+c+d+f+g+h = 1']), 'too many unknowns'); assert.equal(why(['x + e = 1']), 'equation 1: constant: e');
    assert.match(why(['x + = 1']), /^equation 1: not understood/); assert.equal(why(['x = 1/0']), 'equation 1: division by zero');
  });
  test('constant powers are fine, unknown powers are not', () => {
    assert.deepEqual(plain(solveSystem(['2^3 x = 16']).solution), { x: '2' }); assert.deepEqual(plain(solveSystem(['x^1 = 3']).solution), { x: '3' });
    assert.equal(why(['2^x = 8']), 'equation 1: not linear'); assert.equal(why(['10^999 x = 1']), 'equation 1: numbers too large');
  });
});

// ---------------------------------------------------------------- the board object
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS } from '../src/packs/math/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';
function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const reg = register(registerManifests(createRegistry())), SK = KINDS.find(k => k.id === 'math.system');
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const make = d => { const it = reg.create('math.system', 0, 0, 'i1'); Object.assign(it.data, d); it.w = 560; it.h = 500; return it; };
const words = (d, locale = 'en') => { const c = rec(); SK.draw(c, make(d), Object.assign({}, ctx, { locale })); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };

describe('the system solver on the board', () => {
  test('row operations worded in the user\'s language', () => {
    const en = words({}), sv = words({}, 'sv');
    for (const s of ['System of equations', 'Swap (1) and (2)', '(2) − 2 · (1)', 'Multiply (2) by 1/5', '(1) + 1 · (2)', 'Solution', 'Check: every equation holds']) assert.ok(en.includes(s), s + ' in ' + en.join('|'));
    for (const s of ['Ekvationssystem', 'Byt plats på (1) och (2)', 'Multiplicera (2) med 1/5', 'Lösning', 'Kontroll: alla ekvationer stämmer']) assert.ok(sv.includes(s), s);
  });
  test('no solution and infinitely many are said plainly', () => {
    assert.ok(words({ eqs: 'x + y = 2\nx + y = 3' }, 'sv').includes('Omöjligt: saknar lösning'));
    assert.ok(words({ eqs: 'x + y = 2\n2x + 2y = 4' }).includes('Infinitely many solutions'));
  });
  test('mistakes name the equation, in Swedish too', () => {
    assert.equal(words({ eqs: 'x + y = 1\nx*y = 2' }, 'sv')[0], 'Ekvation 2: inte linjär');
    assert.equal(words({ eqs: 'x + y = 1\nx*y = 2' })[0], 'Equation 2: not linear');
    assert.equal(words({ eqs: '' }, 'sv')[0], 'inga ekvationer');
    assert.equal(words({ eqs: 'x/y = 1' }, 'sv')[0], 'Ekvation 1: den obekanta står i en nämnare');
  });
  test('exercise mode hides everything but the system; Show reveals it', () => {
    let it = make({ hide: true });
    assert.deepEqual(words(it.data).filter(s => /^[A-Z]/.test(s)), ['System of equations', 'The solution is hidden – try it yourself first']);
    it = reg.setField(it, 'reveal', true); assert.equal(it.data.shown, true);
    it = reg.setField(it, 'eqs', 'x = 1\ny = 2'); assert.equal(it.data.shown, false);
  });
  test('the card fits its steps and never throws', () => {
    const f = d => SK.fit(make(d)).h;
    assert.ok(f({ eqs: 'x + y + z = 6\n2x - y + z = 3\nx + 2y - z = 2' }) > f({ eqs: '3x = 6' }));
    for (const eqs of ['', '=', 'x = 1\n'.repeat(7), 'a+b+c+d+f+g+h = 1', 'x + y = 2\nx + y = 3', '1 = 1', 'x\ny', '0,5x + 0,25y = 1\nx - y = 0,5'])
      for (const locale of ['en', 'sv']) { assert.doesNotThrow(() => SK.draw(rec(), make({ eqs }), Object.assign({}, ctx, { locale })), eqs); assert.doesNotThrow(() => SK.fit(make({ eqs })), eqs); }
  });
  test('validity', () => { for (const d of [{ eqs: 5 }, { eqs: 'x'.repeat(1201) }, { hide: 1 }]) assert.ok(!reg.validObj(make(d)), JSON.stringify(d)); });
});
