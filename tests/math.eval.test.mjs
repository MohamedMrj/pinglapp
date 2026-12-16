// The Math pack's expression engine: correctness, edge cases and safety.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate as ev, compile, parse, fmt, toFraction, MathError, MAX_LENGTH } from '../src/math/eval.mjs';

const near = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

describe('arithmetic and precedence', () => {
  test('basics', () => {
    assert.equal(ev('1+2*3'), 7); assert.equal(ev('(1+2)*3'), 9); assert.equal(ev('10/4'), 2.5); assert.equal(ev('7-2-1'), 4);
    assert.equal(ev('2^3^2'), 512); assert.equal(ev('-2^2'), -4); assert.equal(ev('2^-1'), 0.5); assert.equal(ev('(-2)^2'), 4);
    assert.equal(ev('8/2/2'), 2); assert.equal(ev('2*-3'), -6); assert.equal(ev('--3'), 3); assert.equal(ev('+4'), 4);
  });
  test('unicode operators and ** ', () => {
    assert.equal(ev('6 × 7'), 42); assert.equal(ev('8 ÷ 2'), 4); assert.equal(ev('5 − 2'), 3); assert.equal(ev('2**3'), 8); assert.equal(ev('3·3'), 9);
  });
  test('percent and factorial', () => { assert.equal(ev('50%'), 0.5); assert.equal(ev('200*15%'), 30); assert.equal(ev('5!'), 120); assert.equal(ev('0!'), 1); assert.equal(ev('3!+1'), 7); });
  test('division by zero and overflow are numbers, not crashes', () => {
    assert.equal(ev('1/0'), Infinity); assert.equal(ev('-1/0'), -Infinity); assert.ok(Number.isNaN(ev('0/0'))); assert.ok(Number.isNaN(ev('sqrt(-1)')));
    assert.equal(ev('171!'), Infinity); assert.equal(ev('10^400'), Infinity);
  });
});

describe('implicit multiplication and names', () => {
  test('products', () => {
    assert.equal(ev('2x', { x: 3 }), 6); assert.equal(ev('2(x+1)', { x: 3 }), 8); assert.equal(ev('(x+1)(x-1)', { x: 3 }), 8);
    assert.equal(ev('xy', { x: 2, y: 5 }), 10); assert.equal(ev('3xy', { x: 2, y: 5 }), 30); near(ev('2pi'), 2 * Math.PI); near(ev('2π'), 2 * Math.PI);
    assert.equal(ev('x(x+1)', { x: 2 }), 6);
  });
  test('two numbers in a row is an error, not a product', () => assert.throws(() => ev('2 3'), MathError));
  test('multi-digit variable names stay whole', () => assert.equal(ev('x1+x2', { x1: 1, x2: 2 }), 3));
  test('a variable named like a constant wins', () => { assert.equal(ev('e', { e: 5 }), 5); near(ev('e'), Math.E); });
  test('unknown variable throws a MathError', () => assert.throws(() => ev('q+1'), /unknown variable "q"/));
  test('case: functions are case-insensitive, variables are not', () => { assert.equal(ev('SQRT(9)'), 3); assert.throws(() => ev('X', { x: 1 }), MathError); });
});

describe('functions', () => {
  test('common', () => {
    near(ev('sin(pi/2)'), 1); near(ev('cos(0)'), 1); near(ev('atan(1)'), Math.PI / 4); assert.equal(ev('sqrt(16)'), 4); assert.equal(ev('abs(-3)'), 3);
    assert.equal(ev('|-3|'), 3); assert.equal(ev('|x-5|', { x: 2 }), 3); near(ev('ln(e)'), 1); assert.equal(ev('log(1000)'), 3); near(ev('log(8; 2)'), 3); near(ev('log(8, 2)'), 3);
    assert.equal(ev('max(1; 5; 3)'), 5); assert.equal(ev('min(4, 2)'), 2); assert.equal(ev('mod(-1; 5)'), 4); assert.equal(ev('gcd(12; 18)'), 6); assert.equal(ev('lcm(4; 6)'), 12);
    assert.equal(ev('nCr(5; 2)'), 10); assert.equal(ev('nPr(5; 2)'), 20); assert.equal(ev('round(2.567; 2)'), 2.57); assert.equal(ev('round(2.5)'), 3); assert.equal(ev('floor(-1.5)'), -2);
  });
  test('function without parentheses', () => { assert.equal(ev('sqrt 9'), 3); assert.equal(ev('√9'), 3); assert.equal(ev('√(9+16)'), 5); near(ev('sinx', { x: 0 }), 0); });
  test('degrees mode', () => {
    near(ev('sin(30)', {}, { angle: 'deg' }), 0.5); near(ev('asin(0.5)', {}, { angle: 'deg' }), 30); near(ev('atan2(1; 1)', {}, { angle: 'deg' }), 45);
    near(ev('sin(30)'), Math.sin(30));
  });
  test('wrong number of arguments', () => { assert.throws(() => ev('sin()'), MathError); assert.throws(() => ev('sin(1; 2)'), MathError); assert.throws(() => ev('pow(1)'), MathError); });
  test('factorial of non-integers and negatives is an error', () => { assert.throws(() => ev('(-1)!'), MathError); assert.throws(() => ev('2.5!'), MathError); });
});

