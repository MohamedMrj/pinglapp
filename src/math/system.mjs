// Systems of linear equations, solved by elimination with exact fractions and every row operation shown.
//   solveSystem(['2x + 3y = 7', 'x - y = 1'])
//     -> { kind: 'unique', vars: ['x', 'y'], solution: { x: '2', y: '1' }, steps: [{ rule, rows tex/text, … }] }
// Each equation must be linear (numbers times unknowns, brackets and fractions allowed). Up to 6 equations and 6 unknowns.
import { parse, MathError } from './eval.mjs';
import { Q, SolveError } from './solve.mjs';

export const MAX_EQS = 6, MAX_VARS = 6;
const ZERO = () => new Q(0n);

// ---------------------------------------------------------------- linear forms: { c: { name: Q }, k: Q } meaning Σ c·name + k
const lin = (c = {}, k = ZERO()) => ({ c, k });
const ladd = (a, b) => { const c = { ...a.c }; for (const [n, q] of Object.entries(b.c)) c[n] = (c[n] || ZERO()).add(q); return lin(c, a.k.add(b.k)); };
const lscale = (a, q) => lin(Object.fromEntries(Object.entries(a.c).map(([n, x]) => [n, x.mul(q)])), a.k.mul(q));
const isNum = a => Object.values(a.c).every(q => q.isZero());
function toLin(n) {
  switch (n.k) {
    case 'num': return lin({}, Q.of(n.v));
    case 'var': if (n.constant) throw new SolveError(`constant: ${n.name}`); return lin({ [n.name]: new Q(1n) });
    case 'neg': return lscale(toLin(n.v), new Q(-1n));
    case 'bin': {
      const a = toLin(n.l), b = toLin(n.r);
      if (n.op === '+') return ladd(a, b);
      if (n.op === '-') return ladd(a, lscale(b, new Q(-1n)));
      if (n.op === '*') { if (isNum(a)) return lscale(b, a.k); if (isNum(b)) return lscale(a, b.k); throw new SolveError('not linear'); }
      if (n.op === '/') { if (!isNum(b)) throw new SolveError('unknown in a denominator'); return lscale(a, new Q(1n).div(b.k)); }
      if (n.op === '^') {
        if (!isNum(b) || b.k.d !== 1n) throw new SolveError('not linear');
        const e = Number(b.k.n);
        if (e === 1) return a; if (!isNum(a)) throw new SolveError('not linear');
        if (Math.abs(e) > 64) throw new SolveError('numbers too large');
        let r = new Q(1n); for (let i = 0; i < Math.abs(e); i++) r = r.mul(a.k); return lin({}, e < 0 ? new Q(1n).div(r) : r);
      }
    }
  }
  throw new SolveError(n.k === 'call' ? `function: ${n.name}` : 'not understood');
}

// one equation as a row: coefficients in the order of `vars`, and the right-hand side
function parseEquation(src) {
  const s = String(src).trim(), sides = s.split('=');
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) throw new SolveError(sides.length > 2 ? 'more than one "="' : 'no "="');
  let l, r;
  try { l = toLin(parse(sides[0]).ast); r = toLin(parse(sides[1]).ast); } catch (e) { if (e instanceof MathError) throw new SolveError('not understood: ' + e.message); throw e; }
  const all = ladd(l, lscale(r, new Q(-1n)));          // Σ c·x + k = 0  →  Σ c·x = −k
  return { c: all.c, rhs: all.k.neg(), src: s };
}
const ORDER = ['x', 'y', 'z', 'w', 'a', 'b', 'c', 'd'];
const sortVars = vs => [...vs].sort((a, b) => { const i = ORDER.indexOf(a), j = ORDER.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b); });

