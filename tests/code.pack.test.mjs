// The Software & Systems pack's objects: validity, defaults, sizes, drawing with a recording canvas.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS } from '../src/packs/code/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';

function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const reg = register(registerManifests(createRegistry()));
const K = id => KINDS.find(k => k.id === id);
const make = (k, data) => { const it = reg.create(k, 0, 0, 'i1'); Object.assign(it.data, data); return it; };
const texts = (k, d, extra = {}) => { const c = rec(), it = make(k, d); Object.assign(it, extra); K(k).draw(c, it, Object.assign({}, ctx, extra.ctx || {})); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };

describe('registration', () => {
  test('three kinds; the pack and theme point at them', () => {
    assert.deepEqual(KINDS.map(k => k.id), ['code.block', 'code.sequence', 'code.class']);
    for (const t of reg.pack('code').tools) assert.ok(reg.kind(t.kind), t.kind);
    assert.deepEqual([...reg.toolbar({ theme: 'software' }).map(x => x.id)], ['code.block', 'code.sequence', 'code.class']);
  });
  test('defaults are valid; every field has both languages', () => {
    for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
  });
});

describe('drawing never throws', () => {
  const junk = [{}, { code: '' }, { code: '\t'.repeat(300) }, { code: 'x\n'.repeat(1000), mark: '1-2000' }, { lang: 'nope' }, { size: 0 }, { title: 'a.js', numbers: false },
    { text: '' }, { text: '->\n:\nnote\n== ==\n...' }, { text: 'A -> A: me\nnote left of A: x\nnote right of A: y' }, { mode: 'table', text: '' }, { mode: 'class', text: '---\n---' }, { mode: 'zz' }];
  for (const k of KINDS) test(k.id, () => {
    for (const data of junk) for (const [w, h] of [[400, 300], [10, 10], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), Object.assign(make(k.id, {}), { w, h, data: Object.assign({}, make(k.id, {}).data, data) }), ctx), JSON.stringify(data));
  });
});

describe('code', () => {
  test('the code is drawn token by token, with line numbers and a file name', () => {
    const t = texts('code.block', { code: 'let a = 1;\nreturn a', lang: 'js', title: 'main.js' }, { w: 400, h: 200 });
    assert.ok(t.includes('main.js')); assert.ok(t.includes('1') && t.includes('2')); assert.ok(t.includes('let') && t.includes('return'));
    assert.equal(t.filter(x => x === '1').length, 2, 'line number 1 and the number literal 1');
  });
  test('no line numbers when switched off; tabs become spaces', () => {
    const t = texts('code.block', { code: '\tx', lang: 'plain', numbers: false }, { w: 400, h: 200 });
    assert.deepEqual(t, ['    x']);
  });
  test('the box grows with the code and the size; never wider than 2400', () => {
    const f = d => K('code.block').fit(make('code.block', d));
    const a = f({ code: 'x' }), b = f({ code: 'x'.repeat(80) + '\n'.repeat(20) }), c = f({ code: 'x', size: 28 });
    assert.ok(b.w > a.w && b.h > a.h); assert.ok(c.h > a.h); assert.ok(f({ code: 'x'.repeat(19000) }).w <= 2400);
    assert.ok(f({ code: 'x', title: 'a' }).h > a.h, 'a file name adds a header');
  });
  test('highlighted lines get a background', () => {
    const c = rec(), it = Object.assign(make('code.block', { code: 'a\nb\nc', mark: '2' }), { w: 300, h: 200 });
    K('code.block').draw(c, it, ctx);
    assert.ok(c.calls.some(x => x[0] === 'set:fillStyle' && x[1] === '#fff8c5'));
  });
  test('validity', () => {
    for (const d of [{ code: 'x'.repeat(20001) }, { lang: 'cobol' }, { size: 7 }, { size: 41 }, { numbers: 'yes' }, { title: 'x'.repeat(81) }, { mark: 5 }]) assert.ok(!reg.validObj(make('code.block', d)), JSON.stringify(d));
  });
  test('it grows from its top-left corner, not its centre', () => { assert.equal(K('code.block').fitAnchor, 'topleft'); });
});

describe('sequence diagram', () => {
  test('participants, messages and the title are drawn', () => {
    const t = texts('code.sequence', { text: 'title: T\nA -> B: hello\nB --> A: hi\nnote over A: n' }, { w: 600, h: 400 });
    for (const s of ['T', 'A', 'B', 'hello', 'hi', 'n']) assert.ok(t.includes(s), s + ' in ' + t.join('|'));
  });
  test('lines it does not understand are named at the bottom, in Swedish too', () => {
    assert.ok(texts('code.sequence', { text: 'A -> B\nwhat' }, { w: 600, h: 400 }).includes('Line 2: not understood'));
    assert.ok(texts('code.sequence', { text: 'what' }, { w: 600, h: 400, ctx: { locale: 'sv' } }).includes('Rad 1: förstås inte'));
  });
  test('fit: bigger for more participants, room for error lines', () => {
    const f = d => K('code.sequence').fit(make('code.sequence', d));
    assert.ok(f({ text: 'A -> B\nB -> C\nC -> D' }).w > f({ text: 'A -> B' }).w);
    assert.ok(f({ text: 'A -> B\nbad' }).h > f({ text: 'A -> B' }).h);
  });
});

describe('class and table', () => {
  test('a class shows its stereotype, name and members', () => {
    const t = texts('code.class', { mode: 'class', text: '<<entity>> Order\n---\n- id: UUID\n---\n+ submit(): void' }, { w: 300, h: 200 });
    assert.deepEqual(t, ['«entity»', 'Order', '- id: UUID', '+ submit(): void']);
  });
  test('a table shows PK/FK badges, names and types', () => {
    const t = texts('code.class', { mode: 'table', text: 'users\nid uuid PK\nteam uuid FK\nemail text NN' }, { w: 300, h: 200 });
    assert.deepEqual(t, ['users', 'PK', 'id', 'uuid', 'FK', 'team', 'uuid', 'email', 'text NN']);
  });
  test('switching kind swaps the example text, but never the user\'s own text', () => {
    const it = make('code.class', {});
    const t1 = reg.setField(it, 'mode', 'table'); assert.match(t1.data.text, /^orders\n/);
    const t2 = reg.setField(t1, 'mode', 'class'); assert.match(t2.data.text, /Order/);
    const own = reg.setField(make('code.class', { text: 'Mine\n+ x' }), 'mode', 'table'); assert.equal(own.data.text, 'Mine\n+ x');
  });
  test('the text field\'s label follows the kind', () => {
    const lab = d => reg.visibleFields(make('code.class', d)).find(f => f.key === 'text').label.en;
    assert.match(lab({ mode: 'class' }), /members/); assert.match(lab({ mode: 'table' }), /column type/);
  });
  test('validity', () => { for (const d of [{ mode: 'er' }, { text: 1 }, { size: 50 }, { color: 'red' }]) assert.ok(!reg.validObj(make('code.class', d)), JSON.stringify(d)); });
});
