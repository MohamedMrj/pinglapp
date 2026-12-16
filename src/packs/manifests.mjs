// What every pack and theme is called and which tools it offers. This is small and always loaded; the code that draws a
// pack's objects (src/packs/<pack>/pack.mjs) is loaded only when a board uses the pack. Only packs that work are listed.
const L = (en, sv) => ({ en, sv });

export const PACKS = [
  {
    id: 'math', name: L('Mathematics & Teaching', 'Matematik & undervisning'), icon: 'math',
    description: L('Formulas, equations and systems of equations solved step by step, function graphs, number lines, fractions, a calculator, geometry figures, a ruler and a protractor.', 'Formler, ekvationer och ekvationssystem lösta steg för steg, funktionsgrafer, tallinjer, bråk, en kalkylator, geometrifigurer, linjal och gradskiva.'),
    tools: [
      { id: 'formula', kind: 'math.formula', label: L('Formula', 'Formel') },
      { id: 'graph', kind: 'math.graph', label: L('Function graph', 'Funktionsgraf') }, { id: 'numberline', kind: 'math.numberline', label: L('Number line', 'Tallinje') },
      { id: 'fraction', kind: 'math.fraction', label: L('Fraction', 'Bråk') }, { id: 'calc', kind: 'math.calc', label: L('Calculator', 'Kalkylator') },
      { id: 'shape', kind: 'math.shape', label: L('Geometry figure', 'Geometrifigur') }, { id: 'ruler', kind: 'math.ruler', label: L('Ruler', 'Linjal') }, { id: 'protractor', kind: 'math.protractor', label: L('Protractor', 'Gradskiva') },
      { id: 'solve', kind: 'math.solve', label: L('Solve an equation', 'Lös en ekvation') },
      { id: 'system', kind: 'math.system', label: L('System of equations', 'Ekvationssystem') },
      { id: 'construct', kind: 'math.construct', label: L('Geometry construction', 'Geometrisk konstruktion') },
      { id: 'stats', kind: 'math.stats', label: L('Statistics', 'Statistik') },
      { id: 'tree', kind: 'math.tree', label: L('Probability tree', 'Träddiagram') },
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
  {
    id: 'sci', name: L('Science & Engineering', 'Naturvetenskap & teknik'), icon: 'sci',
    description: L('Chemical formulas with molar mass, balanced reactions, a unit converter and a data plot with a fitted line.', 'Kemiska formler med molmassa, balanserade reaktioner, en enhetsomvandlare och ett diagram med anpassad linje.'),
    tools: [
      { id: 'chem', kind: 'sci.chem', label: L('Chemistry', 'Kemi') }, { id: 'convert', kind: 'sci.convert', label: L('Unit converter', 'Enhetsomvandlare') },
      { id: 'plot', kind: 'sci.plot', label: L('Data plot', 'Mätdiagram') },
    ],
  },
  {
    id: 'ux', name: L('UI/UX & Product Design', 'UI/UX & produktdesign'), icon: 'ux',
    description: L('Phone, tablet and browser frames, wireframe parts and a WCAG contrast checker.', 'Ramar för mobil, surfplatta och webbläsare, skissdelar och en WCAG-kontrastkontroll.'),
    tools: [
      { id: 'device', kind: 'ux.device', label: L('Device frame', 'Enhetsram') }, { id: 'wire', kind: 'ux.wire', label: L('Wireframe part', 'Skissdel') },
      { id: 'contrast', kind: 'ux.contrast', label: L('Contrast checker', 'Kontrastkontroll') },
    ],
  },
  {
    id: 'meet', name: L('Meetings & Workshops', 'Möten & workshoppar'), icon: 'meet',
    description: L('An agenda that follows the clock, decisions and action points, and a quick poll.', 'En dagordning som följer klockan, beslut och åtgärdspunkter, och en snabbomröstning.'),
    tools: [
      { id: 'agenda', kind: 'meet.agenda', label: L('Agenda', 'Dagordning') }, { id: 'actions', kind: 'meet.actions', label: L('Decisions & actions', 'Beslut & åtgärder') },
      { id: 'poll', kind: 'meet.poll', label: L('Quick poll', 'Snabbomröstning') },
    ],
  },
  {
    id: 'biz', name: L('Business Strategy & Data', 'Affärsstrategi & data'), icon: 'biz',
    description: L('Bar, line and pie charts written as text, KPI cards with target and trend, and SWOT, PESTLE, Business Model and Lean canvases.', 'Stapel-, linje- och cirkeldiagram skrivna som text, nyckeltal med mål och trend, och SWOT-, PESTLE-, affärsmodell- och Lean-kanvas.'),
    tools: [
      { id: 'chart', kind: 'biz.chart', label: L('Chart', 'Diagram') }, { id: 'kpi', kind: 'biz.kpi', label: L('KPI', 'Nyckeltal') },
      { id: 'canvas', kind: 'biz.canvas', label: L('Strategy canvas', 'Strategikanvas') },
    ],
  },
  {
    id: 'story', name: L('Creative Design & Storytelling', 'Kreativ design & berättande'), icon: 'story',
    description: L('A storyboard to draw in, a story arc (three acts, Freytag, hero\'s journey) and colour palettes.', 'En storyboard att rita i, en berättelsekurva (tre akter, Freytag, hjältens resa) och färgpaletter.'),
    tools: [
      { id: 'board', kind: 'story.board', label: L('Storyboard', 'Storyboard') }, { id: 'arc', kind: 'story.arc', label: L('Story arc', 'Berättelsekurva') },
      { id: 'palette', kind: 'story.palette', label: L('Colour palette', 'Färgpalett') },
    ],
  },
  {
    id: 'learn', name: L('Learning & Knowledge', 'Lärande & kunskap'), icon: 'learn',
    description: L('Flashcards to study with, a timeline from text (also BC dates), and Cornell notes.', 'Kort att plugga med, en tidslinje från text (även f.Kr.) och Cornell-anteckningar.'),
    tools: [
      { id: 'cards', kind: 'learn.cards', label: L('Flashcards', 'Glosor & kort') }, { id: 'timeline', kind: 'learn.timeline', label: L('Timeline', 'Tidslinje') },
      { id: 'cornell', kind: 'learn.cornell', label: L('Cornell notes', 'Cornell-anteckningar') },
    ],
  },
];

export const THEMES = [
  { id: 'general', name: L('General', 'Allmän'), description: L('The classic whiteboard.', 'Den vanliga tavlan.'), packs: [], tools: [] },
  { id: 'math', name: L('Mathematics & Teaching', 'Matematik & undervisning'), description: L('A board for teaching and doing maths.', 'En tavla för att undervisa i och räkna matematik.'),
    packs: ['math'], tools: ['math.formula', 'math.graph', 'math.solve', 'math.system', 'math.calc', 'math.numberline', 'math.fraction', 'math.shape', 'math.construct', 'math.stats', 'math.tree', 'math.ruler', 'math.protractor'] },
  { id: 'software', name: L('Software & Systems', 'Mjukvara & system'), description: L('A board for designing and discussing software.', 'En tavla för att designa och diskutera mjukvara.'),
    packs: ['code'], tools: ['code.block', 'code.sequence', 'code.class'] },
  { id: 'planning', name: L('Project planning', 'Projektplanering'), description: L('A board for plans, schedules and follow-up.', 'En tavla för planer, tidplaner och uppföljning.'),
    packs: ['plan'], tools: ['plan.gantt', 'plan.checklist', 'plan.calendar'] },
  { id: 'brainstorm', name: L('Brainstorming', 'Idéarbete'), description: L('A board for collecting, sorting and choosing ideas.', 'En tavla för att samla, sortera och välja idéer.'),
    packs: ['brain'], tools: ['brain.cloud', 'brain.priority', 'brain.picker'] },
  { id: 'science', name: L('Science & Engineering', 'Naturvetenskap & teknik'), description: L('A board for chemistry, physics, units and lab data.', 'En tavla för kemi, fysik, enheter och labbdata.'),
    packs: ['sci', 'math'], tools: ['sci.chem', 'sci.convert', 'sci.plot', 'math.formula', 'math.graph', 'math.calc'] },
  { id: 'design', name: L('UI/UX & Product Design', 'UI/UX & produktdesign'), description: L('A board for sketching screens and checking designs.', 'En tavla för att skissa skärmar och granska design.'),
    packs: ['ux'], tools: ['ux.device', 'ux.wire', 'ux.contrast'] },
  { id: 'meeting', name: L('Meetings & Workshops', 'Möten & workshoppar'), description: L('A board for running meetings and workshops.', 'En tavla för att hålla möten och workshoppar.'),
    packs: ['meet', 'brain'], tools: ['meet.agenda', 'meet.actions', 'meet.poll', 'brain.picker', 'brain.priority'] },
  { id: 'business', name: L('Business Strategy & Data', 'Affärsstrategi & data'), description: L('A board for strategy work and following up numbers.', 'En tavla för strategiarbete och uppföljning av siffror.'),
    packs: ['biz', 'brain'], tools: ['biz.canvas', 'biz.chart', 'biz.kpi', 'brain.priority'] },
  { id: 'creative', name: L('Creative Design & Storytelling', 'Kreativ design & berättande'), description: L('A board for stories, storyboards and visual ideas.', 'En tavla för berättelser, storyboards och visuella idéer.'),
    packs: ['story', 'brain'], tools: ['story.board', 'story.arc', 'story.palette', 'brain.cloud'] },
  { id: 'learning', name: L('Learning & Knowledge', 'Lärande & kunskap'), description: L('A board for studying, revising and organising what you learn.', 'En tavla för att plugga, repetera och ordna det du lär dig.'),
    packs: ['learn'], tools: ['learn.cards', 'learn.timeline', 'learn.cornell'] },
];

export function registerManifests(reg) { for (const p of PACKS) reg.registerPack(p); for (const t of THEMES) reg.registerTheme(t); return reg; }
