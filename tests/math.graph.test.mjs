import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { niceStep, ticks, tickLabel, sample, roots, viewport, cleanWindow } from '../src/packs/math/graph.mjs';
import { compile } from '../src/math/eval.mjs';

describe('ticks', () => {
  test('nice steps', () => { assert.equal(niceStep(20, 8), 2); assert.equal(niceStep(10, 10), 1); assert.equal(niceStep(1, 5), 0.2); assert.equal(niceStep(1000, 5), 200); assert.equal(niceStep(0), 1); assert.equal(niceStep(NaN), 1); assert.equal(niceStep(-5), 1); });
  test('no float drift', () => { assert.deepEqual(ticks(0, 0.5, 0.1), [0, 0.1, 0.2, 0.3, 0.4, 0.5]); assert.deepEqual(ticks(-1, 1, 0.5), [-1, -0.5, 0, 0.5, 1]); });
  test('negative zero is plain zero', () => assert.ok(Object.is(ticks(-1, 1, 1)[1], 0)));
  test('bad input gives no ticks', () => { assert.deepEqual(ticks(0, 10, 0), []); assert.deepEqual(ticks(5, 1, 1), []); assert.deepEqual(ticks(NaN, 1, 1), []); assert.deepEqual(ticks(0, 1e9, 1), []); });
  test('labels', () => { assert.equal(tickLabel(2.5), '2.5'); assert.equal(tickLabel(2.5, 'sv'), '2,5'); assert.equal(tickLabel(-3), '−3'); assert.equal(tickLabel(0.1 + 0.2), '0.3'); assert.equal(tickLabel(2e6), '2e6'); });
});
describe('sampling', () => {
  const f = s => compile(s);
  test('a smooth curve is one piece', () => { const p = sample(x => f('x^2')({ x }), -3, 3, 100, -1, 10); assert.equal(p.length, 1); assert.equal(p[0].length, 101); });
  test('1/x splits at the asymptote', () => { const g = f('1/x'); const p = sample(x => g({ x }), -2, 2, 400, -5, 5); assert.equal(p.length, 2); assert.ok(p[0].every(([x]) => x < 0) && p[1].every(([x]) => x > 0)); });
  test('tan splits at each pole', () => { const g = f('tan(x)'); const p = sample(x => g({ x }), -2 * Math.PI, 2 * Math.PI, 1000, -5, 5); assert.equal(p.length, 5); });   // four poles: ±π/2, ±3π/2
  test('sqrt of negatives leaves a gap', () => { const g = f('sqrt(x)'); const p = sample(x => g({ x }), -4, 4, 80, -3, 3); assert.equal(p.length, 1); assert.ok(p[0][0][0] >= 0); });
  test('a steep but continuous curve is not split', () => { const p = sample(x => 1000 * x, -1, 1, 200, -5, 5); assert.equal(p.length, 1); });
  test('throwing or constant-NaN functions give nothing, not a crash', () => { assert.deepEqual(sample(() => { throw new Error('x'); }, 0, 1, 10, 0, 1), []); assert.deepEqual(sample(() => NaN, 0, 1, 10, 0, 1), []); });
  test('bad windows and huge n are handled', () => { assert.deepEqual(sample(x => x, 1, 1, 10, 0, 1), []); assert.deepEqual(sample(x => x, NaN, 1, 10, 0, 1), []); assert.ok(sample(x => x, 0, 1, 1e9, 0, 1)[0].length <= 4001); });
});
describe('roots', () => {
  const r = (s, a, b) => { const g = compile(s); return roots(x => g({ x }), a, b); };
  test('quadratic', () => { const p = r('x^2-4', -5, 5); assert.equal(p.length, 2); assert.ok(Math.abs(p[0] + 2) < 1e-9 && Math.abs(p[1] - 2) < 1e-9); });
  test('sin', () => assert.equal(r('sin(x)', 0.1, 10).length, 3));
  test('a root exactly on a sample', () => assert.deepEqual(r('x', -1, 1).map(v => Math.round(v * 1e9) / 1e9), [0]));
  test('poles are not roots', () => assert.deepEqual(r('1/x', -1, 1), []));
  test('no roots', () => assert.deepEqual(r('x^2+1', -5, 5), []));
  test('at most 12', () => assert.ok(r('sin(50x)', 0, 100).length <= 12));
  test('bad window', () => assert.deepEqual(roots(x => x, 1, 0), []));
});
describe('viewport and window', () => {
  test('mapping both ways', () => { const v = viewport({ x: 10, y: 20, w: 200, h: 100 }, -10, 10, -5, 5); assert.equal(v.X(0), 110); assert.equal(v.Y(0), 70); assert.equal(v.Y(5), 20); assert.equal(v.x(110), 0); assert.equal(v.y(70), 0); });
  test('cleanWindow repairs', () => {
    const w = cleanWindow({ xmin: 5, xmax: 5, ymin: NaN, ymax: Infinity }); assert.ok(w.xmax > w.xmin); assert.equal(w.ymin, -6); assert.equal(w.ymax, 6);
    assert.deepEqual(cleanWindow({ xmin: -1, xmax: 1, ymin: -1, ymax: 1 }), { xmin: -1, xmax: 1, ymin: -1, ymax: 1 });
    assert.equal(cleanWindow({ xmin: -1e20, xmax: 1e20, ymin: 0, ymax: 1 }).xmax, 1e9);
  });
});
