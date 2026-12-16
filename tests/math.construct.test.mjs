// Interactive geometry (src/math/construct.mjs and the math.construct kind): constructions written as text, free points
// dragged on the board, everything built from them following.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { build, movePoint, parseCoords, parseNum, coordText, area, angleAt, freePoints, snapTo, MAX_OBJECTS } from '../src/math/construct.mjs';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);
const nearP = (p, q) => { near(p[0], q[0]); near(p[1], q[1]); };
const one = (src, name) => build(src).byName.get(name);
const codes = src => build(src).errors.map(e => `${e.line}:${e.code}:${e.arg}`);

describe('reading a construction', () => {
  test('points in the ways schools write them, with a decimal comma too', () => {
    const r = build('A = (1, 2)\nB(3, 4)\nC = (1,5; −2)\nD(0,5, 2)\nE = (-1.25, 0)');
    assert.deepEqual(r.errors, []);
    assert.deepEqual(['A', 'B', 'C', 'D', 'E'].map(n => r.byName.get(n).p), [[1, 2], [3, 4], [1.5, -2], [0.5, 2], [-1.25, 0]]);
    assert.ok(freePoints(r).every(o => o.free));
    assert.deepEqual(parseCoords('1,2'), [1, 2]); assert.deepEqual(parseCoords('1,5,2,5'), [1.5, 2.5]); assert.equal(parseCoords('1, 2, 3'), null);
    assert.ok(Number.isNaN(parseNum('1e5'))); assert.ok(Number.isNaN(parseNum('')));
  });
  test('commands in English and Swedish, with brackets or spaces', () => {
    const en = build('A = (0, 0)\nB = (4, 0)\nC = (0, 3)\nM = midpoint(A, B)\nt = triangle A B C\nv = angle(B, A, C)');
    const sv = build('A = (0, 0)\nB = (4, 0)\nC = (0, 3)\nM = mittpunkt(A, B)\nt = triangel A B C\nv = vinkel(B, A, C)');
    for (const r of [en, sv]) {
      assert.deepEqual(r.errors, []);
      assert.deepEqual(r.byName.get('M').p, [2, 0]); assert.equal(r.byName.get('v').deg, 90); near(area(r.byName.get('t').pts), 6);
    }
  });
  test('comments and blank lines are skipped; errors keep their line numbers', () => {
    assert.deepEqual(codes('# a triangle\n\nA = (0, 0)  # origin\nM = mitt(A, Z)\nq = foo(A)\nA = (1, 1)\nB = (1 2)\nmitt(A, A)'),
      ['4:unknown:Z', '5:func:foo', '6:dup:A', '7:coords:1 2', '8:needname:mitt']);
    assert.deepEqual(codes('A = (0,0)\nB = (1,0)\nP = skärning(linje(A, B), A)'), ['3:nested:skärning']);
    assert.deepEqual(codes('A = (0,0)\nB = (1,0)\nl = linje(A, B)\nM = mitt(A, l)'), ['4:type:l']);
    assert.deepEqual(codes('A = (0,0)\nt = triangel(A, A)'), ['2:args:3']);
    assert.deepEqual(codes('A = (0,0)\nc = cirkel(A, -2)\nS = skärning(c, c, 3)'), ['2:radius:-2', '3:unknown:c']);
    assert.deepEqual(codes('A = (0,0)\n?'), ['2:syntax:?']);
  });
  test('never too much', () => {
    const many = Array.from({ length: 70 }, (_, i) => `P${i} = (${i}, 0)`).join('\n');
    const r = build(many);
    assert.equal(r.objects.length, MAX_OBJECTS); assert.equal(r.errors[0].code, 'limit');
    assert.equal(build('A = (1e9, 0)').errors[0].code, 'coords');
  });
});

