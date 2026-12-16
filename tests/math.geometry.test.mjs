// Plane geometry: measurements of triangles, rectangles, circles and regular polygons, and fitting figures into a box.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { triangle, rightTriangle, rectangle, circle, polygon, missingSide, fitPoints, measure, eq } from '../src/math/geometry.mjs';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

describe('triangle from three sides', () => {
  test('3-4-5: right, scalene, area 6, angles sum to 180', () => {
    const t = triangle(3, 4, 5);
    assert.equal(t.kind, 'right'); assert.equal(t.sideKind, 'scalene'); near(t.area, 6); near(t.perimeter, 12);
    near(t.angles[2], 90); near(t.angles.reduce((a, b) => a + b), 180);
  });
  test('equilateral and isosceles; acute and obtuse', () => {
    const e = triangle(2, 2, 2); assert.equal(e.sideKind, 'equilateral'); assert.equal(e.kind, 'acute'); for (const a of e.angles) near(a, 60); near(e.area, Math.sqrt(3));
    assert.equal(triangle(5, 5, 8).sideKind, 'isosceles'); assert.equal(triangle(5, 5, 8).kind, 'obtuse');
  });
  test('the points have the given side lengths (a opposite A)', () => {
    const t = triangle(7, 5, 6), [A, B, C] = t.points, d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    near(d(B, C), 7); near(d(C, A), 5); near(d(A, B), 6);
  });
  test('impossible or degenerate sides give null', () => {
    for (const s of [[1, 2, 3], [1, 1, 5], [0, 1, 1], [-1, 2, 2], [NaN, 1, 1], [Infinity, 1, 1], [2e6, 2e6, 2e6]]) assert.equal(triangle(...s), null, String(s));
  });
  test('very thin but real triangles still work, angles stay finite', () => {
    const t = triangle(1, 1, 1.999999); assert.ok(t); assert.ok(t.angles.every(Number.isFinite)); assert.ok(t.area > 0);
  });
  test('right-angle detection survives floating point (1, 1, √2)', () => { assert.equal(triangle(1, 1, Math.SQRT2).kind, 'right'); });
});
describe('other figures', () => {
  test('right triangle from legs', () => { const r = rightTriangle(3, 4); near(r.hyp, 5); near(r.area, 6); near(r.angles[0] + r.angles[1], 90); near(r.angles[0], Math.atan2(3, 4) * 180 / Math.PI); assert.equal(rightTriangle(0, 4), null); });
  test('rectangle', () => { const r = rectangle(3, 4); near(r.perimeter, 14); near(r.area, 12); near(r.diagonal, 5); assert.equal(r.square, false); assert.equal(rectangle(2, 2).square, true); assert.equal(rectangle(1, -1), null); });
  test('circle', () => { const c = circle(2); near(c.area, 4 * Math.PI); near(c.circumference, 4 * Math.PI); near(c.diameter, 4); assert.equal(circle(0), null); });
  test('regular polygons: square, hexagon, limits', () => {
    const q = polygon(4, 3); near(q.area, 9); near(q.interior, 90); assert.equal(q.diagonals, 2);
    const h = polygon(6, 1); near(h.area, 3 * Math.sqrt(3) / 2); near(h.interior, 120); assert.equal(h.diagonals, 9); near(h.circumradius, 1);
    assert.equal(h.points.length, 6);
    for (const n of [2, 31, 3.5, NaN]) assert.equal(polygon(n, 1), null);
  });
  test('Pythagoras: the missing side', () => {
    near(missingSide({ a: 3, b: 4 }).c, 5); near(missingSide({ a: 3, c: 5 }).b, 4); near(missingSide({ b: 4, c: 5 }).a, 3);
    assert.equal(missingSide({ a: 5, c: 3 }), null); assert.equal(missingSide({ a: 1 }), null); assert.equal(missingSide({ a: 1, b: 1, c: 1 }), null);
  });
});
describe('fitting and the measurement table', () => {
  test('fitPoints keeps proportions, stays inside the box and flips y', () => {
    const { pts, k } = fitPoints([[0, 0], [4, 0], [0, 2]], { x: 10, y: 10, w: 100, h: 100 });
    near(k, 25); for (const [x, y] of pts) assert.ok(x >= 10 - 1e-9 && x <= 110 + 1e-9 && y >= 10 - 1e-9 && y <= 110 + 1e-9);
    assert.ok(pts[2][1] < pts[0][1], 'higher y is drawn higher');
  });
  test('fitPoints with a single point does not divide by zero', () => { assert.ok(fitPoints([[1, 1], [1, 1]], { x: 0, y: 0, w: 10, h: 10 }).pts.flat().every(Number.isFinite)); });
  test('measure rows per figure, and errors', () => {
    assert.deepEqual(measure({ shape: 'rect', a: 2, b: 3 }).rows.map(r => r[0]), ['perimeter', 'area', 'diagonal']);
    assert.equal(measure({ shape: 'triangle', a: 1, b: 2, c: 3 }).error, 'triangle');
    assert.equal(measure({ shape: 'circle', a: -1 }).error, 'invalid');
    assert.equal(measure({ a: 3, b: 4, c: 5 }).rows.length, 5, 'triangle is the default');
    assert.equal(measure({ shape: 'polygon', n: 5, a: 1 }).rows.find(r => r[0] === 'interior')[1], 108);
  });
  test('eq tolerates rounding only', () => { assert.ok(eq(0.1 + 0.2, 0.3)); assert.ok(!eq(1, 1.0001)); });
});
