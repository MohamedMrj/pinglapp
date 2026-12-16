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
const K = id => KINDS.find(k => k.id === id);
const make = (k, data) => { const it = reg.create(k, 0, 0, 'i1'); Object.assign(it.data, data); return it; };

describe('registration', () => {
  test('all kinds and the pack register, every pack tool points at a kind', () => {
    assert.equal(reg.kinds().length, 13);
    for (const t of reg.pack('math').tools) assert.ok(reg.kind(t.kind), t.kind);
  });
  test('defaults are valid objects', () => { for (const k of KINDS) assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); });
  test('every field has English and Swedish labels', () => { for (const k of KINDS) for (const f of k.fields) assert.ok(f.label && f.label.en && f.label.sv, k.id + '.' + f.key); });
});
describe('drawing never throws, whatever the data says', () => {
  const junk = [{}, { f1: '' }, { f1: '((' }, { f1: '1/0' }, { f1: 'tan(x)', f2: 'x^2', f3: 'sqrt(x)', roots: true }, { f1: 'x', angle: 'deg' }, { xmin: 5, xmax: 5 }, { xmin: 10, xmax: -10 }, { ymin: NaN, ymax: Infinity },
    { n: 500, d: 0 }, { n: -3, d: 5, style: 'circle' }, { n: 9, d: 4 }, { min: 5, max: 5, step: 0 }, { min: -1e9, max: 1e9, step: 1e-6 }, { points: '1; abc; 1/0; ((' }, { expr: '' }, { expr: '1/0' }, { expr: 'x' }, { expr: '1+'.repeat(500) },
    { shape: 'triangle', a: 1, b: 1, c: 5 }, { shape: 'right', a: 3, b: 4 }, { shape: 'rect', a: 1e6, b: 1e-6 }, { shape: 'circle', a: -1 }, { shape: 'polygon', n: 2 }, { shape: 'polygon', n: 30, a: 2, unit: '' },
    { shape: 'nope' }, { unit: 'mm', len: 100 }, { unit: 'in', len: 1, vertical: true }, { len: 0 }, { flip: true }];
  for (const k of KINDS) test(k.id, () => {
    for (const data of junk) for (const [w, h] of [[480, 360], [20, 20], [1, 1], [3000, 40]]) {
      const it = Object.assign(reg.create(k.id, 0, 0, 'z'), { w, h }); Object.assign(it.data, data);
      k.draw(rec(), it, ctx); k.draw(rec(), it, Object.assign({}, ctx, { locale: 'sv' }));
    }
  });
});
describe('graph', () => {
  test('draws a curve for y1 and names a broken function', () => {
    const c = rec(); K('math.graph').draw(c, make('math.graph', { f1: 'x^2', f2: '1+' }), ctx);
    const texts = c.calls.filter(x => x[0] === 'fillText').map(x => x[1]);
    assert.ok(texts.includes('y1 = x^2')); assert.ok(texts.some(t => t.startsWith('y2: ')));
    assert.ok(c.calls.some(x => x[0] === 'lineTo'));
  });
  test('sliders change the curve', () => {
    const at = a => { const c = rec(); K('math.graph').draw(c, make('math.graph', { f1: 'a*x', a, grid: false }), ctx); return JSON.stringify(c.calls.filter(x => x[0] === 'lineTo').slice(-5)); };
    assert.notEqual(at(1), at(3));
  });
  test('zero markers are drawn only when asked', () => {
    const arcs = r => { const c = rec(); K('math.graph').draw(c, make('math.graph', { f1: 'x^2-4', roots: r }), ctx); return c.calls.filter(x => x[0] === 'arc').length; };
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
    const t = d => { const c = rec(); K('math.fraction').draw(c, make('math.fraction', d), ctx); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]).pop(); };
    assert.equal(t({ n: 3, d: 4 }), '3/4 = 0.75 = 75 %'); assert.equal(t({ n: 7, d: 4 }), '7/4 = 1 3/4 = 1.75 = 175 %'); assert.equal(t({ n: 1, d: 3 }), '1/3 = 0.333333 = 33.3333 %');
  });
  test('Swedish decimal comma', () => { const c = rec(); K('math.fraction').draw(c, make('math.fraction', { n: 1, d: 4 }), Object.assign({}, ctx, { locale: 'sv' })); assert.ok(c.calls.some(x => x[0] === 'fillText' && x[1] === '1/4 = 0,25 = 25 %')); });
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

