// Safe maths expression engine for the Math pack. No eval, no Function: text is tokenised, parsed to a tree and
// compiled to closures, so an expression from a shared board can compute but never run code.
//   evaluate('2x + 1', { x: 3 })        -> 7
//   compile('sin(x)/x', { angle: 'rad' })(vars) -> number   (compile once, call many times: used for plotting)
// Accepts: + - * / ^ (and ** × · ÷ −), implicit multiplication (2x, 2(x+1), (a)(b), 2pi), %, !, √, π, |x| via abs(),
// functions below, constants pi e tau phi. Decimal comma ("3,5") when a comma sits between digits; arguments are
// separated by ";" or by a comma followed by a space ("max(1; 2)", "max(1, 2)").
export class MathError extends Error { constructor(message, pos = -1) { super(message); this.name = 'MathError'; this.pos = pos; } }

export const MAX_LENGTH = 2000, MAX_DEPTH = 120;
const CONSTS = { pi: Math.PI, 'π': Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 };

const gcd = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a; };
function fact(n) {
  if (!Number.isInteger(n) || n < 0) throw new MathError('factorial needs a whole number ≥ 0');
  if (n > 170) return Infinity;
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
function ncr(n, k) {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0) throw new MathError('nCr needs whole numbers ≥ 0');
  if (k > n) return 0;
  k = Math.min(k, n - k); let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return Math.round(r);
}
// [function, arity or [min, max], isTrig(argument or result in angle units)]
const FUNCS = {
  sin: [Math.sin, 1, 'in'], cos: [Math.cos, 1, 'in'], tan: [Math.tan, 1, 'in'],
  asin: [Math.asin, 1, 'out'], acos: [Math.acos, 1, 'out'], atan: [Math.atan, 1, 'out'], atan2: [Math.atan2, 2, 'out'],
  sinh: [Math.sinh, 1], cosh: [Math.cosh, 1], tanh: [Math.tanh, 1],
  sqrt: [Math.sqrt, 1], cbrt: [Math.cbrt, 1], abs: [Math.abs, 1], exp: [Math.exp, 1], ln: [Math.log, 1], log2: [Math.log2, 1],
  log: [(x, b) => b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b), [1, 2]],
  floor: [Math.floor, 1], ceil: [Math.ceil, 1], round: [(x, d = 0) => { const k = 10 ** d; return Math.round(x * k + Number.EPSILON * Math.sign(x)) / k; }, [1, 2]],
  trunc: [Math.trunc, 1], sign: [Math.sign, 1], min: [Math.min, [1, 50]], max: [Math.max, [1, 50]], pow: [Math.pow, 2],
  mod: [(a, b) => ((a % b) + b) % b, 2], fact: [fact, 1], gcd: [gcd, 2], lcm: [(a, b) => a && b ? Math.abs(Math.round(a) * Math.round(b)) / gcd(a, b) : 0, 2],
  ncr: [ncr, 2], npr: [(n, k) => ncr(n, k) * fact(k), 2], hypot: [Math.hypot, [1, 50]], deg: [x => x * 180 / Math.PI, 1], rad: [x => x * Math.PI / 180, 1],
};
export const FUNCTION_NAMES = Object.keys(FUNCS);

// ---------------------------------------------------------------- tokens
const NAMES = [...Object.keys(FUNCS), 'pi', 'tau', 'phi'].sort((x, y) => y.length - x.length);
function splitWord(w) {
  const out = []; let i = 0;
  while (i < w.length) {
    const low = w.slice(i).toLowerCase();
    const hit = NAMES.find(n => low.startsWith(n));
    if (hit && w.length > 1) { out.push(w.slice(i, i + hit.length)); i += hit.length; }
    else { out.push(w[i]); i++; }
  }
  return out;
}
function tokenize(src) {
  if (typeof src !== 'string') throw new MathError('no expression');
  if (src.length > MAX_LENGTH) throw new MathError('expression too long');
  const s = src.replace(/[−–—]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/');
  const out = []; let i = 0;
  const num = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:[eE][+-]?\d+)?/;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    const rest = s.slice(i);
    let m;
    if ((m = num.exec(rest)) && !(ch === ',' || (ch === '.' && !/^\.\d/.test(rest)))) {
      // "1,5" is a decimal comma only when no space follows the comma: "max(1, 2)" has an argument comma
      const text = m[0].replace(',', '.');
      const v = Number(text);
      if (!isFinite(v)) throw new MathError('number too large', i);
      out.push({ t: 'num', v, pos: i }); i += m[0].length; continue;
    }
    if ((m = /^[\p{L}_π][\p{L}\p{N}_]*/u.exec(rest))) {
      const name = m[0];
      // a word of letters only is split into known names and single letters ("xy" is x·y, "2pi" 2·π, "sinx" sin x);
      // a name with digits or "_" ("x1", "a_2") stays one variable
      for (const piece of /^\p{L}+$/u.test(name) ? splitWord(name) : [name]) out.push({ t: 'id', v: piece, pos: i });
      i += name.length; continue;
    }
    if (rest.startsWith('**')) { out.push({ t: 'op', v: '^', pos: i }); i += 2; continue; }
    if ('+-*/^%!(),;|'.includes(ch)) { out.push({ t: 'op', v: ch, pos: i }); i++; continue; }
    if (ch === '√') { out.push({ t: 'id', v: 'sqrt', pos: i }); i++; continue; }
    throw new MathError(`unexpected "${ch}"`, i);
  }
  return out;
}

