// Chemistry for the Science pack: formulas (H2SO4, Ca(OH)2, CuSO4·5H2O, SO4^2-, Fe3+(aq)), molar masses, and
// balancing reactions exactly (integer null space by rational elimination; no guessing, no floating point).
// Standard atomic weights (IUPAC, conventional values; mass number of the longest-lived isotope for elements without one).
const W = ('H 1.008 He 4.0026 Li 6.94 Be 9.0122 B 10.81 C 12.011 N 14.007 O 15.999 F 18.998 Ne 20.180 Na 22.990 Mg 24.305 Al 26.982 Si 28.085 ' +
  'P 30.974 S 32.06 Cl 35.45 Ar 39.95 K 39.098 Ca 40.078 Sc 44.956 Ti 47.867 V 50.942 Cr 51.996 Mn 54.938 Fe 55.845 Co 58.933 Ni 58.693 Cu 63.546 ' +
  'Zn 65.38 Ga 69.723 Ge 72.630 As 74.922 Se 78.971 Br 79.904 Kr 83.798 Rb 85.468 Sr 87.62 Y 88.906 Zr 91.224 Nb 92.906 Mo 95.95 Tc 98 Ru 101.07 ' +
  'Rh 102.91 Pd 106.42 Ag 107.87 Cd 112.41 In 114.82 Sn 118.71 Sb 121.76 Te 127.60 I 126.90 Xe 131.29 Cs 132.91 Ba 137.33 La 138.91 Ce 140.12 ' +
  'Pr 140.91 Nd 144.24 Pm 145 Sm 150.36 Eu 151.96 Gd 157.25 Tb 158.93 Dy 162.50 Ho 164.93 Er 167.26 Tm 168.93 Yb 173.05 Lu 174.97 Hf 178.49 ' +
  'Ta 180.95 W 183.84 Re 186.21 Os 190.23 Ir 192.22 Pt 195.08 Au 196.97 Hg 200.59 Tl 204.38 Pb 207.2 Bi 208.98 Po 209 At 210 Rn 222 Fr 223 ' +
  'Ra 226 Ac 227 Th 232.04 Pa 231.04 U 238.03 Np 237 Pu 244 Am 243 Cm 247 Bk 247 Cf 251 Es 252 Fm 257 Md 258 No 259 Lr 266 Rf 267 Db 268 ' +
  'Sg 269 Bh 270 Hs 269 Mt 278 Ds 281 Rg 282 Cn 285 Nh 286 Fl 289 Mc 290 Lv 293 Ts 294 Og 294').split(' ');
export const MASS = {}; for (let i = 0; i < W.length; i += 2) MASS[W[i]] = Number(W[i + 1]);
export const ELEMENTS = Object.keys(MASS);

export class ChemError extends Error {}
const SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
// "Fe³⁺", "H₂O", "SO₄²⁻" and the true minus sign become the plain forms the reader knows (Fe^3+, H2O, SO4^2-).
export function normalise(src) {
  let s = String(src == null ? '' : src).trim().replace(/[−–]/g, '-').replace(/[₀-₉]/g, c => String(SUB.indexOf(c)));
  s = s.replace(/([⁰-⁹¹²³]*)([⁺⁻])$/, (_, d, sg) => '^' + [...d].map(c => SUP.indexOf(c)).join('') + (sg === '⁺' ? '+' : '-'));
  return s;
}
const LIMIT = 200;