describe('the geometry', () => {
  test('lines, rays and segments meet only where they really are', () => {
    const base = 'A = (0, 0)\nB = (4, 0)\nC = (1, -1)\nD = (1, 3)\n';
    nearP(one(base + 'S = skärning(sträcka(A, B), x)'.replace('sträcka(A, B), x', 'l, m') .replace('S', 'l = linje(A, B)\nm = linje(C, D)\nS'), 'S').p, [1, 0]);
    assert.ok(one(base + 'E = (1, 1)\nl = sträcka(A, B)\nm = sträcka(E, D)\nS = skärning(l, m)', 'S').undef);   // the segments don't reach each other
    assert.ok(!one(base + 'E = (1, 1)\nl = sträcka(A, B)\nm = linje(E, D)\nS = skärning(l, m)', 'S').undef);
    assert.ok(one(base + 'E = (1, 1)\nl = sträcka(A, B)\nm = stråle(E, D)\nS = skärning(l, m)', 'S').undef);    // the ray points away
    assert.ok(one(base + 'l = linje(A, B)\nm = parallell(l, D)\nS = skärning(l, m)', 'S').undef);
  });
  test('a line and a circle: both points, in a steady order; a tangent gives one', () => {
    const r = build('A = (0, 0)\nB = (5, 0)\nc = cirkel(A, B)\nP = (-10, 3)\nQ = (10, 3)\nl = linje(P, Q)\nS1 = skärning(l, c)\nS2 = skärning(c, l, 2)\nT = (0, 5)\nU = (1, 5)\nt = linje(T, U)\nR = skärning(t, c)\nR2 = skärning(t, c, 2)');
    nearP(r.byName.get('S1').p, [-4, 3]); nearP(r.byName.get('S2').p, [4, 3]);
    nearP(r.byName.get('R').p, [0, 5]); assert.ok(r.byName.get('R2').undef);
  });
  test('two circles, and circles from three points or a radius', () => {
    const r = build('A = (0, 0)\nB = (6, 0)\nc = cirkel(A, 5)\nd = cirkel(B, 5)\nS = skärning(c, d)\nT = skärning(c, d, 2)\nC = (0, 4)\no = omskriven(A, B, C)\nO = (9, 9)\ne = cirkel(O, 1)\nX = skärning(c, e)');
    nearP(r.byName.get('S').p, [3, 4]); nearP(r.byName.get('T').p, [3, -4]);
    nearP(r.byName.get('o').c, [3, 2]); near(r.byName.get('o').r, Math.hypot(3, 2));
    assert.ok(r.byName.get('X').undef); assert.deepEqual(r.errors, []);
    assert.ok(one('A = (0,0)\nB = (1,1)\nC = (2,2)\no = omskriven(A, B, C)', 'o').undef);       // on one line: no circle
  });
  test('perpendiculars, bisectors, angles', () => {
    const r = build('A = (0, 0)\nB = (4, 0)\nC = (0, 4)\nl = linje(A, B)\nn = vinkelrät(l, C)\nm = mittpunktsnormal(A, B)\nb = bisektris(B, A, C)\nP = (1, 0)\nS = skärning(m, l)');
    const n = r.byName.get('n'), m = r.byName.get('m'), b = r.byName.get('b');
    near(n.b[0] - n.a[0], 0); nearP(r.byName.get('S').p, [2, 0]);
    near(Math.atan2(b.b[1] - b.a[1], b.b[0] - b.a[0]), Math.PI / 4);
    near(angleAt([4, 0], [0, 0], [0, 4]), 90); near(angleAt([0, 4], [0, 0], [4, 0]), 270); near(angleAt([1, 0], [0, 0], [1, 0]), 0);
    assert.ok(m && !m.undef);
    // an angle is the one up to 180°, whichever way round its arms are written
    for (const [src, deg] of [['vinkel(B, A, C)', 90], ['vinkel(C, A, B)', 90], ['vinkel(B, A, P)', 0], ['vinkel(C, B, A)', 45], ['vinkel(A, B, C)', 45]])
      near(one('A = (0, 0)\nB = (4, 0)\nC = (0, 4)\nP = (1, 0)\nv = ' + src, 'v').deg, deg);
    near(one('A = (-1, 0)\nB = (0, 0)\nC = (1, 0)\nv = vinkel(A, B, C)', 'v').deg, 180);
  });
  test('what depends on a missing object is missing too, and comes back', () => {
    const src = x => `A = (0, 0)\nB = (${x}, 0)\nc = cirkel(A, 1)\nd = cirkel(B, 1)\nS = skärning(c, d)\nM = mitt(S, A)\nt = triangel(A, B, S)`;
    const far = build(src(5)), close = build(src(1));
    for (const n of ['S', 'M', 't']) { assert.ok(far.byName.get(n).undef, n); assert.ok(!close.byName.get(n).undef, n); }
  });
});

describe('dragging', () => {
  test('only the coordinates change, the way the line was written', () => {
    const src = '# start\nA = (0, 0)\nB(4, 0)   # right\nC = ( 1 , 3 )\nt = triangel(A, B, C)';
    assert.equal(movePoint(src, 'B', 2.5, -1, 'en'), '# start\nA = (0, 0)\nB(2.5, -1)   # right\nC = ( 1 , 3 )\nt = triangel(A, B, C)');
    assert.equal(movePoint(src, 'B', 2.5, -1, 'sv'), '# start\nA = (0, 0)\nB(2,5; -1)   # right\nC = ( 1 , 3 )\nt = triangel(A, B, C)');
    assert.equal(movePoint(src, 'C', 2, 2, 'sv'), '# start\nA = (0, 0)\nB(4, 0)   # right\nC = (2, 2)\nt = triangel(A, B, C)');
    assert.equal(movePoint(src, 't', 1, 1), null); assert.equal(movePoint(src, 'Z', 1, 1), null); assert.equal(movePoint(src, 'A', NaN, 1), null);
    assert.equal(coordText(-0.001, 1 / 3, 'en'), '(0, 0.33)');
    for (const loc of ['en', 'sv']) assert.deepEqual(build(movePoint(src, 'B', 1.25, -0.5, loc)).byName.get('B').p, [1.25, -0.5]);
  });
  test('snapping', () => { assert.equal(snapTo(1.26, 0.5), 1.5); assert.equal(snapTo(1.26, 0), 1.26); assert.equal(snapTo(-0.74, 1), -1); });
});

