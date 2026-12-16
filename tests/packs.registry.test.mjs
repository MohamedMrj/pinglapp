// Registry of themes, packs and object kinds: registration checks, board meta, toolbar, objects, fields, presets.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, MAX_DATA_BYTES } from '../src/packs/registry.mjs';

const kind = (id, extra = {}) => Object.assign({ id, pack: id.split('.')[0], version: 1, defaults: () => ({ w: 200, h: 100, data: { n: 1, label: 'a' } }), draw() {},
  fields: [{ key: 'n', type: 'number', min: 0, max: 10, int: true }, { key: 'label', type: 'text', maxLength: 5 }, { key: 'mode', type: 'select', options: ['a', 'b'] }, { key: 'c', type: 'color' }, { key: 'on', type: 'bool' }],
  validate: d => Number.isFinite(d.n) }, extra);
function make() {
  const r = createRegistry();
  r.registerKind(kind('math.graph')); r.registerKind(kind('code.block'));
  r.registerPack({ id: 'math', name: { en: 'Math' }, tools: [{ id: 'graph', kind: 'math.graph' }, { id: 'line', kind: 'math.graph' }] });
  r.registerPack({ id: 'code', name: { en: 'Code' }, tools: [{ id: 'block', kind: 'code.block' }] });
  r.registerTheme({ id: 'general' });
  r.registerTheme({ id: 'teaching', packs: ['math'], tools: ['math.line'] });
  return r;
}

describe('registration is checked', () => {
  test('bad or duplicate registrations throw', () => {
    const r = createRegistry();
    assert.throws(() => r.registerKind({ id: 'nodot' }), /bad kind id/);
    assert.throws(() => r.registerKind(kind('math.x', { pack: 'code' })), /start with its pack/);
    assert.throws(() => r.registerKind(kind('math.x', { version: 0 })), /version/);
    assert.throws(() => r.registerKind(kind('math.x', { draw: null })), /draw/);
    assert.throws(() => r.registerKind(kind('math.x', { fields: [{ key: 'a b', type: 'text' }] })), /bad field/);
    assert.throws(() => r.registerKind(kind('math.x', { fields: [{ key: 'a', type: 'select' }] })), /options/);
    r.registerKind(kind('math.x')); assert.throws(() => r.registerKind(kind('math.x')), /twice/);
    r.registerPack({ id: 'math', tools: [{ id: 'a' }] }); assert.throws(() => r.registerPack({ id: 'math' }), /twice/);
    assert.throws(() => r.registerPack({ id: 'p', tools: [{ id: 'a' }, { id: 'a' }] }), /duplicate/);
    assert.throws(() => r.registerPack({ id: 'Bad Id' }), /bad pack/);
    r.registerTheme({ id: 't' }); assert.throws(() => r.registerTheme({ id: 't' }), /twice/);
  });
});

describe('what a board has on', () => {
  test('old boards without the fields are "general" with nothing extra', () => {
    const r = make();
    for (const b of [undefined, null, {}, { theme: 5, packs: 'x' }, { theme: 'nope' }]) assert.deepEqual(r.boardMeta(b), { theme: 'general', stored: [], active: [] });
  });
  test('theme packs plus chosen packs; unknown packs are kept but not shown', () => {
    const r = make(), m = r.boardMeta({ theme: 'teaching', packs: ['code', 'future', 'code', 7, 'Bad Id'] });
    assert.deepEqual(m.active, ['math', 'code']); assert.deepEqual(m.stored, ['code', 'future']);
  });
  test('changing theme or packs keeps the rest', () => {
    const r = make();
    const a = r.setPack({ theme: 'general', packs: [] }, 'code', true); assert.deepEqual(a, { theme: 'general', packs: ['code'] });
    const b = r.setTheme(a, 'teaching'); assert.deepEqual(b, { theme: 'teaching', packs: ['code'] });
    assert.deepEqual(r.setPack(b, 'code', false), { theme: 'teaching', packs: [] });
    assert.deepEqual(r.setPack(b, 'code', true), b);
    assert.throws(() => r.setTheme(a, 'nope')); assert.throws(() => r.setPack(a, 'nope', true));
  });
  test('stored packs keep a future pack through a theme change', () => {
    const r = make(); assert.deepEqual(r.setTheme({ theme: 'general', packs: ['future'] }, 'teaching').packs, ['future']);
  });
});

describe('toolbar', () => {
  test('theme order first, then the other tools of the active packs', () => {
    const r = make(), ids = b => r.toolbar(b).map(x => x.id);
    assert.deepEqual(ids({ theme: 'teaching' }), ['math.line', 'math.graph']);
    assert.deepEqual(ids({ theme: 'teaching', packs: ['code'] }), ['math.line', 'math.graph', 'code.block']);
    assert.deepEqual(ids({}), []);
  });
  test('pinned tools come first; hidden ones go unless pinned; unknown ids are ignored', () => {
    const r = make(), b = { theme: 'teaching', packs: ['code'] }, ids = p => r.toolbar(b, p).map(x => x.id);
    assert.deepEqual(ids({ pinned: ['code.block', 'x.y', 'code.block'] }), ['code.block', 'math.line', 'math.graph']);
    assert.deepEqual(ids({ hidden: ['math.graph'] }), ['math.line', 'code.block']);
    assert.deepEqual(ids({ pinned: ['math.graph'], hidden: ['math.graph'] }), ['math.graph', 'math.line', 'code.block']);
    assert.deepEqual(ids({ pinned: 'nonsense', hidden: 5 }), ['math.line', 'math.graph', 'code.block']);
  });
});

