# Whiteboard: themes, tool packs and objects

## Concepts

- **Theme**: a board's starting point (`board.theme`, default `general`). It decides which packs are on and in which order their tools show.
  Themes are about *what you work on* (teaching maths, software design ...), not about looks. Light/dark mode and paper colour stay separate.
- **Tool pack** (`board.packs`): extra tools that can be switched on for a board on top of its theme. Any combination works.
- **Object kind**: one sort of board object a pack adds, e.g. `math.graph`. Stored as a normal board item:
  `{ id, type: 'obj', kind: 'math.graph', v: 1, x, y, w, h, z, author, data: { ... } }`.
- Changing the theme or packs never touches objects. An object whose pack is not loaded (or that comes from a newer app, `v` too high)
  is kept untouched and shown as a dashed placeholder, so nothing is lost between versions or between people.

## Where things live

| Path | Role |
|---|---|
| `src/packs/registry.mjs` | the registry: kinds, packs, themes; board meta, toolbar order, object checks, field editing, presets (pure, tested in Node) |
| `src/packs/manifests.mjs` | names and tools of every pack and theme (always loaded, small) |
| `src/packs/<pack>/pack.mjs` | the kinds of a pack: defaults, fields, validation, drawing (loaded only when a board uses the pack) |
| `src/math/eval.mjs` | the safe maths engine (no `eval`): tokeniser, parser, closures, number formatting |
| `src/entry/*.mjs` | tiny entry points bundled to `packs/core.js` and `packs/<pack>.js` |
| `packs/*.js` | generated bundles, committed so GitHub Pages can serve them. `npm run build:packs` regenerates; `build.mjs` and a test fail if they are stale |
| `index.html` | the page side: loading (`wbLoadPack`), drawing (`wbDrawObj`), pack tools in the toolbar, theme menu, the field bar, sharing of theme and packs |

## Adding a pack (the recipe)

1. `src/packs/<id>/pack.mjs`: export `register(reg)` that calls `reg.registerKind({ id: '<id>.<name>', pack, version, label, defaults, fields, validate, draw })` for each kind.
   `draw(c, item, ctx)` gets a canvas context and `ctx = { col, ink, bg, font, locale }`; always draw through `ctx.col()` so dark mode works.
   Fields (`text`, `number` (optionally `slider`), `select` (with `labels`), `bool`, `color`) become the object's settings bar automatically; `row` groups fields on one line.
2. Add the pack and its tools to `src/packs/manifests.mjs` (and a theme if it has one). Add `src/entry/<id>.mjs` and its line in `build-packs.mjs`.
3. Add toolbar icons in `WB_PACK_ICON` in `index.html` (or the first letter of the tool name is used), and the pack file to `DEPLOY`/`PACK_FILES` in `build.mjs` and `ASSETS` in `sw.js`.
4. Tests: kinds are testable with a recording canvas (see `tests/math.pack.test.mjs`); put end-to-end checks in `tests/packs.e2e.test.mjs`.
5. `npm run build:packs`, then `npm run test:dist`.

Rules for kinds: keep state in plain `data` (it is saved, synced, undone and exported like any item); validate everything (other people can send anything);
never run user text as code (use `src/math/eval.mjs`); never throw from `draw`; raise `version` and add `migrate(data, from)` when the data format changes
(old objects must keep loading).

## Offline and the portable file

- Hosted: `sw.js` pre-caches `packs/core.js` and every pack file, so packs work offline once the app has been installed.
- Portable (`dist/portable/pinglapp.html`): the core is inlined and each pack is embedded as `<script type="text/ping-pack" data-pack="id">`; `wbLoadPack` runs it on demand.

## Math pack, phase 1 (done)

Function graph (up to three functions, parameters a/b/c with sliders, window, grid, zeros, radians or degrees, asymptotes handled),
number line (range, step, marked points that can be expressions), fraction picture (bars or circles, mixed number, decimal, percent),
calculator card (exact fraction next to the decimal, error messages, radians or degrees). Decimal comma works in the settings and in expressions.

