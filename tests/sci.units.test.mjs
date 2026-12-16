// Unit conversion and the plot's data: parsing, statistics, the least-squares line.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { convert, parse, answer, unit, UNITS, COMMON, UnitError } from '../src/sci/units.mjs';
import { parse as parseData, describe as stats, regression, MAX_POINTS } from '../src/sci/stats.mjs';

const near = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

describe('units', () => {
  test('exact definitions', () => {
    near(convert(1, 'mi', 'km'), 1.609344); near(convert(1, 'in', 'cm'), 2.54); near(convert(1, 'lb', 'kg'), 0.45359237);
    near(convert(1, 'mil', 'km'), 10, 0); near(convert(36, 'km/h', 'm/s'), 10); near(convert(1, 'kWh', 'MJ'), 3.6); near(convert(1, 'GiB', 'MB'), 1073.741824);
    near(convert(1, 'atm', 'kPa'), 101.325); near(convert(1, 'kcal', 'kJ'), 4.184); near(convert(180, '°', 'rad'), Math.PI); near(convert(1, 'ha', 'm2'), 10000);
  });
  test('temperature with offsets, both ways', () => {
    near(convert(100, '°C', '°F'), 212); near(convert(32, 'F', 'C'), 0, 1e-12); near(convert(0, 'K', '°C'), -273.15); near(convert(-40, '°F', '°C'), -40);
    near(convert(convert(37, 'C', 'F'), 'F', 'C'), 37);
  });
  test('Swedish units and words', () => {
    near(convert(1, 'dl', 'ml'), 100); near(convert(3, 'msk', 'tsk'), 9); near(convert(1, 'sjömil', 'm'), 1852); near(convert(2, 'timmar', 'minuter'), 120); near(convert(1, 'hk', 'W'), 735.49875);
  });
  test('case: unambiguous units forgive it, ambiguous ones are refused', () => { assert.equal(unit('KM'), UNITS.km); assert.equal(unit('mb'), null); assert.equal(unit('MB').f, 1e6); assert.equal(unit('Mb').f, 125000); });
  test('converting across kinds is refused', () => { assert.throws(() => convert(1, 'kg', 'm'), /can't convert kg to m/); assert.throws(() => convert(1, 'kg', 'zz'), UnitError); });
  test('questions as people write them', () => {
    assert.deepEqual(parse('5 km in mi'), { value: 5, from: 'km', to: 'mi' }); assert.deepEqual(parse('5,5 km/h till m/s'), { value: 5.5, from: 'km/h', to: 'm/s' });
    assert.deepEqual(parse('1 000,5 m i ft'), { value: 1000.5, from: 'm', to: 'ft' }); assert.deepEqual(parse('5in in cm'), { value: 5, from: 'in', to: 'cm' });
    assert.deepEqual(parse('-40 °F → °C'), { value: -40, from: '°F', to: '°C' }); assert.deepEqual(parse('3 h'), { value: 3, from: 'h', to: null });
    for (const q of ['', 'km', '5 zz', '5 km in zz', null]) assert.throws(() => parse(q), UnitError, String(q));
  });
  test('without a target: the common units of that kind', () => {
    const a = answer('1 km'); assert.equal(a.cat, 'length'); assert.deepEqual(a.rows.map(r => r.unit), ['m', 'cm', 'mi', 'ft', 'in']); near(a.rows[0].value, 1000);
    assert.equal(answer('2 kg in lb').rows.length, 1);
  });
  test('every unit belongs to a kind with common units, and every common unit exists', () => {
    for (const u of Object.values(UNITS)) assert.ok(COMMON[u.cat], u.name);
    for (const list of Object.values(COMMON)) for (const n of list) assert.ok(unit(n), n);
  });
});
describe('plot data', () => {
  test('header, decimal comma with ";", tabs, spaces, comma pairs', () => {
    const p = parseData('Tid (s); Sträcka (m)\n0; 0\n1,5; 2,9\n3\t6.1\n4 8\n5, 10\n6,12\nnot a pair');
    assert.equal(p.xName, 'Tid (s)'); assert.equal(p.yName, 'Sträcka (m)');
    assert.deepEqual(p.points, [[0, 0], [1.5, 2.9], [3, 6.1], [4, 8], [5, 10], [6, 12]]); assert.deepEqual(p.errors.map(e => e.line), [8]);
  });
  test('a header only counts as the first line', () => { const p = parseData('1; 2\na; b'); assert.equal(p.xName, ''); assert.equal(p.errors.length, 1); });
  test('statistics', () => {
    const s = stats([2, 4, 4, 4, 5, 5, 7, 9]); assert.equal(s.mean, 5); assert.equal(s.median, 4.5); near(s.sd, 2.138089935); assert.equal(s.min, 2); assert.equal(s.max, 9);
    assert.deepEqual(stats([]), { n: 0 }); assert.equal(stats([3]).sd, 0);
  });
  test('least squares: an exact line, a noisy one, and the cases without a line', () => {
    const r = regression([[0, 1], [1, 3], [2, 5]]); near(r.k, 2); near(r.m, 1); near(r.r2, 1);
    const n = regression([[1, 2], [2, 4.1], [3, 5.9], [4, 8.2]]); assert.ok(n.r2 > 0.99 && n.r2 < 1);
    assert.equal(regression([[1, 1]]), null); assert.equal(regression([[2, 1], [2, 5]]), null); near(regression([[0, 3], [1, 3]]).r2, 1);
  });
  test('limits', () => { assert.equal(parseData(Array(600).fill('1; 1').join('\n')).points.length, MAX_POINTS); assert.doesNotThrow(() => parseData(null)); });
});