describe('objects', () => {
  test('create centres on the point and uses the defaults', () => {
    const r = make(), it = r.create('math.graph', 100, 50, 'a1', { z: 3, author: 'me', x: 999 });
    assert.deepEqual([it.x, it.y, it.w, it.h, it.type, it.kind, it.v, it.z, it.author], [0, 0, 200, 100, 'obj', 'math.graph', 1, 3, 'me']);
    assert.deepEqual(it.data, { n: 1, label: 'a' });
    it.data.n = 9; assert.equal(r.create('math.graph', 0, 0, 'b').data.n, 1);       // defaults are not shared
    assert.throws(() => r.create('nope.x', 0, 0, 'c'));
  });
  test('validObj: shape, size, version, kind rules', () => {
    const r = make(), ok = r.create('math.graph', 0, 0, 'a');
    assert.ok(r.validObj(ok));
    assert.ok(!r.validObj(null)); assert.ok(!r.validObj({ type: 'rect' }));
    assert.ok(!r.validObj(Object.assign({}, ok, { kind: 'Bad' }))); assert.ok(!r.validObj(Object.assign({}, ok, { kind: 'a.b.c' })));
    assert.ok(!r.validObj(Object.assign({}, ok, { data: [] }))); assert.ok(!r.validObj(Object.assign({}, ok, { data: null })));
    assert.ok(!r.validObj(Object.assign({}, ok, { data: { n: 1, junk: 'x'.repeat(MAX_DATA_BYTES) } })));
    assert.ok(!r.validObj(Object.assign({}, ok, { v: 0 }))); assert.ok(!r.validObj(Object.assign({}, ok, { v: 1.5 }))); assert.ok(!r.validObj(Object.assign({}, ok, { v: 'x' })));
    assert.ok(!r.validObj(Object.assign({}, ok, { data: { n: 'text' } })));
  });
  test('unknown kinds and newer versions are kept, not rejected', () => {
    const r = make();
    assert.ok(r.validObj({ type: 'obj', kind: 'future.thing', v: 4, data: { anything: [1, 2] } }));
    assert.ok(r.validObj({ type: 'obj', kind: 'math.graph', v: 7, data: { whatever: 1 } }));
    assert.ok(!r.drawable({ kind: 'future.thing', v: 1 })); assert.ok(!r.drawable({ kind: 'math.graph', v: 7 })); assert.ok(r.drawable({ kind: 'math.graph', v: 1 }));
  });
  test('a throwing validator means invalid, never a crash', () => {
    const r = createRegistry(); r.registerKind(kind('math.g', { validate() { throw new Error('boom'); } }));
    assert.equal(r.validObj({ type: 'obj', kind: 'math.g', v: 1, data: {} }), false);
  });
  test('migrate steps old data forward and keeps unknown fields', () => {
    const r = createRegistry();
    r.registerKind(kind('math.g', { version: 3, migrate: (d, from) => from === 1 ? Object.assign({}, d, { two: true }) : Object.assign({}, d, { three: true }) }));
    const old = { type: 'obj', kind: 'math.g', v: 1, data: { n: 1, extra: 'keep' } }, m = r.migrate(old);
    assert.deepEqual(m.data, { n: 1, extra: 'keep', two: true, three: true }); assert.equal(m.v, 3); assert.equal(old.v, 1);
    assert.equal(r.migrate(m), m); assert.equal(r.migrate({ kind: 'nope.x', v: 1 }).v, 1);
  });
});

