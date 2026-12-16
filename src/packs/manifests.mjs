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
  {
    id: 'code', name: L('Software & Systems', 'Mjukvara & system'), icon: 'code',
    description: L('Code with syntax colours, sequence diagrams, UML classes and database tables, written as text.', 'Kod med syntaxfärger, sekvensdiagram, UML-klasser och databastabeller, skrivna som text.'),
    tools: [
      { id: 'block', kind: 'code.block', label: L('Code', 'Kod') }, { id: 'sequence', kind: 'code.sequence', label: L('Sequence diagram', 'Sekvensdiagram') },
      { id: 'class', kind: 'code.class', label: L('Class / table', 'Klass / tabell') },
    ],
  },
  {
    id: 'plan', name: L('Project management & planning', 'Projektledning & planering'), icon: 'plan',
    description: L('Gantt charts and month calendars written as text, and checklists with progress.', 'Gantt-scheman och månadskalendrar skrivna som text, och checklistor med förlopp.'),
    tools: [
      { id: 'gantt', kind: 'plan.gantt', label: L('Gantt chart', 'Gantt-schema') }, { id: 'calendar', kind: 'plan.calendar', label: L('Month calendar', 'Månadskalender') },
      { id: 'checklist', kind: 'plan.checklist', label: L('Checklist', 'Checklista') },
    ],
  },
  {
    id: 'brain', name: L('Brainstorming', 'Idéarbete'), icon: 'brain',
    description: L('A word cloud of the board\'s own notes, a random picker and a priority chart.', 'Ett ordmoln av tavlans egna lappar, en slumpväljare och en prioriteringsmatris.'),
    tools: [
      { id: 'cloud', kind: 'brain.cloud', label: L('Word cloud', 'Ordmoln') }, { id: 'picker', kind: 'brain.picker', label: L('Random picker', 'Slumpväljare') },
      { id: 'priority', kind: 'brain.priority', label: L('Priority chart', 'Prioriteringsmatris') },
    ],
  },
];

export const THEMES = [
  { id: 'general', name: L('General', 'Allmän'), description: L('The classic whiteboard.', 'Den vanliga tavlan.'), packs: [], tools: [] },
  { id: 'math', name: L('Mathematics & Teaching', 'Matematik & undervisning'), description: L('A board for teaching and doing maths.', 'En tavla för att undervisa i och räkna matematik.'),
    packs: ['math'], tools: ['math.formula', 'math.graph', 'math.calc', 'math.numberline', 'math.fraction', 'math.shape', 'math.ruler', 'math.protractor'] },
  { id: 'software', name: L('Software & Systems', 'Mjukvara & system'), description: L('A board for designing and discussing software.', 'En tavla för att designa och diskutera mjukvara.'),
    packs: ['code'], tools: ['code.block', 'code.sequence', 'code.class'] },
  { id: 'planning', name: L('Project planning', 'Projektplanering'), description: L('A board for plans, schedules and follow-up.', 'En tavla för planer, tidplaner och uppföljning.'),
    packs: ['plan'], tools: ['plan.gantt', 'plan.checklist', 'plan.calendar'] },
  { id: 'brainstorm', name: L('Brainstorming', 'Idéarbete'), description: L('A board for collecting, sorting and choosing ideas.', 'En tavla för att samla, sortera och välja idéer.'),
    packs: ['brain'], tools: ['brain.cloud', 'brain.priority', 'brain.picker'] },
];

export function registerManifests(reg) { for (const p of PACKS) reg.registerPack(p); for (const t of THEMES) reg.registerTheme(t); return reg; }
