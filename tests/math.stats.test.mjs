// Descriptive statistics (src/math/stats.mjs and the math.stats kind): measures and charts from numbers written as text.
import { test, describe as group } from 'node:test';
import assert from 'node:assert/strict';
import { parseData, describe, histogram, num, StatsError } from '../src/math/stats.mjs';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);
const of = (src, opts) => describe(parseData(src), opts);
const why = src => { try { parseData(src); return 'no error'; } catch (e) { assert.ok(e instanceof StatsError, String(e)); return e.code + (e.arg != null ? ' ' + e.arg : ''); } };

group('reading data', () => {
  test('numbers separated in every usual way, with a decimal comma', () => {
    assert.deepEqual(parseData('3 5 5 7 9').values, [3, 5, 5, 7, 9]);
    assert.deepEqual(parseData('9\n3; 5, 5\t7').values, [3, 5, 5, 7, 9]);
    assert.deepEqual(parseData('1,5 2,5 −1').values, [-1, 1.5, 2.5]);            // one comma between digits: a decimal comma
    assert.deepEqual(parseData('1,2,3').values, [1, 2, 3]); assert.deepEqual(parseData('1.5,2.5').values, [1.5, 2.5]);
    assert.deepEqual(parseData('# my class\n4 4 # first row\n6').values, [4, 4, 6]);
    assert.ok(Number.isNaN(num('1e3'))); assert.equal(num('+2'), 2); assert.equal(num('-0,25'), -0.25);
  });
  test('a frequency table and grouped classes', () => {
    const t = parseData('1: 4\n2 | 7\n3\t2\n1: 1'); assert.deepEqual(parseData('1,5\t3').table, [{ v: 1.5, n: 3 }]);
    assert.equal(t.kind, 'table'); assert.deepEqual(t.table, [{ v: 1, n: 5 }, { v: 2, n: 7 }, { v: 3, n: 2 }]); assert.equal(t.values.length, 14);
    const g = parseData('10–20: 6\n0-10: 4\n20..30: 2');
    assert.equal(g.kind, 'grouped'); assert.deepEqual(g.classes.map(k => [k.lo, k.hi, k.n]), [[0, 10, 4], [10, 20, 6], [20, 30, 2]]);
  });
  test('mistakes are named', () => {
    assert.equal(why(''), 'empty'); assert.equal(why('# only a comment'), 'empty');
    assert.equal(why('3 x 5'), 'value x'); assert.equal(why('1: 2,5'), 'count 1: 2,5'); assert.equal(why('1: -1'), 'count 1: -1');
    assert.equal(why('1: 2\n3 4'), 'mixed'); assert.equal(why('5-2: 1'), 'class 5-2: 1'); assert.equal(why('0-10: 1\n5-15: 2'), 'overlap 0–10');
    assert.equal(why('1: 0\n2: 0'), 'empty'); assert.equal(why('1: 200000'), 'many 100000');
  });
});

group('the measures', () => {
  test('a list: mean, median, mode, range, quartiles, standard deviations', () => {
    const m = of('4 7 7 8 9 10 12 12 12 15');
    assert.equal(m.n, 10); assert.equal(m.sum, 96); assert.equal(m.mean, 9.6); assert.equal(m.median, 9.5); assert.deepEqual(m.modes, [12]);
    assert.equal(m.min, 4); assert.equal(m.max, 15); assert.equal(m.range, 11); assert.equal(m.q1, 7); assert.equal(m.q3, 12); assert.equal(m.iqr, 5);
    const ss = [4, 7, 7, 8, 9, 10, 12, 12, 12, 15].reduce((s, x) => s + (x - 9.6) ** 2, 0);
    near(ss, 94.4, 1e-9); near(m.sdPop, Math.sqrt(9.44)); near(m.sdSample, Math.sqrt(94.4 / 9));
  });
  test('quartiles the Swedish school way, or with the median in both halves', () => {
    const odd = '1 2 3 4 5 6 7 8 9';
    assert.deepEqual([of(odd).q1, of(odd).q3], [2.5, 7.5]);
    assert.deepEqual([of(odd, { method: 'inclusive' }).q1, of(odd, { method: 'inclusive' }).q3], [3, 7]);
    assert.deepEqual([of('1 2 3 4').q1, of('1 2 3 4').q3], [1.5, 3.5]);
  });
  test('several modes, or none; a single value', () => {
    assert.deepEqual(of('1 1 2 2 3').modes, [1, 2]); assert.deepEqual(of('1 2 3').modes, []);
    const one = of('7'); assert.equal(one.median, 7); assert.equal(one.q1, 7); assert.equal(one.sdPop, 0); assert.ok(Number.isNaN(one.sdSample));
  });
  test('no float noise in sums and means of decimals', () => {
    assert.equal(of('0,1 0,2').mean, 0.15); assert.equal(of('0.1 0.2 0.3').sum, 0.6); assert.equal(of('1,15 2,25 3,35').mean, 2.25);
  });
  test('a frequency table gives the same as the values written out', () => {
    const a = of('1: 3\n2: 1\n5: 2'), b = of('1 1 1 2 5 5');
    for (const k of ['n', 'mean', 'median', 'q1', 'q3', 'sdPop', 'sdSample']) assert.equal(a[k], b[k], k);
    assert.deepEqual(a.modes, [1]);
  });
  test('grouped data: mean from midpoints, interpolated median, modal class', () => {
    const m = of('0-10: 4\n10-20: 6\n20-30: 2');
    assert.equal(m.grouped, true); assert.equal(m.n, 12); near(m.mean, 160 / 12); near(m.median, 10 + 2 / 6 * 10);
    assert.deepEqual(m.modalClasses.map(k => k.lo), [10]); assert.equal(m.range, 30);
    assert.deepEqual(of('0-10: 3\n10-20: 3').modalClasses, []);
  });
  test('histogram classes: nice widths, every value counted once', () => {
    const v = parseData('3 5 5 7 9').values, h = histogram(v);
    assert.deepEqual(h.map(k => [k.lo, k.hi]), [[2, 4], [4, 6], [6, 8], [8, 10]]); assert.equal(h.reduce((s, k) => s + k.n, 0), 5);
    const many = Array.from({ length: 200 }, (_, i) => (i * 37) % 101); assert.equal(histogram(many).reduce((s, k) => s + k.n, 0), 200);
    const five = histogram(parseData('1 2 3 4 10').values, 3); assert.equal(five.length, 3); assert.equal(five.reduce((s, k) => s + k.n, 0), 5);
    assert.deepEqual(histogram([4, 4]), [{ lo: 3.5, hi: 4.5, n: 2 }]);
  });
});

