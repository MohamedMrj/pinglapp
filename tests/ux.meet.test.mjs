// Colour and WCAG contrast (UI/UX pack); agendas with clock times and action lists (Meetings pack).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, hex, luminance, contrast, levels, textOn, scale } from '../src/ux/color.mjs';
import { parseClock, clock, parseAgenda, current, parseActions } from '../src/meet/agenda.mjs';
import { dayOf } from '../src/plan/dates.mjs';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

describe('colours', () => {
  test('the ways people write colours', () => {
    assert.deepEqual(parse('#1971c2'), [25, 113, 194]); assert.deepEqual(parse('17c'), [17, 119, 204]); assert.deepEqual(parse('rgb(25, 113, 194)'), [25, 113, 194]);
    assert.deepEqual(parse('rgb(25 113 194 / 50%)'), [25, 113, 194]); assert.deepEqual(parse('hsl(0, 100%, 50%)'), [255, 0, 0]); assert.deepEqual(parse('hsl(120deg 100% 25%)'), [0, 128, 0]);
    assert.deepEqual(parse('Vit'), [255, 255, 255]); assert.deepEqual(parse('grå'), [128, 128, 128]);
    for (const s of ['', '#12', 'rgb(300, 0, 0)', 'hsl(0, 200%, 50%)', 'blurple', null]) assert.equal(parse(s), null, String(s));
    assert.equal(hex([25, 113, 194]), '#1971c2'); assert.equal(hex([300, -5, 12.4]), '#ff000c');
  });
  test('WCAG contrast: the known pairs', () => {
    near(contrast([0, 0, 0], [255, 255, 255]), 21); near(contrast([255, 255, 255], [255, 255, 255]), 1);
    near(contrast(parse('#767676'), parse('#ffffff')), 4.54); near(contrast(parse('#777777'), parse('#ffffff')), 4.48);
    near(luminance([255, 255, 255]), 1, 1e-12); near(luminance([0, 0, 0]), 0, 1e-12);
  });
  test('levels at the edges', () => {
    assert.deepEqual(levels(4.5), { aa: true, aaLarge: true, aaa: false, aaaLarge: true, ui: true }); assert.deepEqual(levels(3), { aa: false, aaLarge: true, aaa: false, aaaLarge: false, ui: true });
    assert.equal(levels(7).aaa, true); assert.equal(levels(2.99).ui, false);
  });
  test('text colour: black on light, white on dark', () => { assert.deepEqual(textOn([255, 235, 59]), [0, 0, 0]); assert.deepEqual(textOn([25, 50, 120]), [255, 255, 255]); });
  test('scales go from light to dark with the colour in the middle', () => {
    const s = scale([25, 113, 194]); assert.equal(s.length, 9); assert.deepEqual(s[4], [25, 113, 194]);
    for (let i = 1; i < 9; i++) assert.ok(luminance(s[i]) < luminance(s[i - 1]), 'darker at ' + i);
  });
});
describe('agenda', () => {
  test('clock times', () => {
    assert.equal(parseClock('09:00'), 540); assert.equal(parseClock('9.30'), 570); assert.equal(parseClock('13'), 780);
    for (const s of ['24:00', '9:60', 'nine', '', null]) assert.equal(parseClock(s), null, String(s));
    assert.equal(clock(570), '09:30'); assert.equal(clock(1440 + 5), '00:05'); assert.equal(clock(-10), '23:50');
  });
  test('timeboxes in several notations, owners, breaks, running clock', () => {
    const a = parseAgenda('10 Welcome\n20 min Status round (Anna)\nDecisions: 15\n0:30 Workshop — Bo\nPaus 10\n1,5 h Deep dive\nsomething without time', 9 * 60);
    assert.deepEqual(a.rows.map(r => [r.title, r.owner, r.mins, clock(r.start), clock(r.end), r.pause]), [
      ['Welcome', '', 10, '09:00', '09:10', false], ['Status round', 'Anna', 20, '09:10', '09:30', false], ['Decisions', '', 15, '09:30', '09:45', false],
      ['Workshop', 'Bo', 30, '09:45', '10:15', false], ['Paus', '', 10, '10:15', '10:25', true], ['Deep dive', '', 90, '10:25', '11:55', false]]);
    assert.equal(a.total, 175); assert.equal(clock(a.end), '11:55'); assert.deepEqual(a.errors.map(e => e.line), [7]);
  });
  test('what is going on now', () => { const a = parseAgenda('10 A\n20 B', 540); assert.equal(current(a, 545), 0); assert.equal(current(a, 550), 1); assert.equal(current(a, 570), -1); assert.equal(current(a, 500), -1); });
  test('limits and junk', () => { assert.equal(parseAgenda(Array(150).fill('5 x').join('\n')).rows.length, 100); assert.equal(parseAgenda('0 nothing').errors.length, 1); assert.doesNotThrow(() => parseAgenda(null)); });
});
describe('actions and decisions', () => {
  test('owners, due dates, done, decisions in both languages', () => {
    const r = parseActions('Decision: We go with plan B\nAnna: Send the minutes, 2027-01-20\n[x] Bo: Book the room, 18 jan\nPrepare the demo\nBeslut: Nästa möte 3 feb\n- [ ] Cia: Write report, sometime', 2027);
    assert.deepEqual(r.map(x => [x.type, x.text, x.owner || '', x.due, !!x.done]), [
      ['decision', 'We go with plan B', '', undefined, false], ['action', 'Send the minutes', 'Anna', dayOf(2027, 1, 20), false], ['action', 'Book the room', 'Bo', dayOf(2027, 1, 18), true],
      ['action', 'Prepare the demo', '', null, false], ['decision', 'Nästa möte 3 feb', '', undefined, false], ['action', 'Write report, sometime', 'Cia', null, false]]);
  });
  test('limits', () => { assert.equal(parseActions(Array(150).fill('x').join('\n')).length, 100); assert.deepEqual(parseActions(null), []); });
});