// ---------------------------------------------------------------- the board object
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS } from '../src/packs/math/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';
function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const reg = register(registerManifests(createRegistry())), CK = KINDS.find(k => k.id === 'math.construct');
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const make = d => { const it = reg.create('math.construct', 260, 210, 'g1'); Object.assign(it.data, d); return it; };
const words = (d, locale = 'en') => { const c = rec(); CK.draw(c, make(d), Object.assign({}, ctx, { locale })); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };

describe('the construction on the board', () => {
  test('names, lengths, angles and areas, with the language\'s decimal sign', () => {
    const src = 'A = (0, 0)\nB = (4, 0)\nC = (0, 3)\ntriangel(A, B, C)\nvinkel(C, B, A)';
    const en = words({ src, areas: true }), sv = words({ src, areas: true }, 'sv');
    for (const s of ['A', 'B', 'C', '4', '3', '5', '36.9°', 'Area 6']) assert.ok(en.includes(s), s + ' in ' + en.join('|'));
    for (const s of ['36,9°', 'Area 6']) assert.ok(sv.includes(s), s + ' in ' + sv.join('|'));
    assert.ok(!words({ src, labels: false, lengths: false }).some(s => /^[ABC]$|^[345]$/.test(s)));
  });
  test('mistakes and missing objects are said under the figure, in Swedish too', () => {
    const sv = words({ src: 'A = (0, 0)\nM = mitt(A, Z)\nc = cirkel(A, 1)\nB = (9, 0)\nd = cirkel(B, 1)\nS = skärning(c, d)' }, 'sv');
    assert.ok(sv.includes('Rad 2: okänt namn Z'), sv.join('|')); assert.ok(sv.includes('Finns inte just nu: S'), sv.join('|'));
    assert.ok(words({ src: 'foo(A)' }).includes('Line 1: unknown command “foo”'));
  });
  test('free points are handles; dragging one rewrites its line, snapped and kept inside', () => {
    let it = make({});
    const hs = reg.handles(it);
    assert.deepEqual(hs.map(h => h.id), ['A', 'B', 'C']);
    const b = hs.find(h => h.id === 'B');
    it = reg.moveHandle(it, 'B', b.x + 25, b.y - 1, { locale: 'sv' });          // 0.35 to the right (71 px a unit): snaps to the next half
    assert.match(it.data.src, /^B = \(4,5; 0\)$/m);
    const far = reg.moveHandle(it, 'A', it.x - 5000, it.y - 5000, { locale: 'en' });
    const a = build(far.data.src).byName.get('A').p;
    const again = reg.handles(far).find(h => h.id === 'A');
    assert.ok(again && again.x >= far.x && again.y >= far.y, 'stays on the card');
    assert.ok(Number.isFinite(a[0]) && Number.isFinite(a[1]));
    assert.equal(reg.moveHandle(it, 'M', 0, 0), null);                       // not a free point
    const free = reg.moveHandle(reg.setField(it, 'snap', '0'), 'C', b.x + 7, b.y + 7, { locale: 'en' });
    assert.match(free.data.src, /^C = \(4\.\d+, -0\.\d+\)$/m);
  });
  test('a point outside the window is not a handle; the window keeps circles round', () => {
    assert.deepEqual(reg.handles(make({ src: 'A = (100, 100)\nB = (1, 1)' })).map(h => h.id), ['B']);
    const c = rec(); CK.draw(c, make({ src: 'A = (0, 0)\nc = cirkel(A, 1)', w: 520, h: 420 }), ctx);
    assert.ok(c.calls.some(x => x[0] === 'arc' && x[3] > 30));
  });
  test('never throws, whatever the text', () => {
    for (const src of ['', '(', 'A = (', 'A = (0,0)\nl = linje(A, A)\nS = skärning(l, l)', 'A=(0,0)\nB=(0,0)\nvinkel(A,B,A)\ncirkel(A,B)\nmittpunktsnormal(A,B)\nbisektris(A,B,A)', 'x\n'.repeat(200), 'A = (1e6, -1e6)\nB = (-1e6, 1e6)\nsträcka(A, B)'])
      for (const locale of ['en', 'sv']) assert.doesNotThrow(() => CK.draw(rec(), make({ src }), Object.assign({}, ctx, { locale })), src);
  });
  test('validity', () => {
    for (const d of [{ src: 5 }, { src: 'x'.repeat(3001) }, { snap: '2' }, { grid: 1 }, { xmin: 'a' }]) assert.ok(!reg.validObj(make(d)), JSON.stringify(d));
    assert.ok(reg.validObj(make({})));
  });
  test('other kinds have no handles; a broken object has none either', () => {
    const sys = reg.create('math.system', 0, 0, 's1');
    assert.deepEqual(reg.handles(sys), []); assert.equal(reg.moveHandle(sys, 'A', 1, 1), null);
    assert.deepEqual(reg.handles(make({ src: 5 })), []);
    assert.equal(reg.moveHandle(make({}), 'A', NaN, 1), null);
    assert.deepEqual(reg.handles(Object.assign(make({}), { v: 99 })), []);              // made by a newer app: left alone
  });
});
