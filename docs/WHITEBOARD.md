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
- Quick poll (`meet.poll`): fist of five, yes/no/unsure, or a 1–5 scale. There is one button per answer, plus "Undo vote" for the
  last vote and "Clear". Results can be hidden while people vote. The counts are stored on the board. If two people click in the
  same instant, the last save wins and one vote can be lost; this is fine for a show of hands, but it is not a secret ballot.

## Customising tools and workspaces

Right-click a pack tool to pin it to the top or hide it; Theme ▸ "Customise tools…" opens the full list (tick to show, 📌 to pin) and the
saved workspaces. A workspace stores the board's theme, its extra packs and the user's pinned and hidden tools (never board content); "Use"
applies it to the current board (guests only take the tool choices). Everything is kept per device in `localStorage['ping.wbPackPrefs']`,
cleaned by `registry.cleanPrefs` (max 40 pinned, 80 hidden, 12 workspaces). Registry API: `pin`, `hide`, `allTools`, `savePreset`,
`applyPreset`, `deletePreset`.

## Not done yet (see ROADMAP.md)

Constructions with points you drag (interactive geometry), equation solving, exercises with
hidden answers, the Business, Creative and Learning packs, roles and capabilities with server-side enforcement, handwriting recognition, optional AI.