describe('editing fields', () => {
  test('numbers are clamped, rounded and accept a decimal comma', () => {
    const r = make(), it = r.create('math.graph', 0, 0, 'a');
    assert.equal(r.setField(it, 'n', 99).data.n, 10); assert.equal(r.setField(it, 'n', -5).data.n, 0); assert.equal(r.setField(it, 'n', '3,6').data.n, 4);
    assert.equal(r.setField(it, 'n', NaN), null); assert.equal(r.setField(it, 'n', 'abc'), null); assert.equal(r.setField(it, 'n', Infinity), null);
    assert.equal(it.data.n, 1);                                   // the original is untouched
  });
  test('text, select, bool, colour', () => {
    const r = make(), it = r.create('math.graph', 0, 0, 'a');
    assert.equal(r.setField(it, 'label', 'abcdefgh').data.label, 'abcde'); assert.equal(r.setField(it, 'label', 5), null);
    assert.equal(r.setField(it, 'mode', 'b').data.mode, 'b'); assert.equal(r.setField(it, 'mode', 'z'), null);
    assert.equal(r.setField(it, 'on', 1).data.on, true);
    assert.equal(r.setField(it, 'c', '#a1b2c3').data.c, '#a1b2c3'); assert.equal(r.setField(it, 'c', 'red'), null); assert.equal(r.setField(it, 'c', 'url(x)'), null);
  });
  test('unknown field, unknown kind and newer objects cannot be edited', () => {
    const r = make(), it = r.create('math.graph', 0, 0, 'a');
    assert.equal(r.setField(it, 'nope', 1), null); assert.equal(r.setField({ kind: 'x.y', data: {} }, 'n', 1), null);
    assert.deepEqual(r.fieldsOf(Object.assign({}, it, { v: 9 })), []);
    assert.equal(r.setField(Object.assign({}, it, { v: 9 }), 'n', 1), null);
  });
  test('prototype keys cannot be written', () => {
    const r = make(), it = r.create('math.graph', 0, 0, 'a');
    for (const k of ['__proto__', 'constructor', 'prototype']) assert.equal(r.setField(it, k, 1), null);
    assert.equal({}.polluted, undefined);
  });
});

describe('user workspace', () => {
  test('cleanPrefs survives garbage', () => {
    const r = make();
    assert.deepEqual(r.cleanPrefs(null), { pinned: [], hidden: [], presets: [] });
    const p = r.cleanPrefs({ pinned: ['math.graph', 'bad', 5], hidden: 'x', presets: [{ name: ' A ', theme: 'zzz', packs: ['math', 'nope'], pinned: ['code.block'] }, { name: '' }, 7] });
    assert.deepEqual(p, { pinned: ['math.graph'], hidden: [], presets: [{ name: 'A', theme: 'general', packs: ['math'], pinned: ['code.block'], hidden: [] }] });
  });
  test('pin, unpin and limits', () => {
    const r = make(); let p = r.pin({}, 'math.graph', true); p = r.pin(p, 'code.block', true); p = r.pin(p, 'math.graph', true);
    assert.deepEqual(p.pinned, ['code.block', 'math.graph']); assert.deepEqual(r.pin(p, 'math.graph', false).pinned, ['code.block']);
  });
  test('save and apply a preset; the board objects are not part of it', () => {
    const r = make(), board = { theme: 'teaching', packs: ['code'], items: { a: {} } };
    const p = r.savePreset(r.pin({}, 'code.block', true), 'Lesson', board);
    assert.deepEqual(p.presets, [{ name: 'Lesson', theme: 'teaching', packs: ['code'], pinned: ['code.block'], hidden: [] }]);
    const applied = r.applyPreset(p, 'Lesson'); assert.deepEqual(applied.board, { theme: 'teaching', packs: ['code'] }); assert.deepEqual(applied.prefs.pinned, ['code.block']);
    assert.equal(r.applyPreset(p, 'nope'), null); assert.equal(r.savePreset({}, '   ', board), null);
    const again = r.savePreset(p, 'Lesson', { theme: 'general' }); assert.equal(again.presets.length, 1); assert.equal(again.presets[0].theme, 'general');
  });
  test('hiding and pinning undo each other', () => {
    const r = make(); let p = r.pin({}, 'math.graph', true);
    p = r.hide(p, 'math.graph', true); assert.deepEqual([p.pinned, p.hidden], [[], ['math.graph']]);
    p = r.pin(p, 'math.graph', true); assert.deepEqual([p.pinned, p.hidden], [['math.graph'], []]);
    p = r.hide(r.hide(p, 'code.block', true), 'code.block', false); assert.deepEqual(p.hidden, []);
  });
  test('allTools lists hidden tools too, with the user\'s choices', () => {
    const r = make(), board = { theme: 'teaching', packs: ['code'] };
    const list = r.allTools(board, { pinned: ['code.block'], hidden: ['math.graph'] });
    assert.deepEqual(list.map(x => [x.id, x.pinned, x.hidden]), [['code.block', true, false], ['math.line', false, false], ['math.graph', false, true]]);
    assert.deepEqual(r.allTools({ theme: 'general' }, {}), []);
  });
  test('a preset remembers hidden tools; presets can be deleted', () => {
    const r = make(), p = r.savePreset(r.hide({}, 'math.graph', true), 'Quiet', { theme: 'teaching' });
    assert.deepEqual(r.applyPreset(r.hide(p, 'math.graph', false), 'Quiet').prefs.hidden, ['math.graph']);
    assert.deepEqual(r.deletePreset(p, 'Quiet').presets, []); assert.equal(r.deletePreset(p, 'other').presets.length, 1);
  });
  test('at most 12 presets', () => {
    const r = make(); let p = {}; for (let i = 0; i < 20; i++) p = r.savePreset(p, 'p' + i, {});
    assert.equal(p.presets.length, 12); assert.equal(p.presets[11].name, 'p19');
  });
});