Formula (`math.formula`): LaTeX subset typeset on the canvas by `src/math/tex.mjs` (parse to tree, layout with measured boxes, draw ops; so it
exports to PNG/PDF and follows dark mode). Supports `\frac \sqrt[n] ^ _ \sum \int \lim \prod`, `\left..\right`, matrices, cases, accents, vectors,
Greek and ~150 symbols; errors are shown in place and the text is never lost. The settings bar has a Σ button (searchable symbol palette by category,
inserting at the caret) and, for calculators, a 123 keypad. Both come from `src/math/symbols.mjs`, available to other packs as
`registry.helper('math.symbols')`.

Geometry (`src/math/geometry.mjs`, pure functions): the geometry figure (`math.shape`) draws a triangle from three sides, a right triangle
from its legs, a rectangle, a circle or a regular polygon to scale, labels its sides and lists perimeter, area, angles, hypotenuse/diagonal,
with the triangle's type (right/acute/obtuse, equilateral/isosceles/scalene) and the user's unit. Impossible sides are said so. The ruler
(`math.ruler`; cm, mm or inches, lying or upright) and the protractor (`math.protractor`) are real size at 100 % zoom and can be laid over
other objects.

Field types: text, textarea (`code: true` for monospace and Tab indenting, `rows`), number, select, bool, color. Field options a kind can use: `row` (fields on the same row), `slider`, `int`, `labels` (select option names per language), `symbols`/`keypad`
(the Σ and 123 pickers), `when: { key: [values] }` (show the field only while the object's data matches; several fields may share a key with
different labels, e.g. "r (radius)" for circles), and on the kind `fit(it, measure)` with `fitKeys` (resize the object to its content when
one of those fields changes; `fitAnchor: 'topleft'` keeps the corner in place), and `change(it, key)` to adjust other data when a field changes.

## Math pack, phase 2: solving equations (`math.solve`, `src/math/solve.mjs`)

- The solver handles one unknown (x is preferred, otherwise whatever letter is used), with both sides polynomials in it.
  - Brackets, fractions, decimal commas and powers are fine. Functions, the unknown in a denominator, and non-whole powers are refused with a clear reason.
  - All arithmetic uses exact BigInt fractions, so `0,5x = 1,25` gives `5/2` and never `2.4999…`.
- Linear equations: expand, turn the sides round if the unknown is only on the right, move the unknowns left and the numbers right, divide, then check. The check shows LHS = RHS (VL = HL in Swedish).
- Quadratic equations use the shortcuts first: `x² = k` gives ±√k, and when there is no constant term x is factored out and the zero-product rule applies.
  - Otherwise the pq formula (default, as in Swedish schools) or the quadratic formula is used, showing the discriminant.
  - Roots are fractions or simplified square roots (`−1 ± √2`, `√2/2`) with decimals alongside, a double root is shown once, and "no real solutions" is stated when there are none.
- Degree 3 to 12 are solved numerically (sign changes plus double roots).
- Each step is worded in the user's language and the equation is typeset. Lines that only repeat the one before are left out.
- Systems of linear equations (`math.system`, `src/math/system.mjs`) take one equation per line, with 1–6 equations and up to 6 unknowns.
  - They are solved by Gauss–Jordan elimination with exact fractions. Every row operation is named, e.g. "(2) − 2 · (1)" or "Multiply (2) by 1/5", and the system is typeset with a brace.
  - Equations like `y = 2x + 1` are first rewritten with the unknowns on the left. The pivot prefers a coefficient of ±1, which keeps the fractions small.
  - The result is one solution plus a check against the original equations, "no solution" shown as `0 = 1`, or infinitely many given in terms of the free unknowns (`x = 2 − y, y ∈ ℝ`).
  - Errors name the equation ("equation 2: not linear"). `e` cannot be an unknown, because it is Euler's number.
