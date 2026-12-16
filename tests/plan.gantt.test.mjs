// Gantt charts from text: starts, lengths, dependencies, milestones, progress, sections, and the errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, scale, LIMITS } from '../src/plan/gantt.mjs';
import { dayOf } from '../src/plan/dates.mjs';

const D = (m, d) => dayOf(2027, m, d);
const rows = src => parse(src, 2027).rows.map(r => [r.type, r.name, r.start, r.end, r.progress]);

test('start + length, after another task, end dates (included), done, percent', () => {
  assert.deepEqual(rows('A: 2027-01-05, 10d\nB: after A, 2w, 40%\nC: 2027-02-01 - 2027-02-12, done\nD: 3d'), [
    ['task', 'A', D(1, 5), D(1, 15), 0], ['task', 'B', D(1, 15), D(1, 29), 40], ['task', 'C', D(2, 1), D(2, 13), 100], ['task', 'D', D(2, 13), D(2, 16), 0]]);
});
test('Swedish words and dates', () => { assert.deepEqual(rows('Planering: 19 jan, 2 veckor\nBygge: efter planering, 5 dagar, klar'), [['task', 'Planering', D(1, 19), D(2, 2), 0], ['task', 'Bygge', D(2, 2), D(2, 7), 100]]); });
test('two dates without a dash: start and end', () => { assert.deepEqual(rows('A: 2027-03-01, 2027-03-03'), [['task', 'A', D(3, 1), D(3, 4), 0]]); });
test('milestones, sections, title, comments; a colon in the name', () => {
  const p = parse('title: Launch plan\n// note\n## Build\nPhase 1: Design: 2027-01-04, 1w\nmilestone Ready: after Phase 1: Design\n◆ Go live: 2027-02-01', 2027);
  assert.equal(p.title, 'Launch plan');
  assert.deepEqual(p.rows.map(r => [r.type, r.name]), [['section', 'Build'], ['task', 'Phase 1: Design'], ['milestone', 'Ready'], ['milestone', 'Go live']]);
  assert.equal(p.rows[2].start, D(1, 11)); assert.equal(p.rows[2].end, D(1, 11));
  assert.equal(p.min, D(1, 4)); assert.equal(p.max, D(2, 2));
});
test('a dependency on several tasks starts after the last of them', () => { assert.equal(parse('A: 2027-01-01, 5d\nB: 2027-01-01, 10d\nC: after A, after B, 1d', 2027).rows[2].start, D(1, 11)); });
test('errors name the line, other lines still count', () => {
  const p = parse('A: 2027-01-01, 5d\nNo dates here\nB: after Nobody\nC: someday\nD: 2027-01-10 - 2027-01-05\nE: 1d', 2027);
  assert.deepEqual(p.errors.map(e => [e.line, e.msg.split(':')[0]]), [[2, 'no dates'], [3, 'unknown task'], [4, 'not understood'], [5, 'ends before it starts']]);
  assert.deepEqual(p.rows.map(r => r.name), ['A', 'E']); assert.equal(p.rows[1].start, D(1, 6));
  assert.equal(parse('A: 1d').errors[0].msg, 'no start date');
});
test('limits and junk never throw', () => {
  const p = parse(Array(200).fill('A: 2027-01-01, 1d').join('\n'), 2027); assert.equal(p.rows.length, LIMITS.rows); assert.equal(p.errors.length, 1);
  assert.equal(parse('A: 2027-01-01, 9999d', 2027).errors[0].msg, 'too long');
  for (const s of [null, '', ':', '::', 'milestone', '◆', '## ', 'title:', ': 1d', 'A:, , ,', 'A: after']) assert.doesNotThrow(() => parse(s, 2027), String(s));
  const e = parse('', 2027); assert.equal(e.min, null); assert.deepEqual(e.rows, []);
});
test('scale picks days, weeks or months by room', () => { assert.equal(scale(30), 'day'); assert.equal(scale(6), 'week'); assert.equal(scale(2), 'month'); });
