// A small LaTeX-style formula typesetter for the whiteboard canvas.
//   parseTex('\\frac{a}{b}')            -> tree (throws TexError with a position on bad input)
//   layout(tree, size, measure)         -> { w, a, d, ops }  ops are drawing steps relative to the left end of the baseline
//   (y grows downwards; a = height above the baseline, d = depth below it)
// `measure(text, px, italic)` gives the width of a piece of text; the page passes canvas measureText, tests pass a fake.
// Supported: letters, digits, + - = < > etc., \frac \dfrac \tfrac, \sqrt[n]{}, ^ _, \sum \prod \int \lim with limits,
// \left..\right brackets, matrix / pmatrix / bmatrix / vmatrix / cases, \text{}, \overline \vec \hat \bar \dot,
// Greek letters and a few hundred symbols (see SYMBOLS), spacing \, \; \quad.
export class TexError extends Error { constructor(message, pos = -1) { super(message); this.name = 'TexError'; this.pos = pos; } }
export const MAX_TEX = 600, MAX_DEPTH = 24, MAX_NODES = 1500;

// name -> [glyph, kind] ; kind: ord (ordinary), bin (binary operator), rel (relation), open, close, op (big operator), punct
export const SYMBOLS = {
  alpha: ['α', 'ord'], beta: ['β', 'ord'], gamma: ['γ', 'ord'], delta: ['δ', 'ord'], epsilon: ['ε', 'ord'], varepsilon: ['ε', 'ord'], zeta: ['ζ', 'ord'], eta: ['η', 'ord'],
  theta: ['θ', 'ord'], vartheta: ['ϑ', 'ord'], iota: ['ι', 'ord'], kappa: ['κ', 'ord'], lambda: ['λ', 'ord'], mu: ['μ', 'ord'], nu: ['ν', 'ord'], xi: ['ξ', 'ord'],
  pi: ['π', 'ord'], rho: ['ρ', 'ord'], sigma: ['σ', 'ord'], tau: ['τ', 'ord'], upsilon: ['υ', 'ord'], phi: ['φ', 'ord'], varphi: ['φ', 'ord'], chi: ['χ', 'ord'], psi: ['ψ', 'ord'], omega: ['ω', 'ord'],
  Gamma: ['Γ', 'ord'], Delta: ['Δ', 'ord'], Theta: ['Θ', 'ord'], Lambda: ['Λ', 'ord'], Xi: ['Ξ', 'ord'], Pi: ['Π', 'ord'], Sigma: ['Σ', 'ord'], Phi: ['Φ', 'ord'], Psi: ['Ψ', 'ord'], Omega: ['Ω', 'ord'],
  pm: ['±', 'bin'], mp: ['∓', 'bin'], times: ['×', 'bin'], cdot: ['·', 'bin'], div: ['÷', 'bin'], ast: ['∗', 'bin'], circ: ['∘', 'bin'], oplus: ['⊕', 'bin'], otimes: ['⊗', 'bin'],
  cup: ['∪', 'bin'], cap: ['∩', 'bin'], setminus: ['∖', 'bin'], wedge: ['∧', 'bin'], vee: ['∨', 'bin'], land: ['∧', 'bin'], lor: ['∨', 'bin'],
  leq: ['≤', 'rel'], le: ['≤', 'rel'], geq: ['≥', 'rel'], ge: ['≥', 'rel'], neq: ['≠', 'rel'], ne: ['≠', 'rel'], approx: ['≈', 'rel'], equiv: ['≡', 'rel'], sim: ['∼', 'rel'], simeq: ['≃', 'rel'], cong: ['≅', 'rel'],
  propto: ['∝', 'rel'], ll: ['≪', 'rel'], gg: ['≫', 'rel'], in: ['∈', 'rel'], notin: ['∉', 'rel'], ni: ['∋', 'rel'], subset: ['⊂', 'rel'], supset: ['⊃', 'rel'], subseteq: ['⊆', 'rel'], supseteq: ['⊇', 'rel'],
  perp: ['⊥', 'rel'], parallel: ['∥', 'rel'], mid: ['∣', 'rel'],
  to: ['→', 'rel'], rightarrow: ['→', 'rel'], leftarrow: ['←', 'rel'], leftrightarrow: ['↔', 'rel'], Rightarrow: ['⇒', 'rel'], Leftarrow: ['⇐', 'rel'], Leftrightarrow: ['⇔', 'rel'], iff: ['⇔', 'rel'],
  implies: ['⇒', 'rel'], mapsto: ['↦', 'rel'], uparrow: ['↑', 'rel'], downarrow: ['↓', 'rel'],
  infty: ['∞', 'ord'], partial: ['∂', 'ord'], nabla: ['∇', 'ord'], forall: ['∀', 'ord'], exists: ['∃', 'ord'], nexists: ['∄', 'ord'], emptyset: ['∅', 'ord'], varnothing: ['∅', 'ord'], neg: ['¬', 'ord'], lnot: ['¬', 'ord'],
  angle: ['∠', 'ord'], triangle: ['△', 'ord'], degree: ['°', 'ord'], prime: ['′', 'ord'], ldots: ['…', 'ord'], cdots: ['⋯', 'ord'], vdots: ['⋮', 'ord'], ddots: ['⋱', 'ord'], hbar: ['ℏ', 'ord'], ell: ['ℓ', 'ord'],
  Re: ['ℜ', 'ord'], Im: ['ℑ', 'ord'], aleph: ['ℵ', 'ord'], mathbbR: ['ℝ', 'ord'], mathbbN: ['ℕ', 'ord'], mathbbZ: ['ℤ', 'ord'], mathbbQ: ['ℚ', 'ord'], mathbbC: ['ℂ', 'ord'],
  sum: ['∑', 'op'], prod: ['∏', 'op'], int: ['∫', 'op'], iint: ['∬', 'op'], oint: ['∮', 'op'], bigcup: ['⋃', 'op'], bigcap: ['⋂', 'op'],
  langle: ['⟨', 'open'], rangle: ['⟩', 'close'], lfloor: ['⌊', 'open'], rfloor: ['⌋', 'close'], lceil: ['⌈', 'open'], rceil: ['⌉', 'close'],
};
const FUNCS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'lg', 'exp', 'min', 'max', 'sup', 'inf', 'det', 'dim', 'gcd', 'lim', 'mod', 'deg', 'arg', 'ker']);
const LIMITS = new Set(['sum', 'prod', 'lim', 'bigcup', 'bigcap', 'max', 'min', 'sup', 'inf']);   // limits sit above and below
const ACCENTS = new Set(['vec', 'hat', 'bar', 'overline', 'dot', 'tilde', 'underline']);
const SPACES = { ',': 0.17, ':': 0.22, ';': 0.28, '!': -0.17, quad: 1, qquad: 2, ' ': 0.28 };
const ENVS = { matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''], array: ['', ''] };
const NOARG = new Set(Object.keys(SYMBOLS));