// ---------------------------------------------------------------- parser (precedence: + - < * / implicit < unary - < ^ < ! %)
function parseTokens(tokens) {
  let p = 0, depth = 0;
  const peek = () => tokens[p], next = () => tokens[p++];
  const isOp = (t, v) => t && t.t === 'op' && t.v === v;
  const enter = () => { if (++depth > MAX_DEPTH) throw new MathError('expression nested too deeply'); };
  const leave = () => { depth--; };
  const vars = new Set();

  function expr() {
    enter();
    let l = term();
    while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) { const op = next().v; l = { k: 'bin', op, l, r: term() }; }
    leave(); return l;
  }
  const startsAtom = t => t && (t.t === 'num' || t.t === 'id' || isOp(t, '('));
  function term() {
    let l = unary();
    for (;;) {
      const t = peek();
      if (t && t.t === 'op' && (t.v === '*' || t.v === '/')) { next(); l = { k: 'bin', op: t.v, l, r: unary() }; }
      else if (startsAtom(t)) {                                    // implicit multiplication: 2x, 2(x+1), (a)(b)
        if (t.t === 'num' && tokens[p - 1] && tokens[p - 1].t === 'num') throw new MathError('an operator is missing between two numbers', t.pos);
        l = { k: 'bin', op: '*', l, r: unary() };
      }
      else break;
    }
    return l;
  }
  function unary() {
    const t = peek();
    if (isOp(t, '-')) { next(); enter(); const r = unary(); leave(); return { k: 'neg', v: r }; }
    if (isOp(t, '+')) { next(); return unary(); }
    return power();
  }
  function power() {
    const base = postfix();
    if (isOp(peek(), '^')) { next(); enter(); const e = unary(); leave(); return { k: 'bin', op: '^', l: base, r: e }; }   // right-assoc; -x allowed in the exponent
    return base;
  }
  function postfix() {
    let a = atom();
    for (;;) {
      if (isOp(peek(), '!')) { next(); a = { k: 'call', name: 'fact', args: [a] }; }
      else if (isOp(peek(), '%')) { next(); a = { k: 'bin', op: '/', l: a, r: { k: 'num', v: 100 } }; }
      else return a;
    }
  }
  function atom() {
    const t = next();
    if (!t) throw new MathError('the expression ends too early');
    if (t.t === 'num') return { k: 'num', v: t.v };
    if (t.t === 'id') {
      const name = t.v.toLowerCase();
      if (FUNCS[name] && isOp(peek(), '(')) {
        next(); enter();
        const args = [];
        if (!isOp(peek(), ')')) for (;;) { args.push(expr()); if (isOp(peek(), ',') || isOp(peek(), ';')) { next(); continue; } break; }
        if (!isOp(next(), ')')) throw new MathError('missing )', t.pos);
        leave();
        const ar = FUNCS[name][1], [lo, hi] = Array.isArray(ar) ? ar : [ar, ar];
        if (args.length < lo || args.length > hi) throw new MathError(`${name} takes ${lo === hi ? lo : lo + '–' + hi} argument(s)`, t.pos);
        return { k: 'call', name, args };
      }
      if (FUNCS[name]) {          // "sqrt 9", "√9", "sin x": a function applied to the next atom
        const arg = power();
        return { k: 'call', name, args: [arg] };
      }
      if (Object.prototype.hasOwnProperty.call(CONSTS, t.v) || Object.prototype.hasOwnProperty.call(CONSTS, name)) {
        // a variable of the same name wins (so "e" can be a parameter): decided when evaluating
        return { k: 'var', name: Object.prototype.hasOwnProperty.call(CONSTS, t.v) ? t.v : name, constant: true };
      }
      vars.add(t.v);
      return { k: 'var', name: t.v };
    }
    if (isOp(t, '(')) { enter(); const e = expr(); if (!isOp(next(), ')')) throw new MathError('missing )', t.pos); leave(); return e; }
    if (isOp(t, '|')) { enter(); const e = expr(); if (!isOp(next(), '|')) throw new MathError('missing |', t.pos); leave(); return { k: 'call', name: 'abs', args: [e] }; }
    throw new MathError(`unexpected "${t.v}"`, t.pos);
  }

  const ast = expr();
  if (p < tokens.length) throw new MathError(`unexpected "${tokens[p].v}"`, tokens[p].pos);
  return { ast, vars: [...vars] };
}

