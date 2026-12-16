// The month calendar: months, the six-week grid with ISO weeks, and events written as text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMonth, addMonths, grid, parseEvents, onDay, MAX_EVENTS } from '../src/plan/calendar.mjs';
import { dayOf, iso } from '../src/plan/dates.mjs';

test('months', () => {
  assert.deepEqual(parseMonth('2027-01'), { y: 2027, m: 1 }); assert.deepEqual(parseMonth(' 2027-1 '), { y: 2027, m: 1 });
  for (const s of ['2027-13', '2027', 'jan', '', null, '1800-01']) assert.equal(parseMonth(s), null, String(s));
  assert.equal(addMonths('2027-01', -1), '2026-12'); assert.equal(addMonths('2027-12', 1), '2028-01'); assert.equal(addMonths('2027-05', 14), '2028-07');
  assert.equal(addMonths('2200-12', 1), '2200-12'); assert.equal(addMonths('bad', 1), 'bad');
});
test('grid: Monday first with ISO weeks; Sunday first on request', () => {
  const g = grid(2027, 1);
  assert.equal(g.weeks.length, 6); assert.equal(iso(g.weeks[0].days[0]), '2026-12-28'); assert.equal(g.weeks[0].week, 53); assert.equal(g.weeks[1].week, 1);
  assert.equal(iso(g.first), '2027-01-01'); assert.equal(iso(g.last), '2027-01-31');
  const s = grid(2027, 1, true); assert.equal(iso(s.weeks[0].days[0]), '2026-12-27');
  const feb = grid(2021, 2); assert.equal(iso(feb.weeks[0].days[0]), '2021-02-01', 'a month starting on Monday starts the grid');
});
test('events: day of the month, ranges, full dates, dates written in words, times in the text', () => {
  const { events, errors } = parseEvents('19: Möte angående KMD data 11:00\n19-21: Resa\n2027-02-03: Deadline\n1 feb - 3 feb: Konferens\n25 jan Lunch med Anna\n# a comment\nnonsense line\n40: no such day', 2027, 1);
  assert.deepEqual(events.map(e => [iso(e.first), iso(e.last), e.text]), [
    ['2027-01-19', '2027-01-19', 'Möte angående KMD data 11:00'], ['2027-01-19', '2027-01-21', 'Resa'], ['2027-02-03', '2027-02-03', 'Deadline'],
    ['2027-02-01', '2027-02-03', 'Konferens'], ['2027-01-25', '2027-01-25', 'Lunch med Anna']]);
  assert.deepEqual(errors.map(e => e.line), [7, 8]);
});
test('a day lists longer events first, then in the order written', () => {
  const { events } = parseEvents('20: B\n19-21: Trip\n20: A', 2027, 1);
  assert.deepEqual(onDay(events, dayOf(2027, 1, 20)).map(e => e.text), ['Trip', 'B', 'A']);
  assert.deepEqual(onDay(events, dayOf(2027, 1, 22)), []);
});
test('limits and junk', () => {
  assert.equal(parseEvents(Array(300).fill('1: x').join('\n'), 2027, 1).events.length, MAX_EVENTS);
  for (const s of [null, '', ':', '1-', '-1: x', '31-1: backwards', '1 - 2028-12-31: too long']) assert.doesNotThrow(() => parseEvents(s, 2027, 1), String(s));
  assert.equal(parseEvents('31-1: backwards', 2027, 1).events.length, 0);
  assert.equal(parseEvents('1 - 2028-12-31: too long', 2027, 1).events.length, 0);
});
