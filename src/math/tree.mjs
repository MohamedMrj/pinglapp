// Probability trees for the Math pack: branches written as indented lines, worked out exactly with fractions.
// Pure functions, no canvas. Errors and warnings are codes, so the pack can word them in Swedish or English.
//
//   Röd: 3/5            a branch and its probability: a fraction, a decimal (0,6 or 0.6) or a percentage (60 %)
//     Röd: 2/4          indented lines branch from the line above
//     Blå: ?            "?" is what is left, so that the branches from one point add up to 1
//   Blå: 2/5
//     …
// Outcomes can be marked with patterns, e.g. "Röd Röd; Blå Blå" or "Röd *" (* is any branch), and their
// probabilities are added.
import { Q } from './solve.mjs';

export const MAX_SRC = 3000, MAX_NODES = 60, MAX_DEPTH = 5, MAX_LINES = 120;
export class TreeError extends Error { constructor(code, line, arg) { super(code); this.name = 'TreeError'; this.code = code; this.line = line; this.arg = arg; } }
const one = new Q(1n), zero = new Q(0n);

// "3/5", "0,6", "0.6", "60%", "60 %", "1" -> Q; "?" -> 'rest'; anything else -> null.
export function prob(s) {
  const t = String(s).trim().replace(/\s+/g, '');
  if (t === '?') return 'rest';
  let m;
  if ((m = /^(\d+)\/(\d+)$/.exec(t))) return m[2] === '0' || /^0+$/.test(m[2]) ? null : new Q(BigInt(m[1]), BigInt(m[2]));
  if ((m = /^(\d+(?:[.,]\d+)?)%$/.exec(t))) return Q.of(Number(m[1].replace(',', '.'))).div(100);
  if ((m = /^(\d+(?:[.,]\d+)?|[.,]\d+)$/.exec(t))) return Q.of(Number(m[1].replace(',', '.').replace(/^\./, '0.')));
  return null;
}

// Text -> { root, leaves, total, warnings }. Each node: { label, p: Q, line, depth, children }.
// Leaves: { path: [labels], probs: [Q], p: Q }. Throws TreeError for text it can't read.
export function parseTree(src) {
  const root = { label: '', p: one, depth: -1, children: [] };
  const stack = [{ node: root, indent: -1 }];
  let nodes = 0;
  String(src || '').slice(0, MAX_SRC).split('\n').slice(0, MAX_LINES).forEach((raw, i) => {
    const line = i + 1, code = raw.replace(/#.*$/, '').replace(/\s+$/, '');
    if (!code.trim()) return;
    const indent = code.replace(/\t/g, '  ').search(/\S/);
    const text = code.trim().replace(/^[-•*]\s+/, '');
    let m = /^(.*?)\s*[:|]\s*(\S.*)$/.exec(text) || /^(.*\S)\s+(\S+)$/.exec(text);
    if (!m || !m[1].trim()) throw new TreeError('syntax', line, text.slice(0, 30));
    const label = m[1].trim().slice(0, 40), p = prob(m[2]);
    if (p === null) throw new TreeError('prob', line, m[2].trim().slice(0, 20));
    if (p !== 'rest' && p.sub(one).sign() > 0) throw new TreeError('range', line, m[2].trim());
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1].node;
    if (parent.depth + 1 >= MAX_DEPTH) throw new TreeError('deep', line, MAX_DEPTH);
    if (++nodes > MAX_NODES) throw new TreeError('many', line, MAX_NODES);
    const node = { label, p, raw: p === 'rest' ? null : m[2].trim().replace(/\s+/g, ' '), line, depth: parent.depth + 1, children: [] };
    parent.children.push(node); stack.push({ node, indent });
  });
  if (!root.children.length) throw new TreeError('empty', 0);
  const warnings = [];
  // "?" takes what the other branches from the same point leave; then each point's branches must add up to 1
  (function settle(n) {
    if (!n.children.length) return;
    const rest = n.children.filter(c => c.p === 'rest');
    if (rest.length > 1) throw new TreeError('rests', rest[1].line);
    let sum = n.children.filter(c => c.p !== 'rest').reduce((s, c) => s.add(c.p), zero);
    if (rest.length) {
      const left = one.sub(sum);
      if (left.sign() < 0) throw new TreeError('over', rest[0].line, sum.text());
      rest[0].p = left; rest[0].rest = true; rest[0].raw = left.text(); sum = one;
    }
    if (!sum.eq(one)) warnings.push({ code: 'sum', line: n.children[0].line, arg: sum.text(), under: n.label });
    n.children.forEach(settle);
  })(root);
  const leaves = [];
  (function walk(n, nodes) {
    if (!n.children.length) { leaves.push({ path: nodes.map(x => x.label), probs: nodes.map(x => x.p), raws: nodes.map(x => x.raw), p: nodes.reduce((a, x) => a.mul(x.p), one), node: n }); return; }
    for (const c of n.children) walk(c, nodes.concat(c));
  })(root, []);
  return { root, leaves, total: leaves.reduce((s, l) => s.add(l.p), zero), warnings };
}

// Patterns "Röd Röd; Blå *" -> which leaves they mark. A pattern matches a path of the same length, label by label
// (case ignored), "*" matching any label. Labels with spaces are written with "_" or in quotes: "Två sexor".
export function parsePatterns(s) {
  return String(s || '').split(/[;\n]/).map(p => p.trim()).filter(Boolean).slice(0, 20).map(p => {
    const out = []; const re = /"([^"]*)"|(\S+)/g; let m;
    while ((m = re.exec(p.replace(/,/g, ' ')))) out.push((m[1] ?? m[2].replace(/_/g, ' ')).toLowerCase());
    return out;
  });
}
export const matches = (leaf, pat) => pat.length === leaf.path.length && pat.every((w, i) => w === '*' || w === leaf.path[i].toLowerCase());
export function marked(tree, patterns) {
  const pats = Array.isArray(patterns) ? patterns : parsePatterns(patterns);
  const hit = tree.leaves.map(l => pats.some(p => matches(l, p)));
  return { hit, p: tree.leaves.reduce((s, l, i) => (hit[i] ? s.add(l.p) : s), zero), any: pats.length > 0 };
}
