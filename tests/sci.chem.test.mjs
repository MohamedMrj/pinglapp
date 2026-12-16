// Chemistry: formulas (ions, hydrates, complexes, Unicode), molar masses, composition, and exact balancing.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula, molarMass, composition, parseReaction, balance, isBalanced, normalise, MASS, ELEMENTS, ChemError } from '../src/sci/chem.mjs';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);
const counts = f => JSON.parse(JSON.stringify(parseFormula(f).counts));
const shown = f => parseFormula(f).parts.map(x => x.t === 'n' ? x.s : x.t === 'sub' ? '_' + x.s : '^' + x.s).join('');

describe('the periodic table', () => {
  test('118 elements, in order, with sane masses', () => {
    assert.equal(ELEMENTS.length, 118); assert.equal(ELEMENTS[0], 'H'); assert.equal(ELEMENTS[25], 'Fe'); assert.equal(ELEMENTS[117], 'Og');
    for (let i = 0; i + 10 < 118; i++) assert.ok(MASS[ELEMENTS[i + 10]] > MASS[ELEMENTS[i]], ELEMENTS[i] + ' < ' + ELEMENTS[i + 10]);     // heavier further on (a few neighbours swap, as in nature)
    near(MASS.C, 12.011, 0.001); near(MASS.O, 15.999, 0.001); near(MASS.Au, 196.97);
  });
});
describe('formulas', () => {
  test('simple, brackets, complexes, hydrates', () => {
    assert.deepEqual(counts('H2O'), { H: 2, O: 1 }); assert.deepEqual(counts('Ca(OH)2'), { Ca: 1, O: 2, H: 2 });
    assert.deepEqual(counts('K4[Fe(CN)6]'), { K: 4, Fe: 1, C: 6, N: 6 }); assert.deepEqual(counts('CuSO4·5H2O'), { Cu: 1, S: 1, O: 9, H: 10 });
    assert.deepEqual(counts('CuSO4*5H2O'), counts('CuSO4·5H2O')); assert.deepEqual(counts('Al2(SO4)3'), { Al: 2, S: 3, O: 12 });
  });
  test('ions written the ways chemists write them', () => {
    const q = f => parseFormula(f).charge;
    assert.equal(q('Fe3+'), 3); assert.equal(q('Fe^3+'), 3); assert.equal(q('Fe³⁺'), 3); assert.equal(q('NH4+'), 1); assert.deepEqual(counts('NH4+'), { N: 1, H: 4 });
    assert.equal(q('SO42-'), -2); assert.deepEqual(counts('SO42-'), { S: 1, O: 4 }); assert.equal(q('SO4^2-'), -2); assert.equal(q('SO₄²⁻'), -2);
    assert.equal(q('HCO3-'), -1); assert.deepEqual(counts('HCO3-'), { H: 1, C: 1, O: 3 }); assert.equal(q('PO43-'), -3); assert.equal(q('Cr2O72-'), -2);
    assert.equal(q('O2-'), -2, 'one element: the digits are the charge'); assert.equal(q('[Fe(CN)6]4-'), -4); assert.equal(q('Cl−'), -1); assert.equal(q('e-'), -1);
  });
  test('states are kept for display and do not count', () => {
    const p = parseFormula('Na+(aq)'); assert.equal(p.state, 'aq'); assert.equal(p.charge, 1); assert.equal(shown('Na+(aq)'), 'Na^+(aq)'); assert.equal(parseFormula('H2O(l)').state, 'l');
  });
  test('drawing parts: subscripts and superscripts', () => { assert.equal(shown('H2SO4'), 'H_2SO_4'); assert.equal(shown('SO42-'), 'SO_4^2−'); assert.equal(shown('CuSO4·5H2O'), 'CuSO_4·5H_2O'); });
  test('mistakes are named', () => {
    const err = f => { try { parseFormula(f); return null; } catch (e) { assert.ok(e instanceof ChemError, f); return e.message; } };
    assert.match(err('Xy2'), /unknown element: Xy/); assert.match(err('(H2O'), /brackets/); assert.match(err('H2O)'), /brackets/); assert.match(err('h2o'), /not understood/);
    assert.equal(err(''), 'empty'); assert.equal(err(null), 'empty'); assert.equal(err('x'.repeat(300)), 'too long'); assert.match(err('+'), /not understood|empty/);
  });
  test('Unicode is normalised', () => { assert.equal(normalise('H₂O'), 'H2O'); assert.equal(normalise('Fe³⁺'), 'Fe^3+'); assert.equal(normalise('SO₄²⁻'), 'SO4^2-'); assert.equal(normalise('Cl−'), 'Cl-'); });
});
describe('molar mass and composition', () => {
  test('textbook values', () => {
    near(molarMass('H2O'), 18.015); near(molarMass('NaCl'), 58.44); near(molarMass('C6H12O6'), 180.156); near(molarMass('H2SO4'), 98.07);
    near(molarMass('CuSO4·5H2O'), 249.68); near(molarMass('Ca(OH)2'), 74.09); near(molarMass('e-'), 0);
  });
  test('composition adds up to 100 %', () => {
    const c = composition('H2O'); assert.deepEqual(c.map(x => x.el), ['H', 'O']); near(c.reduce((a, x) => a + x.pct, 0), 100, 1e-9); near(c[1].pct, 88.81);
  });
});
describe('reactions', () => {
  const bal = r => balance(parseReaction(r));
  test('classic balancing', () => {
    assert.deepEqual(bal('Fe + O2 -> Fe2O3'), [4, 3, 2]); assert.deepEqual(bal('C3H8 + O2 -> CO2 + H2O'), [1, 5, 3, 4]);
    assert.deepEqual(bal('H2 + O2 = H2O'), [2, 1, 2]); assert.deepEqual(bal('KMnO4 + HCl → KCl + MnCl2 + H2O + Cl2'), [2, 16, 2, 2, 8, 5]);
    assert.deepEqual(bal('C6H12O6 + O2 -> CO2 + H2O'), [1, 6, 6, 6]); assert.deepEqual(bal('Al + CuSO4 -> Al2(SO4)3 + Cu'), [2, 3, 1, 3]);
  });
  test('ions and electrons: charge is balanced too', () => {
    assert.deepEqual(bal('MnO4- + Fe2+ + H+ -> Mn2+ + Fe3+ + H2O'), [1, 5, 8, 1, 5, 4]);
    assert.deepEqual(bal('Cr2O72- + H+ + e- -> Cr3+ + H2O'), [1, 14, 6, 2, 7]);
    assert.deepEqual(bal('Cu + NO3^- + H^+ -> Cu^2+ + NO + H2O'), [3, 2, 8, 3, 2, 4]);
  });
  test('impossible and ambiguous reactions say so', () => {
    const err = r => { try { bal(r); return null; } catch (e) { return e.message; } };
    assert.equal(err('H2O -> H2O2'), 'impossible'); assert.equal(err('H2 + O2 -> H2O + H2O2'), 'ambiguous'); assert.equal(err('Na -> Cl'), 'impossible');
    assert.equal(err('H2 + O2'), 'no arrow'); assert.equal(err('-> H2O'), 'one side is empty'); assert.match(err('A -> B'), /unknown element/);
  });
  test('arrows and the coefficients someone wrote', () => {
    const rx = parseReaction('2H2 + O2 -> 2H2O'); assert.deepEqual([...rx.left, ...rx.right].map(x => x.given), [2, null, 2]);
    assert.ok(isBalanced(rx, [2, 1, 2])); assert.ok(!isBalanced(rx, [1, 1, 1]));
    assert.equal(parseReaction('N2 + 3H2 <=> 2NH3').arrow, '⇌'); assert.equal(parseReaction('N2O4 ⇌ NO2').arrow, '⇌'); assert.equal(parseReaction('H2 -> H').arrow, '→');
  });
  test('limits and junk never hang or crash', () => {
    for (const r of ['', null, '->', '+ ->', 'H + + H -> H2', 'H'.repeat(700) + ' -> H', Array(14).fill('H2').join(' + ') + ' -> H2']) assert.throws(() => bal(r), ChemError, String(r).slice(0, 30));
  });
});
