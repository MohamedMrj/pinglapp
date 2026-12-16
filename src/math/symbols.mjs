// The Math pack's symbol palette and calculator keypad: what each button shows and what it types.
// `tex` is inserted into a formula; `|` marks where the cursor goes afterwards (templates such as \frac{‸}{}).
// `names` are search words in English and Swedish. The keypad keys type calculator syntax (see eval.mjs), not LaTeX.
const L = (en, sv) => ({ en, sv });
const s = (ch, tex, names = '') => ({ ch, tex, names });
const greek = (names) => names.map(([ch, name, sv]) => s(ch, '\\' + name, `${name} ${sv || ''}`));

export const CATEGORIES = [
  { id: 'structure', name: L('Structures', 'Strukturer'), items: [
    { ch: 'a⁄b', tex: '\\frac{‸}{}', names: 'fraction frac bråk division' }, { ch: '√', tex: '\\sqrt{‸}', names: 'square root kvadratrot rot' }, { ch: 'ⁿ√', tex: '\\sqrt[‸]{}', names: 'nth root n-te rot' },
    { ch: 'xⁿ', tex: '^{‸}', names: 'power exponent superscript potens upphöjt' }, { ch: 'xₙ', tex: '_{‸}', names: 'subscript index nedsänkt' }, { ch: 'xₙᵐ', tex: '_{‸}^{}', names: 'both indices' },
    { ch: '( )', tex: '\\left( ‸ \\right)', names: 'parentheses brackets parenteser' }, { ch: '[ ]', tex: '\\left[ ‸ \\right]', names: 'square brackets hakparenteser' }, { ch: '{ }', tex: '\\left\\{ ‸ \\right\\}', names: 'braces klammer' },
    { ch: '| |', tex: '\\left| ‸ \\right|', names: 'absolute value belopp abs' }, { ch: '⌊ ⌋', tex: '\\lfloor | \\rfloor', names: 'floor golv' }, { ch: '⌈ ⌉', tex: '\\lceil | \\rceil', names: 'ceiling tak' },
    { ch: 'a̅', tex: '\\overline{‸}', names: 'overline bar streck medelvärde' }, { ch: 'v⃗', tex: '\\vec{‸}', names: 'vector vektor' }, { ch: 'x̂', tex: '\\hat{‸}', names: 'hat' },
    { ch: '2×2', tex: '\\begin{pmatrix} ‸ & \\\\ & \\end{pmatrix}', names: 'matrix matris 2x2' }, { ch: '3×3', tex: '\\begin{pmatrix} ‸ & & \\\\ & & \\\\ & & \\end{pmatrix}', names: 'matrix matris 3x3' },
    { ch: 'det', tex: '\\begin{vmatrix} ‸ & \\\\ & \\end{vmatrix}', names: 'determinant determinant' }, { ch: '{ cases', tex: '\\begin{cases} ‸ & \\\\ & \\end{cases}', names: 'cases piecewise fallskillnad styckvis' },
    { ch: 'n over k', tex: '\\binom{‸}{}', names: 'binomial binomialkoefficient' },
  ] },
  { id: 'calculus', name: L('Calculus', 'Analys'), items: [
    { ch: '∑', tex: '\\sum_{‸}^{}', names: 'sum summa sigma' }, { ch: '∏', tex: '\\prod_{‸}^{}', names: 'product produkt' }, { ch: '∫', tex: '\\int_{‸}^{}', names: 'integral integral' }, { ch: '∬', tex: '\\iint', names: 'double integral dubbelintegral' },
    { ch: '∮', tex: '\\oint', names: 'contour integral kurvintegral' }, { ch: 'lim', tex: '\\lim_{‸ \\to }', names: 'limit gränsvärde' }, { ch: '∂', tex: '\\partial', names: 'partial derivative partiell' },
    { ch: 'd/dx', tex: '\\frac{d}{dx}', names: 'derivative derivata' }, { ch: '∂/∂x', tex: '\\frac{\\partial ‸}{\\partial x}', names: 'partial derivative partiell derivata' }, { ch: '∇', tex: '\\nabla', names: 'nabla gradient del' },
    { ch: '∞', tex: '\\infty', names: 'infinity oändligheten' }, { ch: 'f′', tex: "f'", names: 'prime derivative derivata' }, { ch: 'Δ', tex: '\\Delta', names: 'delta change förändring' },
  ] },
  { id: 'operators', name: L('Operators', 'Operatorer'), items: [
    ...[['±', 'pm'], ['∓', 'mp'], ['×', 'times'], ['·', 'cdot'], ['÷', 'div'], ['∗', 'ast'], ['∘', 'circ'], ['⊕', 'oplus'], ['⊗', 'otimes']].map(([ch, n]) => s(ch, '\\' + n, n)),
    s('sin', '\\sin ', 'sine sinus'), s('cos', '\\cos ', 'cosine cosinus'), s('tan', '\\tan ', 'tangent tangens'), s('ln', '\\ln ', 'natural logarithm naturlig logaritm'), s('log', '\\log ', 'logarithm logaritm'), s('exp', '\\exp ', 'exponential'),
    s('min', '\\min ', 'minimum'), s('max', '\\max ', 'maximum'),
  ] },
  { id: 'relations', name: L('Relations', 'Relationer'), items: [
    ...[['≤', 'leq', 'less equal mindre än eller lika'], ['≥', 'geq', 'greater equal större än eller lika'], ['≠', 'neq', 'not equal skilt från'], ['≈', 'approx', 'approximately ungefär lika'], ['≡', 'equiv', 'equivalent kongruent'],
      ['∼', 'sim', 'similar likformig'], ['≅', 'cong', 'congruent kongruent'], ['∝', 'propto', 'proportional proportionell'], ['≪', 'll', 'much less'], ['≫', 'gg', 'much greater'], ['∣', 'mid', 'divides delar'], ['∥', 'parallel', 'parallel parallell'], ['⊥', 'perp', 'perpendicular vinkelrät']]
      .map(([ch, n, nm]) => s(ch, '\\' + n, nm)),
    s('<', '<', 'less mindre'), s('>', '>', 'greater större'), s('=', '=', 'equals lika'),
  ] },
  { id: 'sets', name: L('Sets & logic', 'Mängder & logik'), items: [
    ...[['∈', 'in', 'element of tillhör'], ['∉', 'notin', 'not element of tillhör inte'], ['⊂', 'subset', 'subset delmängd'], ['⊆', 'subseteq', 'subset or equal'], ['⊃', 'supset', 'superset'], ['∪', 'cup', 'union union'], ['∩', 'cap', 'intersection snitt'],
      ['∖', 'setminus', 'set minus'], ['∅', 'emptyset', 'empty set tomma mängden'], ['∀', 'forall', 'for all för alla'], ['∃', 'exists', 'exists det finns'], ['¬', 'neg', 'not negation icke'], ['∧', 'wedge', 'and och'], ['∨', 'vee', 'or eller'],
      ['⇒', 'Rightarrow', 'implies medför'], ['⇔', 'iff', 'if and only if om och endast om']].map(([ch, n, nm]) => s(ch, '\\' + n, nm)),
    s('ℝ', '\\mathbb{R}', 'real numbers reella tal'), s('ℕ', '\\mathbb{N}', 'natural numbers naturliga tal'), s('ℤ', '\\mathbb{Z}', 'integers heltal'), s('ℚ', '\\mathbb{Q}', 'rational numbers rationella tal'), s('ℂ', '\\mathbb{C}', 'complex numbers komplexa tal'),
  ] },
  { id: 'arrows', name: L('Arrows', 'Pilar'), items: [['→', 'rightarrow'], ['←', 'leftarrow'], ['↔', 'leftrightarrow'], ['⇒', 'Rightarrow'], ['⇐', 'Leftarrow'], ['⇔', 'Leftrightarrow'], ['↦', 'mapsto'], ['↑', 'uparrow'], ['↓', 'downarrow']].map(([ch, n]) => s(ch, '\\' + n, 'arrow pil ' + n)) },
  { id: 'greek', name: L('Greek', 'Grekiska'), items: [
    ...greek([['α', 'alpha', 'alfa'], ['β', 'beta'], ['γ', 'gamma'], ['δ', 'delta'], ['ε', 'epsilon'], ['ζ', 'zeta'], ['η', 'eta'], ['θ', 'theta', 'teta'], ['ι', 'iota'], ['κ', 'kappa'], ['λ', 'lambda'], ['μ', 'mu', 'my'], ['ν', 'nu', 'ny'], ['ξ', 'xi'],
      ['π', 'pi'], ['ρ', 'rho', 'ro'], ['σ', 'sigma'], ['τ', 'tau'], ['υ', 'upsilon'], ['φ', 'phi', 'fi'], ['χ', 'chi', 'chi'], ['ψ', 'psi'], ['ω', 'omega'],
      ['Γ', 'Gamma'], ['Δ', 'Delta'], ['Θ', 'Theta'], ['Λ', 'Lambda'], ['Ξ', 'Xi'], ['Π', 'Pi'], ['Σ', 'Sigma'], ['Φ', 'Phi'], ['Ψ', 'Psi'], ['Ω', 'Omega']]),
  ] },
  { id: 'geometry', name: L('Geometry', 'Geometri'), items: [s('∠', '\\angle', 'angle vinkel'), s('△', '\\triangle', 'triangle triangel'), s('°', '^{\\circ}', 'degree grader'), s('⊥', '\\perp', 'perpendicular vinkelrät'), s('∥', '\\parallel', 'parallel parallell'),
    s('≅', '\\cong', 'congruent kongruent'), s('∼', '\\sim', 'similar likformig'), s('π', '\\pi', 'pi'), s('′', "'", 'prime minut'), s('AB̅', '\\overline{AB}', 'segment sträcka')] },
  { id: 'dots', name: L('Misc', 'Övrigt'), items: [s('…', '\\ldots', 'dots punkter'), s('⋯', '\\cdots', 'center dots'), s('⋮', '\\vdots', 'vertical dots'), s('⋱', '\\ddots', 'diagonal dots'), s('ℏ', '\\hbar', 'h bar'), s('ℓ', '\\ell', 'ell'), s('ℵ', '\\aleph', 'aleph'), s('%', '\\%', 'percent procent'), s('␣', '\\quad ', 'space mellanslag')] },
];

