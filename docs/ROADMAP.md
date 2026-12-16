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
| Handwriting | Offline-first, modular recogniser interface; strokes always preserved; confirmation before conversion; nothing leaves the device without consent. |
| AI | Deterministic/offline generators first. Optional AI later through a provider-agnostic Supabase backend, consent, quotas, privacy page updated first. |
| Roles | Keep owner/editor/viewer. Add granular capabilities, presets (teacher, student, presenter...), session roles, per-object visibility, enforced in Supabase policies. |
| Data safety | Backward-compatible, additive changes only. Migrations, destructive operations and production changes need explicit approval, a backup and tests on copies. |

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