- Exercise mode ("hide the solution") shows only the equation until someone presses Show. A new equation hides the solution again. Both solver cards share this mode and their drawing code.

## Software & Systems pack (`code`, theme "Software & Systems")

Everything is written as text in the object's settings (a multi-line field: Tab indents, Esc then Tab moves on) and drawn on the canvas, so
it exports, syncs and undoes like any object. Nothing is ever run.

- Code (`code.block`): syntax colours by `src/code/highlight.mjs` (own tokenizer for JavaScript, TypeScript, Python, Java, C#, C/C++, Go,
  SQL, JSON, HTML/XML, CSS, shell; it gives back the text exactly, fuzz-tested), file name header, line numbers, highlighted lines ("2, 4-6").
- Sequence diagram (`code.sequence`): a small Mermaid-like language (`src/code/sequence.mjs`): `participant`/`actor X as Name`,
  `A -> B: call`, `-->` reply, `->>` async, self messages, `note over/left of/right of`, `== section ==`, `...`, `title:`. Lines that aren't
  understood are named at the bottom of the diagram; the rest is still drawn.
- Class / table (`code.class`): a UML class (stereotype, compartments split by `---`, or sorted into attributes and methods; static
  underlined, abstract italic) or a database table (`column type PK/FK/UQ/NN`), from `src/code/uml.mjs`.

These objects grow from their top-left corner (`fitAnchor: 'topleft'`). Connectors attach to them like to any box.

## Planning pack (`plan`, theme "Project planning")

- Gantt chart (`plan.gantt`, `src/plan/gantt.mjs`): `Name: start, length` (`10d`, `2w`, `2 veckor`), `after Task` (several allowed), start and end
  dates (end included), `40%`/`done`/`klar`, `milestone Name: …`, `## Section`, `title:`. The axis shows days, ISO weeks (v. 3 / W3) or months
  depending on room; weekends are shaded; a dashed line marks today. Dates as day numbers (`src/plan/dates.mjs`) so time zones never shift them.
- Month calendar (`plan.calendar`, `src/plan/calendar.mjs`): ◀ / ▶ / "this month" buttons, ISO week numbers, Monday first (Sunday as an option),
  events as `19: Meeting`, `19-21: Trip`, `2027-02-03: …`, `1 feb - 3 feb: …`; several-day events first; "+n" when a day is full.
- Checklist (`plan.checklist`): `[x]` done, `[ ]` open, `#` heading; progress bar with count and percentage.

## Brainstorming pack (`brain`, theme "Brainstorming")

- Word cloud (`brain.cloud`, `src/brain/words.mjs`): from the words on the board (sticky notes, texts, shapes, line labels; updates live) or
  from its own text. Swedish and English small words are left out; same words, same picture.
- Random picker (`brain.picker`): 🎲 picks a name or idea (each only once, as an option; never the same twice in a row); the pick is stored in
  the object, so everyone on a shared board sees the same result. Start over clears.
- Priority chart (`brain.priority`, `src/brain/priority.mjs`): value/effort, important/urgent, risks, or own axes and quadrant names;
  ideas as `Name: x, y` (0–10, decimal comma allowed).

