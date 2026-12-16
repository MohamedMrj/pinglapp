// Day numbers, ISO weeks, and dates and lengths written by people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, ymd, iso, weekday, isoWeek, today, daysInMonth, parseDate, parseDuration } from '../src/plan/dates.mjs';

test('day numbers round-trip and know the weekday', () => {
  for (const [y, m, d] of [[1970, 1, 1], [2000, 2, 29], [2027, 1, 19], [2099, 12, 31]]) assert.deepEqual(ymd(dayOf(y, m, d)), [y, m, d]);
  assert.equal(iso(dayOf(2027, 1, 9)), '2027-01-09'); assert.equal(weekday(dayOf(2027, 1, 18)), 0, 'a Monday'); assert.equal(weekday(dayOf(2027, 1, 24)), 6);
});
test('ISO week numbers, including the edges of the year', () => {
  assert.equal(isoWeek(dayOf(2027, 1, 19)), 3); assert.equal(isoWeek(dayOf(2026, 12, 31)), 53); assert.equal(isoWeek(dayOf(2027, 1, 1)), 53);
  assert.equal(isoWeek(dayOf(2027, 1, 4)), 1); assert.equal(isoWeek(dayOf(2024, 12, 30)), 1); assert.equal(isoWeek(dayOf(2021, 1, 3)), 53);
});
test('today uses the local date, months have the right length', () => {
  const n = today(new Date(2027, 0, 19, 23, 59).getTime()); assert.equal(iso(n), '2027-01-19');
  assert.equal(daysInMonth(2028, 2), 29); assert.equal(daysInMonth(2027, 2), 28); assert.equal(daysInMonth(2027, 12), 31);
});
test('dates people write', () => {
  const d = dayOf(2027, 1, 19);
  for (const s of ['2027-01-19', '2027/1/19', '19/1/2027', '19.1.2027', '19 jan 2027', '19 januari 2027', 'jan 19 2027', 'January 19, 2027', '19:e jan 2027']) assert.equal(parseDate(s), d, s);
  assert.equal(parseDate('19 jan', 2027), d); assert.equal(parseDate('19/1', 2027), d); assert.equal(parseDate('19 jan'), null, 'no year given');
  assert.equal(parseDate('1 maj 2027'), dayOf(2027, 5, 1)); assert.equal(parseDate('3 okt 2027'), dayOf(2027, 10, 3)); assert.equal(parseDate('may 3 2027'), dayOf(2027, 5, 3));
  for (const s of ['2027-02-30', '2027-13-01', '32/1/2027', 'yesterday', '', null, '1800-01-01', '19 foo 2027']) assert.equal(parseDate(s, 2027), null, String(s));
});
test('lengths', () => {
  assert.equal(parseDuration('10d'), 10); assert.equal(parseDuration('3 days'), 3); assert.equal(parseDuration('2w'), 14); assert.equal(parseDuration('2 veckor'), 14);
  assert.equal(parseDuration('1 v'), 7); assert.equal(parseDuration('5 dagar'), 5); assert.equal(parseDuration('2 months'), 60);
  for (const s of ['', 'd', '10', 'ten days', '-3d', null]) assert.equal(parseDuration(s), null, String(s));
});
