// Business numbers and strategy canvases (src/biz).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseNumber, parseSeries, ticks, kpi, parseList, MAX_ROWS } from '../src/biz/data.mjs';
import { parseSections, blank, isBlank, TEMPLATES } from '../src/biz/canvas.mjs';

const plain = v => JSON.parse(JSON.stringify(v));

describe('numbers as people write them', () => {
  test('Swedish and English forms', () => {
    const cases = { '1 234,5': 1234.5, '1234.5': 1234.5, '1,234.5': 1234.5, '1.234,5': 1234.5, '1,5': 1.5, '0,25': 0.25, '-5': -5, '−5': -5, '1 000 000': 1e6,
      '1.234.567': 1234567, '1,234,567': 1234567, '12 %': 12, '300 kr': 300, '$40': 40, '€ 12,50': 12.5, '1 234 567,89 SEK': 1234567.89, ',5': 0.5, '+3': 3, '7 st': 7 };
    for (const [s, v] of Object.entries(cases)) assert.equal(parseNumber(s), v, s);
  });
  test('what is not a number', () => {
    for (const s of ['', 'abc', '1,2,3', '1.2.3', '12a', '1 2', '--5', '1e5e5', null, undefined, '1,23,4']) assert.equal(parseNumber(s), null, String(s));
  });
});
describe('chart text', () => {
  test('title, series and rows; labels may contain colons', () => {
    const p = parseSeries('title: Sales\nseries: SE; NO\nQ1: 120; 80\nKl 10:00: 5; 6\n\n# comment\n1 250,5');
    assert.equal(p.title, 'Sales'); assert.deepEqual(p.series, ['SE', 'NO']);
    assert.deepEqual(plain(p.rows), [{ label: 'Q1', values: [120, 80] }, { label: 'Kl 10:00', values: [5, 6] }, { label: '', values: [1250.5] }]);
    assert.deepEqual(p.errors, []);
  });
  test('Swedish keywords, tabs and bars as separators, unnamed series get empty names', () => {
    const p = parseSeries('rubrik: Försäljning\nJan\t1,5\t2\nFeb: 3 | 4 | 5');
    assert.equal(p.title, 'Försäljning'); assert.deepEqual(p.series, ['', '', '']);
    assert.deepEqual(plain(p.rows.map(r => r.values)), [[1.5, 2], [3, 4, 5]]);
  });
  test('bad lines are numbered; rows are capped', () => {
    assert.deepEqual(plain(parseSeries('A: 1\nB: x\nC 4').errors), [{ line: 2 }, { line: 3 }]);
    assert.equal(parseSeries(Array(100).fill('A: 1').join('\n')).rows.length, MAX_ROWS);
  });
});
describe('axis steps', () => {
  test('round steps that cover the range', () => {
    assert.deepEqual(plain(ticks(0, 205)), { lo: 0, hi: 250, step: 50, values: [0, 50, 100, 150, 200, 250] });
    assert.deepEqual(ticks(-12, 30).values, [-20, -10, 0, 10, 20, 30]);
    assert.equal(ticks(0, 1.7).step, 0.5);
    const t = ticks(0, 0.3); assert.deepEqual(t.values, [0, 0.1, 0.2, 0.3].map(v => Math.round(v / t.step) * t.step));
  });
  test('flat and broken ranges still give an axis', () => {
    assert.deepEqual(ticks(0, 0).values.slice(0, 2), [0, 0.2]);
    assert.ok(ticks(5, 5).values.includes(0) && ticks(5, 5).values.includes(5));
    assert.ok(ticks(-5, -5).values.includes(0));
    assert.equal(ticks(NaN, 3).lo, 0);
  });
});
describe('KPI', () => {
  test('change, direction and target', () => {
    const k = kpi({ value: 412, previous: 380, target: 450 });
    assert.equal(k.delta, 32); assert.ok(Math.abs(k.pct - 8.421) < 0.001); assert.equal(k.good, true); assert.equal(k.met, false); assert.ok(Math.abs(k.progress - 0.9156) < 0.001);
  });
  test('lower is better (costs, waiting times); from zero there is no percentage', () => {
    const k = kpi({ value: 8, previous: 10, target: 9, higherBetter: false });
    assert.equal(k.good, true); assert.equal(k.met, true);
    assert.equal(kpi({ value: 5, previous: 0 }).pct, null);
    assert.equal(kpi({ value: 5, previous: 5 }).good, null);
    assert.deepEqual(kpi({ value: null, previous: 3 }), { value: null });
  });
  test('history lists', () => { assert.deepEqual(parseList('310; 330; 1 365,5'), [310, 330, 1365.5]); assert.deepEqual(parseList('1, 2, 3'), [1, 2, 3]); assert.deepEqual(parseList('a; ; 4'), [4]); });
});
describe('strategy canvases', () => {
  test('headings in English, Swedish or as keys; bullets are taken away', () => {
    const p = parseSections('## Strengths\n- Brand\n* Team\n## svagheter\n• Budget\n### O\nNorway\n## Hot\nCompetitor', 'swot');
    assert.deepEqual(plain(p.notes), { s: ['Brand', 'Team'], w: ['Budget'], o: ['Norway'], t: ['Competitor'] });
    assert.deepEqual(p.errors, []);
  });
  test('a heading can be shortened, an unknown one and notes before any heading are named', () => {
    const p = parseSections('Loose note\n## Value prop\nFast\n## Kundsegm\nSMB\n## Marketing\nAds', 'bmc');
    assert.deepEqual(p.notes.vp, ['Fast']); assert.deepEqual(p.notes.cs, ['SMB']);
    assert.deepEqual(plain(p.errors), [{ line: 1 }, { line: 6, heading: 'Marketing' }]);
  });
  test('blank templates in both languages; every template fills its grid without overlaps', () => {
    assert.equal(blank('swot', 'sv'), '## Styrkor\n\n## Svagheter\n\n## Möjligheter\n\n## Hot\n');
    assert.ok(isBlank(blank('bmc')) && !isBlank('## S\nx'));
    for (const [id, t] of Object.entries(TEMPLATES)) {
      const cells = new Set(); let area = 0;
      for (const b of t.boxes) for (let c = b.col; c < b.col + b.w; c++) for (let r = b.row; r < b.row + b.h; r++) { const k = c + ',' + r; assert.ok(!cells.has(k), id + ' overlaps at ' + k); cells.add(k); area++; }
      assert.equal(area, t.cols * t.rows, id + ' leaves holes');
      assert.deepEqual(plain(parseSections(blank(id, 'sv'), id).errors), [], id + ' sv headings'); assert.deepEqual(plain(parseSections(blank(id, 'en'), id).errors), [], id + ' en headings');
    }
  });
});
