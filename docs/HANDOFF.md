# Handoff: Pinglapp whiteboard work

State as of 2026-12-16. Read this first, then `docs/ROADMAP.md` (decisions, milestones, dev log) and `docs/WHITEBOARD.md` (user-facing docs for every card type).

## Where things stand

- Repo: `c:\Users\nrk37877\Desktop\pinglapp\pinglapp`. This round (M17–M20) was built on `feature/notes-ux`, merged into `main` and pushed to origin (`main` only; the milestone tags are local).
- **The owner authorised pushing this round only** ("keep working until everything is ready for production, then push to main and commit"). The general rule still holds: never push unless the owner says so for that round.

| Milestone | Tag | Content |
|---|---|---|
| M1–M8 | `wb-m1-packs` … `wb-m8-biz-story-learn` | Pack system, all 10 packs, workspaces, themes |
| M9–M13 | `wb-m9-solve` … `wb-m13-tree` | Solver, systems, geometry, statistics, probability trees |
| M14 | `wb-m14-bughunt` | Bug hunt: board journal, host-counted poll votes, vendored libraries |
| M15 | `wb-m15-roles` | Roles enforced by the host |
| M16 | `wb-m16-ink` | Handwriting recognition (the owner confirmed it works live) |
| M17 | `wb-m17-windows` | Every window over the board has ✕ (shrinks to a tab) and a grip to drag it aside |
| M18 | `wb-m18-editor` | Notes: one formatted page (ProseMirror, `packs/notes.js`), Ctrl+A, / menu, tables, pictures |
| M19 | `wb-m19-folders` | Notes: nested folders, tags as filters, sort, list/cards/compact views |
| M20 | `wb-m20-links` | Notes and boards: board cards in notes, the board's 📝 button, note → board and board → note |

The last full build-test was green: 795 unit tests, 183 portable E2E, 185 minified E2E (M20).
Notes are documented in `docs/NOTES.md`.

### Open questions for the owner

- **File attachments in notes** (files that are not pictures): not built. Storing them raises storage cost and what
  may be kept, so it needs the owner's decision.
- Test live: the new notes editor on a phone (typing, the / menu, selecting text), and folders syncing between two
  devices.
- Still open from before: confirm the app's own TeX engine instead of KaTeX; more maths tools.

## What the app is

Pinglapp is a Swedish/English PWA for reminders, notes and a whiteboard ("Tavla").

- The app is one `index.html` of about 11.6k lines with **CRLF** line endings.
- It is deployed to GitHub Pages from the repo root, with a Supabase backend.
- The whiteboard packs live in `src/packs/` and are built into the committed bundles in `packs/*.js`.

## Next steps

The owner chooses: the open questions above, more maths tools, or a hand test on real devices. Cloudflare Turnstile is still loaded from Cloudflare (a service, which cannot be vendored).

## Architecture in brief

- **Registry** (`src/packs/registry.mjs`):
  - Objects are `{type:'obj', kind, v, x, y, w, h, data}`; `data` is at most 60000 bytes.
  - Helpers: `setField`, `visibleFields` (fields with `when`), `handles(it)` and `moveHandle(it, id, x, y, opts)` for draggable points.
  - Versioned object schemas must preserve unknown fields.
- **Kind spec:**
  - `id, pack, version, label{en,sv}, defaults(), fields[], validate, draw(c, it, ctx)`;
  - optional: `fit`, `fitKeys`, `fitAnchor`, `change`, `under`, `handles`, `moveHandle`.
  - The draw ctx is `{col, ink, bg, font, locale, measure, texts}`.
- **Maths engines**, all pure and deterministic, never executing user code:
  - `src/math/solve.mjs`: BigInt rational `Q`, equations and systems;
  - `src/math/construct.mjs`: geometry, Swedish and English function names;
  - `src/math/stats.mjs`: statistics;
  - `src/math/tree.mjs`: probability trees.
- **Maths pack:** `src/packs/math/pack.mjs` (13 kinds). Toolbar lists are in `src/packs/manifests.mjs`. Toolbar icons are in `WB_PACK_ICON` in `index.html`.
- **Page hooks in `index.html`:**
  - `wbPacks()`, `wbFitObj`;
  - point handles: `wbHandles` (`k:'pt'`), `wbPointHandleAt`, and the pointer act `'pt'`.
- **Build:**
  - `node build-packs.mjs` writes `packs/*.js`; `--check` verifies they are up to date.
  - `node build.mjs` writes `dist/pwa` and `dist/portable/pinglapp.html`.
  - `sw.js` uses cache `ping-v9` and precaches all pack bundles, `packs/notes.js` included. The `vendor/` files are cached when first used.
  - Vendored libraries are in `vendor/` (see `vendor/README.md`). `build.mjs` fails on a CDN address or an SRI mismatch.
- **Board journal:** `wbFlush` (on `pagehide`/hidden) copies an unsaved board into localStorage under `ping.wbj.<id>`; `wbRecoverJournals` puts it in the database at start.
- **Handwriting:** `src/ink/recognize.mjs` (pure, tested in `tests/ink.recognize.test.mjs`) is in `packs/core.js` as the helper `ink.read`; the page part is `wbInkOpen`/`wbInkInsert` (the selection bar's ✍, `data-wb-style="read"`). Learned templates: localStorage `ping.inkLearned`.
- **Roles:** `Board.caps(role, perms)`, `wbRoleOf`, `wbPermsFor`; hidden items are filtered by `wbForGuests` around the host's connection.
- **Settings buttons in a shared board:** a guest sends `{k:'press', id, key}`, and `wbHostPress` does it on the host's copy. `setField(it, key, value, who)` passes `who` to `change()`.
  - See `docs/BUILD.md`.

## How to test

The full suite takes about 15 minutes. Run it in the background:

```sh
cd /c/Users/nrk37877/Desktop/pinglapp/pinglapp && TZ=Europe/Stockholm node build-test.mjs > ../build-test.log 2>&1; echo "done $?" >> ../build-test.log
```

- Wait for the line starting with `done` in `../build-test.log`.
- Then check the results with `grep -E "^ℹ (pass|fail)|^done|all distribution|✖" ../build-test.log`.
- **Do not edit `index.html`, `src/`, `packs/` or `tests/` while it runs.**
- Every `tests/*.test.*` file must be listed in the UNIT list in `build-test.mjs`, or the run fails.
- After adding a kind, update the kind counts:
  - `tests/math.pack.test.mjs`;
  - `tests/packs.bundle.test.mjs`;
  - `tests/packs.e2e.test.mjs` (the toolbar lists and lengths).
- Rebuild the packs after any change in `src/`, or `build-packs --check` fails.

## Working rules (from the owner)

- **Delivery:** work in milestones with quality gates. When a milestone is green, commit and tag it, update `ROADMAP.md` (milestone and dev log) and `WHITEBOARD.md`, and carry on autonomously. Ask only about significant security, privacy, cost, data or architecture decisions.
- **Git:**
  - Never push, publish or add remotes. No destructive git commands without approval.
  - Scan each diff for secrets before committing. The known, accepted hit is the public Supabase anon key in the `apikey:` header around `index.html` line 9615.
  - Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Data:** never delete, reset or overwrite production or user data.
- **Quality:**
  - no placeholder buttons;
  - bundled, pinned libraries only, never CDNs;
  - Swedish and English throughout, with a decimal comma in Swedish.
- **Editing CRLF files** (`index.html` and the docs): exact-match string replacement fails unless line endings are handled. Use a small Node script that converts `\r\n` to `\n`, edits, then converts back.
- **Processes:** stop only processes you started yourself.