// ---------------------------------------------------------------- parser
export function parseTex(src) {
  if (typeof src !== 'string') throw new TexError('no formula');
  if (src.length > MAX_TEX) throw new TexError('formula too long');
  let i = 0, nodes = 0, depth = 0;
  const err = (m, p = i) => { throw new TexError(m, p); };
  const count = () => { if (++nodes > MAX_NODES) err('formula too large'); };
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const enter = () => { if (++depth > MAX_DEPTH) err('formula nested too deeply'); };
  const leave = () => { depth--; };

  // a sequence up to a closing brace / \right / \end / & / \\ / end
  function seq(stops) {
    enter();
    const items = [];
    for (;;) {
      ws();
      if (i >= src.length) break;
      const ch = src[i];
      if (stops.includes(ch) ) break;
      if (ch === '\\') {
        const m = /^\\([A-Za-z]+|[\s\S])/.exec(src.slice(i));
        if (!m) err('a backslash must be followed by a command');
        if (stops.includes('\\' + m[1])) break;
        if (m[1] === '\\' && stops.includes('\\\\')) break;
      }
      items.push(script(atom()));
    }
    leave();
    return { k: 'seq', items };
  }
  const group = () => {                                   // {...}
    ws();
    if (src[i] !== '{') {                                  // a single-token argument: \frac12 is 1 over 2, \sqrt x, x^\alpha
      if (i >= src.length) err('the formula ends too early');
      if (src[i] === '\\') return command();
      count(); const ch = src[i++];
      if (/\d/.test(ch)) return { k: 'num', t: ch };
      if (/\p{L}/u.test(ch)) return { k: 'var', t: ch };
      if ('}^_&'.includes(ch)) err('unexpected ' + ch, i - 1);
      return { k: 'sym', t: ch === '-' ? '−' : ch, kind: 'ord' };
    }
    const start = i++;
    const s = seq(['}']);
    if (src[i] !== '}') err('missing }', start);
    i++; return s;
  };
  function script(base) {
    let sup = null, sub = null;
    for (;;) {
      ws();
      if (src[i] === '^' && !sup) { i++; ws(); if (i >= src.length) err('^ needs something after it'); sup = group(); }
      else if (src[i] === '_' && !sub) { i++; ws(); if (i >= src.length) err('_ needs something after it'); sub = group(); }
      else if (src[i] === "'" ) { i++; sup = sup || { k: 'seq', items: [] }; sup.items.push({ k: 'sym', t: '′', kind: 'ord' }); }
      else break;
    }
    if (sup || sub) { count(); return { k: 'script', base, sup, sub }; }
    return base;
  }
  function atom() {
    count();
    ws();
    if (i >= src.length) err('the formula ends too early');
    const ch = src[i];
    if (ch === '{') return group();
    if (ch === '}') err('unexpected }');
    if (ch === '^' || ch === '_') err(`${ch} needs something before it`);
    if (ch === '&') err('& is only used inside a matrix');
    if (ch === '\\') return command();
    i++;
    if (/[0-9]/.test(ch)) { let n = ch; while (/[0-9.,]/.test(src[i] || '') && /[0-9]/.test(src[i + 1] || '')) n += src[i++]; while (/[0-9]/.test(src[i] || '')) n += src[i++]; return { k: 'num', t: n }; }
    if (/\p{L}/u.test(ch)) return { k: 'var', t: ch };
    if ('+-*/=<>!?'.includes(ch)) return { k: 'sym', t: ch === '-' ? '−' : ch === '*' ? '∗' : ch, kind: '+-*'.includes(ch) ? 'bin' : '=<>'.includes(ch) ? 'rel' : 'ord' };
    if ('([|'.includes(ch)) return { k: 'sym', t: ch, kind: ch === '|' ? 'ord' : 'open' };
    if (')]'.includes(ch)) return { k: 'sym', t: ch, kind: 'close' };
    if (',;:.'.includes(ch)) return { k: 'sym', t: ch, kind: 'punct' };
    if (ch === '~') return { k: 'space', w: 0.28 };
    if (ch === '%') return { k: 'sym', t: '%', kind: 'ord' };
    if (ch === '$') err('$ is not needed: write the formula without it', i - 1);
    return { k: 'sym', t: ch, kind: 'ord' };
  }
  function command() {
    const start = i;
    const m = /^\\([A-Za-z]+|[\s\S])/.exec(src.slice(i));
    if (!m) err('a backslash must be followed by a command');
    i += m[0].length;
    const name = m[1];
    if (name.length === 1 && !/[A-Za-z]/.test(name)) {
      if (name in SPACES) return { k: 'space', w: SPACES[name] };
      if ('{}%&$#_'.includes(name)) return { k: 'sym', t: name, kind: 'ord' };
      if (name === '|') return { k: 'sym', t: '‖', kind: 'ord' };
      if (name === '\\') err('a line break is only used inside a matrix', start);
      err('unknown command \\' + name, start);
    }
    if (name === 'quad' || name === 'qquad') return { k: 'space', w: SPACES[name] };
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') { const n = group(), d = group(); return { k: 'frac', n, d }; }
    if (name === 'binom') { const n = group(), d = group(); return { k: 'delim', l: '(', r: ')', body: { k: 'frac', n, d, bar: false } }; }
    if (name === 'sqrt') {
      let idx = null; ws();
      if (src[i] === '[') { const s = i++; idx = seq([']']); if (src[i] !== ']') err('missing ]', s); i++; }
      return { k: 'sqrt', body: group(), idx };
    }
    if (name === 'text' || name === 'mathrm' || name === 'textbf' || name === 'operatorname' || name === 'mbox') {
      ws(); if (src[i] !== '{') err('\\' + name + ' needs {…}', start);
      const e = src.indexOf('}', i); if (e < 0) err('missing }', i);
      const t = src.slice(i + 1, e); i = e + 1; return { k: 'text', t, bold: name === 'textbf' };
    }
    if (name === 'mathbb') { const g = group(); const t = g.items && g.items[0] && g.items[0].t; const key = 'mathbb' + t; if (SYMBOLS[key]) return { k: 'sym', t: SYMBOLS[key][0], kind: 'ord' }; return g; }
    if (name === 'mathbf' || name === 'boldsymbol' || name === 'mathit' || name === 'mathcal' || name === 'mathsf') return { k: 'style', bold: name === 'mathbf' || name === 'boldsymbol', body: group() };
    if (ACCENTS.has(name)) return { k: 'accent', type: name, body: group() };
    if (name === 'left') {
      ws(); const l = delimChar(true), body = seq(['\\right']);
      if (!/^\\right/.test(src.slice(i))) err('\\left needs a matching \\right', start);
      i += 6; ws(); const r = delimChar(false); return { k: 'delim', l, r, body };
    }
    if (name === 'right') err('\\right without \\left', start);
    if (name === 'begin') {
      ws(); const e0 = src.indexOf('}', i); if (src[i] !== '{' || e0 < 0) err('\\begin needs {name}', start);
      const env = src.slice(i + 1, e0); i = e0 + 1;
      if (!ENVS[env]) err('unknown environment ' + env, start);
      if (env === 'array') { ws(); if (src[i] === '{') { const e1 = src.indexOf('}', i); if (e1 < 0) err('missing }', i); i = e1 + 1; } }
      const rows = []; let row = [];
      for (;;) {
        const cell = seq(['&', '\\end', '\\\\']);
        row.push(cell); ws();
        if (src[i] === '&') { i++; continue; }
        if (src.startsWith('\\\\', i)) { i += 2; rows.push(row); row = []; continue; }
        if (src.startsWith('\\end', i)) { i += 4; ws(); const e2 = src.indexOf('}', i); if (src[i] !== '{' || e2 < 0 || src.slice(i + 1, e2) !== env) err('\\end{' + env + '} expected', i); i = e2 + 1; rows.push(row); break; }
        err('the matrix is not closed: \\end{' + env + '} is missing', start);
      }
      if (rows.length && rows[rows.length - 1].length === 1 && !rows[rows.length - 1][0].items.length && rows.length > 1) rows.pop();   // trailing \\
      if (rows.length > 12 || rows.some(r => r.length > 12)) err('matrix too large', start);
      count();
      return { k: 'matrix', rows, l: ENVS[env][0], r: ENVS[env][1], cases: env === 'cases' };
    }
    if (name === 'end') err('\\end without \\begin', start);
    if (name === 'limits' || name === 'nolimits' || name === 'displaystyle' || name === 'textstyle' || name === 'scriptstyle') return { k: 'space', w: 0 };
    if (FUNCS.has(name)) return { k: 'func', t: name };
    if (NOARG.has(name)) { const [t, kind] = SYMBOLS[name]; return kind === 'op' ? { k: 'op', t, name } : { k: 'sym', t, kind }; }
    return err('unknown command \\' + name, start);
  }
  function delimChar(open) {
    const ch = src[i];
    if (ch === undefined) err('a bracket is missing after \\left / \\right');
    if (ch === '.') { i++; return ''; }
    if (ch === '\\') { const m = /^\\([A-Za-z]+|[\s\S])/.exec(src.slice(i)); if (!m) err('a backslash must be followed by a command'); i += m[0].length; const n = m[1]; if (n === '{') return '{'; if (n === '}') return '}'; if (n === '|') return '‖'; if (SYMBOLS[n] && /^(open|close)$/.test(SYMBOLS[n][1])) return SYMBOLS[n][0]; err('this cannot be a bracket: \\' + n); }
    if ('()[]|/<>'.includes(ch)) { i++; return ch; }
    return err('this cannot be a bracket: ' + ch);
  }

  const tree = seq([]);
  if (i < src.length) err(`unexpected "${src[i]}"`);
  return tree;
}

