// Builds Pinglapp's two distributions from the same source, with no network and no timestamps (same input, same output).
//   node build.mjs              dist/pwa/       the hosted web app (what GitHub Pages serves today, plus nothing else)
//                               dist/portable/  pinglapp.html: one self-contained file, works from disk, no server
//   node build.mjs --minify     the same, with the inline script and style minified by esbuild
//   node build.mjs --validate   only checks: every inline script parses, every local file the page names exists
// dist/BUILD.json lists the size and SHA-256 of every output. dist/ is not committed.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { bundle } from './build-packs.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));
const MIN = args.has('--minify');
const SITE = 'https://pinglapp.com/';
// Everything the hosted app serves (see .nojekyll / CNAME: GitHub Pages publishes the repository root).
const DEPLOY = ['index.html', 'sw.js', 'manifest.webmanifest', 'privacy.html', 'terms.html', 'Ping.ico', 'CNAME', '.nojekyll',
  'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'packs/core.js', 'packs/notes.js', 'packs/math.js', 'packs/code.js', 'packs/plan.js', 'packs/brain.js', 'packs/sci.js', 'packs/ux.js', 'packs/meet.js', 'packs/biz.js', 'packs/story.js', 'packs/learn.js',
  'vendor/peerjs-1.5.5.min.js', 'vendor/peerjs.LICENSE.txt', 'vendor/supabase-js-2.119.0.js', 'vendor/supabase-js.LICENSE.txt', 'vendor/prosemirror.LICENSE.txt', 'vendor/README.md'];
// Vendored libraries (vendor/README.md): the name of the object in index.html that holds { src, sri }, and the file.
// The build fails if a file is missing or doesn't match its integrity hash. The portable file embeds PeerJS (sharing
// works from disk) but not supabase-js (accounts are off on file://).
const VENDOR = [{ name: 'PEERJS', file: 'vendor/peerjs-1.5.5.min.js', license: 'vendor/peerjs.LICENSE.txt', lib: 'peerjs', portable: true },
  { name: 'ACCT_LIB', file: 'vendor/supabase-js-2.119.0.js', license: 'vendor/supabase-js.LICENSE.txt' }];
const PACK_FILES = ['math', 'code', 'plan', 'brain', 'sci', 'ux', 'meet', 'biz', 'story', 'learn'];   // lazy packs; the portable file embeds them as text, the hosted app loads packs/<id>.js

