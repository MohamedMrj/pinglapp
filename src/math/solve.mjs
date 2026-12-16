// Solving equations with steps, as taught in school. Exact: numbers are fractions of BigInts, so 1/3 stays 1/3.
//   solve('3x + 5 = 2x - 7')     -> { kind: 'linear', solutions: [{ exact: '-12', value: -12 }], steps: [...] }
//   solve('x^2 - 5x + 6 = 0')    -> quadratic, with the pq formula (Swedish schools) or the quadratic formula
// One unknown; both sides must be polynomials in it (x² · (x + 1), (2x − 1)/3 and decimals are fine; x in a denominator is not).
// Degree 3 and up are solved numerically. Every step is { rule, by?, tex, text } so the page can word it in any language.
import { parse, MathError } from './eval.mjs';

export class SolveError extends Error { constructor(message) { super(message); this.name = 'SolveError'; } }
export const MAX_DEGREE = 12;

// ---------------------------------------------------------------- exact fractions
const babs = a => (a < 0n ? -a : a);
const bgcd = (a, b) => { a = babs(a); b = babs(b); while (b) [a, b] = [b, a % b]; return a; };
export class Q {
  constructor(n, d = 1n) {
    if (d === 0n) throw new SolveError('division by zero');
    if (d < 0n) { n = -n; d = -d; }
    const g = bgcd(n, d) || 1n; this.n = n / g; this.d = d / g;
  }
  static of(x) {
    if (x instanceof Q) return x;
    if (typeof x === 'bigint') return new Q(x);
    if (!Number.isFinite(x)) throw new SolveError('number too large');
    // a decimal as written: 0.1 is 1/10, not the nearest binary fraction
    const s = String(x); let m;
    if ((m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(s))) {
      const frac = m[3] || '', e = Number(m[4] || 0) - frac.length, digits = BigInt(m[2] + frac) * (m[1] ? -1n : 1n);
      if (Math.abs(e) > 300) throw new SolveError('number too large');
      return e >= 0 ? new Q(digits * 10n ** BigInt(e)) : new Q(digits, 10n ** BigInt(-e));
    }
    throw new SolveError('bad number');
  }
  add(o) { o = Q.of(o); return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { o = Q.of(o); return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { o = Q.of(o); return new Q(this.n * o.n, this.d * o.d); }
  div(o) { o = Q.of(o); if (o.n === 0n) throw new SolveError('division by zero'); return new Q(this.n * o.d, this.d * o.n); }
  neg() { return new Q(-this.n, this.d); }
  isZero() { return this.n === 0n; }
  isOne() { return this.n === 1n && this.d === 1n; }
  sign() { return this.n > 0n ? 1 : this.n < 0n ? -1 : 0; }
  eq(o) { o = Q.of(o); return this.n === o.n && this.d === o.d; }
  num() { return Number(this.n) / Number(this.d); }
  // exact square root when numerator and denominator are perfect squares, else null
  sqrt() { if (this.n < 0n) return null; const a = isqrt(this.n), b = isqrt(this.d); return a * a === this.n && b * b === this.d ? new Q(a, b) : null; }
  text() { return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`; }
  tex() { if (this.d === 1n) return String(this.n); const s = this.n < 0n ? '-' : ''; return `${s}\\frac{${babs(this.n)}}{${this.d}}`; }
}
function isqrt(n) { if (n < 2n) return n; let x = BigInt(Math.floor(Math.sqrt(Number(n)))); while (x * x > n) x--; while ((x + 1n) * (x + 1n) <= n) x++; return x; }
const BIG = 10n ** 60n;
const guard = q => { if (babs(q.n) > BIG || q.d > BIG) throw new SolveError('numbers too large'); return q; };

// ---------------------------------------------------------------- polynomials: arrays of Q, index = power
const trim = p => { p = p.slice(); while (p.length > 1 && p[p.length - 1].isZero()) p.pop(); return p; };
const padd = (a, b) => trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] || new Q(0n)).add(b[i] || new Q(0n))));
const pneg = a => a.map(c => c.neg());
const pmul = (a, b) => {
  if (a.length + b.length - 2 > MAX_DEGREE) throw new SolveError('degree too high');
  const out = Array.from({ length: a.length + b.length - 1 }, () => new Q(0n));
  a.forEach((x, i) => b.forEach((y, j) => { out[i + j] = guard(out[i + j].add(x.mul(y))); }));
  return trim(out);
};
const deg = p => trim(p).length - 1;
const isConst = p => deg(p) === 0;
export const evalPoly = (p, x) => p.reduceRight((acc, c) => acc * x + c.num(), 0);
const evalQ = (p, x) => p.reduceRight((acc, c) => acc.mul(x).add(c), new Q(0n));

// a parsed expression → polynomial in `v` (other names are not allowed)
function toPoly(n, v) {
  switch (n.k) {
    case 'num': return [Q.of(n.v)];
    case 'var':
      if (n.name === v) return [new Q(0n), new Q(1n)];
      if (n.constant) throw new SolveError(`constant: ${n.name}`);
      throw new SolveError(`more than one unknown: ${n.name}`);
    case 'neg': return pneg(toPoly(n.v, v));
    case 'bin': {
      const a = toPoly(n.l, v), b = toPoly(n.r, v);
      if (n.op === '+') return padd(a, b);
      if (n.op === '-') return padd(a, pneg(b));
      if (n.op === '*') return pmul(a, b);
      if (n.op === '/') { if (!isConst(b)) throw new SolveError('unknown in a denominator'); return a.map(c => c.div(b[0])); }
      if (n.op === '^') {
        if (!isConst(b) || b[0].d !== 1n || b[0].n < 0n) throw new SolveError('only whole powers');
        const k = Number(b[0].n); if (k * deg(a) > MAX_DEGREE) throw new SolveError('degree too high');
        let out = [new Q(1n)]; for (let i = 0; i < k; i++) out = pmul(out, a); return out;
      }
    }
  }
  throw new SolveError(n.k === 'call' ? `function: ${n.name}` : 'not understood');
}

// ---------------------------------------------------------------- writing polynomials
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export function polyText(p, v = 'x', tex = false) {
  const parts = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i]; if (c.isZero()) continue;
    const a = c.sign() < 0 ? c.neg() : c, unit = i > 0 && a.isOne();
    const coef = unit ? '' : tex ? a.tex() : (a.d !== 1n && i > 0 ? `(${a.text()})` : a.text());
    const pow = i === 0 ? '' : i === 1 ? v : tex ? `${v}^{${i}}` : v + String(i).split('').map(d => SUP[d]).join('');
    parts.push({ neg: c.sign() < 0, s: coef + pow });
  }
  if (!parts.length) return '0';
  return parts.map((t, k) => (k === 0 ? (t.neg ? (tex ? '-' : '−') : '') : (t.neg ? (tex ? ' - ' : ' − ') : ' + ')) + t.s).join('');
}
const side = (p, v, tex) => polyText(p, v, tex);
const eqLine = (l, r, v) => ({ tex: `${side(l, v, true)} = ${side(r, v, true)}`, text: `${side(l, v)} = ${side(r, v)}` });
const qText = (q, tex) => (tex ? q.tex() : q.text()).replace(/^-/, tex ? '-' : '−');

// ---------------------------------------------------------------- solving
function guessVar(names) {
  if (names.length === 1) return names[0];
  for (const v of ['x', 'y', 't', 'n', 'z', 'a']) if (names.includes(v)) return v;
  return names[0] || 'x';
}
export function solve(src, opts = {}) {
  const text = String(src == null ? '' : src).trim();
  if (text.length > 400) throw new SolveError('too long');
  const sides = text.split(/=/);
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) throw new SolveError(sides.length > 2 ? 'more than one "="' : 'no "="');
  let L, R;
  try { L = parse(sides[0]); R = parse(sides[1]); } catch (e) { if (e instanceof MathError) throw new SolveError('not understood: ' + e.message); throw e; }
  const names = [...new Set([...L.vars, ...R.vars])], v = opts.variable || guessVar(names);
  const lp = toPoly(L.ast, v), rp = toPoly(R.ast, v), pq = opts.method !== 'formula';
  const steps = [], step = (rule, l, r, extra = {}) => {
    const st = Object.assign({ rule }, eqLine(l, r, v), extra), prev = steps[steps.length - 1];
    if (prev && st.text && norm(prev.text) === norm(st.text)) return;          // a line that only repeats the one before is left out
    steps.push(st);
  };
  step('start', lp, rp, { tex: texOf(sides[0]) + ' = ' + texOf(sides[1]), text: text.replace(/\s*=\s*/, ' = ') });
  // "simplify" only when expanding changed something, not just how it is written (x^2 → x², - → −)
  const same = (a, b) => norm(a) === norm(b);
  if (!same(eqLine(lp, rp, v).text, text)) step('simplify', lp, rp);
  const all = padd(lp, pneg(rp)), d = deg(all), rightZero = deg(rp) === 0 && rp[0].isZero();
  const result = { variable: v, kind: d <= 0 ? 'none' : d === 1 ? 'linear' : d === 2 ? 'quadratic' : 'higher', steps, solutions: [], degree: Math.max(0, d) };

  if (d <= 0) {
    // no unknown left: true for every value, or never
    const ok = all[0].isZero(); step(ok ? 'always' : 'never', [all[0]], [new Q(0n)]);
    result.kind = ok ? 'identity' : 'contradiction'; return result;
  }
  if (d === 1) {
    // ax + b = cx + e: unknowns to the left, numbers to the right, then divide
    let l = lp.slice(), r = rp.slice();
    // "5 = 2x + 1": turn it round first, so the unknown ends up on the left with its own sign
    if (deg(l) < 1 && deg(r) === 1) { [l, r] = [r, l]; step('swap', l, r); }
    const rx = r[1] || new Q(0n);
    if (!rx.isZero()) { l = padd(l, [new Q(0n), rx.neg()]); r = padd(r, [new Q(0n), rx.neg()]); step(rx.sign() > 0 ? 'sub' : 'add', l, r, by(rx.sign() > 0 ? rx : rx.neg(), v, 1)); }
    const lc = l[0] || new Q(0n);
    if (!lc.isZero()) { l = padd(l, [lc.neg()]); r = padd(r, [lc.neg()]); step(lc.sign() > 0 ? 'sub' : 'add', l, r, by(lc.sign() > 0 ? lc : lc.neg(), v, 0)); }
    const a = l[1];
    if (!a.isOne()) { const x = r[0].div(a); step(a.eq(-1) ? 'negate' : 'div', [new Q(0n), new Q(1n)], [x], by(a, v, 0)); r = [x]; }
    const x = r[0];
    result.solutions = [{ exact: x.text(), tex: x.tex(), value: x.num() }];
    step('check', [], [], check(lp, rp, x, v));
    return result;
  }
  if (d === 2) {
    let [c, b, a] = all;
    if (!rightZero && !b.isZero()) step('zero', all, [new Q(0n)]);
    if (b.isZero()) {
      // ax² + c = 0  →  x² = −c/a  →  x = ±√(−c/a)
      const k = c.neg().div(a);
      step('isolate', [new Q(0n), new Q(0n), new Q(1n)], [k]);
      if (k.sign() < 0) { step('noreal', [], [], { tex: `${v}^{2} = ${k.tex()} < 0`, text: `${v}² = ${qText(k)} < 0` }); return result; }
      const s = k.sqrt();
      const [out, m] = s ? [s, 1n] : surd(k), rt = s ? s.tex() : surdTex(out, m), rx = s ? s.text() : surdText(out, m);
      result.solutions = s ? uniq([s.neg(), s].map(z => ({ exact: z.text(), tex: z.tex(), value: z.num() }))) : [-1, 1].map(sg => ({ exact: (sg < 0 ? '-' : '') + rx, tex: (sg < 0 ? '-' : '') + rt, value: sg * Math.sqrt(k.num()) }));
      step('root', [], [], { tex: `${v} = \\pm ${rt}`, text: `${v} = ±${rx}` });
      return result;
    }
    if (c.isZero()) {
      // ax² + bx = 0  →  x(ax + b) = 0  →  x = 0 or x = −b/a
      const z = b.neg().div(a);
      step('factor', [], [], { tex: `${v}(${polyText([b, a], v, true)}) = 0`, text: `${v}(${polyText([b, a], v)}) = 0` });
      result.solutions = [new Q(0n), z].sort((p, q) => p.num() - q.num()).map(x => ({ exact: x.text(), tex: x.tex(), value: x.num() }));
      step('zeroprod', [], [], { tex: `${v} = 0 \\quad \\text{or} \\quad ${v} = ${z.tex()}`, text: `${v} = 0  or  ${v} = ${qText(z)}` });
      return result;
    }
    if (pq) {
      // pq formula: x² + px + q = 0  →  x = −p/2 ± √((p/2)² − q)
      if (!a.isOne()) { b = b.div(a); c = c.div(a); step('div', [c, b, new Q(1n)], [new Q(0n)], by(a, v, 0)); }
      const h = b.div(2).neg(), D = h.mul(h).sub(c);
      step('pq', [], [], { p: b.text(), q: c.text(), tex: `${v} = ${h.tex()} \\pm \\sqrt{\\left(${h.tex()}\\right)^{2} - ${paren(c)}}`, text: `${v} = ${qText(h)} ± √((${qText(h)})² − ${paren(c, false)})` });
      return finishRoots(result, step, v, h, D, new Q(1n), 'pqd');
    }
    // the quadratic formula: x = (−b ± √(b² − 4ac)) / 2a
    const D = b.mul(b).sub(a.mul(c).mul(4));
    step('formula', [], [], { a: a.text(), b: b.text(), c: c.text(), tex: `${v} = \\frac{-${paren(b)} \\pm \\sqrt{${paren(b)}^{2} - 4 \\cdot ${paren(a)} \\cdot ${paren(c)}}}{2 \\cdot ${paren(a)}}`, text: `${v} = (−${paren(b, false)} ± √(${paren(b, false)}² − 4·${paren(a, false)}·${paren(c, false)})) / (2·${paren(a, false)})` });
    return finishRoots(result, step, v, b.neg().div(a.mul(2)), D, new Q(1n).div(a.mul(2)), 'disc');
  }
  // degree 3 and up: numbers, found where the sign changes (and at double roots), refined by bisection
  if (!rightZero) step('zero', all, [new Q(0n)]);
  result.solutions = numericRoots(all).map(x => ({ exact: null, value: x }));
  step('numeric', [], [], { tex: '', text: '' });
  return result;
}
const paren = (q, tex = true) => { const s = tex ? q.tex() : q.text(); return q.sign() < 0 ? `(${tex ? s : s.replace(/^-/, '−')})` : s; };
const by = (q, v, power) => ({ by: { tex: polyText(power ? [new Q(0n), q] : [q], v, true), text: polyText(power ? [new Q(0n), q] : [q], v) } });
const uniq = list => list.filter((s, i) => list.findIndex(t => t.exact === s.exact) === i);
// x = h ± k·√D, D the discriminant (k = 1 for pq, 1/2a for the formula with h = −b/2a)
function finishRoots(result, step, v, h, D, k, rule) {
  step(rule, [], [], { d: D.text(), tex: `D = ${D.tex()}`, text: `D = ${qText(D)}` });
  if (D.sign() < 0) { step('noreal', [], [], { tex: `D < 0`, text: `D < 0` }); return result; }
  const s = D.sqrt();
  if (s) {
    const roots = uniq([h.sub(k.mul(s)), h.add(k.mul(s))].sort((p, q) => p.num() - q.num()).map(x => ({ exact: x.text(), tex: x.tex(), value: x.num() })));
    result.solutions = roots;
    if (roots.length === 1) step('double', [], [], { tex: `${v} = ${roots[0].tex}`, text: `${v} = ${roots[0].exact.replace(/^-/, '−')}` });
    else step('roots', [], [], { tex: roots.map((r, i) => `${v}_{${i + 1}} = ${r.tex}`).join(' \\quad '), text: roots.map((r, i) => `${v}${['₁', '₂'][i]} = ${r.exact.replace(/^-/, '−')}`).join(',  ') });
  } else {
    // simplify √D·k to (a/b)√m with m square-free
    const [out, m] = surd(D.mul(k).mul(k)), hs = h.isZero() ? '' : h.tex() + ' ', ht = h.isZero() ? '' : qText(h) + ' ';
    const rt = surdTex(out, m), rx = surdText(out, m);
    result.solutions = [-1, 1].map(sg => ({ exact: `${h.isZero() ? (sg < 0 ? '-' : '') : h.text() + (sg < 0 ? ' - ' : ' + ')}${rx}`, tex: `${h.isZero() ? (sg < 0 ? '-' : '') : hs + (sg < 0 ? '- ' : '+ ')}${rt}`, value: h.num() + sg * Math.sqrt(D.num()) * k.num() }));
    step('roots', [], [], { tex: `${v} = ${hs}\\pm ${rt}`, text: `${v} = ${ht}± ${rx}`, approx: result.solutions.map(s2 => s2.value) });
  }
  return result;
}
// (p/q)·√m written so it can't be misread: "√2", "3√2", "√2/2", "3√2/4"
const surdText = (c, m) => `${c.n === 1n ? '' : c.n}√${m}${c.d === 1n ? '' : '/' + c.d}`;
const surdTex = (c, m) => { const top = `${c.n === 1n ? '' : c.n}\\sqrt{${m}}`; return c.d === 1n ? top : `\\frac{${top}}{${c.d}}`; };
// √q = out·√m with m a square-free whole number (q ≥ 0)
function surd(q) {
  // √(n/d) = √(n·d)/d
  let r = q.n * q.d, out = 1n;
  for (let f = 2n; f * f <= r && f < 100000n; f++) while (r % (f * f) === 0n) { r /= f * f; out *= f; }
  return [new Q(out, q.d), r];
}
function check(lp, rp, x, v) {
  const a = evalQ(lp, x), b = evalQ(rp, x);
  return { ok: a.eq(b), tex: `VL = ${a.tex()}, \\; HL = ${b.tex()}`, text: `${qText(a)} = ${qText(b)}`, left: a.text(), right: b.text() };
}
// Real roots of a polynomial, numerically: candidates from sign changes on a fine grid within the Cauchy bound,
// plus local minima of |p| that touch zero (double roots). Sorted, duplicates removed.
export function numericRoots(p) {
  p = trim(p); const n = deg(p); if (n < 1) return [];
  const lead = Math.abs(p[n].num()), bound = 1 + Math.max(...p.slice(0, n).map(c => Math.abs(c.num()) / lead));
  const f = x => evalPoly(p, x), N = 4000, out = [];
  let px = -bound, py = f(px);
  for (let i = 1; i <= N; i++) {
    const x = -bound + 2 * bound * i / N, y = f(x);
    if (py === 0) out.push(px);
    else if (py * y < 0) { let a = px, b = x, fa = py; for (let k = 0; k < 200; k++) { const m = (a + b) / 2, fm = f(m); if (fm === 0) { a = b = m; break; } if (fa * fm < 0) b = m; else { a = m; fa = fm; } } out.push((a + b) / 2); }
    px = x; py = y;
  }
  if (py === 0) out.push(px);
  // double roots: where the derivative changes sign and p is (almost) zero
  const dp = p.slice(1).map((c, i) => c.mul(i + 1));
  if (dp.length > 1) for (const x of numericRoots(dp)) if (Math.abs(f(x)) < 1e-9 * Math.max(1, ...p.map(c => Math.abs(c.num())))) out.push(x);
  out.sort((a, b) => a - b);
  return out.filter((x, i) => i === 0 || Math.abs(x - out[i - 1]) > 1e-7 * Math.max(1, Math.abs(x))).map(x => (Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x));
}
const norm = s => String(s).replace(/\s+/g, '').replace(/\*\*/g, '^').replace(/[*·]/g, '').replace(/[−–]/g, '-').replace(/\^(\d)/g, (_, d) => SUP[d]).replace(/,(?=\d)/g, '.');
// the user's own text as TeX (multiplication signs and powers made readable)
function texOf(s) {
  return String(s).trim().replace(/\*\*/g, '^').replace(/\s*\*\s*/g, ' \\cdot ').replace(/·/g, ' \\cdot ').replace(/−/g, '-').replace(/\^(\d+)/g, '^{$1}').replace(/√/g, '\\sqrt ');
}