export function parse(src) {
  const tokens = tokenize(src);
  if (!tokens.length) throw new MathError('empty expression');
  return parseTokens(tokens);
}

// ---------------------------------------------------------------- compile to closures
export function compile(src, opts = {}) {
  const deg = opts.angle === 'deg';
  const tree = typeof src === 'string' ? parse(src) : src;
  if (!tree || !tree.ast) throw new MathError('no expression');
  const { ast, vars } = tree;
  const build = n => {
    switch (n.k) {
      case 'num': { const v = n.v; return () => v; }
      case 'var': {
        const nm = n.name;
        return env => {
          if (env && Object.prototype.hasOwnProperty.call(env, nm) && typeof env[nm] === 'number') return env[nm];
          if (Object.prototype.hasOwnProperty.call(CONSTS, nm)) return CONSTS[nm];
          throw new MathError(`unknown variable "${nm}"`);
        };
      }
      case 'neg': { const f = build(n.v); return env => -f(env); }
      case 'bin': {
        const a = build(n.l), b = build(n.r);
        switch (n.op) {
          case '+': return env => a(env) + b(env);
          case '-': return env => a(env) - b(env);
          case '*': return env => a(env) * b(env);
          case '/': return env => a(env) / b(env);
          case '^': return env => Math.pow(a(env), b(env));
        }
        throw new MathError('bad operator');
      }
      case 'call': {
        const [fn, , trig] = FUNCS[n.name], args = n.args.map(build);
        if (deg && trig === 'in') return env => fn(args[0](env) * Math.PI / 180);
        if (deg && trig === 'out') return env => fn(...args.map(a => a(env))) * 180 / Math.PI;
        return env => fn(...args.map(a => a(env)));
      }
    }
    throw new MathError('bad expression');
  };
  const f = build(ast);
  f.vars = vars;
  return f;
}
export const evaluate = (src, env, opts) => compile(src, opts)(env);

// ---------------------------------------------------------------- showing results
// 12 significant digits removes float noise (0.1 + 0.2 shows 0.3); the decimal sign follows the language.
export function fmt(x, { locale = 'en', digits = 12 } = {}) {
  if (typeof x !== 'number' || Number.isNaN(x)) return locale === 'sv' ? 'odefinierat' : 'undefined';
  if (!isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  let s = Math.abs(x) >= 1e21 || Math.abs(x) < 1e-9 ? x.toExponential(Math.max(0, digits - 1)).replace(/\.?0+e/, 'e') : String(Number(x.toPrecision(digits)));
  if (/e/.test(s)) s = s.replace(/e\+?(-?)(\d+)/, (_, sg, d) => `·10^${sg}${d}`);
  if (locale === 'sv') s = s.replace('.', ',');
  return s.replace(/^-/, '−');
}
// The simplest fraction p/q (q ≤ maxDen) equal to x within tolerance, or null. Continued-fraction expansion.
export function toFraction(x, maxDen = 1000, tol = 1e-9) {
  if (!isFinite(x)) return null;
  const sign = x < 0 ? -1 : 1; let v = Math.abs(x);
  let [h0, h1, k0, k1] = [0, 1, 1, 0], b = v;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(b);
    [h0, h1] = [h1, a * h1 + h0]; [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) return null;
    if (Math.abs(v - h1 / k1) <= tol * Math.max(1, v)) { const g = gcd(h1, k1) || 1; return { n: sign * h1 / g, d: k1 / g }; }
    const frac = b - a; if (frac < 1e-12) return null;
    b = 1 / frac;
  }
  return null;
}
