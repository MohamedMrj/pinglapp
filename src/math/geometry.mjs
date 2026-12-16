// Plane geometry for the Math pack: exact measurements of simple figures and the points to draw them.
// Pure functions, no canvas and no DOM. Angles are in degrees in the results.
const D = 180 / Math.PI, fin = Number.isFinite;
const clamp1 = v => Math.max(-1, Math.min(1, v));

export const SHAPES = ['triangle', 'right', 'rect', 'circle', 'polygon'];
export const MAX_SIDE = 1e6;
export const eq = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

// Triangle from three sides. Returns null when the sides cannot form a (non-degenerate) triangle.
export function triangle(a, b, c) {
  if (![a, b, c].every(v => fin(v) && v > 0 && v <= MAX_SIDE)) return null;
  const [s1, s2, s3] = [a, b, c].sort((x, y) => x - y);
  if (!(s1 + s2 > s3 * (1 + 1e-12))) return null;
  const A = Math.acos(clamp1((b * b + c * c - a * a) / (2 * b * c))) * D;
  const B = Math.acos(clamp1((a * a + c * c - b * b) / (2 * a * c))) * D;
  const C = 180 - A - B;
  const s = (a + b + c) / 2, area = Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)));
  const sq = s1 * s1 + s2 * s2, big = s3 * s3, tol = 1e-9 * big;
  const byAngle = Math.abs(sq - big) <= tol ? 'right' : sq > big ? 'acute' : 'obtuse';
  const nEq = (eq(a, b) ? 1 : 0) + (eq(b, c) ? 1 : 0) + (eq(a, c) ? 1 : 0);
  const bySide = nEq === 3 ? 'equilateral' : nEq ? 'isosceles' : 'scalene';
  return { sides: [a, b, c], angles: [A, B, C], perimeter: a + b + c, area, kind: byAngle, sideKind: bySide,
    // vertices: A at the origin side c along x; B at (c,0); C above (angle A at vertex A)
    points: [[0, 0], [c, 0], [b * Math.cos(A / D), b * Math.sin(A / D)]] };
}
export function rightTriangle(a, b) {
  if (![a, b].every(v => fin(v) && v > 0 && v <= MAX_SIDE)) return null;
  const h = Math.hypot(a, b), A = Math.atan2(a, b) * D;
  return { legs: [a, b], hyp: h, angles: [A, 90 - A, 90], perimeter: a + b + h, area: a * b / 2, points: [[0, 0], [b, 0], [0, a]] };
}
export function rectangle(a, b) {
  if (![a, b].every(v => fin(v) && v > 0 && v <= MAX_SIDE)) return null;
  return { sides: [a, b], perimeter: 2 * (a + b), area: a * b, diagonal: Math.hypot(a, b), square: eq(a, b), points: [[0, 0], [a, 0], [a, b], [0, b]] };
}
export function circle(r) {
  if (!(fin(r) && r > 0 && r <= MAX_SIDE)) return null;
  return { radius: r, diameter: 2 * r, circumference: 2 * Math.PI * r, area: Math.PI * r * r };
}
// Regular polygon with n sides of length s.
export function polygon(n, s) {
  if (!(Number.isInteger(n) && n >= 3 && n <= 30 && fin(s) && s > 0 && s <= MAX_SIDE)) return null;
  const R = s / (2 * Math.sin(Math.PI / n)), apothem = s / (2 * Math.tan(Math.PI / n));
  const points = []; for (let i = 0; i < n; i++) { const t = -Math.PI / 2 + i * 2 * Math.PI / n; points.push([R * Math.cos(t), R * Math.sin(t)]); }
  return { n, side: s, perimeter: n * s, area: n * s * apothem / 2, interior: (n - 2) * 180 / n, exterior: 360 / n, diagonals: n * (n - 3) / 2,
    circumradius: R, apothem, points };
}

// Pythagoras and the like, for the "solve a missing side" use: given any two of a, b, c (c the hypotenuse), the third.
export function missingSide({ a, b, c }) {
  const have = [a, b, c].map(v => fin(v) && v > 0);
  if (have.filter(Boolean).length !== 2) return null;
  if (!have[2]) return { c: Math.hypot(a, b) };
  const k = c * c - (have[0] ? a * a : b * b);
  if (k <= 0) return null;
  return have[0] ? { b: Math.sqrt(k) } : { a: Math.sqrt(k) };
}

// Fit points into a box (keeping proportions); returns the mapped points.
export function fitPoints(pts, box, flipY = true) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = x1 - x0 || 1, h = y1 - y0 || 1, k = Math.min(box.w / w, box.h / h);
  const ox = box.x + (box.w - w * k) / 2, oy = box.y + (box.h - h * k) / 2;
  return { k, pts: pts.map(([x, y]) => [ox + (x - x0) * k, flipY ? oy + (y1 - y) * k : oy + (y - y0) * k]) };
}

// The measurements of the figure described by the object's data, as [label-key, value, unit-kind] rows.
// unit-kind: 'len' | 'area' | 'deg' | 'num'. Returns { error } when the figure is impossible.
export function measure(d) {
  const a = d.a, b = d.b, c = d.c;
  switch (d.shape) {
    case 'right': { const r = rightTriangle(a, b); return r ? { fig: r, rows: [['hyp', r.hyp, 'len'], ['perimeter', r.perimeter, 'len'], ['area', r.area, 'area'], ['angleA', r.angles[0], 'deg'], ['angleB', r.angles[1], 'deg']] } : { error: 'invalid' }; }
    case 'rect': { const r = rectangle(a, b); return r ? { fig: r, rows: [['perimeter', r.perimeter, 'len'], ['area', r.area, 'area'], ['diagonal', r.diagonal, 'len']] } : { error: 'invalid' }; }
    case 'circle': { const r = circle(a); return r ? { fig: r, rows: [['diameter', r.diameter, 'len'], ['circumference', r.circumference, 'len'], ['area', r.area, 'area']] } : { error: 'invalid' }; }
    case 'polygon': { const r = polygon(d.n, a); return r ? { fig: r, rows: [['perimeter', r.perimeter, 'len'], ['area', r.area, 'area'], ['interior', r.interior, 'deg'], ['diagonals', r.diagonals, 'num']] } : { error: 'invalid' }; }
    default: { const r = triangle(a, b, c); return r ? { fig: r, rows: [['perimeter', r.perimeter, 'len'], ['area', r.area, 'area'], ['angleA', r.angles[0], 'deg'], ['angleB', r.angles[1], 'deg'], ['angleC', r.angles[2], 'deg']] } : { error: 'triangle' }; }
  }
}
