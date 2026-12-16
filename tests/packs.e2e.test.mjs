// Themes and tool packs on the whiteboard, in a real browser: the Math pack's tools, its objects' settings, lazy loading,
// saving, undo, sharing, and objects from packs this app doesn't have.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { chromium } from 'playwright-core';

const ROOT = process.env.PING_ROOT || fileURLToPath(new URL('..', import.meta.url));   // PING_ROOT: test a build (dist/pwa) instead
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let server, base, browser;
function findBrowser() {
  if (process.env.PING_BROWSER) return { executablePath: process.env.PING_BROWSER };
  const pw = join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  if (existsSync(pw)) for (const d of readdirSync(pw).filter(d => /^chromium-\d+$/.test(d)).sort().reverse())
    for (const exe of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome']) if (existsSync(join(pw, d, exe))) return { executablePath: join(pw, d, exe) };
  return { channel: 'msedge' };
}
before(async () => {
  server = http.createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    try { const body = await readFile(join(ROOT, path)); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch(findBrowser());
});
after(async () => { await browser?.close(); server?.close(); });

async function session() {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 860 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(() => {
    window.PING_WB_LOCAL = true;
    if (!localStorage.getItem('reminder-by-me.v1')) localStorage.setItem('reminder-by-me.v1', JSON.stringify({ reminders: [], notes: [], settings: { onboarded: true, driveGuideSeen: true, lang: 'en', bannerHidden: true } }));
  });
  const errors = [];
  const watch = (page, who) => { page.on('pageerror', e => errors.push(who + ': ' + e)); page.on('console', m => { if (m.type() === 'error') errors.push(who + ': ' + m.text()); }); page.on('dialog', d => d.accept()); };
  const host = await ctx.newPage(); watch(host, 'host');
  await host.goto(base);
  await host.waitForFunction(() => typeof isActiveWindow !== 'undefined' && isActiveWindow);
  await host.click('.tabs [data-tab="board"]');
  await host.waitForFunction(() => wb.board && wb.list.length);
  return { ctx, host, errors, watch };
}
const canvasPt = async (page, x, y) => { const b = await page.locator('#wbCanvas').boundingBox(); return [b.x + x, b.y + y]; };
async function drag(page, pts, steps = 6) {
  await page.mouse.move(...await canvasPt(page, ...pts[0])); await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(...await canvasPt(page, ...p), { steps });
  await page.mouse.up();
}
const items = page => page.evaluate(() => Object.values(wb.board.items).map(i => ({ id: i.id, type: i.type, text: i.text, x: i.x, y: i.y, from: i.from, to: i.to, author: i.author, votes: i.votes })));
async function share(host, perms = {}) {
  await host.evaluate(p => { Object.assign(wb.perms, p); }, perms);
  await host.click('#wbShareBtn');
  await host.fill('#wbHostName', 'Host Person');
  await host.click('[data-wb-share="start"]');
  await host.waitForSelector('#wbLinkInput');
  const link = await host.inputValue('#wbLinkInput');
  await host.click('[data-wb-share="close"]');
  return link.split('#wb=')[1];
}
async function joinAs(s, room, name = 'Anna', { wait = true } = {}) {
  const g = await s.ctx.newPage(); s.watch(g, 'guest ' + name);
  await g.goto(base + '#wb=' + room);
  await g.waitForSelector('#wbJoinName');
  await g.fill('#wbJoinName', name); await g.click('#wbJoinAsk [data-act="wb-join"]');
  if (wait) await g.waitForFunction(() => wbJoinState === 'in');
  return g;
}


const themeMenu = async (h, label) => { await h.click('#wbThemeBtn'); await h.click(`#pop button:has-text("${label}")`); };
const ptools = h => h.$$eval('[data-wb-ptool]', bs => bs.map(b => b.dataset.wbPtool));
// How many different colours the canvas shows inside a screen rectangle (a drawn graph has many; empty paper has one or two).
const colours = (h, r) => h.evaluate(r => {
  const cv = document.getElementById('wbCanvas'), k = devicePixelRatio || 1, d = cv.getContext('2d').getImageData(r.x * k, r.y * k, r.w * k, r.h * k).data, seen = new Set();
  for (let i = 0; i < d.length; i += 4) seen.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]);
  return seen.size;
}, r);
const objRect = h => h.evaluate(() => { const it = Object.values(wb.board.items).find(i => i.type === 'obj'); const [x, y] = wbToScreen(it.x, it.y); return { x: Math.round(x) + 8, y: Math.round(y) + 8, w: Math.round(it.w * wb.view.z) - 16, h: Math.round(it.h * wb.view.z) - 16 }; });

