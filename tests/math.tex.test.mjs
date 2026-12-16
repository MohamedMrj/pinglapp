import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseTex, layout, drawOps, TexError, SYMBOLS, MAX_TEX } from '../src/math/tex.mjs';

const measure = (s, px) => s.length * px * 0.55;     // a fake font: every character 0.55 em wide
const lay = (src, size = 20) => layout(parseTex(src), size, measure);
const texts = box => box.ops.filter(o => o.t === 'text').map(o => o.s).join('');

describe('parsing', () => {
  test('plain sequences', () => { const t = parseTex('x+1=y'); assert.equal(t.items.length, 5); assert.equal(t.items[1].kind, 'bin'); assert.equal(t.items[3].kind, 'rel'); });
  test('multi-digit and decimal numbers stay one token', () => { assert.equal(parseTex('123').items[0].t, '123'); assert.equal(parseTex('3.14').items[0].t, '3.14'); assert.equal(parseTex('3,5').items[0].t, '3,5'); assert.equal(parseTex('1,2').items.length, 1); });
  test('braces, scripts and fractions', () => {
    assert.equal(parseTex('x^2').items[0].k, 'script'); assert.equal(parseTex('x_i^2').items[0].sup.k, 'num'); assert.equal(parseTex('\\frac{a}{b}').items[0].k, 'frac');
    assert.equal(parseTex('\\frac12').items[0].n.t, '1'); assert.equal(parseTex('x^{10}').items[0].sup.items[0].t, '10'); assert.equal(parseTex("f'").items[0].k, 'script');
  });
  test('roots with and without index', () => { assert.equal(parseTex('\\sqrt{x}').items[0].idx, null); assert.equal(parseTex('\\sqrt[3]{x}').items[0].idx.items[0].t, '3'); });
  test('left/right brackets, also with a dot for "no bracket"', () => { assert.equal(parseTex('\\left( x \\right)').items[0].k, 'delim'); assert.equal(parseTex('\\left\\{ x \\right.').items[0].r, ''); assert.equal(parseTex('\\left\\langle x \\right\\rangle').items[0].l, '⟨'); });
  test('matrices and cases', () => {
    const m = parseTex('\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}').items[0]; assert.equal(m.rows.length, 2); assert.equal(m.rows[0].length, 2); assert.equal(m.l, '(');
    const c = parseTex('\\begin{cases} 1 & x>0 \\\\ 0 & x\\le 0 \\end{cases}').items[0]; assert.ok(c.cases);
    assert.equal(parseTex('\\begin{matrix} 1 & 2 \\\\ 3 & 4 \\\\ \\end{matrix}').items[0].rows.length, 2);       // trailing \\
  });
  test('symbols, functions, text, accents, big operators', () => {
    assert.equal(parseTex('\\alpha').items[0].t, 'α'); assert.equal(parseTex('\\sin x').items[0].k, 'func'); assert.equal(parseTex('\\text{hello world}').items[0].t, 'hello world');
    assert.equal(parseTex('\\vec{v}').items[0].k, 'accent'); assert.equal(parseTex('\\sum_{i=1}^{n} i').items[0].k, 'script'); assert.equal(parseTex('\\int_0^1 f(x)\\,dx').items[0].base.k, 'op');
    assert.equal(parseTex('\\mathbb{R}').items[0].t, 'ℝ'); assert.equal(parseTex('\\mathbf{x}').items[0].k, 'style');
  });
  test('every listed symbol parses', () => { for (const name of Object.keys(SYMBOLS)) if (!name.startsWith('mathbb')) assert.doesNotThrow(() => parseTex('\\' + name), name); });
  test('spaces', () => { assert.equal(parseTex('a\\,b').items[1].k, 'space'); assert.equal(parseTex('a\\quad b').items[1].w, 1); });
});