// ---------------------------------------------------------------- the board object
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS } from '../src/packs/math/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';
function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const reg = register(registerManifests(createRegistry())), SK = KINDS.find(k => k.id === 'math.stats');
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const make = d => { const it = reg.create('math.stats', 300, 180, 's1'); Object.assign(it.data, d); return it; };
const draw = (d, locale = 'en') => { const c = rec(); SK.draw(c, make(d), Object.assign({}, ctx, { locale })); return c.calls; };
const words = (d, locale) => draw(d, locale).filter(x => x[0] === 'fillText').map(x => x[1]);

group('statistics on the board', () => {
  test('the measures in the user\'s language, rounded with "≈" when rounding changed them', () => {
    const en = words({}), sv = words({}, 'sv');
    for (const s of ['Statistics', 'Number of values', '10', 'Mean', '9.6', 'Median', '9.5', 'Mode', '12', 'Range', '11', 'Lower quartile', '7', 'Upper quartile', 'Interquartile range', 'Standard deviation (sample)', '≈ 3.24']) assert.ok(en.includes(s), s + ' in ' + en.join('|'));
    for (const s of ['Statistik', 'Medelvärde', '9,6', 'Typvärde', 'Variationsbredd', 'Nedre kvartil', 'Kvartilavstånd', 'Standardavvikelse (stickprov)', '≈ 3,24']) assert.ok(sv.includes(s), s + ' in ' + sv.join('|'));
    assert.ok(words({ sd: 'population', decimals: 1 }).includes('≈ 3.1'));
    assert.ok(words({ src: '1 2 3' }, 'sv').includes('inget'));
    assert.ok(words({ title: 'Prov 3' }).includes('Prov 3'));
  });
  test('grouped data says how its mean and median were found', () => {
    const sv = words({ src: '0-10: 4\n10-20: 6\n20-30: 2' }, 'sv');
    for (const s of ['Medelvärde (klassmitt)', 'Median (interpolerad)', 'Typintervall', '10–20']) assert.ok(sv.includes(s), s + ' in ' + sv.join('|'));
    assert.ok(!sv.includes('Nedre kvartil'));
  });
  test('mistakes are said in Swedish too', () => {
    assert.ok(words({ src: '3 x 5' }, 'sv').includes('”x” är inte ett tal'));
    assert.ok(words({ src: '' }).includes('Write some numbers, e.g. 3 5 5 7'));
  });
  test('each chart draws; automatic picks bars for a few values and a histogram for classes', () => {
    const rects = d => draw(d).filter(x => x[0] === 'fillRect').length, arcs = d => draw(d).filter(x => x[0] === 'arc').length;
    assert.ok(rects({ chart: 'auto' }) >= 7);                         // 7 different values: 7 bars (+ none else filled)
    assert.ok(words({ chart: 'hist', src: '0-10: 4\n10-20: 6\n20-30: 2' }).includes('30'));
    assert.equal(arcs({ chart: 'dot', src: '1 1 2 3 3 3' }), 6);
    assert.ok(draw({ chart: 'box' }).some(x => x[0] === 'strokeRect'));
    assert.equal(draw({ chart: 'none' }).filter(x => x[0] === 'fillRect').length, 0);
    assert.ok(words({ chart: 'box', src: '0-10: 4\n10-20: 6' }).includes('20'));        // grouped data can't make a box plot: histogram
  });
  test('never throws', () => {
    for (const src of ['', '1', '1 1 1 1', '-5 5', '1e3', '0-1: 0\n1-2: 1', Array.from({ length: 3000 }, (_, i) => i % 97).join(' '), '1: 3\n1: 4', '0,001 0,002'])
      for (const chart of ['auto', 'box', 'hist', 'bar', 'dot', 'none']) for (const locale of ['en', 'sv'])
        assert.doesNotThrow(() => SK.draw(rec(), make({ src, chart, bins: 7 }), Object.assign({}, ctx, { locale })), src + ' ' + chart);
    const narrow = make({}); narrow.w = 300; narrow.h = 500; assert.doesNotThrow(() => SK.draw(rec(), narrow, ctx));
  });
  test('validity; the class count shows only for a histogram', () => {
    for (const d of [{ src: 5 }, { chart: 'pie' }, { decimals: 7 }, { decimals: 1.5 }, { bins: 51 }, { sd: 'x' }, { quart: 'y' }, { title: 'x'.repeat(81) }]) assert.ok(!reg.validObj(make(d)), JSON.stringify(d));
    assert.ok(!reg.visibleFields(make({})).some(f => f.key === 'bins'));
    assert.ok(reg.visibleFields(make({ chart: 'hist' })).some(f => f.key === 'bins'));
  });
});