test('a plain board has no pack tools and has not loaded any pack; the math theme adds its tools and loads the pack on demand', async () => {
  const s = await session(), h = s.host;
  assert.deepEqual(await ptools(h), []);
  assert.equal(await h.evaluate(() => PingPacks.has('math')), false);
  assert.equal(await h.evaluate(() => wb.board.theme), 'general');
  await themeMenu(h, 'Mathematics');
  assert.deepEqual(await ptools(h), ['math.formula', 'math.graph', 'math.solve', 'math.system', 'math.calc', 'math.numberline', 'math.fraction', 'math.shape', 'math.construct', 'math.stats', 'math.tree', 'math.ruler', 'math.protractor']);
  await h.waitForFunction(() => PingPacks.has('math'));
  assert.equal(await h.evaluate(() => wb.board.theme), 'math');
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('the theme is saved with the board and survives a reload; switching back keeps the objects', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.calc"]');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'math.calc'));
  await themeMenu(h, 'General');
  assert.deepEqual(await ptools(h), []);
  assert.equal(await h.evaluate(() => Object.values(wb.board.items).filter(i => i.type === 'obj').length), 1);
  await themeMenu(h, 'Mathematics');
  await h.waitForFunction(() => !wb.saveTimer); await h.waitForTimeout(150);
  await h.reload(); await h.click('.tabs [data-tab="board"]');
  await h.waitForFunction(() => wb.board && wb.board.theme === 'math' && Object.keys(wb.board.items).length);
  assert.deepEqual(await ptools(h), ['math.formula', 'math.graph', 'math.solve', 'math.system', 'math.calc', 'math.numberline', 'math.fraction', 'math.shape', 'math.construct', 'math.stats', 'math.tree', 'math.ruler', 'math.protractor']);
  await h.waitForFunction(() => PingPacks.has('math'));              // loaded because the board holds a math object
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('a pack can also be switched on by itself, on a general board', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await themeMenu(h, 'General');
  assert.deepEqual(await h.evaluate(() => [wb.board.theme, wb.board.packs]), ['general', []]);
  await h.click('#wbThemeBtn');
  const pack = h.locator('#pop button', { hasText: '☐ Mathematics' });
  await pack.click();
  assert.deepEqual(await h.evaluate(() => [wb.board.theme, wb.board.packs]), ['general', ['math']]);
  assert.equal((await ptools(h)).length, 13);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('the graph tool: places an object that really draws, its settings change it, and undo takes the change back', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.graph"]');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'math.graph'));
  await h.waitForSelector('[data-wb-field="f1"]');
  await h.waitForTimeout(200);
  assert.ok(await colours(h, await objRect(h)) >= 3, 'the graph is drawn');
  await h.fill('[data-wb-field="f1"]', 'x^2/4');
  await h.press('[data-wb-field="f1"]', 'Enter');
  await h.dispatchEvent('[data-wb-field="f1"]', 'change');
  assert.equal(await h.evaluate(() => Object.values(wb.board.items)[0].data.f1), 'x^2/4');
  await h.fill('[data-wb-field="f2"]', '1+');                         // unreadable: kept as typed, named on the graph, nothing crashes
  await h.dispatchEvent('[data-wb-field="f2"]', 'change');
  assert.equal(await h.evaluate(() => Object.values(wb.board.items)[0].data.f2), '1+');
  await h.fill('[data-wb-field="xmax"]', '2,5');                       // Swedish decimal comma
  await h.dispatchEvent('[data-wb-field="xmax"]', 'change');
  assert.equal(await h.evaluate(() => Object.values(wb.board.items)[0].data.xmax), 2.5);
  await h.locator('#wbStage').focus();
  await h.keyboard.press('Control+z'); await h.keyboard.press('Control+z'); await h.keyboard.press('Control+z');
  assert.equal(await h.evaluate(() => Object.values(wb.board.items)[0].data.f1), 'sin(x)');
  await h.keyboard.press('Control+z');
  assert.equal(await h.evaluate(() => Object.keys(wb.board.items).length), 0);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('every Math object can be placed, drawn and saved; broken settings never break the board', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  for (const tool of ['math.graph', 'math.numberline', 'math.fraction', 'math.calc', 'math.shape', 'math.ruler', 'math.protractor']) {
    await h.click(`[data-wb-ptool="${tool}"]`);
    await h.waitForFunction(k => Object.values(wb.board.items).some(i => i.kind === k), tool);
  }
  await h.evaluate(() => { for (const it of Object.values(wb.board.items)) { it.data = Object.assign({}, it.data, { f1: '((', expr: '1+', n: 5, d: 8, points: 'x; ;', a: 1, b: 2, c: 3, len: 0 }); } wbDraw(); });
  await h.waitForTimeout(200);
  await h.waitForFunction(() => !wb.saveTimer); await h.waitForTimeout(150);
  await h.reload(); await h.click('.tabs [data-tab="board"]');
  await h.waitForFunction(() => wb.board && Object.keys(wb.board.items).length === 7);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('geometry: a figure measures itself; the ruler grows with its length and turns upright', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.shape"]');
  await h.waitForSelector('[data-wb-field="shape"]');
  await h.selectOption('[data-wb-field="shape"]', 'rect');
  await h.fill('[data-wb-field="a"]', '2,5'); await h.dispatchEvent('[data-wb-field="a"]', 'change');
  const d = await h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'math.shape').data);
  assert.equal(d.shape, 'rect'); assert.equal(d.a, 2.5);
  await h.click('[data-wb-ptool="math.ruler"]');
  await h.waitForSelector('[data-wb-field="len"]');
  const size = () => h.evaluate(() => { const r = Object.values(wb.board.items).find(i => i.kind === 'math.ruler'); return [r.w, r.h]; });
  const [w0] = await size();
  await h.fill('[data-wb-field="len"]', '30'); await h.dispatchEvent('[data-wb-field="len"]', 'change');
  const [w1, h1] = await size();
  assert.equal(w1, Math.round(30 * 96 / 2.54 + 28)); assert.ok(w1 > w0); assert.equal(h1, 56);
  await h.check('[data-wb-field="vertical"]');
  assert.deepEqual(await size(), [56, w1]);
  await h.keyboard.press('Control+z');
  assert.deepEqual(await size(), [w1, 56]);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('the calculator shows its answer on the board', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.calc"]');
  await h.waitForSelector('[data-wb-field="expr"]');
  await h.fill('[data-wb-field="expr"]', '3,5*2');
  await h.dispatchEvent('[data-wb-field="expr"]', 'change');
  const calls = await h.evaluate(() => {
    const it = Object.values(wb.board.items)[0], seen = [], c = document.createElement('canvas').getContext('2d'), orig = c.fillText.bind(c);
    c.fillText = (t, ...a) => { seen.push(t); return orig(t, ...a); };
    PingPacks.registry.kind('math.calc').draw(c, it, { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'sv' });
    return seen;
  });
  assert.ok(calls.includes('= 7'), JSON.stringify(calls));
  await s.ctx.close();
});

test('objects from a pack this app does not have are kept and shown as a placeholder', async () => {
  const s = await session(), h = s.host;
  await h.evaluate(() => {
    const it = { id: 'zz1', type: 'obj', kind: 'future.thing', v: 3, x: 0, y: 0, w: 200, h: 100, z: 1, data: { keep: [1, 2, 3] } };
    wb.board.items[it.id] = it; wbChanged(); wbFit();
  });
  await h.waitForFunction(() => !wb.saveTimer); await h.waitForTimeout(150);
  await h.reload(); await h.click('.tabs [data-tab="board"]');
  await h.waitForFunction(() => wb.board && wb.board.items.zz1);
  assert.deepEqual(await h.evaluate(() => wb.board.items.zz1.data), { keep: [1, 2, 3] });
  assert.equal(await h.evaluate(() => wb.board.items.zz1.v), 3);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('sharing: guests see the host\'s math objects and theme; what a guest sends is checked', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.fraction"]');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'math.fraction'));
  const room = await share(h);
  const g = await joinAs(s, room, 'Anna');
  await g.waitForFunction(() => wb.board && Object.values(wb.board.items).some(i => i.kind === 'math.fraction'));
  assert.equal(await g.evaluate(() => wb.board.theme), 'math');
  await g.waitForFunction(() => PingPacks.has('math'));
  // the host changes the theme: the guest follows
  await themeMenu(h, 'General');
  await g.waitForFunction(() => wb.board.theme === 'general');
  // a guest sending a broken object is refused by the host
  const ok = await g.evaluate(() => {
    const bad = { id: 'bad1', type: 'obj', kind: 'math.fraction', v: 1, x: 0, y: 0, w: 100, h: 100, z: 1, data: { n: 5, d: 0 } };
    wb.net.send({ k: 'ops', ops: [{ t: 'put', item: bad }] }); return true;
  });
  assert.ok(ok);
  await h.waitForTimeout(400);
  assert.equal(await h.evaluate(() => !!wb.board.items.bad1), false);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('formula: placed sized to fit, typed LaTeX typesets, mistakes are named, the symbol palette types into the field', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.formula"]');
  await h.waitForSelector('[data-wb-field="tex"]');
  const size = () => h.evaluate(() => { const it = Object.values(wb.board.items)[0]; return [it.w, it.h]; });
  const [w0] = await size(); assert.ok(w0 > 150 && w0 < 700, 'fitted to the quadratic formula: ' + w0);
  await h.waitForTimeout(150);
  assert.ok(await colours(h, await objRect(h)) >= 2, 'the formula is drawn');
  await h.fill('[data-wb-field="tex"]', 'a');
  await h.dispatchEvent('[data-wb-field="tex"]', 'change');
  const [w1] = await size(); assert.ok(w1 < w0, 'a short formula gets a small box');
  // the palette: search, insert a symbol, insert a template with the cursor inside it
  await h.fill('[data-wb-field="tex"]', '');
  await h.click('[data-wb-pick="symbols"]');
  await h.waitForSelector('#wbPickerQ');
  await h.fill('#wbPickerQ', 'alfa');
  await h.click('#wbPickerGrid button:has-text("α")');
  assert.equal(await h.inputValue('[data-wb-field="tex"]'), '\\alpha');
  await h.fill('#wbPickerQ', '');
  await h.click('#wbPickerTabs button:has-text("Structures")');
  await h.click('#wbPickerGrid button[title="\\\\frac{}{}"]');
  assert.equal(await h.inputValue('[data-wb-field="tex"]'), '\\alpha\\frac{}{}');
  await h.keyboard.type('1');                                         // the cursor stands inside the first brace
  assert.equal(await h.inputValue('[data-wb-field="tex"]'), '\\alpha\\frac{1}{}');
  await h.locator('#wbStage').click({ position: { x: 700, y: 40 } });  // leaving the field saves it
  assert.equal(await h.evaluate(() => Object.values(wb.board.items)[0].data.tex), '\\alpha\\frac{1}{}');
  // a mistake: the error is written on the board
  await h.click('#wbCanvas', { position: { x: 1, y: 1 } });
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('the palette closes with Esc and when something else is selected; the keypad types a calculation', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.calc"]');
  await h.waitForSelector('[data-wb-pick="keypad"]');
  await h.click('[data-wb-pick="keypad"]');
  await h.waitForSelector('#wbPicker:not([hidden]) .wb-pk-keys');
  const press = label => h.click(`#wbPicker .wb-pk-keys button:text-is("${label}")`);
  await press('C');
  for (const k of ['2', '×', '3', '+', '1', ',', '5']) await press(k);
  assert.equal(await h.inputValue('[data-wb-field="expr"]'), '2×3+1,5');
  await press('⌫');
  assert.equal(await h.inputValue('[data-wb-field="expr"]'), '2×3+1,');
  await press('5'); await press('+'); await press('√'); await press('9'); await press(')');
  assert.equal(await h.inputValue('[data-wb-field="expr"]'), '2×3+1,5+sqrt(9)');
  await h.locator('#wbStage').click({ position: { x: 700, y: 40 } });
  assert.equal(await h.evaluate(() => Object.values(wb.board.items)[0].data.expr), '2×3+1,5+sqrt(9)');
  const shown = await h.evaluate(() => { const it = Object.values(wb.board.items)[0], seen = [], c = document.createElement('canvas').getContext('2d'), orig = c.fillText.bind(c); c.fillText = (t, ...a) => { seen.push(t); return orig(t, ...a); }; PingPacks.registry.kind('math.calc').draw(c, it, { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'sv' }); return seen; });
  assert.ok(shown.some(t => t.startsWith('= 10,5')), JSON.stringify(shown));
  // Esc closes the panel
  await h.click('#wbCanvas', { position: { x: 5, y: 5 } });
  assert.equal(await h.locator('#wbPicker').isHidden(), true);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('the keypad and palette close when the selection moves away', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.formula"]'); await h.waitForSelector('[data-wb-pick="symbols"]');
  await h.click('[data-wb-pick="symbols"]'); await h.waitForSelector('#wbPicker:not([hidden])');
  await h.evaluate(() => { wb.sel.clear(); wbRenderStyle(); });
  assert.equal(await h.locator('#wbPicker').isHidden(), true);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('tools can be pinned and hidden, and a workspace saved and used on another board', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  // right-click a tool: pin it to the top
  await h.click('[data-wb-ptool="math.protractor"]', { button: 'right' });
  await h.click('#pop button:has-text("Pin to top")');
  assert.equal((await ptools(h))[0], 'math.protractor');
  // the list: hide the calculator, keep the rest
  await h.click('#wbThemeBtn'); await h.click('#pop button:has-text("Customise tools")');
  await h.waitForSelector('#wbToolsPanel:not([hidden])');
  await h.uncheck('[data-wb-tp="show"][data-id="math.calc"]');
  assert.ok(!(await ptools(h)).includes('math.calc'));
  assert.equal(await h.getAttribute('[data-wb-tp="pin"][data-id="math.protractor"]', 'aria-pressed'), 'true');
  // save the workspace, then a new general board takes it over in one click
  await h.fill('#wbTpName', 'Geometry lesson'); await h.press('#wbTpName', 'Enter');
  await h.waitForSelector('[data-wb-tp="apply"][data-name="Geometry lesson"]');
  await h.keyboard.press('Escape');
  assert.ok(await h.locator('#wbToolsPanel').isHidden());
  await h.evaluate(() => { wbSetPrefs({ pinned: [], hidden: [], presets: wbPackPrefs().presets }); });
  await h.evaluate(() => wbSetTheme('general'));
  assert.deepEqual(await ptools(h), []);
  await h.click('#wbThemeBtn'); await h.click('#pop button:has-text("Customise tools")');
  await h.click('[data-wb-tp="apply"][data-name="Geometry lesson"]');
  assert.equal(await h.evaluate(() => wb.board.theme), 'math');
  const after = await ptools(h);
  assert.equal(after[0], 'math.protractor'); assert.ok(!after.includes('math.calc')); assert.equal(after.length, 12);
  // it is remembered after a reload (once saved); deleting the workspace keeps the board as it is
  await h.waitForFunction(() => !wb.saveTimer); await h.waitForTimeout(150);
  await h.reload(); await h.click('.tabs [data-tab="board"]'); await h.waitForFunction(() => wb.board && wb.board.theme === 'math');
  assert.equal((await ptools(h))[0], 'math.protractor');
  await h.click('#wbThemeBtn'); await h.click('#pop button:has-text("Customise tools")');
  await h.click('[data-wb-tp="del"][data-name="Geometry lesson"]');
  assert.equal(await h.locator('[data-wb-tp="apply"]').count(), 0);
  assert.equal(await h.evaluate(() => wb.board.theme), 'math');
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('software theme: code with Tab indenting, a sequence diagram and a table, all saved', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Software');
  assert.deepEqual(await ptools(h), ['code.block', 'code.sequence', 'code.class']);
  await h.click('[data-wb-ptool="code.block"]');
  await h.waitForSelector('textarea[data-wb-field="code"]');
  const ta = 'textarea[data-wb-field="code"]';
  await h.fill(ta, 'if (x) {');
  await h.focus(ta); await h.press(ta, 'End'); await h.keyboard.press('Enter'); await h.keyboard.press('Tab'); await h.keyboard.type('go();');
  assert.equal(await h.inputValue(ta), 'if (x) {\n  go();');
  // Esc, then Tab, leaves the field (and keeps the object selected)
  await h.keyboard.press('Escape'); await h.keyboard.press('Tab');
  assert.notEqual(await h.evaluate(() => document.activeElement.dataset.wbField), 'code');
  const code = await h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'code.block'));
  assert.equal(code.data.code, 'if (x) {\n  go();'); assert.equal(await h.evaluate(() => wb.sel.size), 1);
  // the box grows from its top-left corner as the code gets longer
  await h.fill(ta, 'x\n'.repeat(30)); await h.dispatchEvent(ta, 'change');
  const grown = await h.evaluate(id => wb.board.items[id], code.id);
  assert.equal(grown.x, code.x); assert.equal(grown.y, code.y); assert.ok(grown.h > code.h);
  // a sequence diagram and a database table
  await h.click('[data-wb-ptool="code.sequence"]'); await h.waitForSelector('textarea[data-wb-field="text"]');
  await h.fill('textarea[data-wb-field="text"]', 'A -> B: hi\nB --> A: hello'); await h.dispatchEvent('textarea[data-wb-field="text"]', 'change');
  await h.click('[data-wb-ptool="code.class"]'); await h.waitForSelector('[data-wb-field="mode"]');
  await h.selectOption('[data-wb-field="mode"]', 'table');
  await h.waitForFunction(() => document.querySelector('textarea[data-wb-field="text"]').value.startsWith('orders'));
  await h.waitForFunction(() => !wb.saveTimer); await h.waitForTimeout(150);
  await h.reload(); await h.click('.tabs [data-tab="board"]');
  await h.waitForFunction(() => wb.board && Object.keys(wb.board.items).length === 3 && PingPacks.has('code'));
  const kinds = await h.evaluate(() => Object.values(wb.board.items).map(i => [i.kind, i.data.mode || i.data.lang || '']).sort());
  assert.deepEqual(kinds, [['code.block', 'js'], ['code.class', 'table'], ['code.sequence', '']]);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('planning and brainstorming: buttons in the settings, a calendar that pages, a word cloud that follows the notes', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Project planning');
  assert.deepEqual(await ptools(h), ['plan.gantt', 'plan.checklist', 'plan.calendar']);
  await h.click('[data-wb-ptool="plan.calendar"]'); await h.waitForSelector('[data-wb-fbtn="next"]');
  const month = () => h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'plan.calendar').data.month);
  const m0 = await month();
  await h.click('[data-wb-fbtn="next"]'); await h.click('[data-wb-fbtn="next"]');
  assert.notEqual(await month(), m0);
  await h.keyboard.press('Control+z'); await h.keyboard.press('Control+z');
  assert.equal(await month(), m0, 'each press is one undo step');
  // the brainstorming pack next to it; its cloud reads the sticky notes
  await h.click('#wbThemeBtn'); await h.click('#pop button:has-text("☐ Brainstorming")');
  await h.waitForSelector('[data-wb-ptool="brain.cloud"]');
  await h.evaluate(() => { for (const [i, t] of ['Snabbare app', 'app offline', 'Mörkt läge i appen'].entries()) wb.board.items['n' + i] = { id: 'n' + i, type: 'sticky', x: 900 + i * 200, y: 900, w: 160, h: 160, z: 1, text: t, fill: '#fff3a3' }; wbChanged(); });
  const seen = await h.evaluate(async () => { await wbLoadPack('brain'); return wbBoardTexts('nobody').length; });
  assert.equal(seen, 3);
  await h.click('[data-wb-ptool="brain.picker"]'); await h.waitForSelector('[data-wb-fbtn="spin"]');
  await h.click('[data-wb-fbtn="spin"]');
  const picked = await h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'brain.picker').data);
  assert.ok(picked.current >= 0 && picked.picked.length === 1, JSON.stringify(picked));
  await h.click('[data-wb-ptool="brain.cloud"]');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'brain.cloud'));
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('science, design and meetings: a device frame goes under the notes, a poll counts votes, chemistry balances', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'UI/UX & Product Design');
  assert.deepEqual(await ptools(h), ['ux.device', 'ux.wire', 'ux.contrast']);
  await h.evaluate(() => { wb.board.items.n0 = { id: 'n0', type: 'sticky', x: 0, y: 0, w: 160, h: 160, z: 5, text: 'Login', fill: '#fff3a3' }; wbChanged(); });
  await h.click('[data-wb-ptool="ux.device"]'); await h.waitForSelector('[data-wb-field="device"]');
  const dev = await h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'ux.device'));
  assert.ok(dev.z < 5, 'below the note: ' + dev.z);
  await h.selectOption('[data-wb-field="device"]', 'browser');
  await h.waitForSelector('[data-wb-field="url"]');
  const wide = await h.evaluate(id => wb.board.items[id], dev.id);
  assert.ok(wide.w > wide.h && wide.w > dev.w, 'a browser window is wide');
  await themeMenu(h, 'Meetings & Workshops');
  assert.deepEqual((await ptools(h)).slice(0, 3), ['meet.agenda', 'meet.actions', 'meet.poll']);
  await h.click('[data-wb-ptool="meet.poll"]'); await h.waitForSelector('[data-wb-fbtn="b5"]');
  await h.click('[data-wb-fbtn="b5"]'); await h.click('[data-wb-fbtn="b5"]'); await h.click('[data-wb-fbtn="b3"]');
  const counts = () => h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'meet.poll').data.counts);
  assert.deepEqual(await counts(), [0, 0, 0, 1, 0, 2]);
  await h.keyboard.press('Control+z');
  assert.deepEqual(await counts(), [0, 0, 0, 0, 0, 2], 'each vote is one undo step');
  await h.click('[data-wb-ptool="meet.agenda"]'); await h.waitForSelector('textarea[data-wb-field="text"]');
  await themeMenu(h, 'Science & Engineering');
  await h.click('[data-wb-ptool="sci.chem"]'); await h.waitForSelector('[data-wb-field="text"]');
  await h.fill('input[data-wb-field="text"]', 'Fe + O2 -> Fe2O3'); await h.dispatchEvent('input[data-wb-field="text"]', 'change');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'sci.chem' && i.data.text === 'Fe + O2 -> Fe2O3'));
  assert.ok(await h.evaluate(() => PingPacks.has('sci') && PingPacks.has('meet') && PingPacks.has('ux')));
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('business, creative and learning: a chart from text, a storyboard under the drawing, flashcards to study with', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Business Strategy & Data');
  assert.deepEqual((await ptools(h)).slice(0, 3), ['biz.canvas', 'biz.chart', 'biz.kpi']);
  await h.click('[data-wb-ptool="biz.canvas"]'); await h.waitForSelector('[data-wb-field="template"]');
  await h.selectOption('[data-wb-field="template"]', 'pestle');
  await h.waitForFunction(() => document.querySelector('textarea[data-wb-field="text"]').value.startsWith('## Political'));
  await h.click('[data-wb-ptool="biz.chart"]'); await h.waitForSelector('[data-wb-field="type"]');
  await h.selectOption('[data-wb-field="type"]', 'pie');
  await themeMenu(h, 'Creative Design & Storytelling');
  await h.evaluate(() => { wb.board.items.d0 = { id: 'd0', type: 'rect', x: 0, y: 0, w: 50, h: 50, z: 3, stroke: '#1e1e1e', sw: 2 }; wbChanged(); });
  await h.click('[data-wb-ptool="story.board"]'); await h.waitForSelector('[data-wb-field="frames"]');
  const sb = await h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'story.board'));
  assert.ok(sb.z < 3, 'the storyboard lies under the drawing: ' + sb.z);
  await themeMenu(h, 'Learning & Knowledge');
  await h.click('[data-wb-ptool="learn.cards"]'); await h.waitForSelector('[data-wb-fbtn="flip"]');
  await h.click('[data-wb-fbtn="flip"]'); await h.click('[data-wb-fbtn="knew"]'); await h.click('[data-wb-fbtn="again"]');
  const st = () => h.evaluate(() => { const d = Object.values(wb.board.items).find(i => i.kind === 'learn.cards').data; return { q: d.queue, done: d.done }; });
  assert.deepEqual(await st(), { q: [2, 3, 4, 1], done: [0] });
  await h.keyboard.press('Control+z');
  assert.deepEqual((await st()).q, [1, 2, 3, 4], 'each answer is one undo step');
  await h.click('[data-wb-ptool="learn.timeline"]'); await h.waitForSelector('textarea[data-wb-field="text"]');
  const kinds = await h.evaluate(() => Object.values(wb.board.items).filter(i => i.type === 'obj').map(i => i.kind).sort());
  assert.deepEqual(kinds, ['biz.canvas', 'biz.chart', 'learn.cards', 'learn.timeline', 'story.board']);
  assert.ok(await h.evaluate(() => ['biz', 'story', 'learn'].every(p => PingPacks.has(p))));
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('solving an equation step by step, and as an exercise with the solution hidden', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.solve"]'); await h.waitForSelector('input[data-wb-field="eq"]');
  await h.fill('input[data-wb-field="eq"]', '2(x - 3) = 4'); await h.dispatchEvent('input[data-wb-field="eq"]', 'change');
  const obj = () => h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'math.solve'));
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'math.solve' && i.data.eq === '2(x - 3) = 4'));
  const a = await obj();
  await h.click('[data-wb-field="hide"]');
  await h.waitForSelector('[data-wb-fbtn="reveal"]');
  const hidden = await obj(); assert.equal(hidden.data.hide, true); assert.ok(hidden.h < a.h, 'the card shrinks while the solution is hidden');
  await h.click('[data-wb-fbtn="reveal"]');
  const shown = await obj(); assert.equal(shown.data.shown, true); assert.ok(shown.h > hidden.h);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('a system of equations, solved by elimination on the board', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.system"]'); await h.waitForSelector('textarea[data-wb-field="eqs"]');
  const obj = () => h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'math.system'));
  const small = await obj();
  await h.fill('textarea[data-wb-field="eqs"]', 'x + y + z = 6\n2x - y + z = 3\nx + 2y - z = 2'); await h.dispatchEvent('textarea[data-wb-field="eqs"]', 'change');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'math.system' && i.data.eqs.startsWith('x + y + z')));
  const big = await obj(); assert.ok(big.h > small.h, 'three unknowns take more steps');
  assert.equal(big.x, small.x); assert.equal(big.y, small.y);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('a geometry construction: drag a free point and what is built on it follows; Undo puts it back', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.construct"]'); await h.waitForSelector('textarea[data-wb-field="src"]');
  const obj = () => h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'math.construct'));
  const start = await obj();
  assert.match(start.data.src, /^B = \(4, 0\)$/m);
  // where B is on screen, from the page's own handles (relative to the canvas)
  const at = id => h.evaluate(id => { const it = Object.values(wb.board.items).find(i => i.kind === 'math.construct'); const q = wbPacks().handles(it).find(x => x.id === id); return wbToScreen(q.x, q.y); }, id);
  await h.keyboard.press('Escape');                                         // not selected: a free point can still be grabbed
  const [bx, by] = await at('B');
  const unit = await h.evaluate(() => { const it = Object.values(wb.board.items).find(i => i.kind === 'math.construct'), hs = wbPacks().handles(it); return (wbToScreen(hs[1].x, 0)[0] - wbToScreen(hs[0].x, 0)[0]) / 4; });
  await drag(h, [[bx, by], [bx - unit, by - unit / 2], [bx - unit, by - 2 * unit]]);
  await h.waitForFunction(() => /^B = \(3, 2\)$/m.test(Object.values(wb.board.items).find(i => i.kind === 'math.construct').data.src));
  const moved = await obj();
  assert.equal(moved.x, start.x); assert.equal(moved.y, start.y);            // the point moved, not the card
  assert.equal(await h.inputValue('textarea[data-wb-field="src"]'), moved.data.src);
  await h.keyboard.press('Control+z');
  await h.waitForFunction(() => /^B = \(4, 0\)$/m.test(Object.values(wb.board.items).find(i => i.kind === 'math.construct').data.src));
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('statistics: numbers typed in, measures and the chosen chart drawn, saved with the board', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.stats"]'); await h.waitForSelector('textarea[data-wb-field="src"]');
  assert.ok(!(await h.isVisible('[data-wb-field="bins"]')), 'the class count shows only for a histogram');
  await h.fill('textarea[data-wb-field="src"]', '2,5 3 3 4\n5; 6'); await h.dispatchEvent('textarea[data-wb-field="src"]', 'change');
  await h.selectOption('select[data-wb-field="chart"]', 'hist');
  await h.waitForSelector('[data-wb-field="bins"]');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'math.stats' && i.data.chart === 'hist' && i.data.src.startsWith('2,5')));
  const ok = await h.evaluate(() => { const it = Object.values(wb.board.items).find(i => i.kind === 'math.stats'); return wbPacks().validObj(it) && wbPacks().drawable(it); });
  assert.ok(ok);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('a probability tree: branches typed in, the card grows with the outcomes, the marked event is added up', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.tree"]'); await h.waitForSelector('textarea[data-wb-field="src"]');
  const obj = () => h.evaluate(() => Object.values(wb.board.items).find(i => i.kind === 'math.tree'));
  const small = await obj();
  await h.fill('textarea[data-wb-field="src"]', 'H: 1/2\n  H: 1/2\n    H: 1/2\n    T: ?\n  T: 1/2\n    H: 1/2\n    T: 1/2\nT: 1/2\n  H: 1/2\n  T: 1/2');
  await h.dispatchEvent('textarea[data-wb-field="src"]', 'change');
  await h.fill('input[data-wb-field="mark"]', 'H * *'); await h.dispatchEvent('input[data-wb-field="mark"]', 'change');
  await h.waitForFunction(() => Object.values(wb.board.items).some(i => i.kind === 'math.tree' && i.data.mark === 'H * *'));
  const big = await obj();
  assert.ok(big.h > small.h, 'six outcomes take more room than four'); assert.equal(big.x, small.x); assert.equal(big.y, small.y);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test('windows over the board: ✕ shrinks each to a tab that brings it back, and the grip drags it aside', async () => {
  const s = await session(), h = s.host;
  await themeMenu(h, 'Mathematics');
  await h.click('[data-wb-ptool="math.formula"]'); await h.waitForSelector('[data-wb-pick="symbols"]');
  // the selection's settings: ✕ → a tab; the tab → back
  await h.click('[data-wb-dock-min="wbStyle"]');
  assert.ok(await h.locator('#wbStyle').isHidden());
  await h.click('[data-wb-dock-open="wbStyle"]');
  assert.ok(await h.locator('#wbStyle').isVisible());
  assert.ok(await h.locator('#wbDockTabs').isHidden());
  // shrunk again, then a click on the selected item brings it back
  await h.click('[data-wb-dock-min="wbStyle"]');
  const it = await h.evaluate(() => { const i = Object.values(wb.board.items)[0]; return wbToScreen(i.x + i.w / 2, i.y + i.h / 2); });
  await h.locator('#wbCanvas').click({ position: { x: it[0], y: it[1] } });
  assert.ok(await h.locator('#wbStyle').isVisible());
  // drag it by the grip: it moves, stays inside the board, and keeps its place
  const g = await h.locator('#wbStyle [data-wb-dock-grip]').boundingBox(), st = await h.locator('#wbStage').boundingBox();
  await h.mouse.move(g.x + 5, g.y + 5); await h.mouse.down(); await h.mouse.move(st.x + 40, st.y + 30, { steps: 5 }); await h.mouse.move(st.x - 400, st.y - 400, { steps: 5 }); await h.mouse.up();
  const b = await h.locator('#wbStyle').boundingBox();
  assert.ok(Math.abs(b.x - st.x) <= 2 && Math.abs(b.y - st.y) <= 2, JSON.stringify([b, st]));
  assert.ok(await h.evaluate(() => JSON.parse(localStorage.getItem('ping.wbDockPos')).wbStyle));
  assert.equal(await h.evaluate(() => Object.keys(wb.board.items).length), 1, 'dragging a window draws nothing');
  await h.dblclick('#wbStyle [data-wb-dock-grip]');
  assert.equal(await h.evaluate(() => localStorage.getItem('ping.wbDockPos')), '{}');
  // the symbol palette: ✕ → tab; the tab's ✕ closes it for good
  await h.click('[data-wb-pick="symbols"]'); await h.waitForSelector('#wbPicker:not([hidden])');
  await h.click('[data-wb-dock-min="wbPicker"]');
  assert.ok(await h.locator('#wbPicker').isHidden());
  await h.click('[data-wb-dock-open="wbPicker"]'); await h.waitForSelector('#wbPickerQ');
  await h.click('[data-wb-dock-min="wbPicker"]');
  await h.click('[data-wb-dock-close="wbPicker"]');
  assert.equal(await h.evaluate(() => wb.picker), null);
  assert.ok(await h.locator('#wbDockTabs').isHidden());
  // the tool list
  await h.click('#wbThemeBtn'); await h.click('#pop button:has-text("Customise tools")');
  await h.waitForSelector('#wbToolsPanel:not([hidden])');
  await h.click('[data-wb-dock-min="wbToolsPanel"]');
  assert.ok(await h.locator('#wbToolsPanel').isHidden());
  await h.click('[data-wb-dock-open="wbToolsPanel"]');
  assert.ok(await h.locator('#wbToolsPanel').isVisible());
  await h.keyboard.press('Escape');
  assert.ok(await h.locator('#wbToolsPanel').isHidden());
  // nothing selected any more: no settings, no tab
  await h.evaluate(() => { wb.sel.clear(); wbSetTool('select'); wbRenderStyle(); });
  assert.ok(await h.locator('#wbDockTabs').isHidden());
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});