// Search over names, characters and LaTeX: every word typed must be found (case-insensitive). Empty query returns nothing.
export function search(query, limit = 60) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const cat of CATEGORIES) for (const it of cat.items) {
    const hay = (it.ch + ' ' + it.tex + ' ' + it.names).toLowerCase();
    if (words.every(w => hay.includes(w))) { out.push(it); if (out.length >= limit) return out; }
  }
  return out;
}
// Inserting a template into a text: returns { text, caret } with the `‸` removed and the caret where it stood.
export function insert(text, start, end, snippet) {
  text = String(text); start = Math.max(0, Math.min(text.length, start | 0)); end = Math.max(start, Math.min(text.length, end | 0));
  const selected = text.slice(start, end), bar = snippet.indexOf('‸');
  let ins = bar < 0 ? snippet : snippet.slice(0, bar) + snippet.slice(bar + 1);
  let caret = bar < 0 ? ins.length : bar;
  if (bar >= 0 && selected) { ins = snippet.slice(0, bar) + selected + snippet.slice(bar + 1); caret = bar + selected.length; }   // the selection goes into the first slot
  return { text: text.slice(0, start) + ins + text.slice(end), caret: start + caret };
}

// The calculator keypad. kind: 'num' | 'op' | 'fn' | 'ctl'. `type` is what is typed; ctl keys are handled by the page.
export const KEYPAD = {
  basic: [
    ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'], ['÷', '÷', 'op'], ['⌫', 'back', 'ctl'],
    ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'], ['×', '×', 'op'], ['C', 'clear', 'ctl'],
    ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'], ['−', '−', 'op'], ['(', '(', 'op'],
    ['0', '0', 'num'], [',', ',', 'num'], ['%', '%', 'op'], ['+', '+', 'op'], [')', ')', 'op'],
  ],
  scientific: [
    ['sin', 'sin(', 'fn'], ['cos', 'cos(', 'fn'], ['tan', 'tan(', 'fn'], ['√', 'sqrt(', 'fn'], ['xʸ', '^', 'op'],
    ['asin', 'asin(', 'fn'], ['acos', 'acos(', 'fn'], ['atan', 'atan(', 'fn'], ['ln', 'ln(', 'fn'], ['x²', '^2', 'op'],
    ['π', 'π', 'fn'], ['e', 'e', 'fn'], ['log', 'log(', 'fn'], ['|x|', 'abs(', 'fn'], ['n!', '!', 'op'],
    ['nCr', 'nCr(', 'fn'], ['mod', 'mod(', 'fn'], ['min', 'min(', 'fn'], ['max', 'max(', 'fn'], [';', ';', 'op'],
  ],
};
// Applies a keypad key to the expression text: returns { text, caret }.
export function keypress(text, start, end, key) {
  text = String(text); start = Math.max(0, Math.min(text.length, start | 0)); end = Math.max(start, Math.min(text.length, end | 0));
  if (key === 'clear') return { text: '', caret: 0 };
  if (key === 'back') {
    if (end > start) return { text: text.slice(0, start) + text.slice(end), caret: start };
    if (start === 0) return { text, caret: 0 };
    return { text: text.slice(0, start - 1) + text.slice(start), caret: start - 1 };
  }
  return { text: text.slice(0, start) + key + text.slice(end), caret: start + key.length };
}