// One species: { text, counts: {El: n}, charge, state, parts } (parts: for drawing, [{ s, t: 'n'|'sub'|'sup' }]).
export function parseFormula(src) {
  let s = normalise(src);
  if (!s) throw new ChemError('empty');
  if (s.length > LIMIT) throw new ChemError('too long');
  let state = '';
  const st = /\((s|l|g|aq)\)$/i.exec(s); if (st) { state = st[1].toLowerCase(); s = s.slice(0, -st[0].length).trim(); }
  if (s === 'e-' || s === 'e^-') return { text: 'e-', counts: {}, charge: -1, state, parts: [{ s: 'e', t: 'n' }, { s: '−', t: 'sup' }] };
  // the charge. Written "^2-", "^+" it is plain. Without "^", chemists write Fe3+ (an ion of one element: the digits are the charge),
  // SO42- / PO43- (several digits: the last one is the charge), NH4+ / HCO3- (one digit on a group: it belongs to the formula)
  // and [Fe(CN)6]4- (after a bracket: the charge).
  let charge = 0, chargeText = '';
  const caret = /\^\s*(\d*)\s*([+\-])$/.exec(s), plain = !caret && /^(.*?)(\d*)([+\-])$/.exec(s);
  if (caret || (plain && plain[1] && /[A-Za-z)\]]$/.test(plain[1]))) {
    let body, digits, sign;
    if (caret) { body = s.slice(0, caret.index); digits = caret[1]; sign = caret[2]; }
    else {
      body = plain[1]; digits = plain[2]; sign = plain[3];
      if (digits && !/^[A-Z][a-z]?$/.test(body) && !/\]$/.test(body)) {      // [Fe(CN)6]4-: after a complex's bracket, the digits are its charge
        if (digits.length >= 2) { body += digits.slice(0, -1); digits = digits.slice(-1); } else { body += digits; digits = ''; } }
    }
    charge = (sign === '+' ? 1 : -1) * (digits ? Number(digits) : 1); chargeText = (digits && digits !== '1' ? digits : '') + (sign === '+' ? '+' : '−');
    s = body.trim();
    if (!s) throw new ChemError('empty');
  }
  const parts = [], counts = {};
  // hydrates and adducts: CuSO4·5H2O (also "." or "*")
  s.split(/\s*[·•*]\s*|\.(?=\d*[A-Z(])/).forEach((piece, k) => {
    let mult = 1;
    const lead = /^(\d+)\s*/.exec(piece); if (lead) { mult = Number(lead[1]); piece = piece.slice(lead[0].length); }
    if (!piece) throw new ChemError('empty part');
    if (k) parts.push({ s: '·', t: 'n' });
    if (lead) parts.push({ s: lead[1], t: 'n' });
    const c = group(piece, parts);
    for (const [el, n] of Object.entries(c)) counts[el] = (counts[el] || 0) + n * mult;
  });
  if (chargeText) parts.push({ s: chargeText, t: 'sup' });
  if (state) parts.push({ s: `(${state})`, t: 'n' });
  return { text: src.trim(), counts, charge, state, parts };
}
function group(s, parts) {
  // a small recursive-descent reader over "Ca(OH)2", "[Fe(CN)6]"
  let i = 0;
  const read = closer => {
    const out = {};
    while (i < s.length) {
      const c = s[i];
      if (c === ')' || c === ']') { if (c !== closer) throw new ChemError('unbalanced brackets'); return out; }
      if (c === '(' || c === '[') {
        parts.push({ s: c, t: 'n' }); i++;
        const inner = read(c === '(' ? ')' : ']');
        if (s[i] !== (c === '(' ? ')' : ']')) throw new ChemError('unbalanced brackets');
        parts.push({ s: s[i], t: 'n' }); i++;
        const n = num(); for (const [el, k] of Object.entries(inner)) out[el] = (out[el] || 0) + k * n;
        continue;
      }
      const m = /^[A-Z][a-z]?/.exec(s.slice(i));
      if (!m) throw new ChemError(`not understood: ${s.slice(i, i + 6)}`);
      let el = m[0];
      if (!(el in MASS) && el.length === 2 && (el[0] in MASS)) el = el[0];          // "Co" is cobalt, but "Cx" is C then an error
      if (!(el in MASS)) throw new ChemError('unknown element: ' + el);
      parts.push({ s: el, t: 'n' }); i += el.length;
      const n = num(); out[el] = (out[el] || 0) + n;
    }
    if (closer) throw new ChemError('unbalanced brackets');
    return out;
  };
  const num = () => { const m = /^\d+/.exec(s.slice(i)); if (!m) return 1; i += m[0].length; const n = Number(m[0]); if (n < 1 || n > 9999) throw new ChemError('bad number'); parts.push({ s: m[0], t: 'sub' }); return n; };
  const r = read('');
  if (i < s.length) throw new ChemError('unbalanced brackets');
  return r;
}

export function molarMass(f) {
  const sp = typeof f === 'string' ? parseFormula(f) : f;
  return Object.entries(sp.counts).reduce((sum, [el, n]) => sum + MASS[el] * n, 0);
}
// Mass percentage of each element, in order of appearance.
export function composition(f) {
  const sp = typeof f === 'string' ? parseFormula(f) : f, M = molarMass(sp);
  return Object.entries(sp.counts).map(([el, n]) => ({ el, n, mass: MASS[el] * n, pct: M ? MASS[el] * n / M * 100 : 0 }));
}

