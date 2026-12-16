// The Math pack's objects: validity, defaults, drawing with a recording canvas, results shown on the calculator.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS, calcResult, parsePoints } from '../src/packs/math/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';

// A canvas stand-in that records what is called and never draws anything.
function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 6 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const reg = register(registerManifests(createRegistry()));
const make = (k, data) => { const it = reg.create(k, 0, 0, 'i1'); Object.assign(it.data, data); return it; };

describe('registration', () => {
  test('all kinds and the pack register, every pack tool points at a kind', () => {
    assert.equal(reg.kinds().length, 4);
    for (const t of reg.pack('math').tools) assert.ok(reg.kind(t.kind), t.kind);
  });
  test('defaults are valid objects', () => { for (const k of KINDS) assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); });
  test('every field has English and Swedish labels', () => { for (const k of KINDS) for (const f of k.fields) assert.ok(f.label && f.label.en && f.label.sv, k.id + '.' + f.key); });
});
describe('drawing never throws, whatever the data says', () => {
  const junk = [{}, { f1: '' }, { f1: '((' }, { f1: '1/0' }, { f1: 'tan(x)', f2: 'x^2', f3: 'sqrt(x)', roots: true }, { f1: 'x', angle: 'deg' }, { xmin: 5, xmax: 5 }, { xmin: 10, xmax: -10 }, { ymin: NaN, ymax: Infinity },
    { n: 500, d: 0 }, { n: -3, d: 5, style: 'circle' }, { n: 9, d: 4 }, { min: 5, max: 5, step: 0 }, { min: -1e9, max: 1e9, step: 1e-6 }, { points: '1; abc; 1/0; ((' }, { expr: '' }, { expr: '1/0' }, { expr: 'x' }, { expr: '1+'.repeat(500) }];
  for (const k of KINDS) test(k.id, () => {
    for (const data of junk) for (const [w, h] of [[480, 360], [20, 20], [1, 1], [3000, 40]]) {
      const it = Object.assign(reg.create(k.id, 0, 0, 'z'), { w, h }); Object.assign(it.data, data);
      k.draw(rec(), it, ctx); k.draw(rec(), it, Object.assign({}, ctx, { locale: 'sv' }));
    }
  });
});
describe('graph', () => {
  test('draws a curve for y1 and names a broken function', () => {
    const c = rec(); KINDS[0].draw(c, make('math.graph', { f1: 'x^2', f2: '1+' }), ctx);
    const texts = c.calls.filter(x => x[0] === 'fillText').map(x => x[1]);
    assert.ok(texts.includes('y1 = x^2')); assert.ok(texts.some(t => t.startsWith('y2: ')));
    assert.ok(c.calls.some(x => x[0] === 'lineTo'));
  });
  test('sliders change the curve', () => {
    const at = a => { const c = rec(); KINDS[0].draw(c, make('math.graph', { f1: 'a*x', a, grid: false }), ctx); return JSON.stringify(c.calls.filter(x => x[0] === 'lineTo').slice(-5)); };
    assert.notEqual(at(1), at(3));
  });
  test('zero markers are drawn only when asked', () => {
    const arcs = r => { const c = rec(); KINDS[0].draw(c, make('math.graph', { f1: 'x^2-4', roots: r }), ctx); return c.calls.filter(x => x[0] === 'arc').length; };
    assert.equal(arcs(false), 0); assert.equal(arcs(true), 2);
  });
  test('validity', () => {
    assert.ok(!reg.validObj(make('math.graph', { f1: 'x'.repeat(201) }))); assert.ok(!reg.validObj(make('math.graph', { xmin: 'a' }))); assert.ok(!reg.validObj(make('math.graph', { angle: 'grad' })));
    assert.ok(!reg.validObj(make('math.graph', { a: 1e12 })));
  });
});
describe('number line', () => {
  test('points: numbers, expressions, junk skipped, limited', () => {
    assert.deepEqual(parsePoints('2; 3,5; 1/2').map(p => p.v), [2, 3.5, 0.5]); assert.deepEqual(parsePoints('1, 2').map(p => p.v), [1, 2]);
    assert.deepEqual(parsePoints('abc; ; 1/0; 4').map(p => p.v), [4]); assert.equal(parsePoints(Array(100).fill('1').join(';')).length, 50); assert.deepEqual(parsePoints(null), []);
  });
  test('step is positive', () => { assert.ok(!reg.validObj(make('math.numberline', { step: 0 }))); assert.ok(!reg.validObj(make('math.numberline', { step: -1 }))); });
});
describe('fraction', () => {
  test('text under the picture', () => {
    const t = d => { const c = rec(); KINDS[2].draw(c, make('math.fraction', d), ctx); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]).pop(); };
    assert.equal(t({ n: 3, d: 4 }), '3/4 = 0.75 = 75 %'); assert.equal(t({ n: 7, d: 4 }), '7/4 = 1 3/4 = 1.75 = 175 %'); assert.equal(t({ n: 1, d: 3 }), '1/3 = 0.333333 = 33.3333 %');
  });
  test('Swedish decimal comma', () => { const c = rec(); KINDS[2].draw(c, make('math.fraction', { n: 1, d: 4 }), Object.assign({}, ctx, { locale: 'sv' })); assert.ok(c.calls.some(x => x[0] === 'fillText' && x[1] === '1/4 = 0,25 = 25 %')); });
  test('validity', () => { for (const d of [{ n: 1.5 }, { d: 0 }, { d: 25 }, { n: -1 }, { n: 101 }, { style: 'pie' }, { color: 'red' }]) assert.ok(!reg.validObj(make('math.fraction', d)), JSON.stringify(d)); });
});
describe('calculator', () => {
  test('results', () => {
    assert.equal(calcResult('2(3+4)^2').text, '98'); assert.equal(calcResult('1/3').text, '0.333333333333   (1/3)'); assert.equal(calcResult('0.5').text, '0.5   (1/2)');
    assert.equal(calcResult('-0.75').text, '−0.75   (−3/4)'); assert.equal(calcResult('3,5*2').text, '7'); assert.equal(calcResult('sin(30)', 'deg').text, '0.5   (1/2)');
    assert.equal(calcResult('1/3', 'rad', 'sv').text, '0,333333333333   (1/3)'); assert.equal(calcResult('').text, '');
  });
  test('errors are messages, not exceptions', () => { assert.match(calcResult('1+').error, /ends too early/); assert.match(calcResult('q').error, /unknown variable/); assert.equal(calcResult('1/0').text, '∞'); });
});
