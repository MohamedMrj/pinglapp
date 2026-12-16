// Solving equations with steps (src/math/solve.mjs): exact fractions, school methods, clear refusals.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { solve, Q, numericRoots, polyText, SolveError } from '../src/math/solve.mjs';

const sol = (e, o) => solve(e, o).solutions.map(s => s.exact ?? Math.round(s.value * 1e9) / 1e9);
const rules = (e, o) => solve(e, o).steps.map(s => s.rule);
const texts = (e, o) => solve(e, o).steps.map(s => s.text);

describe('exact fractions', () => {
  test('decimals are taken as written, results are reduced', () => {
    assert.equal(Q.of(0.1).text(), '1/10'); assert.equal(Q.of(1.25).text(), '5/4'); assert.equal(Q.of(-3).text(), '-3'); assert.equal(Q.of(1e21).text(), '1000000000000000000000');
    assert.equal(new Q(6n, -4n).text(), '-3/2'); assert.equal(Q.of(0.1).add(0.2).text(), '3/10');
    assert.equal(new Q(9n, 4n).sqrt().text(), '3/2'); assert.equal(new Q(2n).sqrt(), null);
    assert.equal(new Q(-3n, 4n).tex(), '-\\frac{3}{4}');
    assert.throws(() => new Q(1n, 0n), SolveError); assert.throws(() => Q.of(Infinity), SolveError);
  });
  test('polynomials are written the way people write them', () => {
    assert.equal(polyText([new Q(-7n), new Q(5n), new Q(3n)]), '3x² + 5x − 7');
    assert.equal(polyText([new Q(0n), new Q(-1n), new Q(1n)], 'y'), 'y² − y');
    assert.equal(polyText([new Q(1n), new Q(1n, 2n)]), '(1/2)x + 1');
    assert.equal(polyText([new Q(0n)]), '0');
    assert.equal(polyText([new Q(1n), new Q(0n), new Q(-2n)], 'x', true), '-2x^{2} + 1');
  });
});
describe('linear equations', () => {
  test('unknowns to the left, numbers to the right, then divide, then check', () => {
    assert.deepEqual(sol('3x + 5 = 2x - 7'), ['-12']);
    assert.deepEqual(texts('3x + 5 = 2x - 7'), ['3x + 5 = 2x - 7', 'x + 5 = −7', 'x = −12', '−31 = −31']);
    assert.deepEqual(rules('3x + 5 = 2x - 7'), ['start', 'sub', 'sub', 'check']);
    assert.equal(solve('3x + 5 = 2x - 7').steps[1].by.text, '2x');
  });
  test('brackets are expanded first; fractions and decimal commas stay exact', () => {
    assert.deepEqual(rules('2(x - 3) = 4'), ['start', 'simplify', 'add', 'div', 'check']);
    assert.deepEqual(sol('2(x - 3) = 4'), ['5']); assert.deepEqual(sol('x/3 + 1 = 2'), ['3']); assert.deepEqual(sol('0,5x = 1,25'), ['5/2']);
    assert.deepEqual(sol('x/3 = 1/7'), ['3/7']); assert.deepEqual(sol('0.1x + 0.2 = 0.3'), ['1']);
  });
  test('an unknown only on the right is turned round; −x = 4 changes sign', () => {
    assert.deepEqual(rules('5 = 2y + 1'), ['start', 'swap', 'sub', 'div', 'check']);
    assert.equal(solve('5 = 2y + 1').variable, 'y'); assert.deepEqual(sol('5 = 2y + 1'), ['2']);
    assert.deepEqual(rules('-x = 4'), ['start', 'negate', 'check']);
  });
  test('the check always agrees', () => {
    for (const e of ['7x - 3 = 2(x + 1)', '(x + 1)/4 = (2x - 1)/3', '1,5t - 2 = 0,25t', '-(3 - x) = 2x']) assert.equal(solve(e).steps.at(-1).ok, true, e);
  });
  test('true for every x, or for none', () => {
    assert.equal(solve('2(x + 1) = 2x + 2').kind, 'identity'); assert.deepEqual(rules('x + 1 = x'), ['start', 'never']);
    assert.equal(solve('x + 1 = x').kind, 'contradiction'); assert.equal(solve('3 = 3').kind, 'identity');
  });
});
describe('quadratic equations', () => {
  test('the pq formula (default) and the quadratic formula give the same roots', () => {
    for (const e of ['x^2 - 5x + 6 = 0', '2x^2 + 3x - 2 = 0', 'x^2 + 2x - 1 = 0', '3x^2 - 2x + 5 = x^2 + 4', 'x^2 + 6x + 9 = 0', '4x^2 - 4x - 1 = 0'])
      assert.deepEqual(sol(e), sol(e, { method: 'formula' }), e);
    assert.deepEqual(sol('x^2 - 5x + 6 = 0'), ['2', '3']); assert.deepEqual(sol('2x^2 + 3x - 2 = 0'), ['-2', '1/2']);
    assert.ok(rules('2x^2 + 3x - 2 = 0').includes('div') && rules('2x^2 + 3x - 2 = 0').includes('pq'));
    assert.ok(rules('2x^2 + 3x - 2 = 0', { method: 'formula' }).includes('formula'));
  });
  test('roots that are not fractions are simplified square roots, with decimals', () => {
    const r = solve('x^2 + 2x - 1 = 0'); assert.deepEqual(r.solutions.map(s => s.exact), ['-1 - √2', '-1 + √2']);
    assert.ok(Math.abs(r.solutions[1].value - (Math.SQRT2 - 1)) < 1e-12);
    assert.deepEqual(sol('x^2 = 8'), ['-2√2', '2√2']); assert.deepEqual(sol('4x^2 - 4x - 1 = 0'), ['1/2 - √2/2', '1/2 + √2/2']); assert.deepEqual(sol('x^2 = 1/2'), ['-√2/2', '√2/2']);
    assert.ok(solve('4x^2 - 4x - 1 = 0').steps.at(-1).tex.includes('\\frac{\\sqrt{2}}{2}'));
  });
  test('special forms: x² = k, factoring out x, a double root, no real roots', () => {
    assert.deepEqual(rules('3x^2 + 2 = 14'), ['start', 'isolate', 'root']); assert.deepEqual(sol('3x^2 + 2 = 14'), ['-2', '2']);
    assert.deepEqual(rules('x^2 - 4x = 0'), ['start', 'factor', 'zeroprod']); assert.deepEqual(sol('x^2 = 4x'), ['0', '4']);
    assert.deepEqual(sol('(x + 1)^2 = 0'), ['-1']); assert.ok(rules('(x + 1)^2 = 0').includes('double'));
    assert.deepEqual(sol('x^2 + 1 = 0'), []); assert.ok(rules('x^2 + 1 = 0').includes('noreal'));
    assert.deepEqual(sol('x^2 - x + 1 = 0'), []); assert.ok(rules('x^2 - x + 1 = 0').includes('noreal'));
  });
  test('no step only repeats the one before', () => {
    for (const e of ['x^2 = 9', 'x^2 - 5x + 6 = 0', 'x = 3', '2x = 4']) { const t = texts(e); for (let i = 1; i < t.length; i++) assert.notEqual(t[i].replace(/\s/g, ''), t[i - 1].replace(/\s/g, ''), e + ' step ' + i); }
  });
});
describe('higher degree', () => {
  test('solved numerically, double roots included', () => {
    assert.deepEqual(sol('x^3 - 6x^2 + 11x - 6 = 0'), [1, 2, 3]);
    assert.deepEqual(sol('x^4 - 2x^2 + 1 = 0'), [-1, 1]);
    assert.deepEqual(sol('x^3 = 0'), [0]); assert.deepEqual(sol('x^3 + x = 0'), [0]);
    const r = solve('x^3 - 2 = 0'); assert.ok(Math.abs(r.solutions[0].value - Math.cbrt(2)) < 1e-9); assert.equal(r.kind, 'higher');
  });
  test('roots of a polynomial, numerically', () => {
    assert.deepEqual(numericRoots([new Q(-1n), new Q(0n), new Q(0n), new Q(0n), new Q(1n)]).map(x => Math.round(x * 1e9) / 1e9), [-1, 1]);
    assert.deepEqual(numericRoots([new Q(5n)]), []);
  });
});
describe('what it refuses, and says why', () => {
  const why = e => { try { solve(e); return 'no error'; } catch (x) { assert.ok(x instanceof SolveError, e); return x.message; } };
  test('clear messages', () => {
    assert.equal(why('x + y = 2'), 'more than one unknown: y'); assert.equal(why('sin(x) = 1'), 'function: sin');
    assert.equal(why('1/x = 2'), 'unknown in a denominator'); assert.equal(why('2^x = 8'), 'only whole powers'); assert.equal(why('x^20 = 1'), 'degree too high');
    assert.equal(why('x = 1 = 2'), 'more than one "="'); assert.equal(why('3x + 1'), 'no "="'); assert.equal(why('x = '), 'no "="');
    assert.match(why('x + = 2'), /^not understood/); assert.equal(why('x'.repeat(401) + '=1'), 'too long');
    assert.equal(why('x/0 = 1'), 'division by zero'); assert.equal(why('pi x = 1'), 'constant: pi');
  });
  test('the unknown can be chosen; x is preferred', () => {
    assert.equal(solve('2t = 6').variable, 't'); assert.deepEqual(sol('2t = 6'), ['3']);
    assert.equal(solve('3a = 6', { variable: 'a' }).variable, 'a');
    assert.throws(() => solve('2t = 6', { variable: 'x' }), /more than one unknown: t/);
  });
  test('huge powers and products are refused, not computed for ever', () => {
    assert.equal(why('(x + 1)^13 = 0'), 'degree too high');
    assert.match(why('(99999999999999999999 x)^12 = 1'), /numbers too large|degree/);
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
const reg = register(registerManifests(createRegistry())), SK = KINDS.find(k => k.id === 'math.solve');
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const make = d => { const it = reg.create('math.solve', 0, 0, 'i1'); Object.assign(it.data, d); it.w = 560; it.h = 400; return it; };
const words = (d, locale = 'en') => { const c = rec(); SK.draw(c, make(d), Object.assign({}, ctx, { locale })); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };

describe('the solver on the board', () => {
  test('each step is worded in the user\'s language', () => {
    const en = words({ eq: '3x + 5 = 2x - 7' }), sv = words({ eq: '3x + 5 = 2x - 7' }, 'sv');
    for (const s of ['Equation', 'Subtract 2x from both sides', 'Subtract 5 from both sides', 'Check']) assert.ok(en.includes(s), s + ' in ' + en.join('|'));
    for (const s of ['Ekvation', 'Subtrahera 2x i båda leden', 'Kontroll']) assert.ok(sv.includes(s), s);
    assert.ok(words({ eq: '2x^2 + 3x - 2 = 0' }, 'sv').includes('pq-formeln'));
    assert.ok(words({ eq: '2x^2 + 3x - 2 = 0', method: 'formula' }, 'sv').includes('Lösningsformeln'));
  });
  test('an exercise hides the solution until Show is pressed; a new equation hides it again', () => {
    let it = make({ eq: 'x^2 - 5x + 6 = 0', hide: true });
    assert.deepEqual(words(it.data).filter(s => /^[A-Z]/.test(s)), ['Equation', 'The solution is hidden – try it yourself first']);
    assert.deepEqual(reg.visibleFields(it).map(f => f.key), ['eq', 'method', 'hide', 'reveal']);
    it = reg.setField(it, 'reveal', true); assert.equal(it.data.shown, true); assert.equal(it.data.reveal, undefined);
    assert.ok(words(it.data).includes('Solutions'));
    it = reg.setField(it, 'eq', 'x^2 = 4'); assert.equal(it.data.shown, false);
    assert.ok(!reg.visibleFields(make({ hide: false })).some(f => f.key === 'reveal'));
  });
  test('mistakes are explained, in Swedish too', () => {
    assert.equal(words({ eq: 'x + y = 2' }, 'sv')[0], 'mer än en obekant: y');
    assert.equal(words({ eq: '3x + 1' })[0], 'no "="');
    assert.equal(words({ eq: '1/x = 2' }, 'sv')[0], 'den obekanta står i en nämnare');
  });
  test('the card grows to fit the steps and never throws', () => {
    const f = d => SK.fit(make(d)).h;
    assert.ok(f({ eq: '2x^2 + 3x - 2 = 0' }) > f({ eq: 'x = 3' }));
    assert.ok(f({ eq: '2x^2 + 3x - 2 = 0', hide: true }) < f({ eq: '2x^2 + 3x - 2 = 0' }));
    for (const eq of ['', '=', 'x^2 = -1', 'x^3 = 0', 'x = x', 'x+1 = x', '(x+1)^12 = 0', 'x^2 = 2', '0,5x^2 = 1,25', '√2 x = 1'])
      for (const locale of ['en', 'sv']) { assert.doesNotThrow(() => SK.draw(rec(), make({ eq }), Object.assign({}, ctx, { locale })), eq); assert.doesNotThrow(() => SK.fit(make({ eq })), eq); }
  });
  test('validity', () => { for (const d of [{ eq: 5 }, { method: 'abc' }, { hide: 'yes' }, { shown: 1 }, { eq: 'x'.repeat(301) }]) assert.ok(!reg.validObj(make(d)), JSON.stringify(d)); });
});
