// The generated files the page loads (packs/*.js): they must be current, load in a bare sandbox, and behave like the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { bundle } from '../build-packs.mjs';

const read = n => fs.readFileSync(new URL('../packs/' + n, import.meta.url), 'utf8');
const sandbox = () => { const g = { console }; g.globalThis = g; return vm.createContext(g); };

test('committed packs/*.js are up to date with src/', async () => {
  const fresh = await bundle();
  for (const [name, text] of Object.entries(fresh)) assert.equal(read(name).replace(/\r\n/g, '\n'), text, `packs/${name} is stale: run npm run build:packs`);
});
test('core defines the registry with the manifests and no pack code', () => {
  const g = sandbox(); vm.runInContext(read('core.js'), g);
  const P = g.PingPacks;
  assert.ok(P.registry.pack('math')); assert.ok(P.registry.theme('general')); assert.ok(P.registry.theme('math'));
  assert.equal(P.registry.kinds().length, 0); assert.equal(P.has('math'), false);
});
test('the math bundle registers its kinds once, even if loaded twice', () => {
  const g = sandbox(); vm.runInContext(read('core.js'), g); vm.runInContext(read('math.js'), g); vm.runInContext(read('math.js'), g);
  const P = g.PingPacks;
  assert.equal(P.registry.kinds().length, 13); assert.ok(P.has('math'));
  const it = P.registry.create('math.calc', 0, 0, 'x'); assert.ok(P.registry.validObj(it));
});
test('bundles touch nothing but PingPacks (no other globals)', () => {
  const g = sandbox(); const before = new Set(Object.getOwnPropertyNames(g));
  vm.runInContext(read('core.js'), g); vm.runInContext(read('math.js'), g);
  const added = Object.getOwnPropertyNames(g).filter(k => !before.has(k)); assert.deepEqual(added, ['PingPacks']);
});
test('the toolbar for a math board, from the bundles', () => {
  const g = sandbox(); vm.runInContext(read('core.js'), g); vm.runInContext(read('math.js'), g);
  assert.deepEqual([...g.PingPacks.registry.toolbar({ theme: 'math' }).map(x => x.id)], ['math.formula', 'math.graph', 'math.solve', 'math.system', 'math.calc', 'math.numberline', 'math.fraction', 'math.shape', 'math.construct', 'math.stats', 'math.tree', 'math.ruler', 'math.protractor']);
});
test('every pack bundle loads by itself next to core, registers only its own kinds and touches no other globals', () => {
  for (const [id, n] of [['math', 13], ['code', 3], ['plan', 3], ['brain', 3], ['sci', 3], ['ux', 3], ['meet', 3], ['biz', 3], ['story', 3], ['learn', 3]]) {
    const g = sandbox(), before = new Set(Object.getOwnPropertyNames(g));
    vm.runInContext(read('core.js'), g); vm.runInContext(read(id + '.js'), g);
    const P = g.PingPacks; assert.ok(P.has(id), id);
    assert.equal(P.registry.kinds().length, n, id); assert.ok(P.registry.kinds().every(k => k.id.startsWith(id + '.')), id);
    for (const t of P.registry.pack(id).tools) assert.ok(P.registry.validObj(P.registry.create(t.kind, 0, 0, 'x')), t.kind);
    assert.deepEqual(Object.getOwnPropertyNames(g).filter(k => !before.has(k)), ['PingPacks'], id);
  }
});