Kinds can have `button` fields (they store nothing; the kind's `change(it, key)` acts on them, one undo step), and draw code gets
`ctx.texts(exceptId)` with the texts on the board.

## Science & Engineering pack (`sci`, theme "Science & Engineering", which adds the formula, graph and calculator tools)

- Chemistry (`sci.chem`, `src/sci/chem.mjs`): all 118 elements. Formula mode draws sub- and superscripts and gives the molar mass and
  mass percentages (`CuSO4·5H2O`, `SO4^2-`, `Fe3+`, `(aq)`). Reaction mode balances exactly, with whole-number fractions, never
  floating point (`Fe + O2 -> Fe2O3`; arrows `->`, `→`, `=`, `<=>`, `⇌`). It says so if the reaction cannot be balanced, or if it can be
  balanced in more than one way.
- Unit converter (`sci.convert`, `src/sci/units.mjs`): `5 km in mi`, `100 °F till °C`, `2 dl`. A value on its own lists the common units.
  Decimal comma and thousands separators are accepted. "mil" is the Swedish mile (10 km), and units that are case-sensitive stay so.
- Data plot (`sci.plot`, `src/sci/stats.mjs`): `x; y` pairs (`;`, tab or `, ` between), the first line may name the axes. It shows
  a least-squares line as `y = kx + m` with R², and can join the points. At most 500 points.

## UI/UX & Product Design pack (`ux`, theme "UI/UX & Product Design")

- Device frame (`ux.device`): phone, tablet (both can be turned to landscape), browser window with an address, laptop or watch, at
  half the real CSS-pixel size. It is placed below everything else (`under: true` on the kind), so you can sketch on top of it.
- Wireframe part (`ux.wire`): 16 parts (button, text field, search, drop-down, checkbox, radio button, switch, slider, heading,
  paragraph, image, avatar, card, navigation bar, tabs, list). Each new part gets its usual size and text; text you wrote yourself is
  kept. For tabs and lists, separate the items with `;`.
- Contrast checker (`ux.contrast`, `src/ux/color.mjs`): the WCAG 2.x ratio, which is never rounded up into a pass, with AA, AAA, large
  text and 3:1 for UI parts. The sample always uses the real colours, even in dark mode. A failing pair suggests black or white text.

## Meetings & Workshops pack (`meet`, theme "Meetings & Workshops", which adds the picker and priority chart)

- Agenda (`meet.agenda`, `src/meet/agenda.mjs`): a start time and one item per line: `10 Title`, `0:30 Title`, `1,5 h Title`,
  `Title: 10`, with the owner as `(Anna)` or `— Bo`, and `Paus`/`Fika`/`Lunch` for breaks. Each item gets a clock time. When "follow the
  clock" is on, the current item is highlighted with the minutes left, and past items are greyed out.
- Decisions & actions (`meet.actions`): `Decision:`/`Beslut:` lines, actions written as `Owner: task, date`, and `[x]` when done. It
  counts the open actions. Late actions are red with ⚠, and actions due today are orange.
- Quick poll (`meet.poll`): fist of five, yes/no/unsure, or a 1–5 scale. There is one button per answer, plus "Undo my vote" and
  "Clear". Results can be hidden while people vote. The counts are stored on the board. In a shared board the host counts every
  click: a guest's click is done on the host's copy and the result goes to everyone, so no vote is lost when people click at the
  same moment. "Undo my vote" takes back your own last vote (the card remembers the last vote of up to 200 people). One device can
  click many times, for a show of hands in the room, so it is not a secret ballot.
  This applies to every settings button (such as "Pick one" or "Next month"): a guest's press is done by the host.

## Customising tools and workspaces

Right-click a pack tool to pin it to the top or hide it; Theme ▸ "Customise tools…" opens the full list (tick to show, 📌 to pin) and the
saved workspaces. A workspace stores the board's theme, its extra packs and the user's pinned and hidden tools (never board content); "Use"
applies it to the current board (guests only take the tool choices). Everything is kept per device in `localStorage['ping.wbPackPrefs']`,
cleaned by `registry.cleanPrefs` (max 40 pinned, 80 hidden, 12 workspaces). Registry API: `pin`, `hide`, `allTools`, `savePreset`,
`applyPreset`, `deletePreset`.

## Business Strategy & Data pack (`biz`, theme "Business Strategy & Data", which also has the priority chart)

- Chart (`biz.chart`, `src/biz/data.mjs`): bars, sideways bars, stacked bars, line or pie.
  - Write one row per line as `Label: value; value`. `series:`/`serier:` names the series and `title:`/`rubrik:` adds a title.
  - Rows pasted from a spreadsheet (separated by tabs) work too.
  - Numbers may be written `1 234,5`, `1,234.5`, `12 %` or `300 kr`. With only one kind of separator the app reads Swedish first: one comma is a decimal comma, and several of the same separator mean thousands.
  - Numbers on the board are formatted by hand rather than with `toLocaleString`, so every browser shows the same text.
- KPI (`biz.kpi`): value, unit, previous value, target and history.
  - The change against the previous value is shown with ▲ or ▼ and turns red or green depending on "higher is better". That option is turned off for things like costs and waiting times.
  - A bar shows progress towards the target, with ✓ when it is met, and a sparkline draws the history.
- Strategy canvas (`biz.canvas`, `src/biz/canvas.mjs`): SWOT, PESTLE, Business Model Canvas or Lean Canvas.
  - The text is `## Box name` followed by notes. A box name works in English or Swedish, shortened, or as its key (`## S`).
  - Changing the canvas type writes in the new canvas's empty headings, but never throws away notes. An unknown heading is reported once.

## Creative Design & Storytelling pack (`story`, theme "Creative Design & Storytelling", which also has the word cloud)

- Storyboard (`story.board`): 1–24 frames in a 16:9, 4:3, 1:1, 9:16 or 2.39:1 format, with numbered frames and captions (one per line, or `4: …` for frame 4).
  - Like device frames, it is placed under everything else so you can draw in the frames.
- Story arc (`story.arc`, `src/story/arc.mjs`): three acts, Freytag's pyramid, the hero's journey, or free. The stages are drawn in the user's language.
  - Write one beat per line, as `Title: note`. `30% Beat` places a beat; the others are spread evenly between the fixed ones.
  - `!` marks a turning point, which is drawn larger and in orange.
- Colour palette (`story.palette`, harmonies in `src/ux/color.mjs`): light-to-dark, complementary, analogous, triad, split complementary, square, or your own colours (hex codes, `rgb()`, names).
  - Every swatch shows its code, a readable "Aa" and its contrast ratio, marked with "!" below 4.5. Swatches always use the real colours, even in dark mode.

## Learning & Knowledge pack (`learn`, theme "Learning & Knowledge")

- Flashcards (`learn.cards`, `src/learn/cards.mjs`): one card per line, `front :: back` (or `|`, a tab, or ` — `).
  - Buttons: Turn over, ✓ I knew it, ✗ Again, and Shuffle and start over. A missed card comes back after three others.
  - When the pile is done, it shows how many cards were right the first time. "Back first" studies the cards the other way round.
  - The session is stored as plain card numbers, cleaned against the cards when they are edited. Everyone on a shared board sees the same card, and each answer is one undo step.
- Timeline (`learn.timeline`, `src/learn/timeline.mjs`): `1789: text`, `1914–1918: text` (spans are drawn as bars), `500 f.Kr.`/`500 BC`/`-500`, or `2027-01-19`/`jan 2027`. `!` marks an important event.
  - The axis shows round years for long spans, month starts for a few years or less, and days for a few weeks or less.
  - Labels are placed in lanes so they never overlap.
- Cornell notes (`learn.cornell`): a topic, cues on the left, notes on the right and a summary at the bottom, on lined paper. Text that doesn't fit ends with "…".

## Math pack, phase 2: geometry constructions (`math.construct`, `src/math/construct.mjs`)

- A construction is written as short lines of text, and that text is the only thing stored. So it saves, syncs, undoes and exports like any other field.
  - Free points: `A = (1, 2)`, `A(1, 2)` or, with a decimal comma, `A = (1,5; 2)`.
  - Built objects: `midpoint`, `intersection` (line/line, line/circle, circle/circle; `, 2` picks the other point), `line`, `segment`, `ray`, `perpendicular`, `parallel`, `bisector` (perpendicular bisector), `anglebisector`, `circle` (through a point or with a radius), `circumcircle`, `triangle`, `polygon`, `angle`.
  - Every command has a Swedish name too (`mittpunkt`, `skärning`, `linje`, `sträcka`, `vinkelrät`, `cirkel`, `triangel`, `vinkel` …), and `triangle A B C` works without brackets. `#` starts a comment.
- Drag the free points (blue) straight on the board, selected or not. While you drag, only that point's own line in the text changes, keeping the form you wrote it in and any comment. Everything built from it follows.
  - Points snap to 0.1, 0.5 or 1, or move freely, and stay inside the figure, so a point dragged to the edge can still be grabbed.
  - One drag is one undo step, and it syncs live to the others on the board.
  - The page knows nothing about geometry: a kind offers `handles(it)` and `moveHandle(it, id, x, y, opts)`, and the registry wraps them (`reg.handles`, `reg.moveHandle`, which returns a checked copy or null). Any future kind can use the same mechanism.
- Lengths of segments and polygon sides, areas, and angles (always the angle up to 180°, with a square for right angles) are shown with the user's decimal sign. Both axes use one scale, so circles stay round.
- Mistakes are listed under the figure by line ("Rad 2: okänt namn Z"). Objects that don't exist right now are named, e.g. the intersection of circles that don't meet, and they come back when you drag back.

## Math pack, phase 2: statistics (`math.stats`, `src/math/stats.mjs`)

- The data is written as text, in one of three forms:
  - numbers (`3 5 5 7`, separated by spaces, new lines, `;` or `, `, where `1,5` is a decimal comma);
  - a frequency table, one `value: frequency` per line (`|` or a single tab also work);
  - grouped classes such as `0–10: 4`.
- Measures: number of values, mean, median, mode (several, or "inget"), smallest and largest value, range, lower and upper quartile, interquartile range, and standard deviation.
  - Standard deviation is for a sample (n − 1) or a population (n).
  - Quartiles default to the Swedish school method (the halves without the median). The halves with the median can be chosen instead.
  - Sums are exact for decimals, so 0,1 + 0,2 gives 0,3. Values are rounded to the chosen decimals, with "≈" when rounding changed them.
- Grouped data gives the mean from the class midpoints, an interpolated median and the modal class, each labelled as such.
- Charts: box plot (the mean marked), histogram (automatic classes or a set number), bar chart, dot plot, or none.
  - "Automatic" picks bars for up to 15 different values and a histogram otherwise. Classes always get a histogram.

## Math pack, phase 2: probability trees (`math.tree`, `src/math/tree.mjs`)

- Branches are written as `name: probability`, one per line, and indentation makes the next step. Tabs, `|`, list bullets and `#` comments also work.
  - A probability can be a fraction (`3/5`), a decimal (`0,6` or `0.6`) or a percentage (`60 %`).
  - `?` is the rest, so the branches from one point add up to 1. The worked-out value is shown in blue on its branch.
- Everything is exact (fractions with BigInt). Each outcome row shows its path and product as typed, e.g. "Röd, Röd 3/5 · 2/4 = 3/10".
  - The total of all outcomes is checked against 1.
  - Branches from one point that don't add up to 1 get a warning with the line number.
- Outcomes are marked with patterns, e.g. `Röd Röd; Blå Blå` or `Krona *` (`*` matches any branch). The marked paths are highlighted and their probability is added up as P(name).
- Results can be shown as fractions, decimals or percentages, with "≈" when rounded. The card grows with the number of outcomes.

## Roles in a shared board (M15)

A live board exists only in the host's browser, so the host enforces every rule: guests' changes are checked by
`Board.accept` before they are applied and passed on.

| Role | Draw / add | Change others' items | Pictures | Laser | Vote (dots, poll) |
|---|---|---|---|---|---|
| Editor | yes | yes | yes | yes | yes |
| Contributor | yes | no (only their own) | yes | yes | yes |
| Viewer | no | no | no | yes | yes |
| Watch only | no | no | no | no | no |

- The board's switches (others' items, pictures, laser) are ceilings for every role.
- `perms.role` is the role newcomers get. Boards from before roles have none: `edit: 'all'` means editor, anything else viewer. `perms.edit` is still written, for guest apps from before roles.
- A person's own role (`wb.roles`, by client id) lasts for the session.
- Guests get `caps` (`Board.caps(role, perms)`) and `role` in `welcome` and `perms`, and a copy of the switches already narrowed to their role, so older guest apps behave too.
- Quick set-ups (`WB_PRESETS`): Workshop, Classroom, Presentation. They set the newcomers' role and the switches, and keep people's own roles.
- Vote buttons: a kind's button field with `vote: true` (the poll's answers and "Undo my vote") may be pressed by anyone who may vote. Other buttons need the right to change the item.
- Hidden items (`hidden: true`, host only): drawn faded for the host. `wbForGuests` filters every message the host sends: a hidden item goes out as a deletion, and is left out of `welcome` and `fix`. Guests can't hide, lock or touch hidden items.