const SCRIPT = /<script(?![^>]*\bsrc\s*=)([^>]*)>([\s\S]*?)<\/script>/gi;
const STYLE = /<style([^>]*)>([\s\S]*?)<\/style>/gi;
const plainJs = attrs => !/type\s*=/.test(attrs) || /type\s*=\s*["']?(?:module|text\/javascript)/i.test(attrs);
const sha = buf => createHash('sha256').update(buf).digest('hex');
const fail = msg => { console.error('build: ' + msg); process.exit(1); };

function validate(html) {
  const problems = [];
  let n = 0;
  for (const m of html.matchAll(SCRIPT)) {
    if (!plainJs(m[1])) continue;
    n++;
    try { esbuild.transformSync(m[2], { loader: 'js', target: 'es2022' }); }
    catch (e) { problems.push('inline script #' + n + ': ' + (e.errors ? e.errors.map(x => `${x.text} (line ${x.location && x.location.line})`).join('; ') : e.message)); }
  }
  for (const m of html.matchAll(/<link\b[^>]*\bhref="([^"#?:]+\.[a-z]+)"/gi)) if (!existsSync(join(ROOT, m[1]))) problems.push('missing file: ' + m[1]);
  for (const m of html.matchAll(/<(?:script|img)\b[^>]*\bsrc="([^"#?:]+\.[a-z]+)"/gi)) if (!existsSync(join(ROOT, m[1]))) problems.push('missing file: ' + m[1]);
  if (!/<title>[^<]+<\/title>/.test(html)) problems.push('no <title>');
  // no code from CDNs: libraries are vendored, served from this site and checked by their hash
  for (const m of html.matchAll(/https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|cdn\.skypack\.dev)\/[^'"\s]*/g)) problems.push('loads code from a CDN: ' + m[0]);
  for (const v of VENDOR) {
    const m = html.match(new RegExp('\\b' + v.name + " = \\{ src: '([^']+)', sri: '(sha384-[A-Za-z0-9+/=]+)' \\}"));
    if (!m) { problems.push(v.name + ' { src, sri } not found'); continue; }
    if (m[1] !== v.file) { problems.push(`${v.name}.src is ${m[1]}, expected ${v.file}`); continue; }
    if (!existsSync(join(ROOT, v.file))) { problems.push('missing file: ' + v.file); continue; }
    const sri = 'sha384-' + createHash('sha384').update(readFileSync(join(ROOT, v.file))).digest('base64');
    if (sri !== m[2]) problems.push(`${v.file} does not match ${v.name}.sri (the file is ${sri})`);
  }
  return { problems, scripts: n };
}

function minify(html) {
  html = html.replace(SCRIPT, (all, attrs, js) => plainJs(attrs) && js.trim() ? `<script${attrs}>${esbuild.transformSync(js, { loader: 'js', target: 'es2022', minify: true, legalComments: 'none' }).code.trimEnd()}</script>` : all);
  return html.replace(STYLE, (all, attrs, css) => `<style${attrs}>${esbuild.transformSync(css, { loader: 'css', minify: true }).code.trim()}</style>`);
}

// the committed packs/*.js must be what src/ builds to
const freshPacks = await bundle();
for (const [name, text] of Object.entries(freshPacks)) {
  const p = join(ROOT, 'packs', name);
  if (!existsSync(p) || readFileSync(p, 'utf8').replace(/\r\n/g, '\n') !== text) fail(`packs/${name} is out of date: run node build-packs.mjs`);
}
const src = readFileSync(join(ROOT, 'index.html'), 'utf8');
const check = validate(src);
if (check.problems.length) fail('validation failed:\n  ' + check.problems.join('\n  '));
console.log(`validated: ${check.scripts} inline script(s) parse, local files exist`);
if (args.has('--validate')) process.exit(0);

const html = MIN ? minify(src) : src;
const out = join(ROOT, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'pwa'), { recursive: true });
mkdirSync(join(out, 'portable'), { recursive: true });
const written = {};
const put = (rel, data) => { const p = join(out, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); written[rel] = { bytes: statSync(p).size, sha256: sha(data) }; };

// hosted app: the same files, only index.html possibly minified
for (const f of DEPLOY) {
  if (!existsSync(join(ROOT, f))) fail('missing deploy file: ' + f);
  put('pwa/' + f, f === 'index.html' ? html : readFileSync(join(ROOT, f)));
}

// portable: no manifest or service worker (they need a server), the touch icon inlined, the legal pages on the site
const dataUri = (f, type) => `data:${type};base64,${readFileSync(join(ROOT, f)).toString('base64')}`;
let portable = html
  .replace(/<link rel="manifest"[^>]*>\s*/i, '')
  .replace(/(<link rel="apple-touch-icon" href=)"apple-touch-icon\.png"/i, `$1"${dataUri('apple-touch-icon.png', 'image/png')}"`)
  .replace(/href="(privacy|terms)\.html"/g, `href="${SITE}$1.html"`);
const packText = n => { const t = readFileSync(join(ROOT, 'packs', n + '.js'), 'utf8'); if (/<\/script/i.test(t)) fail('packs/' + n + '.js contains </script'); return t; };
if (!portable.includes('<script src="packs/core.js"></script>')) fail('index.html does not load packs/core.js');
if (!portable.includes('<script src="packs/notes.js"></script>')) fail('index.html does not load packs/notes.js');
// the notes editor, with the licences of the libraries in it
const pmLicence = readFileSync(join(ROOT, 'vendor/prosemirror.LICENSE.txt'), 'utf8').replace(/\r\n/g, '\n').trim();
if (pmLicence.includes('--')) fail('vendor/prosemirror.LICENSE.txt contains --, which cannot go in an HTML comment');
portable = portable.replace('<script src="packs/notes.js"></script>', () => `<!--\n${pmLicence}\n-->\n<script>${packText('notes')}</script>`);
portable = portable.replace('<script src="packs/core.js"></script>',
  () => `<script>${packText('core')}</script>\n` + PACK_FILES.map(n => `<script type="text/ping-pack" data-pack="${n}">${packText(n)}</script>`).join('\n') +
    VENDOR.filter(v => v.portable).map(v => {
      const text = readFileSync(join(ROOT, v.file), 'utf8'), lic = readFileSync(join(ROOT, v.license), 'utf8').replace(/\r\n/g, '\n').trim();
      if (/<\/script/i.test(text)) fail(v.file + ' contains </script');
      if (lic.includes('--')) fail(v.license + ' contains --, which cannot go in an HTML comment');
      return `\n<!-- ${v.file.replace('vendor/', '')}\n${lic}\n-->\n<script type="text/ping-lib" data-lib="${v.lib}">${text}</script>`;
    }).join(''));
if (/href="[a-z-]+\.(?:html|webmanifest|png)"/.test(portable.replace(/data:[^"]*/g, ''))) fail('the portable file still points at a local file');
put('portable/pinglapp.html', portable);

put('BUILD.json', JSON.stringify({ minified: MIN, files: written }, null, 2) + '\n');
const kb = b => (b / 1024).toFixed(0) + ' KB';
console.log(`built${MIN ? ' (minified)' : ''}: pwa/index.html ${kb(written['pwa/index.html'].bytes)}, portable/pinglapp.html ${kb(written['portable/pinglapp.html'].bytes)}`);
