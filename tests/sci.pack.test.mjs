// The Science & Engineering pack's objects: chemistry, unit converter, data plot.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS, num } from '../src/packs/sci/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';

function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const reg = register(registerManifests(createRegistry()));
const K = id => KINDS.find(k => k.id === id);
const make = (k, data, w = 500, h = 400) => { const it = reg.create(k, 0, 0, 'i1'); Object.assign(it.data, data); it.w = w; it.h = h; return it; };
const texts = (k, d, extra = {}, w, h) => { const c = rec(); K(k).draw(c, make(k, d, w, h), Object.assign({}, ctx, extra)); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };

test('registration: three kinds, a theme with maths tools too, valid defaults, both languages', () => {
  assert.deepEqual(KINDS.map(k => k.id), ['sci.chem', 'sci.convert', 'sci.plot']);
  assert.deepEqual(reg.toolbar({ theme: 'science' }).map(x => x.id).slice(0, 4), ['sci.chem', 'sci.convert', 'sci.plot', 'math.formula']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws', () => {
  const junk = [{}, { text: '' }, { text: 'Xx2 + ->' }, { mode: 'formula', text: '((((' }, { mode: 'reaction', text: 'H2 -> O2' }, { q: '' }, { q: '5 parsecs' }, { q: '1e400 m' },
    { text: '1;1' }, { text: '1;1\n1;1\n1;1' }, { text: 'a;b\nx;y' }, { text: '0;0\n1e300;1e300' }];
  for (const k of KINDS) for (const d of junk) for (const [w, h] of [[500, 400], [20, 20], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, d, w, h), ctx), k.id + JSON.stringify(d));
});
test('numbers: decimal comma in Swedish, a real minus, powers of ten for the very big and small', () => {
  assert.equal(num(44.0956, 'sv'), '44,0956'); assert.equal(num(-2.5, 'en'), '−2.5'); assert.equal(num(6.022e23, 'en', 4), '6.022·10^23');
  assert.equal(num(NaN, 'en'), '—');
});
describe('chemistry', () => {
  test('a reaction is balanced and the coefficients are drawn', () => {
    const t = texts('sci.chem', { mode: 'reaction', text: 'C3H8 + O2 -> CO2 + H2O' });
    for (const s of ['5', '3', '4', ' → ']) assert.ok(t.includes(s), s);
    assert.ok(t.some(s => /Balanced \(coefficients/.test(s)));
  });
  test('an already balanced reaction keeps its numbers', () => {
    const t = texts('sci.chem', { mode: 'reaction', text: '2 H2 + O2 -> 2 H2O' }, { locale: 'sv' });
    assert.ok(t.includes('✓ Balanserad'));
  });
  test('a formula gives molar mass and composition, in Swedish with a comma', () => {
    const t = texts('sci.chem', { mode: 'formula', text: 'H2O' }, { locale: 'sv' });
    assert.ok(t.includes('M = 18,015 g/mol'), t.join('|'));
    assert.ok(t.some(s => /^O: 88,8/.test(s)));
  });
  test('mistakes are explained, in Swedish too', () => {
    assert.match(texts('sci.chem', { mode: 'formula', text: 'Xq2' }).join('|'), /unknown element/);
    assert.match(texts('sci.chem', { mode: 'formula', text: 'Xq2' }, { locale: 'sv' }).join('|'), /okänt grundämne/);
    assert.match(texts('sci.chem', { mode: 'reaction', text: 'H2 -> O2' }, { locale: 'sv' }).join('|'), /går inte att balansera/);
  });
  test('switching mode swaps the example, but never the user\'s own text', () => {
    let it = make('sci.chem', {}); it = reg.setField(it, 'mode', 'formula'); assert.equal(it.data.text, 'CuSO4·5H2O');
    it = make('sci.chem', { text: 'NaCl' }); it = reg.setField(it, 'mode', 'formula'); assert.equal(it.data.text, 'NaCl');
    assert.equal(reg.visibleFields(it).filter(f => f.key === 'text').length, 1);
  });
});
describe('unit converter', () => {
  test('one answer is drawn big; a lone value lists common units', () => {
    assert.ok(texts('sci.convert', { q: '100 km/h i m/s' }, { locale: 'sv' }).some(s => /^27,77/.test(s)));
    assert.ok(texts('sci.convert', { q: '1 m' }).length > 3);
  });
  test('an unknown unit is named', () => { assert.match(texts('sci.convert', { q: '5 parsecs' }, { locale: 'sv' })[0], /okänd enhet/); });
});
describe('data plot', () => {
  test('a fitted line with its equation, in the Swedish y = kx + m form', () => {
    const t = texts('sci.plot', { text: 'x;y\n0;1\n1;3\n2;5' }, { locale: 'sv' });
    assert.ok(t.includes('y = 2x + 1   R² = 1'), t.join('|'));
  });
  test('the line can be turned off; bad lines are named; axis names are drawn', () => {
    const t = texts('sci.plot', { text: 'Tid; Väg\n0;1\nhej\n1;3', line: false });
    assert.ok(!t.some(s => s.startsWith('y = ')));
    assert.ok(t.includes('Not understood, line 3') && t.includes('Tid') && t.includes('Väg'));
  });
  test('validity', () => { for (const d of [{ text: 5 }, { line: 'yes' }, { color: 'red' }]) assert.ok(!reg.validObj(make('sci.plot', d)), JSON.stringify(d)); });
});
