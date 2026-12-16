// Proves the built files behave like the source: builds twice (must be byte-identical), then runs Pinglapp's own tests
// against the output. Unit tests read the PWA's index.html; the browser tests run against the portable file and against
// the minified build. Run: npm run test:dist   (several minutes; needs the test dependencies: npm --prefix tests install)
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TESTS = join(ROOT, 'tests');
const node = process.execPath;
const run = (label, args, env = {}, cwd = ROOT) => {
  console.log('\n== ' + label);
  const r = spawnSync(node, args, { cwd, stdio: 'inherit', env: Object.assign({}, process.env, { TZ: 'Europe/Stockholm' }, env) });
  if (r.status !== 0) { console.error('FAILED: ' + label); process.exit(1); }
};
const hashes = () => readFileSync(join(ROOT, 'dist', 'BUILD.json'), 'utf8');
const UNIT = ['parser.test.mjs', 'notes.markdown.test.mjs', 'notes.folders.test.mjs', 'notes.boards.test.mjs', 'board.test.mjs', 'sync.test.mjs', 'cloud.test.mjs', 'merge.test.mjs', 'hl.test.cjs', 'sug.test.cjs',
  'avatar.test.mjs', 'push.test.mjs', 'feedback.test.mjs', 'delete-account.test.mjs', 'math.eval.test.mjs', 'math.graph.test.mjs', 'math.pack.test.mjs', 'math.solve.test.mjs', 'math.system.test.mjs', 'math.construct.test.mjs', 'math.stats.test.mjs', 'math.tree.test.mjs', 'ink.recognize.test.mjs', 'math.tex.test.mjs', 'math.symbols.test.mjs', 'math.geometry.test.mjs',
  'code.highlight.test.mjs', 'code.sequence.test.mjs', 'code.uml.test.mjs', 'code.pack.test.mjs', 'plan.dates.test.mjs', 'plan.gantt.test.mjs', 'plan.calendar.test.mjs', 'plan.pack.test.mjs', 'brain.test.mjs', 'brain.pack.test.mjs', 'sci.chem.test.mjs', 'sci.units.test.mjs', 'sci.pack.test.mjs', 'ux.meet.test.mjs', 'ux.pack.test.mjs', 'meet.pack.test.mjs', 'biz.test.mjs', 'story.learn.test.mjs', 'biz.pack.test.mjs', 'story.pack.test.mjs', 'learn.pack.test.mjs', 'packs.registry.test.mjs', 'packs.bundle.test.mjs'];
const E2E = ['app.test.mjs', 'board.e2e.test.mjs', 'move.e2e.test.mjs', 'accounts.e2e.test.mjs', 'files.e2e.test.mjs', 'sync.e2e.test.mjs', 'packs.e2e.test.mjs'];
// Every test file must be in one of the lists (or here, with the reason), so a new suite can't be left out by mistake.
const NOT_HERE = { 'db.test.mjs': 'database rules: they do not depend on the build' };
const unlisted = readdirSync(TESTS).filter(f => /\.test\.c?js$|\.test\.mjs$/.test(f) && !UNIT.includes(f) && !E2E.includes(f) && !(f in NOT_HERE));
if (unlisted.length) { console.error('test files not in build-test.mjs: ' + unlisted.join(', ')); process.exit(1); }
// The portable file has no manifest or service worker and links the legal pages to the site, by design: those two
// tests check the hosted app's files, so they are skipped for it.
const PORTABLE_SKIP = ['--test-skip-pattern=the terms and privacy pages', '--test-skip-pattern=install: the manifest'];
const e2e = (label, root, extra = []) => run(label, ['--test', '--test-concurrency=1', ...extra, ...E2E], { PING_ROOT: root }, TESTS);

run('build', ['build.mjs']);
const first = hashes();
run('build again', ['build.mjs']);
if (hashes() !== first) { console.error('FAILED: two builds differ'); process.exit(1); }
console.log('reproducible: identical output hashes');

run('unit tests on dist/pwa/index.html', ['--test', '--test-concurrency=1', ...UNIT], { PING_HTML: join(ROOT, 'dist', 'pwa', 'index.html') }, TESTS);

// the portable file served as index.html in a folder of its own (the browser tests expect that name)
const holder = join(ROOT, 'dist', 'portable-check');
rmSync(holder, { recursive: true, force: true }); mkdirSync(holder, { recursive: true });
copyFileSync(join(ROOT, 'dist', 'portable', 'pinglapp.html'), join(holder, 'index.html'));
e2e('browser tests on the portable file', holder, PORTABLE_SKIP);

run('build minified', ['build.mjs', '--minify']);
e2e('browser tests on the minified PWA', join(ROOT, 'dist', 'pwa'));
console.log('\nall distribution checks passed');
