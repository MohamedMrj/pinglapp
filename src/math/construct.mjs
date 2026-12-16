// Interactive geometry for the Math pack: a construction written as short lines of text, worked out into points, lines,
// circles, polygons and angles. Free points (A = (1, 2)) can be dragged on the board; everything built from them follows.
// The text is the only thing stored, so a construction saves, syncs and undoes like any other field.
// Pure functions: no canvas, no DOM. Errors are codes, so the pack can word them in Swedish or English.
//
//   A = (1, 2)   A(1, 2)   A = (1,5; 2)        free point (decimal comma works; then separate with ; or ", ")
//   M = midpoint(A, B)                         mittpunkt / mitt
//   S = intersection(l, c, 2)                  skärning: of two lines, a line and a circle or two circles (2 = the other point)
//   l = line(A, B)   segment(A, B)   ray(A, B)          linje / sträcka / stråle
//   perpendicular(l, P)   parallel(l, P)                vinkelrät / parallell: through P
//   bisector(A, B)   anglebisector(A, B, C)             mittpunktsnormal / bisektris (of the angle at B)
//   c = circle(A, B)   circle(A, 3)   circumcircle(A, B, C)     cirkel (centre A through B, or radius 3) / omskriven
//   triangle(A, B, C)   polygon(A, B, C, D)            triangel / polygon (also written: triangle A B C)
//   angle(A, B, C)                                     vinkel: the angle at B between BA and BC (0–180°)
//   # a comment
const fin = Number.isFinite, D = 180 / Math.PI, EPS = 1e-9;
export const MAX_LINES = 80, MAX_OBJECTS = 60, MAX_COORD = 1e6, MAX_SRC = 3000;
const NAME = "[A-Za-zÅÄÖåäöÉé][A-Za-z0-9ÅÄÖåäöÉé_']*";
const POINT_DEF = new RegExp(`^(${NAME})\\s*(=\\s*)?\\(([^()]*)\\)$`), CALL = new RegExp(`^(?:(${NAME})\\s*=\\s*)?(${NAME})\\s*(?:\\((.*)\\)|\\s+(.+))?$`);

// Function names in English and Swedish -> one id.
const FUNCS = {
  midpoint: 'mid', mittpunkt: 'mid', mitt: 'mid',
  intersection: 'cut', intersect: 'cut', skärning: 'cut', skärningspunkt: 'cut',
  line: 'line', linje: 'line', segment: 'seg', sträcka: 'seg', ray: 'ray', stråle: 'ray',
  perpendicular: 'perp', vinkelrät: 'perp', normal: 'perp', parallel: 'par', parallell: 'par',
  bisector: 'pbis', mittpunktsnormal: 'pbis', anglebisector: 'abis', bisektris: 'abis', vinkelbisektris: 'abis',
  circle: 'circ', cirkel: 'circ', circumcircle: 'ccirc', omskriven: 'ccirc', omskrivencirkel: 'ccirc',
  triangle: 'poly3', triangel: 'poly3', polygon: 'poly', månghörning: 'poly',
  angle: 'ang', vinkel: 'ang',
};
export const FUNCTION_NAMES = Object.keys(FUNCS);

// A number as typed: "1.5", "1,5", "−2", "-0,25".
export function parseNum(s) {
  const t = String(s).trim().replace(/[−–]/g, '-').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number(t);
}
// "(x, y)" contents -> [x, y] or null. "1,5; 2" and "1,5, 2" use decimal commas; "1,2" is the point (1, 2).
export function parseCoords(s) {
  s = s.trim(); let parts;
  if (s.includes(';')) parts = s.split(';');
  else if (/,\s/.test(s) && s.split(',').length > 2) parts = s.split(/,\s+/);
  else { parts = s.split(','); if (parts.length === 4) parts = [parts[0] + '.' + parts[1], parts[2] + '.' + parts[3]]; }
  if (parts.length !== 2) return null;
  const v = parts.map(parseNum);
  return v.every(x => fin(x) && Math.abs(x) <= MAX_COORD) ? v : null;
}
// A coordinate as it is written back after a drag: at most 2 decimals, the language's decimal sign.
export function numText(v, locale = 'en') {
  let s = String(Math.round(v * 100) / 100); if (s === '-0') s = '0';
  return locale === 'sv' ? s.replace('.', ',') : s;
}
export function coordText(x, y, locale = 'en') {
  const a = numText(x, locale), b = numText(y, locale);
  return locale === 'sv' && (a + b).includes(',') ? `(${a}; ${b})` : `(${a}, ${b})`;
}