// ---------------------------------------------------------------- layout
// A box: { w, a, d, ops }. ops: { t: 'text', x, y, s, px, it, b } | { t: 'line', x1, y1, x2, y2, lw } | { t: 'path', pts, lw } | { t: 'curve', ch, x, y0, y1 }
const AXIS = 0.28, ASC = 0.72, DESC = 0.22;
export function layout(tree, size, measure) {
  const txt = (s, px, it, b) => ({ w: measure(s, px, it), a: ASC * px, d: DESC * px, ops: [{ t: 'text', x: 0, y: 0, s, px, it: !!it, b: !!b }] });
  const hcat = (boxes, gap = 0) => {
    let x = 0, a = 0, d = 0; const ops = [];
    for (const b of boxes) { for (const o of b.ops) ops.push(shift(o, x, 0)); x += b.w + gap; a = Math.max(a, b.a); d = Math.max(d, b.d); }
    return { w: Math.max(0, x - (boxes.length ? gap : 0)), a, d, ops };
  };
  const place = (box, dx, dy, into) => { for (const o of box.ops) into.push(shift(o, dx, dy)); };
  const empty = px => ({ w: 0, a: ASC * px, d: 0, ops: [] });

  function node(n, px, ctx) {
    switch (n.k) {
      case 'seq': {
        const boxes = []; let prev = null;
        for (const it of n.items) {
          const kind = kindOf(it);
          // spacing around binary operators and relations (not when the operator is unary or first)
          let pad = 0;
          if (kind === 'rel') pad = 0.28 * px; else if (kind === 'bin' && prev && prev !== 'bin' && prev !== 'rel' && prev !== 'open' && prev !== 'punct') pad = 0.22 * px;
          if (kind === 'punct') pad = 0;
          const b = node(it, px, ctx);
          if (pad) boxes.push({ w: pad, a: 0, d: 0, ops: [] });
          boxes.push(b);
          if (pad) boxes.push({ w: kind === 'bin' && !(prev && prev !== 'bin' && prev !== 'rel' && prev !== 'open' && prev !== 'punct') ? 0 : pad, a: 0, d: 0, ops: [] });
          if (kind === 'punct') boxes.push({ w: 0.17 * px, a: 0, d: 0, ops: [] });
          prev = kind;
        }
        return boxes.length ? hcat(boxes) : empty(px);
      }
      case 'num': return txt(n.t, px, false);
      case 'var': return txt(n.t, px, /[A-Za-z]/.test(n.t) || /[α-ωϑϕ]/.test(n.t), ctx.bold);
      case 'sym': return txt(n.t, px, false, ctx.bold);
      case 'text': return txt(n.t, px, false, n.bold);
      case 'func': { const b = txt(n.t, px, false); b.w += 0.17 * px; return b; }
      case 'space': return { w: n.w * px, a: 0, d: 0, ops: [] };
      case 'style': return node(n.body, px, Object.assign({}, ctx, { bold: ctx.bold || n.bold }));
      case 'op': { const b = txt(n.t, px * (n.name === 'int' ? 1.5 : 1.25), false); b.a = 0.85 * px * 1.2; b.d = 0.35 * px * 1.2; return b; }
      case 'frac': {
        const sp = ctx.depth > 0 ? px * 0.8 : px;
        const N = node(n.n, sp, Object.assign({}, ctx, { depth: ctx.depth + 1 })), D = node(n.d, sp, Object.assign({}, ctx, { depth: ctx.depth + 1 }));
        const w = Math.max(N.w, D.w) + 0.2 * px, axis = AXIS * px, gap = 0.16 * px, ops = [];
        if (n.bar !== false) ops.push({ t: 'line', x1: 0.05 * px, y1: -axis, x2: w - 0.05 * px, y2: -axis, lw: Math.max(1, 0.06 * px) });
        place(N, (w - N.w) / 2, -axis - gap - N.d, ops); place(D, (w - D.w) / 2, -axis + gap + D.a, ops);
        return { w, a: axis + gap + N.d + N.a, d: Math.max(0, D.a + D.d + gap - axis), ops };
      }
      case 'sqrt': {
        const B = node(n.body, px, ctx), T = -(B.a + 0.16 * px), Bt = B.d + 0.04 * px, H = Bt - T, ops = [];
        const I = n.idx ? node(n.idx, px * 0.55, Object.assign({}, ctx, { depth: ctx.depth + 1 })) : null;
        const off = I ? Math.max(0, I.w - 0.28 * px) : 0, rw = 0.58 * px;
        ops.push({ t: 'path', lw: Math.max(1, 0.06 * px), pts: [[off, T + 0.62 * H], [off + 0.12 * px, T + 0.55 * H], [off + 0.28 * px, Bt], [off + 0.5 * px, T], [off + rw + B.w + 0.1 * px, T]] });
        place(B, off + rw, 0, ops);
        if (I) place(I, 0, T + 0.4 * H - I.d, ops);
        return { w: off + rw + B.w + 0.1 * px, a: -T + 0.05 * px, d: Bt, ops };
      }
      case 'script': {
        const op = n.base.k === 'op' || (n.base.k === 'func' && LIMITS.has(n.base.t));
        const ss = px * (ctx.depth > 1 ? 0.55 : 0.7), c2 = Object.assign({}, ctx, { depth: ctx.depth + 1 });
        const Bs = node(n.base, px, ctx), S = n.sup ? node(n.sup, ss, c2) : null, U = n.sub ? node(n.sub, ss, c2) : null;
        const ops = [];
        if (op && n.base.k === 'func' || (n.base.k === 'op' && LIMITS.has(n.base.name))) {          // limits above and below
          const w = Math.max(Bs.w, S ? S.w : 0, U ? U.w : 0); let a = Bs.a, d = Bs.d;
          place(Bs, (w - Bs.w) / 2, 0, ops);
          if (S) { place(S, (w - S.w) / 2, -(Bs.a + 0.1 * px + S.d), ops); a = Bs.a + 0.1 * px + S.d + S.a; }
          if (U) { place(U, (w - U.w) / 2, Bs.d + 0.1 * px + U.a, ops); d = Bs.d + 0.1 * px + U.a + U.d; }
          return { w, a, d, ops };
        }
        let supY = S ? -Math.max(0.4 * px, Bs.a * 0.55 + S.d) : 0, subY = U ? Math.max(0.18 * px, Bs.d + U.a * 0.3) : 0;
        if (S && U && subY - supY < S.d + U.a + 0.1 * px) { const need = S.d + U.a + 0.1 * px - (subY - supY); supY -= need / 2; subY += need / 2; }
        place(Bs, 0, 0, ops);
        const x = Bs.w + 0.04 * px;
        if (S) place(S, x, supY, ops); if (U) place(U, x, subY, ops);
        return { w: x + Math.max(S ? S.w : 0, U ? U.w : 0), a: Math.max(Bs.a, S ? -supY + S.a : 0), d: Math.max(Bs.d, U ? subY + U.d : 0), ops };
      }
      case 'delim': {
        const B = node(n.body, px, ctx), h = Math.max(B.a, 0.75 * px) + Math.max(B.d, 0.25 * px) + 0.12 * px, top = Math.max(B.a, 0.75 * px) + 0.06 * px, ops = [];
        const cw = 0.34 * px, lw = n.l ? cw : 0.05 * px, rw = n.r ? cw : 0.05 * px;
        if (n.l) ops.push({ t: 'curve', ch: n.l, x: 0, w: cw, y0: -top, y1: h - top, lw: Math.max(1, 0.06 * px) });
        place(B, lw, 0, ops);
        if (n.r) ops.push({ t: 'curve', ch: n.r, x: lw + B.w, w: cw, y0: -top, y1: h - top, lw: Math.max(1, 0.06 * px) });
        return { w: lw + B.w + rw, a: top, d: h - top, ops };
      }
      case 'accent': {
        const B = node(n.body, px, ctx), ops = [], lw = Math.max(1, 0.055 * px), y = -(B.a + 0.1 * px);
        place(B, 0, 0, ops);
        if (n.type === 'overline' || n.type === 'bar') ops.push({ t: 'line', x1: 0, y1: y, x2: B.w, y2: y, lw });
        else if (n.type === 'underline') ops.push({ t: 'line', x1: 0, y1: B.d + 0.1 * px, x2: B.w, y2: B.d + 0.1 * px, lw });
        else if (n.type === 'vec') ops.push({ t: 'path', lw, pts: [[0.05 * px, y], [B.w, y]] }, { t: 'path', lw, pts: [[B.w - 0.14 * px, y - 0.07 * px], [B.w, y], [B.w - 0.14 * px, y + 0.07 * px]] });
        else if (n.type === 'hat') ops.push({ t: 'path', lw, pts: [[B.w / 2 - 0.14 * px, y + 0.05 * px], [B.w / 2, y - 0.07 * px], [B.w / 2 + 0.14 * px, y + 0.05 * px]] });
        else if (n.type === 'tilde') ops.push({ t: 'path', lw, pts: [[B.w / 2 - 0.16 * px, y + 0.03 * px], [B.w / 2 - 0.05 * px, y - 0.06 * px], [B.w / 2 + 0.05 * px, y + 0.03 * px], [B.w / 2 + 0.16 * px, y - 0.06 * px]] });
        else if (n.type === 'dot') ops.push({ t: 'text', x: B.w / 2 - 0.05 * px, y: y + 0.12 * px, s: '.', px, it: false, b: true });
        return { w: B.w, a: B.a + 0.2 * px, d: B.d, ops };
      }
      case 'matrix': {
        const cs = Object.assign({}, ctx, { depth: ctx.depth + 1 }), cells = n.rows.map(r => r.map(c => node(c, px, cs)));
        const cols = Math.max(...cells.map(r => r.length)), cw = Array.from({ length: cols }, (_, j) => Math.max(0, ...cells.map(r => r[j] ? r[j].w : 0)));
        const gapX = 0.8 * px, gapY = 0.3 * px, ops = [];
        const rowA = cells.map(r => Math.max(0.5 * px, ...r.map(b => b.a))), rowD = cells.map(r => Math.max(0.2 * px, ...r.map(b => b.d)));
        let y = 0; const base = [];
        cells.forEach((r, k) => { y += k ? rowA[k] + gapY : rowA[k]; base.push(y); y += rowD[k]; });
        const total = y, mid = total / 2 - AXIS * px, inner = cw.reduce((s, v) => s + v, 0) + gapX * Math.max(0, cols - 1);
        const bw = ch => (ch === '{' || ch === '}' ? 0.5 : 0.34) * px, lw = n.l ? bw(n.l) : 0.04 * px, rw = n.r ? bw(n.r) : 0.04 * px;      // a brace needs room for its curls
        cells.forEach((r, k) => { let x = lw + 0.05 * px; r.forEach((b, j) => { place(b, x + (n.cases ? 0 : (cw[j] - b.w) / 2), base[k] - mid, ops); x += cw[j] + gapX; }); });
        const top = mid + 0.08 * px, bot = total - mid + 0.08 * px;
        if (n.l) ops.push({ t: 'curve', ch: n.l, x: 0, w: lw, y0: -top, y1: bot, lw: Math.max(1, 0.06 * px) });
        if (n.r) ops.push({ t: 'curve', ch: n.r, x: lw + inner + 0.1 * px, w: rw, y0: -top, y1: bot, lw: Math.max(1, 0.06 * px) });
        return { w: lw + inner + rw + 0.1 * px, a: top, d: bot, ops };
      }
    }
    return empty(px);
  }
  return node(tree, size, { depth: 0, bold: false });
}
function kindOf(n) {
  if (n.k === 'sym') return n.kind;
  if (n.k === 'script') return kindOf(n.base) === 'op' ? 'ord' : 'ord';
  if (n.k === 'op') return 'ord';
  return 'ord';
}
function shift(o, dx, dy) {
  if (o.t === 'text') return Object.assign({}, o, { x: o.x + dx, y: o.y + dy });
  if (o.t === 'line') return Object.assign({}, o, { x1: o.x1 + dx, x2: o.x2 + dx, y1: o.y1 + dy, y2: o.y2 + dy });
  if (o.t === 'path') return Object.assign({}, o, { pts: o.pts.map(p => [p[0] + dx, p[1] + dy]) });
  return Object.assign({}, o, { x: o.x + dx, y0: o.y0 + dy, y1: o.y1 + dy });
}