describe('formula', () => {
  const F = K('math.formula'), fake = (s, px) => String(s).length * px * 0.55;
  const draw = (data, ctx2 = {}, w = 440, h = 110) => { const c = rec(), it = Object.assign(reg.create('math.formula', 0, 0, 'f'), { w, h }); Object.assign(it.data, data); F.draw(c, it, Object.assign({}, ctx, { measure: fake }, ctx2)); return c; };
  test('draws text and a fraction bar for a fraction', () => {
    const c = draw({ tex: '\\frac{a}{b}' }); assert.ok(c.calls.some(x => x[0] === 'fillText' && x[1] === 'a')); assert.ok(c.calls.some(x => x[0] === 'lineTo'));
  });
  test('a formula that does not parse shows its error, not a crash', () => {
    const c = draw({ tex: '\\frac{a}{' }); const t = c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); assert.ok(t.some(x => /missing|ends too early/.test(x))); assert.ok(t.includes('\\frac{a}{'));
  });
  test('shrinks to fit a small box, never grows', () => {
    const scale = w => { const c = draw({ tex: '\\frac{a+b+c+d+e}{f}', size: 60 }, {}, w, 400); const s = c.calls.find(x => x[0] === 'scale'); return s ? s[1] : null; };
    assert.equal(scale(2000), 1); assert.ok(scale(60) < 1 && scale(60) > 0);
  });
  test('fit gives a box that holds the formula, null for a broken one', () => {
    const it = reg.create('math.formula', 0, 0, 'f'), r = F.fit(it, fake); assert.ok(r.w > 100 && r.h > 40);
    const big = Object.assign(reg.create('math.formula', 0, 0, 'g'), {}); big.data.size = 60; assert.ok(F.fit(big, fake).w > r.w);
    big.data.tex = '\\bad'; assert.equal(F.fit(big, fake), null);
  });
  test('the default formula typesets', () => assert.ok(F.fit(reg.create('math.formula', 0, 0, 'h'), fake)));
  test('validity: size and colour and length', () => {
    for (const d of [{ size: 5 }, { size: 500 }, { size: 20.5 }, { size: 'x' }, { color: 'red' }, { tex: 'x'.repeat(601) }]) assert.ok(!reg.validObj(make('math.formula', d)), JSON.stringify(d));
    assert.ok(reg.validObj(make('math.formula', { tex: '', size: 12 })));
  });
  test('settings: size is clamped to whole numbers', () => { const it = reg.create('math.formula', 0, 0, 'f'); assert.equal(reg.setField(it, 'size', 500).data.size, 120); assert.equal(reg.setField(it, 'size', '33,6').data.size, 34); });
  test('the tex field offers the symbol palette, the calculator field the keypad', () => {
    assert.ok(reg.kind('math.formula').fields.find(f => f.key === 'tex').symbols); assert.ok(reg.kind('math.calc').fields.find(f => f.key === 'expr').keypad);
    const h = reg.helper('math.symbols'); assert.ok(h.CATEGORIES.length >= 8); assert.equal(typeof h.insert, 'function'); assert.ok(h.KEYPAD.basic.length >= 20);
  });
});