// Split the text into statements: { line (1-based), text } with comments and blank lines left out.
function statements(src) {
  const out = [];
  String(src || '').slice(0, MAX_SRC).split('\n').slice(0, MAX_LINES).forEach((raw, i) => {
    const text = raw.replace(/(#|\/\/).*$/, '').trim();
    if (text) out.push({ line: i + 1, text });
  });
  return out;
}

// ---------------------------------------------------------------- the geometry itself
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = a => Math.hypot(a[0], a[1]);
export const dist = (a, b) => len(sub(a, b));
const same = (a, b) => dist(a, b) < EPS * Math.max(1, len(a), len(b));
const okPt = p => p && fin(p[0]) && fin(p[1]) && Math.abs(p[0]) <= 1e9 && Math.abs(p[1]) <= 1e9;

// Where along a line (a + t·(b−a)) its points may lie.
const inRange = (o, t) => o.mode === 'line' || (t >= -EPS && (o.mode === 'ray' || t <= 1 + EPS));

function cutLines(l, m) {
  const r = sub(l.b, l.a), s = sub(m.b, m.a), den = cross(r, s);
  if (Math.abs(den) < EPS * len(r) * len(s)) return [];
  const t = cross(sub(m.a, l.a), s) / den, u = cross(sub(m.a, l.a), r) / den;
  return inRange(l, t) && inRange(m, u) ? [add(l.a, mul(r, t))] : [];
}
function cutLineCircle(l, c) {
  const d = sub(l.b, l.a), f = sub(l.a, c.c), A = dot(d, d), B = 2 * dot(f, d), C = dot(f, f) - c.r * c.r;
  let disc = B * B - 4 * A * C;
  if (disc < -EPS * B * B - 1e-12) return [];
  disc = Math.max(0, disc);
  const ts = disc === 0 ? [-B / (2 * A)] : [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)];
  return ts.filter(t => inRange(l, t)).map(t => add(l.a, mul(d, t)));
}
function cutCircles(c1, c2) {
  const d = dist(c1.c, c2.c);
  if (d < EPS || d > c1.r + c2.r + EPS || d < Math.abs(c1.r - c2.r) - EPS) return [];
  const a = (c1.r * c1.r - c2.r * c2.r + d * d) / (2 * d), h = Math.sqrt(Math.max(0, c1.r * c1.r - a * a));
  const u = mul(sub(c2.c, c1.c), 1 / d), m = add(c1.c, mul(u, a)), n = [-u[1], u[0]];
  return h < EPS ? [m] : [add(m, mul(n, h)), sub(m, mul(n, h))];      // the point to the left of c1 → c2 first: stable while dragging
}
function circumcircle(A, B, C) {
  const d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
  if (Math.abs(d) < EPS * Math.max(1, dot(A, A), dot(B, B), dot(C, C))) return null;
  const a2 = dot(A, A), b2 = dot(B, B), c2 = dot(C, C);
  const c = [(a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / d, (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / d];
  return { c, r: dist(c, A) };
}
// Signed area (counter-clockwise positive), by the shoelace formula.
export function area(pts) { let s = 0; for (let i = 0; i < pts.length; i++) s += cross(pts[i], pts[(i + 1) % pts.length]); return s / 2; }
// The angle at B from BA to BC, counter-clockwise, in degrees 0…360.
export function angleAt(A, B, C) {
  const a = Math.atan2(A[1] - B[1], A[0] - B[0]), c = Math.atan2(C[1] - B[1], C[0] - B[0]);
  let v = (c - a) * D; v = ((v % 360) + 360) % 360;
  return Math.abs(v - 360) < 1e-9 ? 0 : v;
}

// ---------------------------------------------------------------- building
class GeoErr { constructor(code, arg) { this.code = code; this.arg = arg; } }
const err = (code, arg) => { throw new GeoErr(code, arg); };

// Work out a construction. Returns { objects: [{ name, t, line, free?, undef?, ... }], byName, errors: [{ line, code, arg }] }.
//   t: 'P' point { p }, 'L' line { a, b, mode: line|seg|ray }, 'C' circle { c, r }, 'G' polygon { pts, names }, 'A' angle { a, b, c, deg }
// A statement that fails gets an error and makes nothing; later statements that use its name get "unknown name".
// An object that can't be placed right now (no intersection) is undef: it's kept so that dragging back brings it back.
export function build(src) {
  const objects = [], byName = new Map(), errors = [];
  let anon = 0;
  for (const st of statements(src)) {
    try {
      if (objects.length >= MAX_OBJECTS) err('limit', MAX_OBJECTS);
      const o = statement(st.text, byName);
      o.line = st.line;
      if (o.name) { if (byName.has(o.name)) err('dup', o.name); byName.set(o.name, o); } else o.name = '#' + (++anon);
      objects.push(o);
    } catch (e) {
      if (!(e instanceof GeoErr)) throw e;
      errors.push({ line: st.line, code: e.code, arg: e.arg });
    }
  }
  return { objects, byName, errors };
}

function statement(text, byName) {
  let m = POINT_DEF.exec(text);
  if (m && !FUNCS[m[1].toLowerCase()] && (m[2] || !/[A-Za-zÅÄÖåäö]/.test(m[3]))) {     // foo(A) is an unknown command, not a point
    const p = parseCoords(m[3]);
    if (!p) err('coords', m[3].trim());
    return { name: m[1], t: 'P', p, free: true };
  }
  m = CALL.exec(text);
  if (!m) err('syntax', text.slice(0, 40));
  const [, name, fname, inParens, bare] = m;
  const f = FUNCS[fname.toLowerCase()];
  if (!f) err('func', fname);
  if (inParens != null && /[()]/.test(inParens)) err('nested', fname);
  const args = (inParens != null ? inParens.split(inParens.includes(';') ? ';' : ',') : bare ? bare.split(/[\s,]+/) : []).map(s => s.trim()).filter(Boolean);
  const o = make(f, args, byName);
  if (name) o.name = name;
  if (o.t === 'P' && !name) err('needname', fname);
  return o;
}

function make(f, args, byName) {
  const count = (lo, hi = lo) => { if (args.length < lo || args.length > hi) err('args', lo === hi ? String(lo) : `${lo}–${hi}`); };
  const get = (s, types) => {
    const o = byName.get(s);
    if (!o) err('unknown', s);
    if (!types.includes(o.t)) err('type', s);
    return o;
  };
  const pts = (list) => list.map(s => get(s, 'P'));
  const undef = o => o.undef;
  const out = (o, deps) => (deps.some(undef) ? Object.assign(o, { undef: true }) : o);
  switch (f) {
    case 'mid': { count(2); const [A, B] = pts(args); return out({ t: 'P', p: A.undef || B.undef ? null : mul(add(A.p, B.p), 0.5) }, [A, B]); }
    case 'line': case 'seg': case 'ray': {
      count(2); const [A, B] = pts(args);
      if (!A.undef && !B.undef && same(A.p, B.p)) return { t: 'L', mode: f, undef: true, ends: args };
      return out({ t: 'L', a: A.p, b: B.p, mode: f, ends: args }, [A, B]);
    }
    case 'perp': case 'par': {
      count(2); const l = get(args[0], 'L'), P = get(args[1], 'P');
      if (l.undef || P.undef) return { t: 'L', mode: 'line', undef: true };
      const d = sub(l.b, l.a), dir = f === 'par' ? d : [-d[1], d[0]];
      return { t: 'L', a: P.p, b: add(P.p, dir), mode: 'line' };
    }
    case 'pbis': {
      count(2); const [A, B] = pts(args);
      if (A.undef || B.undef || same(A.p, B.p)) return { t: 'L', mode: 'line', undef: true };
      const m = mul(add(A.p, B.p), 0.5), d = sub(B.p, A.p);
      return { t: 'L', a: m, b: add(m, [-d[1], d[0]]), mode: 'line' };
    }
    case 'abis': {
      count(3); const [A, B, C] = pts(args);
      if ([A, B, C].some(undef) || same(A.p, B.p) || same(C.p, B.p)) return { t: 'L', mode: 'ray', undef: true };
      const u = mul(sub(A.p, B.p), 1 / dist(A.p, B.p)), v = mul(sub(C.p, B.p), 1 / dist(C.p, B.p));
      let d = add(u, v); if (len(d) < 1e-12) d = [-u[1], u[0]];          // a straight angle: the bisector is the normal
      return { t: 'L', a: B.p, b: add(B.p, d), mode: 'ray' };
    }
    case 'circ': {
      count(2); const A = get(args[0], 'P');
      const r = parseNum(args[1]);
      if (fin(r)) { if (!(r > 0 && r <= MAX_COORD)) err('radius', args[1]); return out({ t: 'C', c: A.p, r }, [A]); }
      const B = get(args[1], 'P');
      if (A.undef || B.undef) return { t: 'C', undef: true };
      const rr = dist(A.p, B.p); return rr > EPS ? { t: 'C', c: A.p, r: rr } : { t: 'C', undef: true };
    }
    case 'ccirc': {
      count(3); const P3 = pts(args);
      if (P3.some(undef)) return { t: 'C', undef: true };
      const cc = circumcircle(...P3.map(p => p.p)); return cc ? Object.assign({ t: 'C' }, cc) : { t: 'C', undef: true };
    }
    case 'poly3': case 'poly': {
      if (f === 'poly3') count(3); else count(3, 20);
      const P = pts(args);
      return out({ t: 'G', pts: P.map(p => p.p), names: args }, P);
    }
    case 'ang': {
      count(3); const [A, B, C] = pts(args);
      if ([A, B, C].some(undef) || same(A.p, B.p) || same(C.p, B.p)) return { t: 'A', undef: true, names: args };
      // the angle as school means it: the one up to 180°, whichever order the arms are written in (a and c say which
      // way the arc turns: counter-clockwise from a to c)
      const v = angleAt(A.p, B.p, C.p);
      return v <= 180 ? { t: 'A', a: A.p, b: B.p, c: C.p, deg: v, names: args } : { t: 'A', a: C.p, b: B.p, c: A.p, deg: 360 - v, names: args };
    }
    case 'cut': {
      count(2, 3); const o1 = get(args[0], ['L', 'C']), o2 = get(args[1], ['L', 'C']);
      const n = args[2] == null ? 1 : parseNum(args[2]);
      if (!(n === 1 || n === 2)) err('which', args[2]);
      if (o1.undef || o2.undef) return { t: 'P', undef: true };
      const list = o1.t === 'L' && o2.t === 'L' ? cutLines(o1, o2) : o1.t === 'L' ? cutLineCircle(o1, o2) : o2.t === 'L' ? cutLineCircle(o2, o1) : cutCircles(o1, o2);
      const p = list[n - 1];
      return p && okPt(p) ? { t: 'P', p } : { t: 'P', undef: true };
    }
  }
  /* c8 ignore next */
  err('func', f);
}

// ---------------------------------------------------------------- dragging
// The free points, in the order they were written.
export const freePoints = res => res.objects.filter(o => o.t === 'P' && o.free);

// The text with point `name` moved to (x, y): only the coordinates in its own line change (the form, spacing and any
// comment stay as the user wrote them). Returns null when there is no such free point.
export function movePoint(src, name, x, y, locale = 'en') {
  if (!(fin(x) && fin(y))) return null;
  x = Math.max(-MAX_COORD, Math.min(MAX_COORD, x)); y = Math.max(-MAX_COORD, Math.min(MAX_COORD, y));
  const lines = String(src || '').split('\n');
  for (let i = 0; i < lines.length && i < MAX_LINES; i++) {
    const code = lines[i].replace(/(#|\/\/).*$/, ''), rest = lines[i].slice(code.length), m = POINT_DEF.exec(code.trim());
    if (!m || m[1] !== name || FUNCS[m[1].toLowerCase()]) continue;
    const at = code.lastIndexOf('('), end = code.lastIndexOf(')');
    lines[i] = code.slice(0, at) + coordText(x, y, locale) + code.slice(end + 1) + rest;
    return lines.join('\n');
  }
  return null;
}
export const snapTo = (v, step) => (step > 0 ? Math.round(v / step) * step : v);
