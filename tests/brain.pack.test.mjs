// The Brainstorming pack's objects: word cloud (from the board or own text), random picker, priority chart.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS } from '../src/packs/brain/pack.mjs';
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

test('registration: three kinds, a theme, valid defaults, both languages', () => {
  assert.deepEqual(KINDS.map(k => k.id), ['brain.cloud', 'brain.picker', 'brain.priority']);
  assert.deepEqual([...reg.toolbar({ theme: 'brainstorm' }).map(x => x.id)], ['brain.cloud', 'brain.priority', 'brain.picker']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws', () => {
  const junk = [{}, { source: 'text', text: '' }, { source: 'text', text: 'ord '.repeat(2000) }, { items: '' }, { items: 'a', current: 5, picked: [0, 1, 2] }, { text: 'x: 99, 99\n: 1, 1' }, { preset: 'custom', quads: '' }];
  for (const k of KINDS) for (const d of junk) for (const [w, h] of [[500, 400], [20, 20], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, d, w, h), Object.assign({}, ctx, { texts: () => ['idé idé', 'snabb app'] })), k.id + JSON.stringify(d));
});
describe('word cloud', () => {
  test('from the board: the words of the other items, not its own', () => {
    let asked = null;
    const t = texts('brain.cloud', { source: 'board' }, { texts: id => { asked = id; return ['Snabbare app', 'app offline', 'App sync']; } });
    assert.equal(asked, 'i1'); assert.equal(t[0], 'app'); assert.ok(t.includes('Snabbare') && t.includes('offline'));
  });
  test('from its own text; an empty source says what to do, in Swedish too', () => {
    assert.ok(texts('brain.cloud', { source: 'text', text: 'kanban kanban scrum' }).includes('kanban'));
    assert.match(texts('brain.cloud', { source: 'board' }, { locale: 'sv', texts: () => [] })[0], /lappar/);
    assert.match(texts('brain.cloud', { source: 'text', text: '' })[0], /text/);
  });
  test('the text field only shows for own text', () => {
    assert.deepEqual(reg.visibleFields(make('brain.cloud', { source: 'board' })).map(f => f.key), ['source', 'max']);
    assert.deepEqual(reg.visibleFields(make('brain.cloud', { source: 'text' })).map(f => f.key), ['source', 'max', 'text']);
  });
});
describe('random picker', () => {
  const spin = (it, r) => { K('brain.picker').random = () => r; return reg.setField(it, 'spin', true); };
  test('each only once: everyone is picked before anyone twice, then it starts over', () => {
    let it = make('brain.picker', { items: 'A\nB\nC', norepeat: true }); const seen = [];
    for (let i = 0; i < 3; i++) { it = spin(it, 0); seen.push(it.data.current); }
    assert.deepEqual([...seen].sort(), [0, 1, 2]);
    it = spin(it, 0.99); assert.deepEqual(it.data.picked.length, 1, 'all were picked: a new round');
  });
  test('never the same twice in a row, even with repeats allowed', () => {
    let it = make('brain.picker', { items: 'A\nB', norepeat: false }); it = spin(it, 0); const first = it.data.current;
    for (let i = 0; i < 5; i++) { it = spin(it, 0); assert.notEqual(it.data.current, first === 0 && i % 2 === 0 ? 0 : -9); }
    it = make('brain.picker', { items: 'A\nB', norepeat: false, current: 0 }); assert.equal(spin(it, 0).data.current, 1);
  });
  test('start over clears; editing the list drops picks that are gone; a button stores nothing', () => {
    let it = spin(make('brain.picker', { items: 'A\nB\nC' }), 0.9);
    assert.equal(it.data.spin, undefined);
    it = reg.setField(it, 'reset', true); assert.deepEqual([it.data.current, it.data.picked], [-1, []]);
    it = spin(it, 0.9); it = reg.setField(it, 'items', 'A'); assert.deepEqual([it.data.current, it.data.picked], [-1, []]);
    assert.equal(spin(make('brain.picker', { items: '' }), 0.5).data.current, -1, 'an empty list picks nothing');
  });
  test('the pick is shown big; how many are left is counted', () => {
    const t = texts('brain.picker', { items: 'Anna\nBo', current: 1, picked: [1] });
    assert.equal(t[0], 'Bo'); assert.ok(t.includes('1 of 2 left'));
  });
  test('validity', () => { for (const d of [{ current: -2 }, { picked: 'x' }, { picked: [1.5] }, { picked: Array(201).fill(0) }, { norepeat: 1 }]) assert.ok(!reg.validObj(make('brain.picker', d)), JSON.stringify(d)); });
});
describe('priority chart', () => {
  test('preset axes and quadrants in the user\'s language; the ideas are named', () => {
    const t = texts('brain.priority', { preset: 'urgent', text: 'Mail: 9, 9' }, { locale: 'sv' });
    for (const s of ['Gör nu', 'Planera', 'Delegera', 'Släpp', 'Brådska →', 'Vikt →', 'Mail']) assert.ok(t.includes(s), s);
  });
  test('own axes and quadrant names show their fields', () => {
    const it = make('brain.priority', { preset: 'custom', xLabel: 'Cost', yLabel: 'Joy', quads: 'A\nB\nC\nD' });
    assert.deepEqual(reg.visibleFields(it).map(f => f.key), ['preset', 'xLabel', 'yLabel', 'text', 'quads']);
    const t = texts('brain.priority', it.data); for (const s of ['A', 'B', 'C', 'D', 'Cost →', 'Joy →']) assert.ok(t.includes(s), s);
  });
  test('lines that can\'t be read are named', () => { assert.ok(texts('brain.priority', { text: 'A: 1, 2\nB: 30, 1' }).includes('Not understood, line 2')); });
});
