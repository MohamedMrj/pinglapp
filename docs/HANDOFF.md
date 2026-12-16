# Handoff: Pinglapp whiteboard work

State as of 2026-12-16. Read this first, then `docs/ROADMAP.md` (decisions, milestones, dev log) and `docs/WHITEBOARD.md` (user-facing docs for every card type).

## Where things stand

- Repo: `c:\Users\nrk37877\Desktop\pinglapp\pinglapp`, branch `feature/whiteboard-packs`.
- The last commit is M14, the bug hunt (tag `wb-m14-bughunt`).
- The owner pushed everything up to `24f5efc`. M14 is not pushed. The owner pushes; never push yourself.

| Milestone | Commit | Tag | Content |
|---|---|---|---|
| M1–M8 | … | `wb-m1-packs` … `wb-m8-biz-story-learn` | Pack system, all 10 packs, workspaces, themes |
| M9 | `4f1c57a` (owner's commit) | `wb-m9-solve` | Equation solver with steps and exact fractions |
| M10 | `0630aef` | `wb-m10-systems` | Systems of linear equations by elimination |
| M11 | `7c9fbc2` | `wb-m11-construct` | Text-based geometry with draggable points |
| M12 | `7a8576b` | `wb-m12-stats` | Statistics card: measures, box plot, histogram, bars, dots |
| M13 | `710de21` | `wb-m13-tree` | Probability trees with exact products and marked events |
| M14 | `46ae2c5` | `wb-m14-bughunt` | Bug hunt: board journal on close, host-counted poll votes, vendored libraries |
| M15 | `b600ebb` | `wb-m15-roles` | Roles enforced by the host (editor, contributor, viewer, watch only), quick set-ups, items hidden from guests |
| M16 | see `git log` | `wb-m16-ink` | Handwriting recognition: own offline recogniser that learns, plus the browser's engine |

The last full build-test was green: 773 unit tests, 176 portable E2E, 178 minified E2E (M16).

## What the app is

Pinglapp is a Swedish/English PWA for reminders, notes and a whiteboard ("Tavla").

- The app is one `index.html` of about 11.6k lines with **CRLF** line endings.
- It is deployed to GitHub Pages from the repo root, with a Supabase backend.
- The whiteboard packs live in `src/packs/` and are built into the committed bundles in `packs/*.js`.

## Next steps (owner must choose)

The owner asked whether the branch is ready to merge to `main` (merging deploys to production through GitHub Pages). The answer given: after the bug hunt (now done), I recommended a hand test on real devices before merging. **Decision (owner, 2026-12-16): skip it for now and test these live in production after the merge:**
- live sharing with real PeerJS between two networks, one of them a phone (every browser test uses the local stand-in);
- an account syncing a board that holds pack objects;
- the privacy page change (jsDelivr removed) going live together with `vendor/`.

`main` has no commits of its own, so the merge is a fast-forward. The owner merges and pushes.

1. Roles (M15) and handwriting (M16) are done. Roles are enforced by the host with no database change (owner's choice: live boards never reach Supabase). Handwriting: own offline recogniser plus the browser's engine (owner's choice). AI is skipped for now.
2. Open for the owner to choose: more maths tools, or the hand test on real devices (sharing, sync, roles, handwriting with a real pen) before or after merging.
3. Cloudflare Turnstile is still loaded from Cloudflare: it can't be pinned or vendored. It is a service, not a CDN copy of a library.
4. Smaller open points:
   - confirm with the owner that the app's own TeX engine is used instead of KaTeX;
   - licence notices;
   - handwriting (offline-first, comes last);
   - optional AI (server-side, with consent, later).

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
  - `sw.js` uses cache `ping-v8` and precaches all pack bundles. The `vendor/` files are cached when first used.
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