## Handwriting recognition (M16, `src/ink/recognize.mjs`, in `packs/core.js`)

Select pen strokes and click ✍ (Read handwriting). A dialog shows what it says, as text or as a formula, and you can
correct it before anything is inserted. The handwriting stays on the board; the text or formula goes below it, as
one undo step.

- **The app's own recogniser** works offline in every browser. Each character is matched as a cloud of points
  (the published $P method, implemented here), so stroke order and direction don't matter. Dots and rings (i, j, !, ?,
  ä, ö, å) are matched apart from the body of the character. Built-in templates cover digits, a-z, å ä ö and
  `+ - = ( ) < > / √ ? !`; a small mark on the line is a full stop, or a multiplication dot in maths.
- **Layout:** lines from top to bottom, spaces between words, exponents (smaller and raised), and fractions (a long
  bar with something above and below). The reading is plain text (`x^2`, `(1)/(2)`); `toTex` turns it into TeX
  for the formula object.
- **Learning:** tick "Learn my handwriting from this" when you correct a reading. Each written character is then kept
  as a template of your own, which wins over the built-in ones. This needs one character for each written character.
  The templates are kept only on this device (`localStorage` `ping.inkLearned`, at most 400), and "Forget my
  handwriting" removes them.
- **The browser's own recogniser** (the Handwriting Recognition API) is offered for text where the browser has one
  (some Chrome and Android devices). Whether it works offline depends on the browser.
- Measured on distorted samples of every glyph (scaled, slanted, wobbly, any stroke order): about 96 % right first
  time and 99 % within the top three (`tests/ink.recognize.test.mjs` requires over 93 % and 97 %). Real handwriting
  varies more, which is what learning is for.

## Windows over the board (M17)

The selected item's settings, the tool list and the symbol and keypad pickers can be moved and closed.

- **✕** shrinks the window to a small tab at the right edge. Click the tab to bring it back; a picker's or the tool list's tab has its own ✕ to close it for good. The settings come back by themselves when you select something else, or when you click the selected item again.
- **⠿** (the grip) drags the window aside; arrow keys move it too (Shift for bigger steps). It stays inside the board and keeps its place on this device (`localStorage` `ping.wbDockPos`). Double-click the grip to put it back.
- Code: `wbDock`, `wbDockMin`, `wbDockOpen`, `wbDockTabs` in `index.html`.

## Boards and notes (M20)

The **📝 Anteckningar** button above the board lists the notes that link to it, links it in another note, makes a new note about it, or saves the board's text as a note. A note can also become a board. The details are in `docs/NOTES.md`. The board's own file format did not change: links live in the notes.

## Not done yet (see ROADMAP.md)

Optional AI (skipped for now).