// ---------------------------------------------------------------- drawing the ops on a canvas
// (x, y) is the left end of the baseline.
export function drawOps(c, box, x, y, color, font) {
  c.save(); c.strokeStyle = color; c.fillStyle = color; c.lineCap = 'round'; c.lineJoin = 'round'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  for (const o of box.ops) {
    if (o.t === 'text') { c.font = `${o.it ? 'italic ' : ''}${o.b ? '700 ' : ''}${o.px}px ${font}`; c.fillText(o.s, x + o.x, y + o.y); }
    else if (o.t === 'line') { c.lineWidth = o.lw; c.beginPath(); c.moveTo(x + o.x1, y + o.y1); c.lineTo(x + o.x2, y + o.y2); c.stroke(); }
    else if (o.t === 'path') { c.lineWidth = o.lw; c.beginPath(); o.pts.forEach((p, k) => k ? c.lineTo(x + p[0], y + p[1]) : c.moveTo(x + p[0], y + p[1])); c.stroke(); }
    else if (o.t === 'curve') drawBracket(c, o, x, y);
  }
  c.restore();
}
function drawBracket(c, o, x, y) {
  const X = x + o.x, y0 = y + o.y0, y1 = y + o.y1, w = o.w, mid = (y0 + y1) / 2, ch = o.ch;
  c.lineWidth = o.lw; c.beginPath();
  const L = ch === '(' || ch === '[' || ch === '⟨' || ch === '⌊' || ch === '⌈' || ch === '{' || ch === '|' || ch === '‖' || ch === '<' || ch === '/';
  const left = ['(', '[', '{', '⟨', '⌊', '⌈', '<'].includes(ch), right = [')', ']', '}', '⟩', '⌋', '⌉', '>'].includes(ch);
  const a = left ? X + w * 0.75 : X + w * 0.25, b = left ? X + w * 0.25 : X + w * 0.75;       // a = the side facing the content
  if (ch === '(' || ch === ')') { c.moveTo(a, y0); c.quadraticCurveTo(b - (left ? 0.1 : -0.1) * w, mid, a, y1); }
  else if (ch === '[' || ch === ']' || ch === '⌊' || ch === '⌋' || ch === '⌈' || ch === '⌉') {
    const top = ch !== '⌊' && ch !== '⌋', bot = ch !== '⌈' && ch !== '⌉';
    c.moveTo(top ? a : b, y0); if (top) c.lineTo(b, y0); c.lineTo(b, y1); if (bot) c.lineTo(a, y1);
    if (!top) { c.moveTo(b, y1); c.lineTo(b, y0); c.moveTo(b, y1); c.lineTo(a, y1); }
  }
  else if (ch === '{' || ch === '}') {
    // a brace uses most of its width (the other brackets keep the middle half)
    const a = left ? X + w * 0.85 : X + w * 0.15, b = left ? X + w * 0.15 : X + w * 0.85, cx = (a + b) / 2, q = w * 0.28;
    c.moveTo(a, y0); c.quadraticCurveTo(cx, y0, cx, y0 + (mid - y0) * 0.45); c.lineTo(cx, mid - q);
    c.quadraticCurveTo(cx, mid, b + (left ? 0 : 0), mid); c.quadraticCurveTo(cx, mid, cx, mid + q); c.lineTo(cx, y1 - (y1 - mid) * 0.45); c.quadraticCurveTo(cx, y1, a, y1);
  }
  else if (ch === '|' || ch === '/') { c.moveTo((a + b) / 2, y0); c.lineTo((a + b) / 2, y1); }
  else if (ch === '‖') { c.moveTo(a, y0); c.lineTo(a, y1); c.moveTo(b, y0); c.lineTo(b, y1); }
  else if (ch === '⟨' || ch === '⟩' || ch === '<' || ch === '>') { c.moveTo(a, y0); c.lineTo(b, mid); c.lineTo(a, y1); }
  c.stroke();
}