describe('errors say what is wrong', () => {
  const bad = (src, re) => assert.throws(() => parseTex(src), e => e instanceof TexError && re.test(e.message), src);
  test('unbalanced and misplaced', () => {
    bad('\\frac{a}{b', /missing \}/); bad('x}', /unexpected \}/); bad('{x', /missing \}/); bad('^2', /before it/); bad('x^', /needs something/); bad('x_', /needs something/);
    bad('\\frac{a}', /ends too early/); bad('\\sqrt', /ends too early/); bad('\\sqrt[3{x}', /missing \]/);
    bad('\\left( x', /matching \\right/); bad('x \\right)', /without \\left/); bad('\\left\\foo x \\right)', /cannot be a bracket/); bad('\\left', /bracket is missing/);
    bad('a & b', /inside a matrix/); bad('a \\\\ b', /inside a matrix/); bad('\\begin{pmatrix} a & b', /not closed/); bad('\\begin{foo} a \\end{foo}', /unknown environment/);
    bad('\\begin{pmatrix} a \\end{bmatrix}', /end\{pmatrix\}/); bad('\\end{x}', /without \\begin/);
    bad('\\nonsense', /unknown command/); bad('\\', /backslash/); bad('$x$', /not needed/); bad('\\text x', /needs/); bad('\\text{abc', /missing \}/);
  });
  test('limits', () => {
    bad('x'.repeat(MAX_TEX + 1), /too long/); bad('{'.repeat(60) + 'x' + '}'.repeat(60), /nested too deeply/); bad(undefined, /no formula/);
    bad('\\begin{matrix}' + Array(13).fill('a').join('&') + '\\end{matrix}', /too large/);
  });
  test('errors carry a position', () => { try { parseTex('a + \\nonsense'); } catch (e) { assert.equal(e.pos, 4); } });
});

describe('layout', () => {
  test('width grows with content and heights are never negative', () => {
    const a = lay('x'), b = lay('x+y'), c = lay('x+y+z'); assert.ok(a.w < b.w && b.w < c.w);
    for (const src of ['x', '\\frac{a}{b}', '\\sqrt{x}', 'x^2_i', '\\sum_{i=1}^n i', '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}', '\\left(\\frac12\\right)', '\\int_0^1 x\\,dx', '']) {
      const bx = lay(src); assert.ok(bx.w >= 0 && bx.a >= 0 && bx.d >= 0 && Number.isFinite(bx.w + bx.a + bx.d), src);
    }
  });
  test('a fraction is wider than its parts, has a bar and puts the numerator above the denominator', () => {
    const f = lay('\\frac{abc}{d}'), bar = f.ops.find(o => o.t === 'line'); assert.ok(f.w > lay('abc').w); assert.ok(bar);
    const num = f.ops.find(o => o.s === 'a'), den = f.ops.find(o => o.s === 'd'); assert.ok(num.y < bar.y1 && den.y > bar.y1);
    assert.ok(f.a > lay('x').a && f.d > 0);
  });
  test('superscripts sit above and subscripts below the baseline, smaller than the base', () => {
    const s = lay('x^2'), two = s.ops.find(o => o.s === '2'), x = s.ops.find(o => o.s === 'x'); assert.ok(two.y < x.y); assert.ok(two.px < x.px);
    const u = lay('x_2'), two2 = u.ops.find(o => o.s === '2'); assert.ok(two2.y > 0);
  });
  test('both scripts do not collide', () => { const b = lay('x_i^2'), up = b.ops.find(o => o.s === '2'), dn = b.ops.find(o => o.s === 'i'); assert.ok(dn.y - up.y >= 0.5 * up.px); });
  test('nested fractions get smaller', () => { const f = lay('\\frac{\\frac{a}{b}}{c}'), a = f.ops.find(o => o.s === 'a'), c = f.ops.find(o => o.s === 'c'); assert.ok(a.px < c.px); });
  test('sqrt encloses its body: wider and taller', () => { const r = lay('\\sqrt{x+1}'), x = lay('x+1'); assert.ok(r.w > x.w); assert.ok(r.a > x.a); assert.ok(r.ops.some(o => o.t === 'path')); });
  test('sum with limits: limits above and below the symbol', () => {
    const s = lay('\\sum_{i=1}^{n} i'), sig = s.ops.find(o => o.s === '∑'), n = s.ops.find(o => o.s === 'n'), i1 = s.ops.find(o => o.s === 'i'); assert.ok(n.y < sig.y); assert.ok(i1.y > sig.y);
  });
  test('integral keeps its limits at the side', () => { const s = lay('\\int_0^1 x'), sg = s.ops.find(o => o.s === '∫'), one = s.ops.find(o => o.s === '1'); assert.ok(one.x > sg.x); });
  test('brackets are as tall as their content', () => { const t = lay('\\left(\\frac{a}{b}\\right)'), br = t.ops.filter(o => o.t === 'curve'); assert.equal(br.length, 2); assert.ok(br[0].y1 - br[0].y0 >= lay('\\frac{a}{b}').a + lay('\\frac{a}{b}').d); });
  test('matrix: cells sit in aligned columns and rows', () => {
    const m = lay('\\begin{matrix} a & \\text{wide} \\\\ \\text{long} & d \\end{matrix}'), f = s => m.ops.find(o => o.s === s);
    assert.ok(f('wide').x > f('a').x); assert.ok(f('long').y > f('a').y);
    const centre = o => o.x + measure(o.s, o.px) / 2; assert.ok(Math.abs(centre(f('a')) - centre(f('long'))) < 1e-9);       // a column is centred
  });
  test('spacing: relations get space around them, a leading minus does not', () => { assert.ok(lay('a=b').w > lay('a').w + lay('b').w + measure('=', 20)); assert.ok(lay('-a').w < lay('b-a').w); });
  test('functions are upright, single letters italic', () => { const s = lay('\\sin x'); assert.equal(s.ops.find(o => o.s === 'sin').it, false); assert.equal(s.ops.find(o => o.s === 'x').it, true); });
  test('size scales everything', () => { const a = lay('\\frac{x}{y}', 10), b = lay('\\frac{x}{y}', 20); assert.ok(Math.abs(b.w / a.w - 2) < 1e-9); assert.ok(Math.abs(b.a / a.a - 2) < 1e-9); });
  test('the quadratic formula lays out', () => {
    const q = lay('x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}'); assert.ok(q.w > 100); assert.match(texts(q), /x=|x/);
  });
});