describe('geometry figure, ruler, protractor', () => {
  const texts = (k, d, loc = 'en') => { const c = rec(); K(k).draw(c, make(k, d), Object.assign({}, ctx, { locale: loc })); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };
  test('a 3-4-5 triangle is right-angled with area 6', () => {
    const t = texts('math.shape', { shape: 'triangle', a: 3, b: 4, c: 5 });
    assert.ok(t.includes('right, scalene'), t.join('|')); assert.ok(t.includes('6 cm²')); assert.ok(t.includes('12 cm')); assert.ok(t.includes('90°'));
  });
  test('Swedish names and decimal comma', () => {
    const t = texts('math.shape', { shape: 'circle', a: 1, unit: 'm' }, 'sv');
    assert.ok(t.includes('Omkrets:')); assert.ok(t.includes('3,1416 m²'), t.join('|'));
    assert.ok(texts('math.shape', { shape: 'triangle', a: 2, b: 2, c: 2 }, 'sv').includes('spetsvinklig, liksidig'));
  });
  test('impossible sides say so', () => { assert.ok(texts('math.shape', { a: 1, b: 2, c: 3 }).includes("These sides can't form a triangle")); });
  test('validity', () => {
    for (const d of [{ shape: 'hexagon' }, { a: 0 }, { b: -2 }, { c: 2e6 }, { n: 2 }, { n: 3.5 }, { unit: 'way too long' }, { color: 'blue' }]) assert.ok(!reg.validObj(make('math.shape', d)), JSON.stringify(d));
    for (const d of [{ len: 0 }, { len: 101 }, { unit: 'km' }, { vertical: 'yes' }]) assert.ok(!reg.validObj(make('math.ruler', d)), JSON.stringify(d));
    assert.ok(!reg.validObj(make('math.protractor', { flip: 1 })));
  });
  test('the ruler is real size and resizes to its length; upright swaps the sides', () => {
    const it = make('math.ruler', { len: 10, unit: 'cm' });
    assert.deepEqual(K('math.ruler').fit(it), { w: Math.round(10 * 96 / 2.54 + 28), h: 56 });
    assert.deepEqual(K('math.ruler').fit(make('math.ruler', { len: 10, unit: 'cm', vertical: true })), { w: 56, h: Math.round(10 * 96 / 2.54 + 28) });
    assert.equal(K('math.ruler').fit(make('math.ruler', { len: 2, unit: 'in' })).w, 2 * 96 + 28);
    assert.deepEqual(K('math.ruler').fitKeys, ['len', 'unit', 'vertical']);
    const t = texts('math.ruler', { len: 3, unit: 'cm' }); assert.deepEqual(t, ['0', '1', '2', '3', 'cm']);
    assert.deepEqual(texts('math.ruler', { len: 20, unit: 'mm' }), ['0', '10', '20', 'mm']);
    assert.deepEqual(texts('math.ruler', { len: 1, unit: 'in' }, 'sv'), ['0', '1', 'tum']);
  });
  test('the protractor numbers 0 to 180 by tens', () => { const t = texts('math.protractor', {}); assert.equal(t.length, 19); assert.equal(t[0], '0'); assert.equal(t[18], '180'); });
});
describe('fields that depend on the figure', () => {
  const keys = d => reg.visibleFields(make('math.shape', d)).map(f => f.key);
  test('each figure shows only its own measurements', () => {
    assert.deepEqual(keys({ shape: 'triangle' }), ['shape', 'a', 'b', 'c', 'unit', 'color']);
    assert.deepEqual(keys({ shape: 'circle' }), ['shape', 'a', 'unit', 'color']);
    assert.deepEqual(keys({ shape: 'polygon' }), ['shape', 'a', 'n', 'unit', 'color']);
    assert.deepEqual(keys({ shape: 'rect' }), ['shape', 'a', 'b', 'unit', 'color']);
  });
  test('labels say what the number means', () => {
    assert.equal(reg.visibleFields(make('math.shape', { shape: 'circle' })).find(f => f.key === 'a').label.sv, 'r (radie)');
  });
  test('a shared key still edits the value, whatever figure is shown', () => { assert.equal(reg.setField(make('math.shape', { shape: 'circle' }), 'a', '2,5').data.a, 2.5); });
  test('a missing value counts as the default', () => { const it = make('math.shape', {}); delete it.data.shape; assert.deepEqual(reg.visibleFields(it).map(f => f.key), ['shape', 'a', 'b', 'c', 'unit', 'color']); });
});