// ---------------------------------------------------------------- reactions
const ARROW = /\s*(<=>|⇌|<->|->|→|=>|=)\s*/;
export function parseReaction(src) {
  const s = String(src == null ? '' : src).trim();
  if (s.length > 600) throw new ChemError('too long');
  const m = ARROW.exec(s); if (!m) throw new ChemError('no arrow');
  const side = t => t.split(/\s+\+\s+/).map(x => x.trim()).filter(Boolean).map(x => {
    const c = /^(\d+)\s*(?=[A-Z(\[e])/.exec(x);                        // a coefficient someone already wrote
    const sp = parseFormula(c ? x.slice(c[0].length) : x);
    return Object.assign(sp, { given: c ? Number(c[1]) : null });
  });
  const left = side(s.slice(0, m.index)), right = side(s.slice(m.index + m[0].length));
  if (!left.length || !right.length) throw new ChemError('one side is empty');
  if (left.length + right.length > 12) throw new ChemError('too many substances');
  return { left, right, arrow: /^(<=>|⇌|<->)$/.test(m[1]) ? '⇌' : '→' };
}

// Exact rational arithmetic on BigInt.
const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const frac = (n, d = 1n) => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return [n / g, d / g]; };
const sub = (a, b) => frac(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const mul = (a, b) => frac(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => frac(a[0] * b[1], a[1] * b[0]);

// Balance: returns { coef: [..left, ..right], ok } or throws ChemError('impossible' | 'ambiguous').
export function balance(rx) {
  const sp = [...rx.left, ...rx.right], nl = rx.left.length;
  const els = [...new Set(sp.flatMap(x => Object.keys(x.counts)))];
  const rows = els.map(el => sp.map((x, j) => frac(BigInt((x.counts[el] || 0) * (j < nl ? 1 : -1)))));
  if (sp.some(x => x.charge)) rows.push(sp.map((x, j) => frac(BigInt(x.charge * (j < nl ? 1 : -1)))));
  // reduced row echelon form
  const m = rows.map(r => r.slice()), n = sp.length, pivots = [];
  let r = 0;
  for (let c = 0; c < n && r < m.length; c++) {
    const p = m.findIndex((row, i) => i >= r && row[c][0] !== 0n); if (p < 0) continue;
    [m[r], m[p]] = [m[p], m[r]];
    const pv = m[r][c]; m[r] = m[r].map(v => div(v, pv));
    for (let i = 0; i < m.length; i++) if (i !== r && m[i][c][0] !== 0n) { const f = m[i][c]; m[i] = m[i].map((v, j) => sub(v, mul(f, m[r][j]))); }
    pivots.push(c); r++;
  }
  const free = [...Array(n).keys()].filter(c => !pivots.includes(c));
  if (free.length === 0) throw new ChemError('impossible');
  if (free.length > 1) throw new ChemError('ambiguous');
  // the free variable = 1; pivots from their rows; then scale to whole numbers
  const x = Array(n).fill(null); x[free[0]] = frac(1n);
  pivots.forEach((c, i) => { x[c] = frac(-m[i][free[0]][0], m[i][free[0]][1]); });
  const lcm = x.reduce((l, v) => l / gcd(l, v[1]) * v[1], 1n);
  let ints = x.map(v => v[0] * (lcm / v[1]));
  const g = ints.reduce((a, b) => gcd(a, b), 0n) || 1n; ints = ints.map(v => v / g);
  if (ints.every(v => v < 0n)) ints = ints.map(v => -v);
  if (ints.some(v => v <= 0n)) throw new ChemError('impossible');
  if (ints.some(v => v > 100000n)) throw new ChemError('impossible');
  return ints.map(Number);
}
// Are the coefficients someone wrote already balanced?
export function isBalanced(rx, coef) {
  const sp = [...rx.left, ...rx.right], nl = rx.left.length, tot = {};
  let q = 0;
  sp.forEach((x, j) => { const k = coef[j] * (j < nl ? 1 : -1); for (const [el, n] of Object.entries(x.counts)) tot[el] = (tot[el] || 0) + n * k; q += x.charge * k; });
  return q === 0 && Object.values(tot).every(v => v === 0);
}
