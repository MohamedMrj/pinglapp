# Whiteboard & hardening roadmap

Branch: `feature/whiteboard-packs` (from tag `baseline-2026-12-16`, 385/385 tests green).
Independent backup of the starting point: `Desktop/pinglapp-backup-20261216` (no node_modules).
Nothing is pushed or published without the owner's approval (remote `origin` exists).

## Decisions (from the owner's answers, 2026-12-16)

| Topic | Decision |
|---|---|
| Libraries | Bundled libraries allowed, never CDNs. Version-pinned, lockfile, licence notices. |
| Distribution | One source, two builds: hosted PWA (vendored files lazy-loaded per pack, cached by `sw.js`, "download packs for offline") and a portable single HTML with everything embedded. |
| Build | esbuild + small Node orchestration script. No UI framework. Existing code is split into ES modules gradually. Source maps, reproducible builds. Add the build only after the current app is verified to work. |
| Themes | Hybrid: one primary theme per board (default General) + independently enabled tool packs. Objects of all packs coexist; selecting an object shows its own contextual tools. Toolbar customisation, pinned tools, workspace presets. Registry-driven, no hard-coded conditionals. Theme is separate from the visual look (light/dark/colours). |
| Packs (10) | Math & Teaching, Software & Systems, Brainstorm & Mind Map, Project Planning, UI/UX Design, Science & Engineering, Business & Data, Meetings & Workshops, Creative & Storytelling, Personal Learning. |
| Math | Phases 1-4 designed up front, built incrementally. Phase 1: equation editor + LaTeX, symbol palette, basic/scientific calculator, fractions, number lines, 2D graphs, basic geometry. No placeholder buttons. |
| Handwriting | Offline-first, modular recogniser interface; strokes always preserved; confirmation before conversion; nothing leaves the device without consent. 2026-12-16: own small recogniser (built in, can learn the user's handwriting on the device), plus the browser's own handwriting engine where it exists. |
| AI | Deterministic/offline generators first. Optional AI later through a provider-agnostic Supabase backend, consent, quotas, privacy page updated first. |
| Roles | Keep owner/editor/viewer. Add granular capabilities, presets (teacher, student, presenter...), session roles, per-object visibility. 2026-12-16: enforced by the host, not by Supabase. Live boards are peer-to-peer and never reach the server, so the host's browser is where the rules hold. No database change. |
| Data safety | Backward-compatible, additive changes only. Migrations, destructive operations and production changes need explicit approval, a backup and tests on copies. |

## Next round: board windows and notes (owner's answers, 2026-12-16)

| Topic | Decision |
|---|---|
| Board windows | Every window that opens over the board (the selected item's settings, the tool list panel, the symbol and keypad pickers) gets a ✕. Closing shrinks it to a small tab at the edge; the tab or the item brings it back. The window can also be dragged aside. |
| Notes editor | One editable page, like a word processor: Ctrl+A and selection work normally, Markdown shortcuts still work, notes are still stored as Markdown. Built on ProseMirror, bundled and pinned in `vendor/` (no CDN). |
| Writing | A clearer toolbar and a menu on selected text, tables, a / menu, easier pictures and files. |
| Organising | Folders (nested, drag notes between them), #tags as filters, sort (edited, created, title) and views (list, cards with previews, compact). No database change: these are extra fields in the note's data and the settings, ignored by older apps. |
| Notes and boards | Links both ways: a note shows a linked board as a preview card (picture and name, click to open); a board lists its linked notes. Make a board from a note (a sticky per heading or line), or save a board's text as a note. |
| Order | M17 board windows; M18 editor (toolbar, / menu, tables, pictures); M19 folders, tags, sort, views; M20 notes and boards linked and turned into each other. |

## Phases and quality gates

0. Analysis and baseline (done: backup, tag, branch, baseline tests, secret scan: nothing sensitive, only public anon keys)
1. Bug hunt on the existing app; edge-case + unit tests; fixes
2. Build system (esbuild), verified identical behaviour
3. Shared whiteboard foundation: pack/theme registry, contextual toolbar, presets, versioned object schema
4. Math & Teaching phase 1
5. Software, Brainstorm, Planning
6. Science, UI/UX, Meetings
7. Business, Creative, Learning
8. Advanced maths, handwriting, relationships, optional AI

Gate for each phase: all tools really work, existing features unaffected, unit + integration tests pass, serialisation/undo/offline/sync/permissions tested, docs and this file updated, then commit and tag.

## Status log

- 2026-12-16: Phase 0 done. Existing repo already had history and a remote; kept as is.
- 2026-12-16: Bug hunt skipped on request (to do later). Build system done (esbuild, `docs/BUILD.md`): hosted PWA + portable file, reproducible, existing suites pass on both and on the minified build. Tag `wb-m1-packs`.
- 2026-12-16: Whiteboard foundation M1 (`docs/WHITEBOARD.md`): registry of themes, packs and object kinds; `obj` item type with versioned data and placeholders for unknown kinds; theme menu; pack tools in the toolbar; objects' settings bar; lazy-loaded pack bundles (`packs/*.js`); theme shared with guests. Math pack phase 1 part 1: function graph, number line, fraction picture, calculator card; safe expression engine (decimal comma, degrees/radians). 305 unit + 155 browser tests green.
- 2026-12-16: Math phase 1 part 2 (M2): formula object typeset by own TeX-subset engine (`src/math/tex.mjs`: fractions, roots, scripts, big operators, matrices, cases, accents, Greek, ~150 symbols; fuzz-tested), searchable symbol palette (Σ button in the settings bar, inserts at the caret) and calculator keypad (123 button), auto-fit sizing. Helper API `math.symbols` exposed through the registry. Tag `wb-m2-formula`.
- 2026-12-16: Math phase 1 part 3 (M3): geometry figure with measurements (triangle by sides, right triangle, rectangle, circle, regular polygon), real-size ruler (cm/mm/in, upright) and protractor; fields that depend on other fields (`when`), generic `fitKeys`. Math phase 1 complete. Tag `wb-m3-geometry`.
- 2026-12-16: M4: customise tools (pin, hide; right-click or Theme ▸ Customise tools) and saved workspaces (theme + packs + tool choices, per device). Tag `wb-m4-workspaces`.
- 2026-12-16: M5: Software & Systems pack and theme: code with syntax colours (13 languages), sequence diagrams from text, UML class / database table. Multi-line text fields. `build-test.mjs` now fails if a test file is not listed (the math formula/symbol/geometry suites had been left out of the dist runs). Tag `wb-m5-software`.
- 2026-12-16: M6: Planning pack (Gantt from text with ISO weeks, month calendar, checklist) and Brainstorming pack (live word cloud of the board's notes, random picker, priority chart), with themes. Button fields. Tag `wb-m6-plan-brain`.
- 2026-12-16: M7: Science & Engineering pack, with all 118 elements, exact reaction balancing, unit conversion and a data plot with a fitted line. UI/UX pack, with device frames placed under everything else, 16 wireframe parts and a WCAG contrast checker. Meetings pack, with an agenda that follows the clock, decisions and actions with late dates in red, and a quick poll. All three come with themes. Service worker cache `ping-v7`. Tag `wb-m7-sci-ux-meet`.
- 2026-12-16: M8, the last three packs, so all 10 planned packs now exist:
  - Business Strategy & Data: charts written as text (bar, sideways, stacked, line, pie; Swedish number forms; output formatted the same in every browser), KPI cards with target, change and trend, and SWOT, PESTLE, Business Model Canvas and Lean Canvas.
  - Creative Design & Storytelling: a storyboard placed under the drawings, a story arc (three acts, Freytag, hero's journey), and colour palettes from harmonies or your own colours, with contrast shown.
  - Learning & Knowledge: flashcards with a study session, a timeline (BC dates, spans, and a month or day axis for short spans), and Cornell notes.
  - Each pack has its theme. Service worker cache `ping-v8`. Tag `wb-m8-biz-story-learn`.
- 2026-12-16: M9: Math phase 2, part 1: equations solved step by step (exact fractions, pq formula or quadratic formula, simplified roots, a check, numeric roots for higher degrees) and exercise mode with the solution hidden. Tag `wb-m9-solve`.
- 2026-12-16: M10: systems of linear equations solved by elimination with every row operation shown (one solution with a check, no solution, or infinitely many with free unknowns), and exercise mode. Braces in `cases`/matrices are now drawn wide enough to read as braces. Tag `wb-m10-systems`.
- Note: during the M9 run four e2e tests failed in the minified stage, because I edited the test files for M10 while it was running. The stage reads test files from disk but tests the `dist/` built earlier. The M9 content itself was green, and M10's clean run covers both. Rule kept: no edits to `tests/` while build-test runs.
- 2026-12-16: M11: interactive geometry (`math.construct`). Constructions are written as text in English or Swedish, with free points you drag on the board, live lengths, angles and areas, and errors by line. Kinds can now offer draggable handles through the registry. Tag `wb-m11-construct`.
- 2026-12-16: M12: statistics card (`math.stats`). Numbers, frequency tables or classes give all the school measures (Swedish quartile method, sample or population standard deviation, exact decimal sums) and a box plot, histogram, bar chart or dot plot. Tag `wb-m12-stats`.
- Note: "download packs for offline" needs no button. `sw.js` caches every pack bundle at install (about 150 KB in total), so all packs already work offline after the first visit. The portable file has them all embedded.
- 2026-12-16: M13: probability trees (`math.tree`). Indented text with fractions, decimals, percentages and `?` for the rest; exact products; a sum check with warnings by line; marked events added up; fractions, decimals or percent. Tag `wb-m13-tree`.
- Next: roles and capabilities with server-side enforcement (this needs the owner's approval for the Supabase changes), then the deferred bug hunt.
- 2026-12-16: M14, the deferred bug hunt (phase 1), for the three known issues:
  - Saving on close: a board with unsaved changes is also copied, synchronously, into a journal in localStorage when the page closes or is hidden, and the next start puts it in the database if it is newer than the stored board and wasn't deleted. Boards over 1 MB get no copy, and journals are the first thing dropped when storage is full, so the notes always come first. Text typed in a note or text box is now saved while typing, not only when the editor closes.
  - Polls (and every settings button): a guest's press is sent as `press` and done by the host on its own copy, then sent to everyone, so votes at the same moment all count. "Undo my vote" takes back your own last vote (`lastBy`, at most 200 people).
  - No CDNs: PeerJS 1.5.5 and supabase-js 2.119.0 are vendored in `vendor/` (byte-identical to the npm files and the SRI hashes, licences included). The portable file embeds PeerJS with its licence; accounts are off on `file://`, so it leaves out supabase-js. The build fails on a CDN address or a hash mismatch. jsDelivr is removed from the privacy page.
  - Tests: per-person undo and `lastBy` checks; browser tests for a close where the database write never finishes, three people voting at once, and both libraries loading from this site only. The vote and journal tests were checked to fail without the fixes. Tag `wb-m14-bughunt`.
- 2026-12-16: M15, roles in shared boards, enforced by the host: editor, contributor (own items only), viewer (looks, points, votes) and watch-only, per person or for newcomers; quick set-ups Workshop, Classroom and Presentation; vote buttons a viewer may press (the poll); items hidden from guests, which never leave the host's browser. Compatible both ways with apps from before roles. Also fixed, found by the portable test run: closing the page while a board write was still under way left no journal copy; now it does. Tag `wb-m15-roles`.
- 2026-12-16: M16, handwriting recognition: select pen strokes, ✍, confirm or correct, insert as text or a formula below the handwriting (which stays). The app's own offline recogniser ($P point clouds, marks matched apart, lines, spaces, exponents and fractions) learns the user's handwriting from corrections, on the device only; the browser's own engine is offered for text where it exists. About 96 % of distorted glyph samples read right first time. Tag `wb-m16-ink`.
- Not done, owner's call: the hand test on real devices with real PeerJS (all browser tests use the local stand-in) before merging to `main`.
- Decision to confirm with the owner: formulas are typeset by an own small engine rather than KaTeX (KaTeX produces HTML + web fonts, which cannot be drawn on the board canvas, exported to PNG/PDF or recoloured for dark mode without a heavy detour). KaTeX stays an option for the portable export.
- 2026-12-16: M17, windows over the board: every window over the board (the selection's settings, the tool list, the symbol and keypad pickers) has a ✕ that shrinks it to a tab at the edge, and a grip to drag it aside (kept per device, double-click to reset). Tag `wb-m17-windows`.
- 2026-12-16: M18, the notes editor: a note is one formatted page you type in (ProseMirror, bundled as `packs/notes.js`). Ctrl+A selects the whole note. Simpler toolbar (text style, B I S code link, lists, checklist, quote, table, picture, More); a `/` menu; a menu over selected text; tables with a bar for rows and columns; pictures added, pasted, dragged and resized. Notes are still Markdown, and unchanged lines are written back exactly as they were. See `docs/NOTES.md`. File attachments wait for the owner. Tag `wb-m18-editor`.
- 2026-12-16: M19, organising notes: nested folders (a path on each note, so it syncs with the note), with drag and drop and a 📁 button; rename, move and delete folders, with undo; tags filter within a folder; sort by changed, created or title; list, cards and compact views. See `docs/NOTES.md`. Tag `wb-m19-folders`.
- 2026-12-16: M20, notes and boards: a note links a board as a preview card (name, size, a small drawing, Open); the board's 📝 button lists the notes that link to it and links it in another note; a note becomes a board (headings as columns, lines as sticky notes) and a board's text becomes a note (frames as headings, linked back). Fitting a board now leaves room for the tool rail. See `docs/NOTES.md`. Tag `wb-m20-links`.

## Known issues to look at in the bug hunt (found while building)

All three were fixed in M14 (see the status log).
