// The Learning pack's objects: flashcards, timeline, Cornell notes.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS } from '../src/packs/learn/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';

function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const reg = register(registerManifests(createRegistry()));
const K = id => KINDS.find(k => k.id === id);
const make = (k, data, w = 500, h = 400) => { const it = reg.create(k, 0, 0, 'i1'); Object.assign(it.data, data); it.w = w; it.h = h; return it; };
const draw = (k, d, extra = {}, w, h) => { const c = rec(); K(k).draw(c, make(k, d, w, h), Object.assign({}, ctx, extra)); return c.calls; };
const texts = (...a) => draw(...a).filter(x => x[0] === 'fillText').map(x => x[1]);
const press = (it, key) => reg.setField(it, key, true);

test('registration: three kinds, a theme, valid defaults, both languages', () => {
  assert.deepEqual(KINDS.map(k => k.id), ['learn.cards', 'learn.timeline', 'learn.cornell']);
  assert.deepEqual(reg.toolbar({ theme: 'learning' }).map(x => x.id), ['learn.cards', 'learn.timeline', 'learn.cornell']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws', () => {
  const junk = [{}, { text: '' }, { text: 'a :: b', queue: [5, 5, 99], done: [0, 0] }, { text: 'a :: ' + 'word '.repeat(60), flipped: true }, { queue: [], done: [0, 1, 2, 3, 4] },
    { text: '2027-01-19: a\n2027-01-19: b' }, { text: '-3000: x\n2027-01-19: y' }, { text: '1: x\n'.repeat(80) }, { cues: '', notes: '', summary: '' }, { notes: 'x'.repeat(8000) }];
  for (const k of KINDS) for (const d of junk) for (const [w, h] of [[500, 400], [20, 20], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, d, w, h), ctx), k.id + JSON.stringify(d));
});
describe('flashcards', () => {
  test('study: turn over, knew it, again — and the buttons store nothing', () => {
    let it = make('learn.cards', {});
    assert.ok(texts('learn.cards', it.data).includes('Hund'));
    it = press(it, 'flip'); assert.equal(it.data.flipped, true); assert.equal(it.data.flip, undefined);
    assert.ok(texts('learn.cards', it.data).includes('Dog'));
    it = press(it, 'knew'); assert.deepEqual([it.data.queue[0], it.data.done, it.data.flipped], [1, [0], false]);
    it = press(it, 'again'); assert.deepEqual(it.data.queue, [2, 3, 4, 1]);
    const t = texts('learn.cards', it.data, { locale: 'sv' });
    assert.ok(t.includes('Häst') && t.includes('1 av 5 klara') && t.includes('4 kvar'), t.join('|'));
  });
  test('done: a message with how many were right the first time; shuffle starts over', () => {
    let it = make('learn.cards', { text: 'a :: 1\nb :: 2' });
    it = press(it, 'again'); for (let i = 0; i < 2; i++) it = press(it, 'knew');
    assert.ok(texts('learn.cards', it.data).includes('1 of 2 right the first time'));
    K('learn.cards').random = () => 0;
    it = press(it, 'shuffle'); assert.deepEqual([it.data.queue.length, it.data.done, it.data.missed], [2, [], []]);
  });
  test('back first shows the back side; editing the cards keeps the session in step', () => {
    const t = texts('learn.cards', { reverse: true });
    assert.ok(t.includes('Dog') && t.includes('back'));
    let it = press(make('learn.cards', {}), 'knew');
    it = reg.setField(it, 'text', 'Hund :: Dog\nKatt :: Cat'); it = press(it, 'knew');
    assert.deepEqual([it.data.queue, it.data.done], [[], [0, 1]]);
  });
  test('validity', () => { for (const d of [{ queue: 'x' }, { done: [-1] }, { queue: [1.5] }, { flipped: 1 }]) assert.ok(!reg.validObj(make('learn.cards', d)), JSON.stringify(d)); });
});
describe('timeline', () => {
  test('events above the axis with round years, spans drawn as bars, important ones in orange', () => {
    const calls = draw('learn.timeline', {}, {}, 900, 280), t = calls.filter(x => x[0] === 'fillText').map(x => x[1]);
    for (const s of ['1789', 'The French Revolution', '1914–1918', '1800', '1900']) assert.ok(t.includes(s), s + ' in ' + t.join('|'));
    let col = null; for (const x of calls) { if (x[0] === 'set:fillStyle') col = x[1]; if (x[0] === 'fillText' && x[1] === '1789') break; }
    assert.equal(col, '#e8590c');
    assert.ok(calls.some(x => x[0] === 'set:globalAlpha' && x[1] === 0.35), 'a span is a bar');
  });
  test('before Christ on the axis, in Swedish', () => {
    const t = texts('learn.timeline', { text: '776 f.Kr.: First Olympics\n44 f.Kr.: Caesar dies\n79: Pompeii' }, { locale: 'sv' }, 900, 280);
    assert.ok(t.some(s => /^\d+ f\.Kr\.$/.test(s)), t.join('|'));
  });
  test('a short span gets months or days on the axis, not a pile of identical years', () => {
    const t = texts('learn.timeline', { text: '2027-01-10: a\n2027-05-20: b' }, { locale: 'sv' }, 900, 280);
    assert.ok(t.includes('feb 2027') && t.includes('mar'), t.join('|'));
    const d = texts('learn.timeline', { text: '2027-01-10: a\n2027-01-24: b' }, {}, 900, 280);
    assert.ok(d.includes('15 Jan') || d.includes('14 Jan') || d.includes('12 Jan'), d.join('|'));
  });
  test('empty and broken lines explain themselves', () => {
    assert.ok(texts('learn.timeline', { text: '' }).includes('Write events like "1914: text"'));
    assert.ok(texts('learn.timeline', { text: '1914: a\nsometime: b' }, { locale: 'sv' }).includes('Förstås inte, rad 2'));
  });
});
describe('Cornell notes', () => {
  test('the three parts are drawn, the summary label in the user\'s language', () => {
    const t = texts('learn.cornell', {}, { locale: 'sv' }, 560, 420);
    for (const s of ['Photosynthesis', 'What goes in?', 'SAMMANFATTNING']) assert.ok(t.includes(s), s);
    assert.ok(t.some(s => s.startsWith('Plants turn light')));
  });
  test('long notes are cut with … rather than drawn outside', () => {
    const calls = draw('learn.cornell', { notes: 'word '.repeat(2000) }, {}, 560, 420), ys = calls.filter(x => x[0] === 'fillText').map(x => x[3]);
    assert.ok(ys.every(y => y <= 420), 'nothing below the card');
    assert.ok(calls.some(x => x[0] === 'fillText' && /…$/.test(x[1])));
  });
});