describe('numbers: decimal comma and scientific', () => {
  test('both decimal signs', () => { assert.equal(ev('3,5+1'), 4.5); assert.equal(ev('3.5+1'), 4.5); assert.equal(ev('.5*2'), 1); assert.equal(ev('0,25*4'), 1); });
  test('argument comma needs a space or a semicolon', () => { assert.equal(ev('max(1, 2)'), 2); assert.equal(ev('max(1;2)'), 2); assert.equal(ev('max(1,2)'), 1.2); });
  test('scientific', () => { assert.equal(ev('1e3'), 1000); assert.equal(ev('2.5e-2'), 0.025); assert.equal(ev('2e'), 2 * Math.E); });
});

describe('errors and limits', () => {
  test('syntax errors are MathErrors with a position', () => {
    for (const bad of ['', '   ', '1+', '(1', '1)', '1 + * 2', '2 $ 3', 'sin(', '|1', '1 2', '()'])
      assert.throws(() => ev(bad), e => e instanceof MathError, JSON.stringify(bad));
    try { ev('1 + $'); } catch (e) { assert.equal(e.pos, 4); }
  });
  test('length and depth limits', () => {
    assert.throws(() => ev('1+'.repeat(MAX_LENGTH)), /too long/);
    assert.throws(() => ev('('.repeat(500) + '1' + ')'.repeat(500)), /nested too deeply/);
    assert.throws(() => ev('-'.repeat(500) + '1'), /nested too deeply/);
  });
  test('non-string input', () => { assert.throws(() => ev(null), MathError); assert.throws(() => ev(undefined), MathError); });
});

describe('safety: text never becomes code', () => {
  test('property and prototype names are not reachable', () => {
    for (const bad of ['constructor', '__proto__', 'toString', 'process', 'globalThis', 'this', 'alert(1)', 'x.y', 'a[0]', '`1`', 'import("x")', 'fetch'])
      assert.throws(() => ev(bad, {}), e => e instanceof MathError, bad);
    assert.throws(() => ev('constructor', {}), /unknown variable/);
    assert.throws(() => ev('hasOwnProperty', {}), MathError);
  });
  test('inherited keys on the environment are ignored', () => {
    assert.throws(() => ev('toString', {}), MathError);
    const env = Object.create({ x: 9 }); assert.throws(() => ev('x', env), MathError);
  });
  test('non-number values in the environment are ignored', () => assert.throws(() => ev('x', { x: '1' }), MathError));
});

describe('compile', () => {
  test('compiled functions can be reused and report their variables', () => {
    const f = compile('a*x^2 + b'); assert.deepEqual(f.vars.sort(), ['a', 'b', 'x']);
    assert.equal(f({ a: 2, b: 1, x: 3 }), 19); assert.equal(f({ a: 1, b: 0, x: -2 }), 4);
  });
  test('parse once, compile from the tree', () => { const t = parse('x+1'); assert.equal(compile(t)({ x: 1 }), 2); });
  test('plotting speed: 100k evaluations', () => { const f = compile('sin(x)/x + x^2'); const t = performance.now(); let s = 0; for (let i = 1; i <= 100000; i++) s += f({ x: i / 1000 }); assert.ok(Number.isFinite(s)); assert.ok(performance.now() - t < 1500); });
});

describe('showing numbers', () => {
  test('float noise is hidden', () => { assert.equal(fmt(0.1 + 0.2), '0.3'); assert.equal(fmt(1 / 3), '0.333333333333'); assert.equal(fmt(100), '100'); assert.equal(fmt(-0.5), '−0.5'); });
  test('Swedish decimal comma', () => { assert.equal(fmt(2.5, { locale: 'sv' }), '2,5'); assert.equal(fmt(NaN, { locale: 'sv' }), 'odefinierat'); });
  test('specials and extremes', () => { assert.equal(fmt(Infinity), '∞'); assert.equal(fmt(-Infinity), '−∞'); assert.equal(fmt(0), '0'); assert.equal(fmt(-0), '0'); assert.match(fmt(1e30), /10\^30/); assert.match(fmt(1e-12), /10\^-12/); });
  test('fractions', () => {
    assert.deepEqual(toFraction(0.75), { n: 3, d: 4 }); assert.deepEqual(toFraction(-2.5), { n: -5, d: 2 }); assert.deepEqual(toFraction(1 / 3), { n: 1, d: 3 });
    assert.deepEqual(toFraction(4), { n: 4, d: 1 }); assert.equal(toFraction(Math.PI), null); assert.equal(toFraction(NaN), null); assert.equal(toFraction(Infinity), null);
  });
});