// ---------------------------------------------------------------- writing rows
function rowText(row, vars, tex) {
  const parts = [];
  row.c.forEach((q, i) => {
    if (q.isZero()) return;
    const a = q.sign() < 0 ? q.neg() : q, coef = a.isOne() ? '' : tex ? a.tex() : (a.d !== 1n ? `(${a.text()})` : a.text());
    parts.push({ neg: q.sign() < 0, s: coef + vars[i] });
  });
  const left = parts.length ? parts.map((t, k) => (k === 0 ? (t.neg ? (tex ? '-' : '−') : '') : (t.neg ? (tex ? ' - ' : ' − ') : ' + ')) + t.s).join('') : '0';
  const right = tex ? row.rhs.tex() : row.rhs.text().replace(/^-/, '−');
  return `${left} = ${right}`;
}
const systemTex = (rows, vars) => rows.length === 1 ? rowText(rows[0], vars, true) : `\\begin{cases} ${rows.map(r => rowText(r, vars, true)).join(' \\\\ ')} \\end{cases}`;
const systemText = (rows, vars) => rows.map(r => rowText(r, vars, false)).join('  |  ');
const qt = q => q.text().replace(/^-/, '−');

// ---------------------------------------------------------------- solving
export function solveSystem(equations) {
  const list = (Array.isArray(equations) ? equations : String(equations || '').split(/\r?\n|;(?![^(]*\))/)).map(s => String(s).trim()).filter(Boolean);
  if (!list.length) throw new SolveError('no equations');
  if (list.length > MAX_EQS) throw new SolveError('too many equations');
  if (list.some(s => s.length > 300)) throw new SolveError('too long');
  const parsed = list.map((s, i) => { try { return parseEquation(s); } catch (e) { if (e instanceof SolveError) { e.message = `equation ${i + 1}: ${e.message}`; } throw e; } });
  const vars = sortVars(new Set(parsed.flatMap(p => Object.entries(p.c).filter(([, q]) => !q.isZero()).map(([n]) => n))));
  if (vars.length > MAX_VARS) throw new SolveError('too many unknowns');
  if (!vars.length) throw new SolveError('no unknowns');
  let rows = parsed.map(p => ({ c: vars.map(v => p.c[v] || ZERO()), rhs: p.rhs }));
  const steps = [], snap = (rule, extra = {}) => steps.push(Object.assign({ rule, tex: systemTex(rows, vars), text: systemText(rows, vars) }, extra));
  steps.push({ rule: 'start', tex: list.length === 1 ? list[0] : `\\begin{cases} ${list.map(texOf).join(' \\\\ ')} \\end{cases}`, text: list.join('  |  ') });
  if (systemText(rows, vars).replace(/\s/g, '') !== list.join('|').replace(/\s/g, '').replace(/-/g, '−')) snap('tidy');
  // Gauss–Jordan: for each unknown pick a pivot row (a ±1 coefficient when there is one, to keep fractions small)
  const n = rows.length, pivots = []; let r = 0;
  for (let col = 0; col < vars.length && r < n; col++) {
    let p = -1;
    for (let i = r; i < n; i++) if (!rows[i].c[col].isZero() && (p < 0 || (rows[i].c[col].isOne() || rows[i].c[col].neg().isOne()) && !(rows[p].c[col].isOne() || rows[p].c[col].neg().isOne()))) p = i;
    if (p < 0) continue;
    if (p !== r) { [rows[p], rows[r]] = [rows[r], rows[p]]; snap('swap', { a: r + 1, b: p + 1 }); }
    const piv = rows[r].c[col];
    if (!piv.isOne()) { const k = new Q(1n).div(piv); rows[r] = scaleRow(rows[r], k); snap('scale', { row: r + 1, by: k.tex(), byText: qt(k) }); }
    for (let i = 0; i < n; i++) {
      if (i === r || rows[i].c[col].isZero()) continue;
      const k = rows[i].c[col];
      rows[i] = { c: rows[i].c.map((q, j) => q.sub(k.mul(rows[r].c[j]))), rhs: rows[i].rhs.sub(k.mul(rows[r].rhs)) };
      snap('elim', { row: i + 1, from: r + 1, by: k.tex(), byText: qt(k), sign: k.sign() });
    }
    pivots.push(col); r++;
  }
  const result = { vars, steps, kind: 'unique', solution: null, free: [] };
  // a row 0 = c (c ≠ 0) means no solution; 0 = 0 rows are dropped
  const bad = rows.find(row => row.c.every(q => q.isZero()) && !row.rhs.isZero());
  if (bad) { steps.push({ rule: 'never', tex: `0 = ${bad.rhs.tex()}`, text: `0 = ${qt(bad.rhs)}` }); result.kind = 'none'; return result; }
  const before = rows.length; rows = rows.filter(row => !row.c.every(q => q.isZero()));
  if (rows.length < before) snap('drop');
  if (pivots.length < vars.length) {
    // infinitely many: the unknowns without a pivot are free; the others are given in terms of them
    result.kind = 'infinite';
    result.free = vars.filter((_, i) => !pivots.includes(i));
    result.general = Object.fromEntries(pivots.map((col, i) => [vars[col], general(rows[i], col, vars)]));
    steps.push({ rule: 'infinite', free: result.free, tex: `\\begin{cases} ${pivots.map((col, i) => `${vars[col]} = ${general(rows[i], col, vars, true)}`).concat(result.free.map(f => `${f} \\in \\mathbb{R}`)).join(' \\\\ ')} \\end{cases}`, text: pivots.map((col, i) => `${vars[col]} = ${general(rows[i], col, vars)}`).join(', ') });
    return result;
  }
  result.solution = Object.fromEntries(pivots.map((col, i) => [vars[col], rows[i].rhs.text()]));
  result.values = Object.fromEntries(pivots.map((col, i) => [vars[col], rows[i].rhs.num()]));
  steps.push({ rule: 'answer', tex: vars.map((v, i) => `${v} = ${rows[i].rhs.tex()}`).join(', \\; '), text: vars.map((v, i) => `${v} = ${qt(rows[i].rhs)}`).join(', ') });
  // check: put the answer back into every equation
  const val = Object.fromEntries(vars.map((v, i) => [v, rows[i].rhs]));
  const ok = parsed.every(p => vars.reduce((s, v) => s.add((p.c[v] || ZERO()).mul(val[v])), ZERO()).eq(p.rhs));
  steps.push({ rule: 'check', ok, tex: '', text: '' });
  return result;
}
const scaleRow = (row, k) => ({ c: row.c.map(q => q.mul(k)), rhs: row.rhs.mul(k) });
// "x = 3 − 2z" from a reduced row
function general(row, col, vars, tex = false) {
  const parts = [{ neg: row.rhs.sign() < 0, s: tex ? (row.rhs.sign() < 0 ? row.rhs.neg() : row.rhs).tex() : (row.rhs.sign() < 0 ? row.rhs.neg() : row.rhs).text(), zero: row.rhs.isZero() }];
  row.c.forEach((q, j) => {
    if (j === col || q.isZero()) return;
    const m = q.neg(), a = m.sign() < 0 ? m.neg() : m;
    parts.push({ neg: m.sign() < 0, s: (a.isOne() ? '' : tex ? a.tex() : a.d !== 1n ? `(${a.text()})` : a.text()) + vars[j] });
  });
  const used = parts.filter(p => !p.zero);
  if (!used.length) return '0';
  return used.map((p, k) => (k === 0 ? (p.neg ? (tex ? '-' : '−') : '') : (p.neg ? (tex ? ' - ' : ' − ') : ' + ')) + p.s).join('');
}
function texOf(s) {
  return String(s).trim().replace(/\*\*/g, '^').replace(/\s*\*\s*/g, ' \\cdot ').replace(/·/g, ' \\cdot ').replace(/−/g, '-').replace(/\^(\d+)/g, '^{$1}');
}
