// The Meetings pack's objects: agenda that follows the clock, decisions & actions, quick poll.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS, POLL } from '../src/packs/meet/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';

function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const at = (y, mo, d, h = 12, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();      // local time, as the board shows it
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en', now: at(2027, 1, 19, 9, 12) };
const reg = register(registerManifests(createRegistry()));
const K = id => KINDS.find(k => k.id === id);
const make = (k, data, w = 500, h = 400) => { const it = reg.create(k, 0, 0, 'i1'); Object.assign(it.data, data); it.w = w; it.h = h; return it; };
const draw = (k, d, extra = {}, w, h) => { const c = rec(); K(k).draw(c, make(k, d, w, h), Object.assign({}, ctx, extra)); return c.calls; };
const texts = (...a) => draw(...a).filter(x => x[0] === 'fillText').map(x => x[1]);
const colorOf = (calls, s) => { let col = null; for (const x of calls) { if (x[0] === 'set:fillStyle') col = x[1]; if (x[0] === 'fillText' && x[1] === s) return col; } return undefined; };

test('registration: three kinds, a meeting theme with the picker too, valid defaults, both languages', () => {
  assert.deepEqual(KINDS.map(k => k.id), ['meet.agenda', 'meet.actions', 'meet.poll']);
  assert.deepEqual(reg.toolbar({ theme: 'meeting' }).map(x => x.id).slice(0, 4), ['meet.agenda', 'meet.actions', 'meet.poll', 'brain.picker']);
  for (const k of KINDS) { assert.ok(reg.validObj(reg.create(k.id, 0, 0, 'x')), k.id); for (const f of k.fields) assert.ok(f.label.en && f.label.sv, k.id + '.' + f.key); }
});
test('drawing never throws', () => {
  const junk = [{}, { text: '' }, { start: 'xx' }, { start: '23:50', text: '30 Late' }, { text: 'nonsense\n'.repeat(200) }, { text: '[x]\n:\nDecision:' }, { mode: 'yesno', counts: [] }, { counts: [9999, 0, 0, 0, 0, 0], hide: true }];
  for (const k of KINDS) for (const d of junk) for (const [w, h] of [[500, 400], [20, 20], [1, 1]]) assert.doesNotThrow(() => K(k.id).draw(rec(), make(k.id, d, w, h), ctx), k.id + JSON.stringify(d));
});
describe('agenda', () => {
  const T = '5 Welcome\n15 Status (Anna)\n10 Paus';
  test('clock times from the start time, total, owner', () => {
    const t = texts('meet.agenda', { start: '09:00', text: T, live: false });
    for (const s of ['09:00', '09:05', '09:20', '09:00–09:30 · 30 min', 'Anna · 15 min', '☕ Paus']) assert.ok(t.includes(s), s);
  });
  test('the item going on now is marked with the minutes left; earlier items are greyed', () => {
    const calls = draw('meet.agenda', { start: '09:00', text: T });
    const t = calls.filter(x => x[0] === 'fillText').map(x => x[1]);
    assert.ok(t.includes('Anna · 8 min left'), t.join('|'));
    assert.equal(colorOf(calls, 'Status'), '#1971c2');
    assert.equal(colorOf(calls, 'Welcome'), '#868e96');
    assert.ok(!texts('meet.agenda', { start: '09:00', text: T, live: false }).some(s => /left/.test(s)), 'not when it does not follow the clock');
  });
  test('Swedish: hours and minutes, and lines without a time are named', () => {
    const t = texts('meet.agenda', { start: '13:00', text: '1 h 30 min Workshop\nFika\n30 Avslut' }, { locale: 'sv' });
    assert.ok(t.includes('Rad 1: ingen tid (t.ex. "10 Rubrik")') || t.some(s => /Rad 2/.test(s)), t.join('|'));
    const ok = texts('meet.agenda', { start: '13:00', text: '1,5 h Workshop\n30 Avslut' }, { locale: 'sv' });
    assert.ok(ok.includes('13:00–15:00 · 2 tim'), ok.join('|'));
  });
  test('a bad start time is pointed out', () => { assert.match(texts('meet.agenda', { start: '25:00', text: T })[1], /Start time\?/); });
  test('height follows the number of items', () => {
    const f = n => K('meet.agenda').fit(make('meet.agenda', { text: Array(n).fill('5 x').join('\n') })).h;
    assert.equal(f(4) - f(2), 60);
  });
});
describe('decisions and actions', () => {
  const T = 'Decision: We go with plan B\nAnna: Send the minutes, 2027-01-20\n[x] Bo: Book the room, 2027-01-10\nCecilia: Fix the bug, 2027-01-15\nPrepare the demo, 19 jan';
  test('decisions, owners, dates; open actions are counted', () => {
    const t = texts('meet.actions', { text: T });
    for (const s of ['We go with plan B', 'Anna', 'Send the minutes', '20 Jan', '3 of 4 open']) assert.ok(t.includes(s), s);
  });
  test('a late action is red with a warning; done ones are not late; today is orange', () => {
    const calls = draw('meet.actions', { text: T });
    assert.equal(colorOf(calls, '⚠ 15 Jan'), '#c92a2a');
    assert.equal(colorOf(calls, '10 Jan'), '#868e96');
    assert.equal(colorOf(calls, '19 Jan'), '#e67700');
  });
  test('Swedish month names; another year is shown', () => {
    const t = texts('meet.actions', { text: 'Bo: Boka lokal, 2028-03-03' }, { locale: 'sv' });
    assert.ok(t.includes('3 mar 2028') && t.includes('1 av 1 öppna'), t.join('|'));
  });
});
describe('quick poll', () => {
  const vote = (it, k) => reg.setField(it, k, true);
  test('each button counts one vote; undo takes back the last one; buttons store nothing', () => {
    let it = make('meet.poll', {});
    it = vote(vote(vote(it, 'b5'), 'b5'), 'b2');
    assert.deepEqual(it.data.counts, [0, 0, 1, 0, 0, 2]); assert.equal(it.data.b5, undefined);
    it = vote(it, 'undo'); assert.deepEqual(it.data.counts, [0, 0, 0, 0, 0, 2]);
    it = vote(it, 'undo'); assert.deepEqual(it.data.counts, [0, 0, 0, 0, 0, 2], 'only one undo');
    it = vote(it, 'reset'); assert.deepEqual(it.data.counts, [0, 0, 0, 0, 0, 0]);
  });
  test('the buttons follow the kind of poll; changing kind clears the votes', () => {
    let it = vote(make('meet.poll', {}), 'b4');
    it = reg.setField(it, 'mode', 'yesno'); assert.deepEqual(it.data.counts, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(reg.visibleFields(it).filter(f => f.type === 'button').map(f => f.key), ['b0', 'b1', 'b2', 'undo', 'reset']);
    assert.deepEqual(vote(it, 'b4').data.counts, [0, 0, 0, 0, 0, 0], 'no fifth button for yes/no');
    for (const m of Object.keys(POLL)) assert.equal(reg.visibleFields(make('meet.poll', { mode: m })).filter(f => /^b\d$/.test(f.key)).length, POLL[m].n, m);
  });
  test('results and the average; hidden results show only the number of votes', () => {
    const t = texts('meet.poll', { counts: [0, 0, 0, 1, 1, 2] }, { locale: 'sv' });
    assert.ok(t.includes('4 röster · snitt 4,3'), t.join('|'));
    const h = texts('meet.poll', { counts: [0, 0, 0, 1, 1, 2], hide: true });
    assert.ok(h.includes('4 votes') && h.filter(s => s === '?').length === 6 && !h.includes('2'));
    assert.ok(texts('meet.poll', { mode: 'yesno', counts: [1] }, { locale: 'sv' }).includes('👍 Ja'));
  });
  test('each person undoes their own vote, not whoever voted last; votes from several people all count', () => {
    const as = (it, k, cid) => reg.setField(it, k, true, { cid });
    let it = as(as(as(make('meet.poll', {}), 'b5', 'anna'), 'b1', 'bo'), 'b3', 'bo');
    assert.deepEqual(it.data.counts, [0, 1, 0, 1, 0, 1]);
    it = as(it, 'undo', 'anna'); assert.deepEqual(it.data.counts, [0, 1, 0, 1, 0, 0], 'Anna\'s vote goes, not Bo\'s later one');
    it = as(it, 'undo', 'anna'); assert.deepEqual(it.data.counts, [0, 1, 0, 1, 0, 0], 'nothing more of Anna\'s to undo');
    assert.deepEqual(it.data.lastBy, { bo: 3 });
    it = as(it, 'undo', 'bo'); assert.deepEqual(it.data.counts, [0, 1, 0, 0, 0, 0]); assert.equal(it.data.lastBy, undefined);
    it = as(as(it, 'b2', 'cid'), 'reset', 'bo'); assert.equal(it.data.lastBy, undefined); assert.deepEqual(it.data.counts, [0, 0, 0, 0, 0, 0]);
    // a card from before lastBy: undo falls back to the card's last vote
    it = as(make('meet.poll', { counts: [0, 0, 1, 0, 0, 0], last: 2 }), 'undo', 'anna'); assert.deepEqual(it.data.counts, [0, 0, 0, 0, 0, 0]);
    // at most 200 voters are remembered; the oldest go first
    it = make('meet.poll', {});
    for (let i = 0; i < 205; i++) it = as(it, 'b1', 'p' + i + 'x');
    assert.equal(Object.keys(it.data.lastBy).length, 200); assert.ok(!('p0x' in it.data.lastBy) && 'p204x' in it.data.lastBy);
    assert.equal(it.data.counts[1], 205);
  });
  test('validity', () => { for (const d of [{ mode: 'x' }, { counts: [1, 2, 3, 4, 5, 6, 7] }, { counts: [-1] }, { counts: [1e9] }, { last: 6 }, { lastBy: [] }, { lastBy: { a: 6 } }, { lastBy: { a: 1.5 } }, { lastBy: { ['x'.repeat(65)]: 1 } }]) assert.ok(!reg.validObj(make('meet.poll', d)), JSON.stringify(d)); });
});
