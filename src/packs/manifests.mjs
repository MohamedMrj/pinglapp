// What every pack and theme is called and which tools it offers. This is small and always loaded; the code that draws a
// pack's objects (src/packs/<pack>/pack.mjs) is loaded only when a board uses the pack. Only packs that work are listed.
const L = (en, sv) => ({ en, sv });

export const PACKS = [
  {
    id: 'math', name: L('Mathematics & Teaching', 'Matematik & undervisning'), icon: 'math',
    description: L('Formulas, function graphs, number lines, fractions, a calculator, geometry figures, a ruler and a protractor.', 'Formler, funktionsgrafer, tallinjer, bråk, en kalkylator, geometrifigurer, linjal och gradskiva.'),
    tools: [
      { id: 'formula', kind: 'math.formula', label: L('Formula', 'Formel') },
      { id: 'graph', kind: 'math.graph', label: L('Function graph', 'Funktionsgraf') }, { id: 'numberline', kind: 'math.numberline', label: L('Number line', 'Tallinje') },
      { id: 'fraction', kind: 'math.fraction', label: L('Fraction', 'Bråk') }, { id: 'calc', kind: 'math.calc', label: L('Calculator', 'Kalkylator') },
      { id: 'shape', kind: 'math.shape', label: L('Geometry figure', 'Geometrifigur') }, { id: 'ruler', kind: 'math.ruler', label: L('Ruler', 'Linjal') }, { id: 'protractor', kind: 'math.protractor', label: L('Protractor', 'Gradskiva') },
    ],
  },
];

export const THEMES = [
  { id: 'general', name: L('General', 'Allmän'), description: L('The classic whiteboard.', 'Den vanliga tavlan.'), packs: [], tools: [] },
  { id: 'math', name: L('Mathematics & Teaching', 'Matematik & undervisning'), description: L('A board for teaching and doing maths.', 'En tavla för att undervisa i och räkna matematik.'),
    packs: ['math'], tools: ['math.formula', 'math.graph', 'math.calc', 'math.numberline', 'math.fraction', 'math.shape', 'math.ruler', 'math.protractor'] },
];

export function registerManifests(reg) { for (const p of PACKS) reg.registerPack(p); for (const t of THEMES) reg.registerTheme(t); return reg; }
