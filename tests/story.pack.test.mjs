// The Creative & Storytelling pack's objects: storyboard, story arc, colour palette.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS, captions, paletteColors, ASPECTS } from '../src/packs/story/pack.mjs';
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

test('registration: three kinds, a theme, valid defaults, both languages', () => {
  assert.deepEqual(KINDS.map(k => k.id), ['story.board', 'story.arc', 'story.palette']);
  assert.deepEqual(reg.toolbar({ theme: 'creative' }).map(x => x.id).slice(0, 4), ['story.board', 'story.arc', 'story.palette', 'brain.cloud']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws', () => {
  const junk = [{}, { text: '' }, { frames: 24, cols: 8, aspect: '9:16' }, { frames: 1, cols: 8 }, { captions: false }, { template: 'hero', text: 'x\n'.repeat(40) }, { template: 'free', stages: false },
    { harmony: 'own', own: '' }, { harmony: 'own', own: 'red #fff nonsense ' + '#123456 '.repeat(20) }, { base: '#000000', harmony: 'scale' }];
  for (const k of KINDS) for (const d of junk) for (const [w, h] of [[500, 400], [20, 20], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, d, w, h), ctx), k.id + JSON.stringify(d));
});
describe('storyboard', () => {
  test('it lies under drawings; its height follows frames, columns and format', () => {
    assert.equal(reg.kind('story.board').under, true);
    const h = d => K('story.board').fit(make('story.board', d, 720)).h;
    assert.ok(h({ frames: 6, cols: 3 }) < h({ frames: 9, cols: 3 }));
    assert.ok(h({ aspect: '16:9' }) < h({ aspect: '4:3' }) && h({ aspect: '4:3' }) < h({ aspect: '9:16' }));
    assert.ok(h({ captions: false }) < h({ captions: true }));
    assert.deepEqual(K('story.board').fitKeys.includes('aspect'), true); assert.ok(Object.keys(ASPECTS).length >= 4);
  });
  test('captions: in order, or numbered; numbers and captions are drawn', () => {
    assert.deepEqual(captions('A\n3: C\nD\n\n9: nope', 4), ['A', '', 'C', 'D']);
    const t = texts('story.board', { frames: 3, text: 'Dawn\nAlarm' }, {}, 720, 400);
    for (const s of ['1', '2', '3', 'Dawn', 'Alarm']) assert.ok(t.includes(s), s);
    assert.ok(!reg.visibleFields(make('story.board', { captions: false })).some(f => f.key === 'text'));
  });
  test('validity', () => { for (const d of [{ frames: 0 }, { frames: 25 }, { cols: 9 }, { aspect: '3:2' }, { frames: 2.5 }]) assert.ok(!reg.validObj(make('story.board', d)), JSON.stringify(d)); });
});
describe('story arc', () => {
  test('stages in the user\'s language, beats with turning points in orange', () => {
    const calls = draw('story.arc', {}, { locale: 'sv' }, 900, 360), t = calls.filter(x => x[0] === 'fillText').map(x => x[1]);
    for (const s of ['Akt 1: Presentation', 'Akt 2: Konfrontation', 'Akt 3: Upplösning', 'The letter', 'tid →']) assert.ok(t.includes(s), s);
    let col = null; for (const x of calls) { if (x[0] === 'set:fillStyle') col = x[1]; if (x[0] === 'fillText' && x[1] === 'The letter') break; }
    assert.equal(col, '#e8590c');
  });
  test('a free arc has no stages; an empty one says what to do', () => {
    assert.ok(!texts('story.arc', { template: 'free' }, {}, 900, 360).includes('Act 1: Setup'));
    assert.ok(texts('story.arc', { text: '' }, {}, 900, 360).includes('Write the beats, one a line'));
  });
});
describe('colour palette', () => {
  test('harmonies from a base colour; own colours in any form people write them', () => {
    assert.equal(paletteColors({ harmony: 'triad', base: '#ff0000' }).length, 3);
    assert.deepEqual(paletteColors({ harmony: 'own', own: '#264653, red; #fff  junk' }), [[38, 70, 83], [255, 0, 0], [255, 255, 255]], 'commas, semicolons and spaces; junk is skipped');
    assert.deepEqual(paletteColors({ harmony: 'own', own: '#264653 red #fff' }), [[38, 70, 83], [255, 0, 0], [255, 255, 255]]);
    assert.equal(paletteColors({ harmony: 'own', own: '#000 '.repeat(20) }).length, 12);
  });
  test('each swatch shows its code and a readable "Aa" with its contrast; low contrast is marked', () => {
    const calls = draw('story.palette', { harmony: 'own', own: '#ffffff #1971c2 #ffd43b' }, {}, 460, 170), t = calls.filter(x => x[0] === 'fillText').map(x => x[1]);
    for (const s of ['#FFFFFF', '#1971C2', '#FFD43B', '21.0']) assert.ok(t.includes(s), s + ' in ' + t.join('|'));
    assert.ok(t.includes('4.9') || t.some(s => /^\d\.\d$/.test(s)));
    assert.ok(calls.some(x => x[0] === 'set:fillStyle' && x[1] === '#1971c2'), 'real colours even when the board is dark');
  });
  test('the base colour only shows for harmonies, own colours only for "own"', () => {
    assert.deepEqual(reg.visibleFields(make('story.palette', { harmony: 'own' })).map(f => f.key), ['harmony', 'own', 'name']);
    assert.deepEqual(reg.visibleFields(make('story.palette', { harmony: 'triad' })).map(f => f.key), ['harmony', 'base', 'name']);
  });
});
