# Build

The app itself has no runtime dependencies and is still deployed exactly as before: GitHub Pages publishes the
repository root (`index.html`, `sw.js`, ...). The build is **additive**: it writes to `dist/` (not committed) and
changes no source file.

| Command | What it does |
|---|---|
| `npm install` | installs the pinned build tool (esbuild 0.28.2, see `package-lock.json`) |
| `npm run validate` | every inline script parses (esbuild), every local file the page names exists |
| `npm run build` | `dist/pwa/` (hosted app files) and `dist/portable/pinglapp.html` (one self-contained file) |
| `npm run build:min` | the same with the inline script and style minified (about 24 % smaller) |
| `npm run test:dist` | builds twice (outputs must be byte-identical), then runs the unit tests on `dist/pwa`, the browser tests on the portable file and on the minified build |
| `npm test` | the normal test suite on the source (`tests/`, needs `npm --prefix tests install`) |

Bundled packs live in `packs/` (built from `src/` by `node build-packs.mjs`; `--check` verifies they are up to date).
`packs/notes.js` is the notes editor (ProseMirror, see `docs/NOTES.md`). It loads with the page, not lazily, because
the notes tab needs it at once.

## Outputs

- `dist/pwa/`: the deployable files. Same as the repository root; with `--minify` only `index.html` differs.
- `dist/portable/pinglapp.html`: opens from disk. The manifest link is removed (it needs a server), the touch icon is
  inlined as a data URI, and the privacy and terms links point at pinglapp.com. The service worker is not used on
  `file://` (the app only registers it on http/https).
- `dist/BUILD.json`: size and SHA-256 of every output. No timestamps, so the same source gives the same bytes.

## What comes next (not done yet)

The source is still one `index.html` with marker blocks (`/*PARSER-START*/` ...) that the tests cut out. New whiteboard
code will be written as ES modules under `src/`, bundled by esbuild into the page, and lazy-loaded per tool pack in the
hosted build (vendored libraries under `vendor/`, cached by `sw.js`) and embedded in the portable build. Existing code
is moved into modules gradually, each step verified with `npm run test:dist`. Source maps arrive with the modules
(inline scripts have nothing useful to map). The minified build is not used for deployment until it has run in a real
browser by hand.