describe('drawing', () => {
  const rec = () => { const calls = []; const c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : (...a) => { calls.push([k, ...a]); }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } }); return c; };
  test('every op kind draws without throwing, with every bracket', () => {
    for (const src of ['\\frac{a}{b}', '\\sqrt[3]{x}', '\\vec{v}\\hat{x}\\bar{y}\\tilde{z}\\dot{w}\\overline{abc}', ...['(', '[', '\\{', '|', '\\|', '\\langle', '\\lfloor', '\\lceil', '.'].map(b => `\\left${b} x \\right.`), ...[')', ']', '\\}', '|', '\\rangle', '\\rfloor', '\\rceil'].map(b => `\\left. x \\right${b}`), '\\begin{Bmatrix}a\\\\b\\end{Bmatrix}', '\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}', '\\begin{cases}a&b\\\\c&d\\end{cases}']) {
      const c = rec(); drawOps(c, lay(src), 10, 50, '#000', 'sans-serif'); assert.ok(c.calls.length > 0, src);
    }
  });
  test('text is drawn at the right place and colour', () => { const c = rec(); drawOps(c, lay('x'), 100, 200, '#123456', 'serif'); assert.deepEqual(c.calls.find(x => x[0] === 'fillText'), ['fillText', 'x', 100, 200]); assert.ok(c.calls.some(x => x[0] === 'set:fillStyle' && x[1] === '#123456')); });
});

describe('fuzz: random input never crashes, only TexError', () => {
  test('1500 random strings', () => {
    let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pieces = ['\\frac', '{', '}', '^', '_', '\\sqrt', '[', ']', '\\left', '\\right', '(', ')', '\\begin{pmatrix}', '\\end{pmatrix}', '&', '\\\\', 'x', '1', '+', '=', '\\sum', '\\alpha', '\\text', ' ', '\\', '$', '\\vec', '.', '|'];
    for (let n = 0; n < 1500; n++) {
      const s = Array.from({ length: 1 + Math.floor(rnd() * 14) }, () => pieces[Math.floor(rnd() * pieces.length)]).join('');
      try { const b = layout(parseTex(s), 18, measure); assert.ok(Number.isFinite(b.w) && Number.isFinite(b.a) && Number.isFinite(b.d), s); }
      catch (e) { assert.ok(e instanceof TexError, s + ' -> ' + e); }
    }
  });
  test('speed: a big formula lays out in a few milliseconds', () => {
    const src = Array(20).fill('\\frac{a_i^2}{\\sqrt{b+1}}').join('+'); assert.ok(src.length <= 600); const t = performance.now(); for (let i = 0; i < 20; i++) layout(parseTex(src), 18, measure); assert.ok(performance.now() - t < 1000);
  });
});
