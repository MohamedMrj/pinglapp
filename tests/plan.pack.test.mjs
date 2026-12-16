// The Planning pack's objects: Gantt chart, month calendar, checklist; validity, buttons, drawing with a recording canvas.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS, parseChecklist } from '../src/packs/plan/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';

function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const NOW = new Date(2027, 0, 19, 12).getTime();
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en', now: NOW };
const reg = register(registerManifests(createRegistry()));
const K = id => KINDS.find(k => k.id === id);
const make = (k, data, w = 700, h = 400) => { const it = reg.create(k, 0, 0, 'i1'); Object.assign(it.data, data); it.w = w; it.h = h; return it; };
const texts = (k, d, loc = 'en', w, h) => { const c = rec(); K(k).draw(c, make(k, d, w, h), Object.assign({}, ctx, { locale: loc })); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };

test('registration: three kinds, a theme, valid defaults, both languages', () => {
  assert.deepEqual(KINDS.map(k => k.id), ['plan.gantt', 'plan.calendar', 'plan.checklist']);
  assert.deepEqual([...reg.toolbar({ theme: 'planning' }).map(x => x.id)], ['plan.gantt', 'plan.checklist', 'plan.calendar']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws, whatever the data says', () => {
  const junk = [{}, { text: '' }, { text: 'x\n'.repeat(300) }, { text: 'A: 2027-01-01, 3000d' }, { text: 'A: 1900-01-01, 1d\nB: 2200-12-01, 1d' }, { size: 9 }, { events: 'x\n1-31: long\n'.repeat(50) },
    { month: '2027-02', sundayFirst: true, weeks: false }, { text: '[x]\n[ ]\n#\n- [X] a' }, { title: 'x'.repeat(80) }];
  for (const k of KINDS) for (const d of junk) for (const [w, h] of [[700, 400], [30, 30], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, d, w, h), ctx), k.id + JSON.stringify(d));
});
describe('Gantt', () => {
  test('names, title, progress and Swedish week numbers are drawn', () => {
    const t = texts('plan.gantt', { text: 'title: Plan\n## Build\nDesign: 2027-01-18, 2w, 40%\nmilestone Launch: after Design' }, 'sv');
    for (const s of ['Plan', 'Build', 'Design', 'Launch', '40 %', 'v4']) assert.ok(t.includes(s), s + ' in ' + t.join('|'));
    const weeks = texts('plan.gantt', { text: 'A: 2027-01-18, 10w' }, 'sv'); assert.ok(weeks.includes('v3') && weeks.includes('v12'), weeks.join('|'));
    assert.ok(t.some(s => /^Januari 2027$/.test(s)), 'month with year');
  });
  test('days are numbered when there is room; months only when there is very little', () => {
    assert.ok(texts('plan.gantt', { text: 'A: 2027-01-18, 5d' }).includes('20'));
    const long = texts('plan.gantt', { text: 'A: 2027-01-01, 360d' });
    assert.ok(!long.some(s => /^W\d+$/.test(s))); assert.ok(long.includes('June')); assert.ok(!long.includes('15'), 'no day numbers');
  });
  test('errors are named at the bottom, in Swedish too', () => {
    assert.ok(texts('plan.gantt', { text: 'A: 2027-01-01, 1d\nB: after Nobody' }).includes('Line 2: unknown task: Nobody'));
    assert.ok(texts('plan.gantt', { text: 'A: someday' }, 'sv').includes('Rad 1: förstås inte: someday'));
  });
  test('the today line is drawn only when today is in the chart and the option is on', () => {
    const red = d => { const c = rec(); K('plan.gantt').draw(c, make('plan.gantt', d), ctx); return c.calls.some(x => x[0] === 'set:strokeStyle' && x[1] === '#e03131'); };
    assert.ok(red({ text: 'A: 2027-01-18, 5d' })); assert.ok(!red({ text: 'A: 2027-01-18, 5d', todayLine: false })); assert.ok(!red({ text: 'A: 2027-03-01, 5d' }));
  });
  test('fit keeps the width and makes room for every row', () => {
    const f = d => K('plan.gantt').fit(make('plan.gantt', d));
    assert.equal(f({ text: 'A: 2027-01-01, 1d' }).w, 700); assert.ok(f({ text: 'A: 2027-01-01, 1d\nB: 1d\nC: 1d' }).h > f({ text: 'A: 2027-01-01, 1d' }).h);
  });
});
describe('calendar', () => {
  test('January 2027: title, week numbers, days, events, today', () => {
    const t = texts('plan.calendar', { month: '2027-01', events: '19: Möte angående KMD data\n19-21: Resa' }, 'sv', 700, 640);
    for (const s of ['Januari 2027', 'mån', 'sön', '53', '3', 'Möte angående KMD data', 'Resa', '31']) assert.ok(t.some(x => x === s || x.startsWith(s.slice(0, 6))), s);
    assert.equal(t.filter(x => x === 'Resa').length, 3, 'a three-day event on each of its days');
  });
  test('the buttons move the month; "this month" comes back to today\'s', () => {
    let it = make('plan.calendar', { month: '2027-01' });
    it = reg.setField(it, 'prev', true); assert.equal(it.data.month, '2026-12'); assert.equal(it.data.prev, undefined, 'a button stores nothing');
    it = reg.setField(reg.setField(it, 'next', true), 'next', true); assert.equal(it.data.month, '2027-02');
    const d = new Date(); assert.equal(reg.setField(it, 'now', true).data.month, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  });
  test('a month that can\'t be read is refused; lines that can\'t be read are named', () => {
    assert.equal(reg.setField(make('plan.calendar', {}), 'month', '2027-13'), null);
    assert.ok(texts('plan.calendar', { month: '2027-01', events: 'hello\n40: x' }).includes('Not understood, line 1, 2'));
  });
  test('too many events on a day: the rest are counted', () => { const t = texts('plan.calendar', { month: '2027-01', events: Array(9).fill('5: x').join('\n') }, 'en', 600, 420); assert.ok(t.includes('+8') || t.includes('+7'), t.join('|')); });
});
describe('checklist', () => {
  test('parse: done, open, headings, bullets', () => {
    const p = parseChecklist('# Before\n[x] Book\n- [ ] Send\n* [X] Print\nCall Anna\n- Buy milk');
    assert.deepEqual(p.items.map(i => [i.head ? 'h' : i.done ? 'x' : ' ', i.text]), [['h', 'Before'], ['x', 'Book'], [' ', 'Send'], ['x', 'Print'], [' ', 'Call Anna'], [' ', 'Buy milk']]);
    assert.deepEqual([p.done, p.total], [2, 5]);
  });
  test('progress is shown as a count and a percentage', () => { assert.ok(texts('plan.checklist', { text: '[x] a\n[ ] b\n[ ] c\n[x] d' }).includes('2/4 · 50 %')); assert.ok(texts('plan.checklist', { text: '' }).includes('0/0 · 0 %')); });
  test('the box grows with the list, from its top-left corner', () => {
    const f = d => K('plan.checklist').fit(make('plan.checklist', d));
    assert.ok(f({ text: 'a\nb\nc\nd' }).h > f({ text: 'a' }).h); assert.ok(f({ text: 'a', title: 'T' }).h > f({ text: 'a' }).h); assert.equal(K('plan.checklist').fitAnchor, 'topleft');
  });
});
