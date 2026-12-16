// The Business pack's objects: chart, KPI card, strategy canvas.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS, fmt, short, wrap } from '../src/packs/biz/pack.mjs';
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
const colorOf = (calls, s) => { let col = null; for (const x of calls) { if (x[0] === 'set:fillStyle') col = x[1]; if (x[0] === 'fillText' && x[1] === s) return col; } return undefined; };

test('registration: three kinds, a theme, valid defaults, both languages', () => {
  assert.deepEqual(KINDS.map(k => k.id), ['biz.chart', 'biz.kpi', 'biz.canvas']);
  assert.deepEqual(reg.toolbar({ theme: 'business' }).map(x => x.id).slice(0, 4), ['biz.canvas', 'biz.chart', 'biz.kpi', 'brain.priority']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws', () => {
  const junk = [{}, { text: '' }, { text: 'A: -5\nB: 0' }, { text: 'A: 0\nB: 0', type: 'pie' }, { text: 'A: 1e300; -1e300' }, { text: 'x: 1\n'.repeat(100), type: 'hbar' }, { type: 'line', text: 'A: 1\nB: 2; 3\nC: 4' },
    { value: 'abc', previous: '0', target: '0', history: '1' }, { value: '', history: '5; 5; 5' }, { template: 'bmc', text: '## Kundsegment\n' + 'note '.repeat(400) }, { template: 'lean', text: '' }];
  for (const k of KINDS) for (const d of junk) for (const type of [undefined, 'bar', 'hbar', 'stacked', 'line', 'pie']) for (const [w, h] of [[500, 400], [20, 20], [1, 1]]) {
    const dd = Object.assign({}, d); if (type && k.id === 'biz.chart') dd.type = type;
    assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, dd, w, h), ctx), k.id + JSON.stringify(dd));
  }
});
test('numbers: grouping and decimals by language, the same in every browser', () => {
  assert.equal(fmt(1234567.891, 'sv'), '1 234 567,89'); assert.equal(fmt(1234567.891, 'en'), '1,234,567.89');
  assert.equal(fmt(1234, 'sv'), '1234'); assert.equal(fmt(1234, 'en'), '1,234'); assert.equal(fmt(-0.5, 'sv'), '−0,5'); assert.equal(fmt(-0.001, 'en'), '0');
  assert.equal(short(1200000, 'sv'), '1,2 mn'); assert.equal(short(1200000, 'en'), '1.2M'); assert.equal(short(45000, 'en'), '45k'); assert.equal(short(950, 'sv'), '950');
  const c = rec(); assert.deepEqual(wrap(c, 'aaa bbb ccc ddd', 50), ['aaa bbb', 'ccc ddd']);
});
describe('chart', () => {
  test('bars: legend, labels, values and a round axis', () => {
    const t = texts('biz.chart', {});
    for (const s of ['Sales per quarter', '2025', '2026', 'Q1', 'Q4', '205', '250']) assert.ok(t.includes(s), s);
  });
  test('stacked bars show the totals; values can be hidden', () => {
    assert.ok(texts('biz.chart', { type: 'stacked', text: 'A: 1; 2\nB: 3; 4' }).includes('7'));
    assert.ok(!texts('biz.chart', { type: 'bar', text: 'A: 13\nB: 17', values: false }).includes('13'));
  });
  test('pie: shares in %, in Swedish with a comma', () => {
    const t = texts('biz.chart', { type: 'pie', text: 'Ja: 2\nNej: 1' }, { locale: 'sv' });
    assert.ok(t.includes('Ja 66,7 %') && t.includes('Nej 33,3 %'), t.join('|'));
  });
  test('empty and broken text explain themselves', () => {
    assert.match(texts('biz.chart', { text: '' })[0], /Q1: 120/);
    assert.ok(texts('biz.chart', { text: 'A: 1\nB: x' }, { locale: 'sv' }).includes('Förstås inte, rad 2'));
  });
});
describe('KPI card', () => {
  test('value, change against the previous one, target progress', () => {
    const calls = draw('biz.kpi', {}), t = calls.filter(x => x[0] === 'fillText').map(x => x[1]);
    for (const s of ['Monthly revenue', '412k kr', '▲ +8.4 %', 'vs 380k', 'Target 450k · 92 %']) assert.ok(t.includes(s), s + ' in ' + t.join('|'));
    assert.equal(colorOf(calls, '▲ +8.4 %'), '#2b8a3e');
  });
  test('when lower is better a rise is red, and a met target gets a tick', () => {
    const calls = draw('biz.kpi', { name: 'Waiting time', value: '12', unit: 'min', previous: '10', target: '15', higher: false }, { locale: 'sv' });
    assert.equal(colorOf(calls, '▲ +20 %'), '#c92a2a');
    assert.ok(calls.some(x => x[0] === 'fillText' && x[1] === '✓ Mål 15 · 80 %'));
  });
  test('a value that is not a number is shown as "?" in red', () => { const calls = draw('biz.kpi', { value: 'lots' }); assert.equal(colorOf(calls, '?'), '#c92a2a'); });
  test('validity', () => { for (const d of [{ value: 5 }, { history: 'x'.repeat(601) }, { higher: 'yes' }]) assert.ok(!reg.validObj(make('biz.kpi', d)), JSON.stringify(d)); });
});
describe('strategy canvas', () => {
  test('box names in the user\'s language with the notes inside', () => {
    const t = texts('biz.canvas', {}, { locale: 'sv' });
    for (const s of ['Styrkor', 'Svagheter', 'Möjligheter', 'Hot', 'Loyal customers', 'Big competitor launching']) assert.ok(t.includes(s), s);
  });
  test('changing the canvas gives empty headings, but never throws away notes', () => {
    let it = reg.setField(make('biz.canvas', {}), 'template', 'bmc');
    assert.match(it.data.text, /^## Key partners\n/);
    it = reg.setField(make('biz.canvas', { text: '## Styrkor\n' }), 'template', 'pestle'); assert.match(it.data.text, /^## Politiska/);
    it = reg.setField(make('biz.canvas', { text: '## S\nOur own note' }), 'template', 'lean'); assert.equal(it.data.text, '## S\nOur own note');
  });
  test('an unknown heading is pointed out', () => {
    assert.ok(texts('biz.canvas', { text: '## Marketing\nads' }).includes('Line 1: unknown box "Marketing"'));
  });
});
