// The UI/UX pack's objects: device frames, wireframe parts, contrast checker.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS, DEVICES, COMPONENTS } from '../src/packs/ux/pack.mjs';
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
  assert.deepEqual(KINDS.map(k => k.id), ['ux.device', 'ux.wire', 'ux.contrast']);
  assert.deepEqual(reg.toolbar({ theme: 'design' }).map(x => x.id), ['ux.device', 'ux.wire', 'ux.contrast']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws', () => {
  const junk = [{}, { device: 'watch', landscape: true }, { device: 'browser', url: 'x'.repeat(120) }, ...Object.keys(COMPONENTS).map(comp => ({ comp, label: '' })), { comp: 'list', label: ';;;' },
    { fg: '#000000', bg: '#000000' }, { fg: null, bg: null, sample: '' }];
  for (const k of KINDS) for (const d of junk) for (const [w, h] of [[500, 400], [20, 20], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, d, w, h), ctx), k.id + JSON.stringify(d));
});
describe('device frame', () => {
  test('it starts under everything else, and its size follows the device (half size)', () => {
    assert.equal(reg.kind('ux.device').under, true);
    const fit = d => K('ux.device').fit(make('ux.device', d));
    const p = fit({ device: 'phone' }), l = fit({ device: 'phone', landscape: true });
    assert.deepEqual([p.w, p.h], [l.h, l.w], 'landscape turns the phone');
    assert.ok(Math.abs(p.h / p.w - (DEVICES.phone.h + 56) / (DEVICES.phone.w + 56)) < 0.01);
    assert.equal(fit({ device: 'browser' }).w, DEVICES.browser.w / 2);
    assert.deepEqual(fit({ device: 'laptop', landscape: true }), fit({ device: 'laptop' }), 'a laptop does not turn');
  });
  test('the address shows only for a browser; landscape only for phone and tablet', () => {
    assert.deepEqual(reg.visibleFields(make('ux.device', { device: 'browser' })).map(f => f.key), ['device', 'url', 'dark']);
    assert.deepEqual(reg.visibleFields(make('ux.device', { device: 'tablet' })).map(f => f.key), ['device', 'landscape', 'dark']);
    assert.ok(texts('ux.device', { device: 'browser', url: 'pinglapp.se' }).includes('🔒 pinglapp.se'));
  });
  test('validity', () => { for (const d of [{ device: 'fridge' }, { landscape: 1 }, { url: 'x'.repeat(121) }]) assert.ok(!reg.validObj(make('ux.device', d)), JSON.stringify(d)); });
});
describe('wireframe parts', () => {
  test('changing the part gives it its usual size and text, but keeps the user\'s own text', () => {
    let it = reg.setField(make('ux.wire', {}), 'comp', 'tabs');
    assert.equal(it.data.label, 'Home;Search;Profile');
    assert.deepEqual(K('ux.wire').fit(it), { w: COMPONENTS.tabs[0], h: COMPONENTS.tabs[1] });
    it = reg.setField(make('ux.wire', { label: 'Köp nu' }), 'comp', 'input'); assert.equal(it.data.label, 'Köp nu');
  });
  test('tabs and lists split the text on ;', () => {
    const t = texts('ux.wire', { comp: 'tabs', label: 'Hem; Sök ;Profil' }, {}, 360, 44);
    assert.deepEqual(t, ['Hem', 'Sök', 'Profil']);
    assert.deepEqual(texts('ux.wire', { comp: 'list', label: 'A;B;C' }, {}, 280, 160), ['A', 'B', 'C']);
  });
  test('long text is cut with …', () => { assert.ok(texts('ux.wire', { comp: 'button', label: 'x'.repeat(100) }, {}, 140, 44)[0].endsWith('…')); });
  test('the on switch only shows for parts that have one', () => {
    assert.ok(reg.visibleFields(make('ux.wire', { comp: 'toggle' })).some(f => f.key === 'on'));
    assert.ok(!reg.visibleFields(make('ux.wire', { comp: 'image' })).some(f => f.key === 'on'));
  });
});
describe('contrast checker', () => {
  const badges = (d, extra) => texts('ux.contrast', d, extra, 320, 210).filter(s => /^[✓✗]/.test(s));
  test('black on white passes everything at 21 : 1', () => {
    const t = texts('ux.contrast', { fg: '#000000', bg: '#ffffff' });
    assert.ok(t.includes('21.00 : 1')); assert.ok(badges({ fg: '#000000', bg: '#ffffff' }).every(s => s.startsWith('✓')));
  });
  test('#767676 on white is the famous just-passing AA grey; #777777 is not', () => {
    assert.ok(badges({ fg: '#767676', bg: '#ffffff' }).includes('✓ AA'));
    assert.ok(badges({ fg: '#777777', bg: '#ffffff' }).includes('✗ AA'));
  });
  test('the ratio is never rounded up into a pass', () => {
    const t = texts('ux.contrast', { fg: '#777777', bg: '#ffffff' });
    assert.ok(t.includes('4.47 : 1'), t.join('|'));
  });
  test('a failing pair suggests black or white, in Swedish with a comma', () => {
    const t = texts('ux.contrast', { fg: '#ffff00', bg: '#ffffff' }, { locale: 'sv' });
    assert.ok(t.some(s => /^1,0\d : 1$/.test(s)), t.join('|'));
    assert.ok(t.includes('Bäst läsbar text här: svart'));
  });
  test('the sample is drawn in its real colours even in dark mode', () => {
    const calls = draw('ux.contrast', { fg: '#123456', bg: '#abcdef' }, { col: () => '#ff00ff' });
    assert.ok(calls.some(x => x[0] === 'set:fillStyle' && x[1] === '#123456'));
    assert.ok(calls.some(x => x[0] === 'set:fillStyle' && x[1] === '#abcdef'));
  });
  test('validity', () => { for (const d of [{ fg: 'red' }, { bg: '#fff' }, { sample: 'x'.repeat(61) }]) assert.ok(!reg.validObj(make('ux.contrast', d)), JSON.stringify(d)); });
});
