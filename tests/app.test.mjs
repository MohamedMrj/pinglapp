// End-to-end and in-page unit tests: the real index.html in a real browser (Chrome, Edge or Playwright's Chromium).
// Every test gets a fresh browser profile, so nothing here touches anyone's real Pinglapp data.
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon' };
let server, base, browser;

function findBrowser() {
  if (process.env.PING_BROWSER) return { executablePath: process.env.PING_BROWSER };
  const pw = join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  if (existsSync(pw)) for (const d of readdirSync(pw).filter(d => /^chromium-\d+$/.test(d)).sort().reverse()) {
    for (const exe of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome']) if (existsSync(join(pw, d, exe))) return { executablePath: join(pw, d, exe) };
  }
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

// A fresh profile with Pinglapp open. `seed` is put in localStorage before Pinglapp starts.
async function open({ seed, lang = 'sv', tz = 'Europe/Stockholm', onboarded = true, init, ctxOpts } = {}) {
  const ctx = await browser.newContext(Object.assign({ timezoneId: tz, serviceWorkers: 'block' }, ctxOpts));
  const errors = [];
  if (seed !== undefined || onboarded || lang) {
    await ctx.addInitScript(([seed, lang, onboarded]) => {
      if (sessionStorage.getItem('seeded')) return;        // only on the first load, so reloads show what Pinglapp saved
      sessionStorage.setItem('seeded', '1');
      if (typeof seed === 'string') localStorage.setItem('reminder-by-me.v1', seed);
      else {
        const d = seed || {};
        d.settings = Object.assign({ lang, onboarded, driveGuideSeen: onboarded }, d.settings || {});
        localStorage.setItem('reminder-by-me.v1', JSON.stringify(d));
      }
    }, [seed, lang, onboarded]);
  }
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());                      // confirm() boxes: say yes
  await page.goto(base);
  await page.waitForFunction(() => typeof isActiveWindow !== 'undefined' && isActiveWindow && fileInitDone);
  return { ctx, page, errors };
}
const tab = (page, name) => page.click(`.tabs [data-tab="${name}"]`);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('reminder-by-me.v1')));

// ------------------------------------------------------------------ start-up and every screen
test('Pinglapp starts without errors and every tab and dialog opens, in Swedish and English', async () => {
  for (const lang of ['sv', 'en']) {
    const { ctx, page, errors } = await open({ lang });
    for (const k of ['notes', 'settings', 'reminders']) { await tab(page, k); await page.waitForTimeout(50); }
    await page.evaluate(() => { openStartupGuide(); });
    await page.keyboard.press('Escape');
    assert.equal(await page.isHidden('#startupDlg'), true, 'Escape closes the startup guide');
    await page.evaluate(() => { openSetup(0, true); });
    assert.equal(await page.isVisible('#setupStep0'), true);
    await page.click('[data-act="setup-drive-next"]');
    assert.equal(await page.isVisible('#setupStep1'), true);
    await page.click('#setupStep1 [data-act="setup-skip"]');
    assert.equal(await page.isVisible('#setupStep2'), true);
    await page.click('#setupStep2 [data-act="setup-done"]:visible');
    assert.equal(await page.isHidden('#setupDlg'), true);
    assert.deepEqual(errors, [], lang);
    await ctx.close();
  }
});

test('every text has both languages: no missing translations and no untranslated keys on screen', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const src = [...document.scripts].map(s => s.textContent).join('\n');
    const used = new Set([...src.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)].map(m => m[1]).filter(k => !k.endsWith('_')));   // 'snd_' + id and the like are prefixes
    const staticKeys = new Set([...document.querySelectorAll('[data-i18n],[data-i18n-ph],[data-i18n-title],[data-i18n-aria]')]
      .flatMap(el => ['data-i18n', 'data-i18n-ph', 'data-i18n-title', 'data-i18n-aria'].map(a => el.getAttribute(a)).filter(Boolean)));
    return {
      dynMissingSv: [...used].filter(k => !(k in T.sv)),
      dynMissingEn: [...used].filter(k => !(k in T.en)),
      staticMissingEn: [...staticKeys].filter(k => !(k in T.en)),
    };
  });
  assert.deepEqual(r.dynMissingEn, [], 'used with t() but missing in T.en');
  assert.deepEqual(r.staticMissingEn, [], 'data-i18n key without English');
  assert.deepEqual(r.dynMissingSv, [], 'used with t() but missing in T.sv (would show English in the Swedish app)');
  await ctx.close();
});

// ------------------------------------------------------------------ the first-run welcome and the Google Drive / OneDrive guide
const notifDefault = () => { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); };
test('a new person is welcomed with an everyday example, then chooses where things are kept', async () => {
  const { ctx, page, errors } = await open({ onboarded: false, init: notifDefault });
  await page.waitForSelector('#setupStepwelcome', { state: 'visible' });
  assert.equal(await page.textContent('#setupStepwelcome .step'), 'Steg 1 av 3');
  assert.match(await page.textContent('#setupStepwelcome .wel-type'), /Ring mamma imorgon kl 18/);
  await page.click('[data-act="setup-welcome-next"]');
  assert.equal(await page.isVisible('#setupStepsafe'), true);
  assert.equal(await page.textContent('#setupStepsafe .step'), 'Steg 2 av 3');
  assert.equal(await page.isVisible('#safeDrive'), await page.evaluate(() => fileApi), 'the cloud-folder way only where a save file works');
  // English while the dialog is open: the labels follow
  await page.evaluate(() => { S.settings.lang = 'en'; applyLang(); });
  assert.equal(await page.textContent('#setupStepsafe .step'), 'Step 2 of 3');
  assert.equal(await page.textContent('#setupTitlesafe'), 'Where should your things be kept?');
  // "Only on this device" goes on to notifications (or finishes, if the browser has already answered)
  await page.click('#setupStepsafe [data-act="setup-safe-local"]:visible');
  const perm = await page.evaluate(() => canNotify() ? Notification.permission : 'unsupported');
  if (perm === 'default') {
    assert.equal(await page.isVisible('#setupStep2'), true);
    assert.equal(await page.textContent('#setupStep2 .step'), 'Step 3 of 3');
    await page.click('#setupStep2 [data-act="setup-done"]:visible');
  }
  assert.equal(await page.isHidden('#setupDlg'), true);
  assert.equal((await stored(page)).settings.onboarded, true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the welcome can be skipped, and does not come back', async () => {
  const { ctx, page, errors } = await open({ onboarded: false });
  await page.waitForSelector('#setupStepwelcome', { state: 'visible' });
  await page.click('#setupStepwelcome [data-act="setup-done"]');
  assert.equal(await page.isHidden('#setupDlg'), true);
  await page.reload(); await page.waitForFunction(() => isActiveWindow && fileInitDone);
  await page.waitForTimeout(200);
  assert.equal(await page.isHidden('#setupDlg'), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('from the welcome, the Google Drive / OneDrive guide is a side path with its own step count', async () => {
  const { ctx, page, errors } = await open({ onboarded: false, init: notifDefault });
  await page.waitForSelector('#setupStepwelcome', { state: 'visible' });
  if (!await page.evaluate(() => fileApi)) { await ctx.close(); return; }
  await page.click('[data-act="setup-welcome-next"]');
  await page.click('[data-act="setup-safe-drive"]');
  assert.equal(await page.isVisible('#setupStep0'), true);
  assert.equal(await page.textContent('#setupStep0 .step'), 'Steg 3 av 5');
  assert.equal(await page.isVisible('#setupStep0 .setup-acct'), false, 'the account was offered one step ago');
  await page.click('[data-act="setup-drive-next"]');
  assert.equal(await page.textContent('#setupStep1 .step'), 'Steg 4 av 5');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('opened from Settings, the guide starts at the cloud folder, with Google Drive and OneDrive steps', async () => {
  const { ctx, page, errors } = await open();
  await page.evaluate(() => openSetup(0, true));
  await page.waitForSelector('#setupStep0', { state: 'visible' });
  assert.match(await page.textContent('#setupStep0 .step'), /1 av 3/);
  assert.equal(await page.isVisible('[data-cloud="gdrive"]'), true);
  assert.equal(await page.isHidden('[data-cloud="onedrive"]'), true);
  assert.match(await page.textContent('[data-cloud="gdrive"]'), /google\.com\/drive\/download/);
  await page.click('[data-cloud-set="onedrive"]');
  assert.equal(await page.isVisible('[data-cloud="onedrive"]'), true);
  assert.equal(await page.isHidden('[data-cloud="gdrive"]'), true);
  assert.match(await page.textContent('[data-cloud="onedrive"]'), /Behåll alltid på den här enheten/);
  assert.equal((await stored(page)).settings.cloud, 'onedrive', 'the choice is remembered');
  // English
  await page.evaluate(() => { S.settings.lang = 'en'; applyLang(); });
  assert.match(await page.textContent('[data-cloud="onedrive"]'), /Always keep on this device/);
  assert.match(await page.textContent('#setupStep0 .step'), /Step 1 of 3/);
  await page.click('[data-act="setup-drive-next"]');
  assert.equal(await page.isVisible('#setupStep1'), true);
  assert.match(await page.textContent('#setupStep1 .step'), /Step 2 of 3/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('people set up before the guide existed (no save file) see it once, then never again', async () => {
  const { ctx, page } = await open({ seed: { reminders: [], notes: [], settings: { onboarded: true } }, onboarded: true, lang: 'sv',
    init: () => { /* simulate an old profile: driveGuideSeen missing */ } });
  // the seed helper sets driveGuideSeen = onboarded, so clear it and re-run onboarding as on an old profile
  await page.evaluate(() => { delete S.settings.driveGuideSeen; $('setupDlg').hidden = true; maybeOnboard(); });
  const supportsFiles = await page.evaluate(() => fileApi);
  if (supportsFiles) {
    assert.equal(await page.isVisible('#setupStep0'), true);
    await page.evaluate(() => finishSetup());
    await page.reload(); await page.waitForFunction(() => isActiveWindow && fileInitDone);
    await page.waitForTimeout(200);
    assert.equal(await page.isHidden('#setupDlg'), true);
  }
  await ctx.close();
});

test('Settings has a button that opens the guide', async () => {
  const { ctx, page } = await open();
  await tab(page, 'settings');
  await page.click('[data-act="setup-open-wizard"]');
  assert.equal(await page.isVisible('#setupStep0'), true);
  await ctx.close();
});

// ------------------------------------------------------------------ quick add in everyday words
test('quick add speaks everyday language: every example, the placeholder and the welcome example get a time', async () => {
  const { ctx, page, errors } = await open();
  const r = await page.evaluate(() => {
    const out = [];
    for (const l of ['sv', 'en']) {
      ParserText.lang = l;
      const ph = (l === 'en' ? T.en.quickPh : document.getElementById('quickInput').getAttribute('placeholder')).replace(/^(T\.ex\.|E\.g\.)\s*/, '');
      const wel = l === 'en' ? T.en.welExample : 'Ring mamma imorgon kl 18';
      for (const x of [...T[l].examples, ph, wel]) { const p = QuickParser.parse(x); if (!p.when || p.error) out.push(l + ': ' + x); }
    }
    ParserText.lang = lang();
    return out;
  });
  assert.deepEqual(r, [], 'these examples would not set a time');
  const hint = await page.innerText('#quickPreview');
  assert.doesNotMatch(hint, /\bcron\b|\bCtrl\b|\bDAG\b|#airflow/, 'no developer words in the hint');
  // The hint's link opens the help, which starts with how to write a reminder.
  await page.click('#quickPreview [data-act="keys"]');
  assert.equal(await page.isVisible('#keysDlg'), true);
  assert.equal(await page.textContent('#keysDlg h2'), 'Så skriver du en påminnelse');
  // Tapping an example fills it in, and Enter adds it with a time.
  await page.keyboard.press('Escape');
  await page.click('.examples [data-example]');
  assert.equal(await page.inputValue('#quickInput'), 'Ring mamma imorgon kl 18');
  await page.press('#quickInput', 'Enter');
  assert.match(await page.innerText('#quickPreview'), /^✓ Påminner dig /);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ------------------------------------------------------------------ saving in the browser
test('a reminder typed in quick add survives a reload', async () => {
  const { ctx, page } = await open();
  await page.fill('#quickInput', 'Ring Anna imorgon 10:00 #jobb !!');
  await page.press('#quickInput', 'Enter');
  await page.reload(); await page.waitForFunction(() => isActiveWindow);
  const d = await stored(page);
  assert.equal(d.reminders.length, 1);
  assert.equal(d.reminders[0].title, 'Ring Anna');
  assert.deepEqual(d.reminders[0].tags, ['jobb']);
  assert.equal(d.reminders[0].priority, 2);
  assert.match(await page.textContent('#groups'), /Ring Anna/);
  await ctx.close();
});

test('unreadable browser data is kept aside, not overwritten', async () => {
  const broken = '{"reminders":[{"id":"a","title":"important"'; // cut off half way
  const { ctx, page } = await open({ seed: broken });
  await page.waitForTimeout(300);
  const kept = await page.evaluate(async () => { const keys = (await kv.keys()).map(String).filter(k => k.startsWith('unreadable-')); return keys.length ? kv.get(keys[0]) : null; });
  assert.equal(kept, broken);
  await ctx.close();
});

test('when browser storage is full, old note versions are thinned out and saving still works', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === KEY && v.length > 2500) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } return real.call(this, k, v); };
    S.notes.push({ id: 'n1', text: 'x', created: 1, modified: 1, history: Array.from({ length: 8 }, (_, i) => ({ t: i, text: 'v'.repeat(400) })) });
    save();
    const ok = { err: lastSaveError, hist: S.notes[0].history.length };
    Storage.prototype.setItem = real;
    return ok;
  });
  assert.equal(r.err, '');
  assert.ok(r.hist < 8);
  await ctx.close();
});

test('when storage stays full, the header says “Not saved!” and it recovers afterwards', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k) { if (k === KEY) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } };
    S.reminders.push(newReminder({ title: 'x' })); save();
    const bad = $('saveChip').classList.contains('bad');
    Storage.prototype.setItem = real; save();
    return { bad, after: $('saveChip').classList.contains('bad') };
  });
  assert.deepEqual(r, { bad: true, after: false });
  await ctx.close();
});

test('daily copies are named after the local date, not the UTC date', async () => {
  const { ctx, page } = await open({ tz: 'Pacific/Kiritimati', seed: { reminders: [{ id: 'a', title: 'x', due: Date.now() + 3600e3, repeat: 'none', tags: [] }], notes: [] } });
  await page.waitForTimeout(400);
  const r = await page.evaluate(async () => ({ keys: (await kv.keys()).map(String).filter(k => k.startsWith('snap-')), local: isoDate(new Date()) }));
  assert.deepEqual(r.keys, ['snap-' + r.local]);
  await ctx.close();
});

// ------------------------------------------------------------------ restore and undo
test('restore from backup: "add" keeps everything and adds what is missing; "replace" can be undone', async () => {
  const { ctx, page } = await open({ seed: { reminders: [{ id: 'mine', title: 'mine', due: Date.now() + 1e6, repeat: 'none', tags: [] }], notes: [] } });
  const r = await page.evaluate(async () => {
    const backup = { reminders: [{ id: 'old', title: 'from backup', due: Date.now() + 1e6, repeat: 'none', tags: [] }], notes: [{ id: 'n', text: 'note from backup' }] };
    pendingRestore = backup; document.querySelector('input[name=restoreMode][value=add]').checked = true; await doRestore();
    const added = S.reminders.map(x => x.id).sort().join() + '|' + S.notes.length;
    pendingRestore = backup; document.querySelector('input[name=restoreMode][value=replace]').checked = true; await doRestore();
    const replaced = S.reminders.map(x => x.id).sort().join();
    $('toastAct').click();                     // Undo
    return { added, replaced, undone: S.reminders.map(x => x.id).sort().join() };
  });
  assert.equal(r.added, 'mine,old|1');
  assert.equal(r.replaced, 'old');
  assert.equal(r.undone, 'mine,old');
  await ctx.close();
});

// ------------------------------------------------------------------ the save file (Google Drive / OneDrive folder)
// A stand-in for a file the person picked: behaves like the browser's file handle.
const FAKE_FILE = () => {
  window.makeFile = (text, opts = {}) => {
    const f = { text, writes: 0, name: 'Pinglapp-data.json', perm: 'granted', fail: null };
    f.queryPermission = async () => f.perm;
    f.requestPermission = async () => (f.perm = 'granted');
    f.getFile = async () => { if (f.fail) { const e = new Error(f.fail); e.name = f.fail; throw e; } return { text: async () => f.text }; };
    f.createWritable = async () => { let buf = ''; return { write: async s => { buf += s; }, close: async () => { f.text = buf; f.writes++; } }; };
    return Object.assign(f, opts);
  };
};

test('the save file merges two computers: nothing from either side is lost', async () => {
  const now = Date.now();
  const { ctx, page } = await open({ init: FAKE_FILE, seed: { reminders: [{ id: 'here', title: 'on this PC', due: now + 1e6, repeat: 'none', tags: [], updated: now }], notes: [] } });
  const r = await page.evaluate(async now => {
    const other = { reminders: [{ id: 'there', title: 'on the other PC', due: now + 2e6, repeat: 'none', tags: [], updated: now }], notes: [{ id: 'n', text: 'note from the other PC', updated: now }] };
    const f = makeFile(JSON.stringify(other));
    fileHandle = f; fileState = 'ok'; await syncFile();
    const inFile = JSON.parse(f.text);
    return { here: S.reminders.map(x => x.id).sort().join(), file: inFile.reminders.map(x => x.id).sort().join(), notes: inFile.notes.length, state: fileState };
  }, now);
  assert.deepEqual(r, { here: 'here,there', file: 'here,there', notes: 1, state: 'ok' });
  await ctx.close();
});

test('a half-synced save file is never overwritten, and Pinglapp says it will retry', async () => {
  const { ctx, page } = await open({ init: FAKE_FILE });
  const r = await page.evaluate(async () => {
    const f = makeFile('{"reminders":[{"id":"a"'); fileHandle = f; fileState = 'ok';
    S.reminders.push(newReminder({ title: 'x' })); save(); await syncFile();
    return { writes: f.writes, text: f.text, state: fileState, kind: fileErrKind, chip: $('saveChipText').textContent };
  });
  assert.equal(r.writes, 0);
  assert.equal(r.text, '{"reminders":[{"id":"a"');
  assert.equal(r.kind, 'unreadable');
  assert.match(r.chip, /försöker igen/);
  await ctx.close();
});

test('a moved or deleted save file shows the banner, and lost permission only asks for a click', async () => {
  const { ctx, page } = await open({ init: FAKE_FILE });
  const r = await page.evaluate(async () => {
    const f = makeFile('{}', { fail: 'NotFoundError' }); fileHandle = f; fileState = 'ok'; await syncFile();
    const gone = { banner: !$('fileBanner').hidden, kind: fileErrKind };
    f.fail = null; f.perm = 'prompt'; fileState = 'ok'; await syncFile();
    return { gone, needs: fileState, chip: $('saveChipText').textContent };
  });
  assert.deepEqual(r.gone, { banner: true, kind: 'gone' });
  assert.equal(r.needs, 'needs-permission');
  assert.match(r.chip, /klick/);
  await ctx.close();
});

test('a file that is not a Pinglapp save file is refused when opened', async () => {
  const { ctx, page } = await open({ init: FAKE_FILE });
  const r = await page.evaluate(async () => { const f = makeFile('{"hello":1}'); await useFile(f, true); return { used: fileHandle === f, writes: f.writes }; });
  assert.deepEqual(r, { used: false, writes: 0 });
  await ctx.close();
});

// ------------------------------------------------------------------ when reminders go off
test('monthly and yearly repeats keep their day (31st, 29 Feb) instead of drifting', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const L = (y, m, d, h = 9) => new Date(y, m - 1, d, h).getTime(), D = ms => isoDate(new Date(ms));
    const rm = { repeat: 'monthly', monthDay: 31 }, out = [];
    let due = L(2027, 1, 31);
    for (let i = 0; i < 4; i++) { due = nextAfter(rm, due, due); out.push(D(due)); }
    const ry = { repeat: 'yearly', monthDay: 29 }; let y = L(2028, 2, 29); const years = [];
    for (let i = 0; i < 4; i++) { y = nextAfter(ry, y, y); years.push(D(y)); }
    const caught = D(nextAfter({ repeat: 'monthly', monthDay: 31 }, L(2027, 1, 31), L(2027, 3, 15)));
    const old = D(nextAfter({ repeat: 'monthly' }, L(2027, 1, 30), L(2027, 1, 30)));
    return { out, years, caught, old, hour: new Date(nextAfter(rm, L(2027, 3, 1, 9), L(2027, 3, 1, 9))).getHours() };
  });
  assert.deepEqual(r.out, ['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  assert.deepEqual(r.years, ['2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  assert.equal(r.caught, '2027-03-31');          // missed while closed: jumps to the next one after now
  assert.equal(r.old, '2027-02-28');             // reminders saved before monthDay existed
  assert.equal(r.hour, 9);                       // across the change to summer time
  await ctx.close();
});

test('daily, weekday, weekly and interval repeats', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const L = (y, m, d, h = 9, mi = 0) => new Date(y, m - 1, d, h, mi).getTime(), F = ms => new Date(ms).toString().slice(0, 21);
    return {
      dailyDst: F(nextAfter({ repeat: 'daily' }, L(2027, 3, 27), L(2027, 3, 27))),
      weekdayFri: F(nextAfter({ repeat: 'weekdays' }, L(2026, 11, 27), L(2026, 11, 27))),
      weekly: F(nextAfter({ repeat: 'weekly' }, L(2026, 11, 23), L(2026, 12, 1))),
      interval: F(nextAfter({ repeat: 'interval', every: 30 }, L(2026, 11, 23, 9), L(2026, 11, 23, 10, 5))),
    };
  });
  assert.equal(r.dailyDst, 'Sun Mar 28 2027 09:00');
  assert.equal(r.weekdayFri, 'Mon Nov 30 2026 09:00');
  assert.equal(r.weekly, 'Mon Dec 07 2026 09:00');
  assert.equal(r.interval, 'Mon Nov 23 2026 10:30');
  await ctx.close();
});

test('a reminder fires once, is marked overdue, and does not fire again after a reload', async () => {
  const { ctx, page } = await open({ seed: { reminders: [{ id: 'r', title: 'Due now', due: Date.now() - 1000, repeat: 'none', tags: [], fired: false, done: false, snoozeUntil: null }], notes: [] } });
  await page.waitForSelector('.alert');
  assert.match(await page.textContent('.alert'), /Due now/);
  const d = await stored(page);
  assert.equal(d.reminders[0].fired, true);
  await page.reload(); await page.waitForFunction(() => isActiveWindow);
  await page.evaluate(() => check());
  assert.equal(await page.locator('.alert').count(), 0);
  assert.match(await page.textContent('#groups'), /Försenade/);
  await ctx.close();
});

test('snoozing a reminder before it goes off moves it: it does not also go off at the old time', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const fired = []; window.fire = (x, at) => fired.push(at);
    const rem = newReminder({ title: 'later', due: Date.now() + 60000 }); S.reminders.push(rem); save();
    snooze(rem, Date.now() + 3600000);
    rem.due = Date.now() - 1; check();            // the old time passes
    const atOld = fired.length;
    rem.snoozeUntil = Date.now() - 1; check();    // the snooze time passes
    return { atOld, total: fired.length, overdue: isOverdue(rem) };
  });
  assert.deepEqual(r, { atOld: 0, total: 1, overdue: true });
  await ctx.close();
});

test('a repeating reminder missed while Pinglapp was closed fires once and moves to the next time', async () => {
  const day = 86400000;
  const { ctx, page } = await open({ seed: { reminders: [{ id: 'd', title: 'daily', due: Date.now() - 3 * day - 1000, repeat: 'daily', tags: [], fired: false, done: false, snoozeUntil: null }], notes: [] } });
  await page.waitForSelector('.alert');
  assert.equal(await page.locator('.alert').count(), 1);
  const d = await stored(page);
  assert.ok(d.reminders[0].due > Date.now() && d.reminders[0].due <= Date.now() + day);
  await ctx.close();
});

// ------------------------------------------------------------------ showing text safely
test('titles, notes and Markdown can never run code or inject HTML', async () => {
  const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>';
  const { ctx, page } = await open({ seed: { reminders: [{ id: 'x', title: evil, notes: evil, due: Date.now() - 1000, repeat: 'none', tags: ['<b>'], fired: false }], notes: [{ id: 'n', text: '# ' + evil + '\n\n' + evil + '\n\n[click](javascript:alert(1)) ![a](javascript:alert(1))\n\n```html\n' + evil + '\n```', modified: Date.now() }] } });
  await page.waitForSelector('.alert');
  await tab(page, 'notes');
  await page.evaluate(() => NE.focus('start'));
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__pwned), undefined);
  assert.equal(await page.locator('#noteText a[href^="javascript"], #noteText img[src^="javascript"], #noteText img[data-src^="javascript"]').count(), 0);
  assert.equal(await page.locator('#groups img, .alert img, #noteText img').count(), 0);
  await ctx.close();
});

test('links keep their underscores and stars; formatting around them still works', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = inlineMd('see https://example.com/_a_/b*c*d and **bold** _it_ #tag https://x.se/#frag');
    return { hrefs: [...box.querySelectorAll('a')].map(a => a.getAttribute('href')), bold: box.querySelector('strong')?.textContent, em: box.querySelector('em')?.textContent, tags: box.querySelectorAll('.ntag').length };
  });
  assert.deepEqual(r.hrefs, ['https://example.com/_a_/b*c*d', 'https://x.se/#frag']);
  assert.equal(r.bold, 'bold');
  assert.equal(r.em, 'it');
  assert.equal(r.tags, 1);
  await ctx.close();
});

test('printing and exporting read what the editor writes: picture widths, line breaks in list items, | inside table cells', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = renderMarkdown('- [ ] first\n  second line\n- plain\n\n| a \\| b | c |\n| --- | --- |\n| 1 | 2 |\n\n![Kart|320](https://example.com/x.png)');
    return { li: [...box.querySelectorAll('li')].map(l => l.innerHTML.includes('<br>') ? 'br' : 'no'), th: [...box.querySelectorAll('th')].map(c => c.textContent),
      img: box.querySelector('img') && [box.querySelector('img').getAttribute('width'), box.querySelector('img').alt] };
  });
  assert.deepEqual(r.li, ['br', 'no']);
  assert.deepEqual(r.th, ['a | b', 'c']);
  assert.deepEqual(r.img, ['320', 'Kart']);
  await ctx.close();
});

test('printing leaves out the browser\'s date, title and web address unless the setting asks for them', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(async () => {
    window.print = () => {};
    const noMargins = () => [...document.head.querySelectorAll('style')].some(s => /@page\s*\{\s*margin:\s*0/.test(s.textContent));
    const run = async () => { printHtml('<p>x</p>', 0); await new Promise(res => setTimeout(res, 20)); const on = noMargins(); dispatchEvent(new Event('afterprint')); return [on, noMargins()]; };
    const def = S.settings.printHeaders, off = await run();
    S.settings.printHeaders = true; const on = await run();
    return { def, off, on, box: !!document.getElementById('setPrintHead') };
  });
  assert.equal(r.def, false, 'off by default');
  assert.deepEqual(r.off, [true, false], 'no page margins while printing, cleaned up afterwards');
  assert.deepEqual(r.on, [false, false], 'with the setting on the browser keeps its margins');
  assert.equal(r.box, true);
  await ctx.close();
});

// ------------------------------------------------------------------ Outlook calendar file
test('calendar lines are at most 75 bytes and never split a letter or emoji', async () => {
  const { ctx, page } = await open();
  const r = await page.evaluate(() => {
    const line = 'SUMMARY:' + 'Möte med Åsa 🎉 och Örjan – planering '.repeat(6);
    const folded = fold(line), parts = folded.split('\r\n'), enc = new TextEncoder();
    return { max: Math.max(...parts.map(p => enc.encode(p).length)), back: parts.map((p, i) => i ? p.slice(1) : p).join('') === line, lone: /[\ud800-\udbff](?![\udc00-\udfff])/.test(folded), short: fold('SUMMARY:x') };
  });
  assert.ok(r.max <= 75, 'line too long: ' + r.max);
  assert.equal(r.back, true);
  assert.equal(r.lone, false);
  assert.equal(r.short, 'SUMMARY:x');
  await ctx.close();
});

// ------------------------------------------------------------------ notes
test('notes: typing saves, delete goes to the trash with undo, and history keeps old versions', async () => {
  const { ctx, page } = await open();
  await tab(page, 'notes');
  await page.click('#noteText');
  await page.keyboard.type('# Första'); await page.keyboard.press('Enter'); await page.keyboard.type('hej');
  await page.waitForTimeout(400);
  let d = await stored(page);
  assert.equal(d.notes.length, 1);
  assert.match(d.notes[0].text, /# Första/);
  await page.click('[data-act="del-note"]');
  d = await stored(page);
  assert.ok(d.notes[0].trashed);
  await page.click('#toastAct');               // Undo
  d = await stored(page);
  assert.ok(!d.notes[0].trashed);
  await ctx.close();
});

// ------------------------------------------------------------------ themes, dark whiteboard, fullscreen
const THEMES = ['lagoon', 'fjord', 'solarized', 'sunset', 'forest', 'candy', 'neon', 'space', 'interstellar', 'nature', 'mountain', 'desert'];

test('settings is a gear icon with its name written next to it, in Swedish and English', async () => {
  for (const [lang, name] of [['sv', 'Inställningar'], ['en', 'Settings']]) {
    const { ctx, page } = await open({ lang });
    const b = page.locator('.tabs [data-tab="settings"]');
    assert.equal((await b.innerText()).trim(), name, 'a visible name, not just the icon');
    assert.equal(await b.locator('svg').count(), 1);
    await b.click();
    assert.equal(await page.isVisible('#view-settings'), true);
    await ctx.close();
  }
});

// ---- UX update U3: reminder rows and notes
test('a reminder row shows Klar, Skjut upp and ⋯; the menu holds Redigera, the calendar and Ta bort (with undo)', async () => {
  const now = Date.now();
  const { ctx, page, errors } = await open({ seed: { reminders: [{ id: 'r1', title: 'Ring Anna', due: now + 3600e3, repeat: 'none', tags: ['jobb'], fired: false, done: false, snoozeUntil: null, noteId: 'n1' }],
    notes: [{ id: 'n1', text: '# Möte', created: 1, modified: 1 }] } });
  const row = '.rem[data-id="r1"]';
  assert.deepEqual((await page.locator(`${row} .acts button`).allInnerTexts()).map(s => s.trim()), ['✓ Klar', 'Skjut upp', '⋯']);
  await page.click(`${row} [data-act="row-more"]`);
  assert.deepEqual(await page.locator('#pop button').allInnerTexts(), ['Redigera', 'Öppna anteckningen', 'Lägg i kalendern (Outlook med flera)', 'Ta bort']);
  assert.equal(await page.getAttribute('#pop button:last-child', 'class'), 'danger', 'Ta bort is set apart');
  await page.click('#pop button:has-text("Ta bort")');
  assert.equal(await page.locator(row).count(), 0);
  await page.click('#toastAct');               // Undo
  assert.equal(await page.locator(row).count(), 1, 'Ta bort can be undone');
  // Tapping the text opens Redigera; tapping a tag filters instead.
  await page.click(`${row} .title span`);
  assert.equal(await page.isVisible('#editor'), true);
  assert.equal(await page.inputValue('#edTitle'), 'Ring Anna');
  await page.keyboard.press('Escape');
  await page.click(`${row} [data-tagclick="jobb"]`);
  assert.equal(await page.isHidden('#editor'), true);
  // The keyboard still works on the selected row: e edits.
  await page.keyboard.press('e');
  assert.equal(await page.isVisible('#editor'), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes toolbar: checklist, table and picture are on it; code, diagram and divider are under Mer; pin says what it does', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: 'Hej', created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  assert.match(await page.innerText('#noteTools [data-fmt="task"]'), /Checklista/);
  assert.equal(await page.locator('#noteTools [data-fmt="table"]').count(), 1);
  assert.equal(await page.locator('#noteTools [data-fmt="picture"]').count(), 1);
  assert.equal(await page.locator('#noteTools [data-fmt="hr"]').count(), 0);
  await page.locator('#noteText p').click(); await page.keyboard.press('End');
  await page.click('#noteTools [data-act="note-tools-more"]');
  assert.deepEqual(await page.locator('#pop button').allInnerTexts(), ['</> Infoga kod', '⇢ Diagram', '― Avdelare', '📅 Datum och tid', '▦ Tavla…']);
  await page.click('#pop button:has-text("Avdelare")');
  assert.match(await page.evaluate(() => { noteSync(); return curNote.text; }), /---/, 'the divider went into the note');
  assert.equal((await page.innerText('#notePinBtn')).trim(), 'Fäst överst');
  await page.click('#notePinBtn');
  assert.equal((await page.innerText('#notePinBtn')).trim(), 'Ta bort fästning');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes on a phone: the list and the open note are two screens, with a way back and Ta bort in the note', async () => {
  const notes = [{ id: 'a', text: '# Inköp\n- [ ] Mjölk', created: 1, modified: 2 }, { id: 'b', text: '# Resa', created: 1, modified: 1 }];
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#bottomNav [data-tab="notes"]');
  assert.equal(await page.isVisible('#noteList'), true, 'the list first');
  assert.equal(await page.isVisible('#noteText'), false, 'no note yet');
  await page.click('#noteList li[data-id="b"]');
  assert.equal(await page.isVisible('#noteList'), false, 'the note fills the screen');
  assert.equal(await page.isVisible('#noteBackBtn'), true);
  assert.equal(await page.isVisible('#sideBtn'), false);
  await page.click('#noteBackBtn');
  assert.equal(await page.isVisible('#noteList'), true);
  // Ta bort from inside the note goes back to the list, and can be undone.
  await page.click('#noteList li[data-id="a"]');
  await page.click('#noteDelBtn');
  assert.equal(await page.isVisible('#noteList'), true);
  assert.equal(await page.locator('#noteList li[data-id="a"]').count(), 0);
  await page.click('#toastAct');
  assert.equal(await page.locator('#noteList li[data-id="a"]').count(), 1);
  // New note opens the note screen, ready to write.
  await page.click('.note-side [data-act="new-note"]');
  assert.equal(await page.isVisible('#noteBackBtn'), true);
  // A computer: both side by side, no back button.
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await page.isVisible('#noteList'), true);
  assert.equal(await page.isVisible('#noteBackBtn'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---- UX update U4: settings and readability
test('settings are grouped with a section menu; power features live under Avancerat and nothing is gone', async () => {
  const { ctx, page, errors } = await open();
  await tab(page, 'settings');
  assert.deepEqual((await page.locator('#setNav button').allInnerTexts()).map(s => s.trim()), ['Allmänt', 'Påminnelser och ljud', 'Utseende', 'Dina data', 'Hjälp och feedback', 'Avancerat']);
  assert.equal(await page.locator('#setHelp [data-act="support-open"]').count(), 1);
  const inGroup = (id, sel) => page.locator(`#${id} ${sel}`).count();
  assert.equal(await inGroup('setGeneral', '#langSeg'), 1);
  assert.equal(await inGroup('setGeneral', '[data-act="startup-guide"]'), 1);
  assert.equal(await inGroup('setAlerts', '#alertCard'), 1);
  assert.equal(await inGroup('setLook', '#textSizeSeg'), 1);
  assert.equal(await inGroup('setData', '[data-act="export"]'), 1);
  assert.equal(await inGroup('setData', '[data-act="import"]'), 1);
  for (const sel of ['#setMono', '#setUtc', '#setIcs', '#fileCard', '#snapSelect', '[data-act="export-csv"]']) assert.equal(await inGroup('setAdvanced', sel), 1, sel + ' is under Avancerat');
  await page.click('#setNav [data-set-jump="setAdvanced"]');
  await page.waitForFunction(() => Math.abs(document.getElementById('setAdvanced').getBoundingClientRect().top) < 120);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('text size: Stor and Extra stor make the text bigger, are kept per device, and survive a reload', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [{ id: 'r', title: 'Ring Anna', due: Date.now() + 3600e3, repeat: 'none', tags: [], fired: false, done: false, snoozeUntil: null }], notes: [] } });
  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.rem .title')).fontSize));
  const normal = await size();
  await tab(page, 'settings');
  await page.click('[data-textsize-set="large"]');
  await tab(page, 'reminders');
  assert.ok(Math.abs(await size() - normal * 1.15) < 0.2, 'Stor is 15 % bigger');
  await page.reload(); await page.waitForFunction(() => isActiveWindow);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.textsize), 'large');
  await page.evaluate(() => { S.settings.textSize = 'xlarge'; applyTheme(); });
  assert.ok(Math.abs(await size() - normal * 1.3) < 0.2, 'Extra stor is 30 % bigger');
  assert.equal(await page.evaluate(() => 'textSize' in sharedSettings(S.settings)), false, 'not synced to other devices');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('readability: hint text has strong contrast in every theme, and no text is smaller than 12 px', async () => {
  const { ctx, page, errors } = await open();
  const r = await page.evaluate(() => {
    const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    const out = [], probe = document.createElement('span'); probe.className = 'count'; probe.textContent = 'x'; document.querySelector('.card, #view-reminders').appendChild(probe);
    for (const theme of ['light', 'dark']) for (const pal of [...document.querySelectorAll('[data-palette-set]')].map(b => b.dataset.paletteSet)) {
      S.settings.theme = theme; S.settings.palette = pal; applyTheme();
      const fg = getComputedStyle(probe).color, bg = getComputedStyle(document.body).backgroundColor;
      if (/^rgba?\(/.test(fg) && /^rgba?\(/.test(bg)) { const k = ratio(fg, bg); if (k < 4.5) out.push(`${pal}/${theme}: ${k.toFixed(2)}`); }
    }
    probe.remove();
    const small = [...document.querySelectorAll('body *')].filter(el => el.offsetParent && el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 11.9).map(el => el.tagName + '.' + el.className);
    return { low: out, small };
  });
  assert.deepEqual(r.low, [], 'hint text below WCAG AA (4.5:1)');
  assert.deepEqual(r.small, [], 'text smaller than 12 px');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phones: bottom-bar labels fit, and buttons are at least 44 px high on touch screens', async () => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, timezoneId: 'Europe/Stockholm', serviceWorkers: 'block' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('reminder-by-me.v1')) localStorage.setItem('reminder-by-me.v1', JSON.stringify({ reminders: [{ id: 'r', title: 'Ring Anna', due: Date.now() + 3600e3, repeat: 'none', tags: [], fired: false, done: false, snoozeUntil: null }], notes: [], settings: { lang: 'sv', onboarded: true, driveGuideSeen: true } })); });
  const page = await ctx.newPage();
  await page.goto(base); await page.waitForFunction(() => typeof isActiveWindow !== 'undefined' && isActiveWindow);
  const cut = await page.evaluate(() => [...document.querySelectorAll('#bottomNav button:not([hidden]) span:not(.badge)')].filter(s => s.scrollWidth > s.clientWidth + 1).map(s => s.textContent));
  assert.deepEqual(cut, [], 'labels cut off');
  const low = await page.evaluate(() => [...document.querySelectorAll('.rem .acts button, .filters button, .quick .btn')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => b.textContent.trim()));
  assert.deepEqual(low, [], 'buttons lower than 44 px');
  await ctx.close();
});

// ---- UX update U1: header and navigation
test('phones get a bottom bar with the sections; "Mer" holds settings and help; the header tabs are hidden', async () => {
  const { ctx, page, errors } = await open();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.isVisible('#bottomNav'), true);
  assert.equal(await page.isVisible('header .tabs'), false);
  assert.equal(await page.isVisible('.help-btn'), false);
  const labels = await page.locator('#bottomNav button:visible').allInnerTexts();
  assert.deepEqual(labels.map(s => s.trim()), ['Påminnelser', 'Anteckningar', 'Tavla', 'Vänner', 'Mer']);
  await page.click('#bottomNav [data-tab="notes"]');
  assert.equal(await page.isVisible('#view-notes'), true);
  assert.equal(await page.getAttribute('#bottomNav [data-tab="notes"]', 'aria-selected'), 'true');
  assert.equal(await page.getAttribute('.tabs [data-tab="notes"]', 'aria-selected'), 'true', 'the header tabs follow along');
  await page.click('#bnavMore');
  assert.deepEqual((await page.locator('#pop button').allInnerTexts()).slice(0, 2), ['Inställningar', 'Hjälp och kortkommandon']);
  await page.click('#pop button:has-text("Inställningar")');
  assert.equal(await page.isVisible('#view-settings'), true);
  // Buttons in the bar are big enough to tap.
  const box = await page.locator('#bottomNav [data-tab="reminders"]').boundingBox();
  assert.ok(box.height >= 44, 'bottom bar buttons are at least 44 px high');
  // A computer: tabs at the top, no bottom bar, a labelled help button.
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await page.isVisible('#bottomNav'), false);
  assert.equal(await page.isVisible('header .tabs'), true);
  assert.equal((await page.innerText('.help-btn')).replace(/\s+/g, ' ').trim(), '? Hjälp');
  await page.click('.help-btn');
  assert.equal(await page.isVisible('#keysDlg'), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notifications are asked for once: no chip while the banner is up; after "Inte nu" the chip remains', async () => {
  const { ctx, page, errors } = await open({ init: () => { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } });
  assert.equal(await page.isVisible('#notifBanner'), true);
  assert.equal(await page.isVisible('#notifChip'), false, 'not asked twice');
  await page.click('#notifBanner [data-act="hide-banner"]');
  assert.equal(await page.isVisible('#notifBanner'), false);
  assert.equal(await page.isVisible('#notifChip'), true, 'still one click away');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the UTC clock and the code font are switched off once for everyone; switching them back on sticks', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [], settings: { lang: 'sv', onboarded: true, driveGuideSeen: true, utcClock: true, mono: true } } });
  assert.equal(await page.textContent('#clock'), '');
  assert.deepEqual(await page.evaluate(() => [S.settings.utcClock, S.settings.mono, S.settings.uxV, NE.view.dom.classList.contains('mono')]), [false, false, 1, false]);
  await tab(page, 'settings');
  await page.check('#setUtc');
  await page.reload();
  await page.waitForFunction(() => typeof isActiveWindow !== 'undefined' && isActiveWindow);
  assert.equal(await page.evaluate(() => S.settings.utcClock), true, 'not switched off again');
  await page.waitForFunction(() => /UTC/.test($('clock').textContent));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('every theme has its own light and dark colours, and the whiteboard paper follows them', async () => {
  const { ctx, page, errors } = await open({ lang: 'en' });
  await tab(page, 'settings');
  assert.equal(await page.locator('[data-palette-set]:visible').count(), THEMES.length, 'every theme has a button');
  const seen = new Set();
  for (const p of THEMES) {
    await page.click(`[data-palette-set="${p}"]`);
    for (const mode of ['light', 'dark']) {
      await page.click(`[data-theme-set="${mode}"]`);
      const r = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, scheme: getComputedStyle(document.documentElement).colorScheme, pal: wbPal() }));
      assert.equal(r.scheme, mode, `${p} ${mode}: color-scheme`);
      assert.equal(r.pal.dark, mode === 'dark', `${p} ${mode}: the board knows the mode`);
      const lum = Number(/\d+/.exec(r.bg)[0]);   // the red channel is enough to tell light from dark here
      assert.ok(mode === 'light' ? lum > 200 : lum < 60, `${p} ${mode}: background ${r.bg}`);
      assert.match(r.pal.bg, /^rgb/, `${p} ${mode}: the board paper colour is resolved`);
      seen.add(r.bg + '|' + r.pal.bg);
    }
    assert.equal((await stored(page)).settings.palette, p, 'the theme is saved');
  }
  assert.equal(seen.size, THEMES.length * 2, 'no two themes or modes look the same');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('dark whiteboard: drawings are shown in dark-mode colours but stored and exported in their own', async () => {
  const { ctx, page, errors } = await open({ lang: 'en', seed: { reminders: [], notes: [], settings: { theme: 'dark' } } });
  await tab(page, 'board');
  await page.waitForFunction(() => wb.board);
  const r = await page.evaluate(() => {
    const it = { id: 'n1', type: 'sticky', x: 0, y: 0, w: 100, h: 100, fill: '#fff3a3', text: 'Hej', z: 1, author: wb.me.cid };
    wb.board.items.n1 = it; wbDraw();
    const exp = wbCanvasImage(), px = exp.getContext('2d').getImageData(Math.round(exp.width / 2), 5 + Math.round(exp.height / 4), 1, 1).data;
    return { dark: wbPal().dark, ink: wbCol('#1e1e1e', true), note: wbCol('#fff3a3', true), light: wbCol('#fff3a3', false), odd: wbCol('#123456', true),
      none: wbCol('none', true), stored: wb.board.items.n1.fill, exportPx: [...px].slice(0, 3) };
  });
  assert.equal(r.dark, true);
  assert.equal(r.ink, '#e9ecef', 'black ink turns light');
  assert.equal(r.note, '#5f5524', 'yellow notes turn deep and soft');
  assert.equal(r.light, '#fff3a3', 'light mode leaves colours alone');
  assert.match(r.odd, /^hsl\(210 65% \d+%\)$/, 'other colours keep their hue');
  assert.ok(Number(/(\d+)%\)$/.exec(r.odd)[1]) > 60, 'and get lighter when they were dark');
  assert.equal(r.none, 'none');
  assert.equal(r.stored, '#fff3a3', 'the board keeps the original colour');
  assert.deepEqual(r.exportPx, [0xff, 0xf3, 0xa3], 'pictures are exported in light colours');
  // switching to light mode while the board is open redraws it with the original colours
  await tab(page, 'settings'); await page.click('[data-theme-set="light"]'); await tab(page, 'board');
  assert.equal(await page.evaluate(() => wbPal().dark), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('whiteboard fullscreen: F and the button toggle it, the list hides until B, Esc and other tabs leave it', async () => {
  const { ctx, page, errors } = await open({ lang: 'en' });
  await tab(page, 'board');
  await page.waitForFunction(() => wb.board);
  await page.focus('#wbStage');
  const state = () => page.evaluate(() => ({ full: wbFull(), side: wbSideShown(), sideVisible: !!$('wb').querySelector('.wb-side').offsetParent,
    rect: $('wb').getBoundingClientRect().toJSON(), vw: innerWidth, vh: innerHeight, pref: localStorage.getItem('ping.wbSide'), label: $('wbFullBtn').getAttribute('aria-label') }));
  let s = await state();
  assert.equal(s.full, false); assert.equal(s.sideVisible, true); assert.equal(s.label, 'Fullscreen');
  await page.keyboard.press('f');
  s = await state();
  assert.equal(s.full, true);
  assert.equal(s.sideVisible, false, 'the list of boards hides in fullscreen');
  assert.equal(Math.round(s.rect.width), s.vw); assert.equal(Math.round(s.rect.height), s.vh);
  assert.equal(s.label, 'Exit fullscreen');
  const look = await page.evaluate(() => [$('wbFullBtn'), $('wbSideBtn')].map(b => getComputedStyle(b).backgroundColor));
  assert.equal(look[0], look[1], 'the exit button looks like the other buttons, not filled with colour');
  await page.keyboard.press('b');
  s = await state();
  assert.equal(s.sideVisible, true, 'B shows the list in fullscreen');
  await page.click('#wbSideHide');
  assert.equal((await state()).sideVisible, false, 'the « button hides it again');
  await page.keyboard.press('Escape');
  s = await state();
  assert.equal(s.full, false, 'Esc leaves fullscreen');
  assert.equal(s.sideVisible, true, 'the normal view keeps its own list setting');
  assert.equal(s.pref, null, 'fullscreen does not change the remembered choice');
  // the button, and leaving the tab
  await page.click('#wbFullBtn');
  assert.equal((await state()).full, true);
  await page.evaluate(() => showTab('reminders'));   // e.g. Edit on a reminder that pops up while the board is fullscreen
  assert.equal(await page.evaluate(() => wbFull()), false, 'another tab ends fullscreen');
  // B in the normal view hides the list and remembers it
  await tab(page, 'board'); await page.focus('#wbStage');
  await page.keyboard.press('b');
  s = await state();
  assert.equal(s.sideVisible, false); assert.equal(s.pref, '0');
  assert.equal(await page.getAttribute('#wbSideBtn', 'aria-label'), 'Show your boards');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes: the list stays in view at the bottom of a long note, and picking a note starts at its top', async () => {
  const long = '# Lång\n\n' + Array.from({ length: 200 }, (_, i) => `Rad ${i + 1}`).join('\n\n');
  const notes = [{ id: 'a', text: long, created: 2, modified: 2 }, ...Array.from({ length: 40 }, (_, i) => ({ id: 'n' + i, text: '# Anteckning ' + i, created: 1, modified: 1 }))];
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes } });
  await page.setViewportSize({ width: 1280, height: 720 });
  await tab(page, 'notes');
  await page.click('#noteList li[data-id="a"]');
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(100);
  const r = await page.evaluate(() => ({ y: scrollY, list: $('noteList').getBoundingClientRect().toJSON(), vh: innerHeight, inner: $('noteList').scrollHeight > $('noteList').clientHeight }));
  assert.ok(r.y > 1000, 'the page really scrolled down: ' + r.y);
  assert.ok(r.list.top >= 0 && r.list.top < 120 && r.list.bottom <= r.vh, `the list is on screen: ${JSON.stringify(r.list)}`);
  assert.equal(r.inner, true, 'a long list scrolls inside itself');
  await page.click('#noteList li[data-id="n3"]');
  assert.equal(await page.evaluate(() => curNote.id), 'n3');
  assert.ok(await page.evaluate(() => scrollY) < 200, 'the new note starts at its top');
  // on a phone the list sits above the note and scrolls away as before
  await page.setViewportSize({ width: 390, height: 760 });
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.note-side')).position), 'static');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ------------------------------------------------------------------ notes: the editor (one formatted page you type in)
const LIVE_NOTE = ['# Plan', '', 'Ett stycke med **fetstil** och en [länk](https://example.com/x).', '', '## Lista', '',
  '- [ ] Ring Anna', '- [ ] Boka möte', '- [ ] Skicka rapport', '', '1. Ett', '2. Två', '3. Tre', '', '```sql', 'SELECT 1;', '```', '', 'Sista raden.'].join('\n');
const noteNow = page => page.evaluate(() => { noteSync(); return curNote.text; });

test('notes: the whole note is one formatted page; Ctrl+A selects all of it, typing replaces it and Ctrl+Z brings it back', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: LIVE_NOTE, created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  assert.equal(await page.locator('#noteText h1').innerText(), 'Plan');
  assert.equal(await page.locator('#noteText strong').innerText(), 'fetstil');
  assert.equal(await page.locator('#noteText li.task').count(), 3);
  assert.equal(await page.locator('#noteText ol li').count(), 3);
  assert.match(await page.locator('#noteText .code-lang').innerText(), /SQL/);
  assert.equal(await page.evaluate(() => $('noteText').getAttribute('contenteditable')), 'true', 'the page itself is where you type');
  // a click puts the cursor in the formatted text, right there
  await page.locator('#noteText strong').click();
  assert.equal(await page.evaluate(() => NE.hasFocus() && NE.view.state.selection.$from.parent.textContent.includes('fetstil')), true);
  // Ctrl+A: everything, and typing replaces everything
  await page.keyboard.press('Control+a');
  assert.deepEqual(await page.evaluate(() => { const s = NE.view.state.selection; return [s.from, s.to === NE.view.state.doc.content.size]; }), [0, true]);
  await page.keyboard.type('Ny text');
  assert.equal(await noteNow(page), 'Ny text');
  await page.keyboard.press('Control+z');
  assert.equal(await noteNow(page), LIVE_NOTE, 'undo brings the note back, exactly as it was written');
  // copying gives the note as Markdown
  assert.equal(await page.evaluate(() => NE.view.someProp('clipboardTextSerializer')(NE.view.state.doc.slice(0, NE.view.state.doc.content.size))), LIVE_NOTE);
  await page.waitForTimeout(350);
  assert.equal((await stored(page)).notes[0].text, LIVE_NOTE);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("notes: checkboxes tick, links open only with Ctrl+click, the toolbar and the menu on selected text format the selection", async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: LIVE_NOTE, created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  await page.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; });
  await page.locator('#noteText li.task input').first().click();
  assert.match(await noteNow(page), /- \[x\] Ring Anna\n- \[ \] Boka möte/);
  assert.match(await noteNow(page), /^# Plan\n\nEtt stycke/, 'the rest of the note is untouched');
  await page.locator('#noteText a', { hasText: 'länk' }).click();
  assert.deepEqual(await page.evaluate(() => window.__opened), [], 'a plain click only puts the cursor in the link');
  assert.equal(page.url().includes('example.com'), false);
  await page.locator('#noteText a', { hasText: 'länk' }).click({ modifiers: ['Control'] });
  assert.deepEqual(await page.evaluate(() => window.__opened), ['https://example.com/x']);
  // the toolbar: bold on the selected word, and the button shows it
  await page.locator('#noteText p', { hasText: 'Sista' }).dblclick({ position: { x: 5, y: 5 } });
  await page.click('#noteTools [data-fmt="bold"]');
  assert.match(await noteNow(page), /\*\*Sista\*\* raden\./);
  await page.waitForTimeout(50);
  assert.equal(await page.getAttribute('#noteTools [data-fmt="bold"]', 'aria-pressed'), 'true');
  // the menu over selected text: italic
  await page.locator('#noteText p', { hasText: 'Sista' }).dblclick({ position: { x: 70, y: 5 } });
  await page.waitForSelector('.pm-bubble:not([hidden])');
  await page.click('.pm-bubble [aria-label="Kursiv (Ctrl+I)"]');
  assert.match(await noteNow(page), /\*\*Sista\*\* \*raden\*\./);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes: Markdown typed as you write turns into formatting, and is kept as Markdown', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [] } });
  await tab(page, 'notes');
  await page.click('.note-side [data-act="new-note"]');
  const k = page.keyboard;
  await k.type('# Rubrik'); await k.press('Enter');
  await k.type('- ett'); await k.press('Enter'); await k.type('två'); await k.press('Enter'); await k.press('Enter');
  await k.type('1. a'); await k.press('Enter'); await k.type('b'); await k.press('Enter'); await k.press('Enter');
  await k.type('[ ] gör'); await k.press('Enter'); await k.press('Enter');
  await k.type('> citat'); await k.press('Enter'); await k.press('Enter');
  await k.type('vanlig **fet** och *kursiv* och `kod`'); await k.press('Enter');
  await k.type('```js'); await k.press('Enter'); await k.type('let a = 1;');
  assert.equal(await noteNow(page), '# Rubrik\n\n- ett\n- två\n\n1. a\n2. b\n\n- [ ] gör\n\n> citat\n\nvanlig **fet** och *kursiv* och `kod`\n\n```js\nlet a = 1;\n```');
  assert.equal(await page.locator('#noteText h1').innerText(), 'Rubrik');
  assert.equal(await page.locator('#noteText em').innerText(), 'kursiv');
  // Shift+Enter is a line break in the same paragraph; Backspace at the start of a heading makes it text again
  await page.locator('#noteText h1').click(); await k.press('Home'); await k.press('Backspace');
  assert.match(await noteNow(page), /^Rubrik\n\n- ett/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes: the / menu inserts a table, code, a checklist and more; the table bar adds rows', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [] } });
  await tab(page, 'notes');
  await page.click('.note-side [data-act="new-note"]');
  await page.keyboard.type('/');
  await page.waitForSelector('.pm-slash:not([hidden])');
  assert.ok((await page.locator('.pm-slash button').count()) >= 12, 'everything is in the menu');
  await page.keyboard.type('tab');
  assert.deepEqual(await page.locator('.pm-slash button').allInnerTexts(), ['▦\nTabell']);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Namn');
  assert.match(await noteNow(page), /^\| Namn \| Kolumn 2 \| Kolumn 3 \|\n\| --- \| --- \| --- \|\n\|  \|  \|  \|\n\|  \|  \|  \|/);
  await page.waitForSelector('.pm-tablebar:not([hidden])');
  await page.click('.pm-tablebar [aria-label="Rad nedanför"]');
  assert.equal(await page.locator('#noteText tr').count(), 4);
  // Tab moves to the next cell
  await page.keyboard.press('Tab'); await page.keyboard.type('Ålder');
  assert.match(await noteNow(page), /^\| Namn \| Ålder \|/);
  await page.keyboard.press('Enter'); await page.keyboard.type('Eva');
  assert.match(await noteNow(page), /\n\|  \| Eva \|  \|\n/, 'Enter goes one row down in the same column');
  // after the table: / then "check" (Swedish or English words both work)
  await page.evaluate(() => NE.focus('end'));
  await page.keyboard.type('/checklista'); await page.keyboard.press('Enter'); await page.keyboard.type('mjölk');
  assert.match(await noteNow(page), /\n\n- \[ \] mjölk$/);
  // Esc closes the menu and leaves the / as typed
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  await page.keyboard.type('1/2');
  assert.equal(await page.locator('.pm-slash:not([hidden])').count(), 0, 'a / inside a word is just a /');
  await page.keyboard.type(' /'); await page.waitForSelector('.pm-slash:not([hidden])'); await page.keyboard.press('Escape');
  assert.equal(await page.locator('.pm-slash:not([hidden])').count(), 0);
  assert.match(await noteNow(page), /1\/2 \/$/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes: a ```flow block is drawn as a diagram of cards and arrows', async () => {
  const F = ['Före', '', '```flow', '# Tele2 API', 'Services API | 5 | ResourceID:n', 'Mobile Usage API | 5 | ResourceID:n', '↓', '# Gold',
    'gold_tele2_dim_service | Abonnemang, person och ansvar', '↓ service_id · 1:*', 'gold_tele2_fact_mobile_usage | <b>x</b> per tjänst', '↓', 'Power BI | Rapportering', '```', '', 'Efter'].join('\n');
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: F, created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  const box = '#noteText .flow-preview';
  assert.equal(await page.locator(box + ' .flow').count(), 1);
  assert.equal(await page.locator(box + ' .fl-box').count(), 5);
  assert.deepEqual(await page.locator(box + ' .fl-label').allInnerTexts(), ['Tele2 API', 'Gold']);
  assert.equal(await page.locator(box + ' .fl-n').count(), 2, 'numbers are large');
  assert.equal(await page.locator(box + ' code.fl-t').count(), 2, 'table names are code');
  assert.equal(await page.locator(box + ' .fl-arrow').count(), 4, 'two side-by-side arrows, plus two single ones');
  assert.match(await page.locator(box + ' .fl-arrow small').innerText(), /service_id · 1:\*/);
  assert.equal(await page.locator(box + ' .flow b').count(), 0, 'no HTML gets through');
  const [a, b] = await page.locator(box + ' .fl-box').evaluateAll(e => e.slice(0, 2).map(x => x.getBoundingClientRect().top));
  assert.equal(a, b, 'two boxes of one layer sit side by side');
  assert.match(await page.locator('#noteText .code-lang').innerText(), /Diagram/);
  // the diagram's text is right above it: change it and the drawing follows
  await page.locator('#noteText pre > code').click({ position: { x: 3, y: 3 } });
  await page.keyboard.press('Home'); await page.keyboard.type('Box Ny\n');
  await page.waitForFunction(() => document.querySelectorAll('#noteText .flow-preview .fl-box').length === 6);
  await page.locator(box + ' .flow').screenshot({ path: process.env.FLOW_SHOT || join(os.tmpdir(), 'flow.png') });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes toolbar: Table and Picture are on it; Diagram, Date and Divider are in the More menu and go into the note', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: 'Hej', created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  await page.locator('#noteText p').click();
  await page.keyboard.press('Control+End');
  await page.click('#noteTools [data-act="note-tools-more"]');
  await page.click('#pop button:has-text("Diagram")');
  assert.match(await noteNow(page), /```flow\n# Lager 1\nRuta A \| detalj\nRuta B \| detalj\n↓\n# Lager 2\nRuta C \| detalj\n```/, 'a diagram skeleton went in');
  assert.equal(await page.locator('#noteText .flow-preview .fl-box').count(), 3, 'and it is drawn as a diagram');
  await page.locator('#noteText p').first().click();
  await page.click('#noteTools [data-act="note-tools-more"]');
  await page.click('#pop button:has-text("Datum och tid")');
  assert.match(await noteNow(page), /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/, 'the date and time went in');
  const chooser = page.waitForEvent('filechooser');
  await page.click('#noteTools [data-fmt="picture"]');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await (await chooser).setFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  await page.waitForFunction(() => { noteSync(); return /!\[Skärmbild\]\(ping-img:[\w-]+\)/.test(curNote.text); });
  await page.waitForSelector('#noteText img.nimg');
  // a picture is resized by dragging its corner; the width is kept in the note
  const img = await page.locator('#noteText .nimg-box').boundingBox();
  await page.locator('#noteText .nimg-box').hover();
  const grip = await page.locator('#noteText .nimg-grip').boundingBox();
  await page.mouse.move(grip.x + 5, grip.y + 5); await page.mouse.down(); await page.mouse.move(grip.x + 160, grip.y + 5, { steps: 4 }); await page.mouse.up();
  await page.waitForFunction(() => { noteSync(); return /!\[Skärmbild\|\d{3}\]\(ping-img:/.test(curNote.text); });
  assert.ok((await page.locator('#noteText img.nimg').boundingBox()).width > img.width + 100);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes: in a long note the line you write stays in view below the pinned toolbar', async () => {
  const long = '# Lång\n\n' + Array.from({ length: 80 }, (_, i) => `Stycke ${i + 1}.`).join('\n\n');
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: long, created: 1, modified: 1 }] } });
  await page.setViewportSize({ width: 1100, height: 700 });
  await tab(page, 'notes');
  await page.locator('#noteText h1').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' Slut');
  const v = await page.evaluate(() => { const r = NE.caretRect(); return { top: r.top, bottom: r.bottom, head: headH(), vh: innerHeight }; });
  assert.ok(v.top >= v.head && v.bottom <= v.vh, JSON.stringify(v));
  await page.keyboard.press('Control+Home');
  const w = await page.evaluate(() => { const r = NE.caretRect(); return { top: r.top, head: headH() }; });
  assert.ok(w.top >= w.head - 2, 'the first line is not hidden under the toolbar: ' + JSON.stringify(w));
  assert.match(await noteNow(page), /Stycke 80\. Slut$/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes: find marks every match, steps through them and selects the one you stop at', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: LIVE_NOTE, created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  await page.locator('#noteText h1').click();
  await page.keyboard.press('Control+f');
  await page.keyboard.type('ring');
  assert.equal(await page.locator('#noteText .find-hit').count(), 1);
  assert.match(await page.textContent('#findCount'), /1/);
  await page.fill('#findInput', 'e');
  const n = await page.locator('#noteText .find-hit').count();
  assert.ok(n > 5, 'many matches: ' + n);
  await page.press('#findInput', 'Enter'); await page.press('#findInput', 'Enter');
  assert.match(await page.textContent('#findCount'), new RegExp('3 .* ' + n));
  await page.press('#findInput', 'Escape');
  assert.equal(await page.isVisible('#findBar'), false);
  assert.equal(await page.locator('#noteText .find-hit').count(), 0);
  assert.equal(await page.evaluate(() => NE.selectedText()), 'e', 'the match you stopped at is selected');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ------------------------------------------------------------------ notes: folders, sorting and views (M19)
const FOLDER_NOTES = [
  { id: 'a', text: '# Budget\n\nSiffror för #ekonomi', created: 3, modified: 30, folder: 'Arbete' },
  { id: 'b', text: '# Sprint\n\n- [ ] demo\n- [ ] #ekonomi rapport', created: 2, modified: 20, folder: 'Arbete/Projekt' },
  { id: 'c', text: '# Ärtsoppa\n\nTorsdag', created: 1, modified: 10 },
  { id: 'd', text: '# Anteckning utan mapp\n\nHej #privat', created: 4, modified: 5 },
];
const listIds = page => page.locator('#noteList li[data-id]').evaluateAll(l => l.map(x => x.dataset.id));
const treeRows = page => page.locator('#noteTree .nf').evaluateAll(l => l.map(x => x.dataset.folder + ':' + x.querySelector('.nf-n').textContent));

test('notes folders: a tree with counts; a folder shows its notes and its own folders; search looks in all folders', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: FOLDER_NOTES } });
  await tab(page, 'notes');
  assert.deepEqual(await treeRows(page), [':4', 'Arbete:2', 'Arbete/Projekt:1']);
  await page.click('#noteTree .nf[data-folder="Arbete"]');
  assert.deepEqual(await listIds(page), ['a', 'b']);
  assert.match(await page.locator('#noteList li[data-id="b"] .nfold').innerText(), /Projekt/, 'a note further in says where it is');
  assert.equal(await page.locator('#noteList li[data-id="a"] .nfold').count(), 0);
  assert.deepEqual(await page.locator('#noteTagbar button').allInnerTexts(), ['#ekonomi 2'], 'only the tags of this folder');
  await page.click('#noteTree .nf[data-folder="Arbete/Projekt"]');
  assert.deepEqual(await listIds(page), ['b']);
  // closing a folder hides the folders inside it
  await page.click('#noteTree .nf[data-folder="Arbete"] [data-folder-tw]');
  assert.deepEqual(await treeRows(page), [':4', 'Arbete:2']);
  await page.click('#noteTree .nf[data-folder="Arbete"] [data-folder-tw]');
  // a search looks everywhere
  await page.click('#noteTree .nf[data-folder="Arbete/Projekt"]');
  await page.fill('#noteSearch', 'torsdag');
  assert.deepEqual(await listIds(page), ['c']);
  assert.match(await page.locator('#noteList li.nhint').innerText(), /alla mappar/);
  await page.fill('#noteSearch', '');
  // the open folder is remembered on this device
  await page.reload(); await tab(page, 'notes');
  assert.deepEqual(await listIds(page), ['b']);
  assert.match(await page.innerText('#noteOrg [data-act="note-tree"]'), /Projekt/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes folders: make, rename, move and delete folders; nothing is lost and deleting can be undone', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: FOLDER_NOTES } });
  await tab(page, 'notes');
  // a new folder at the top
  await page.click('#noteTree [data-act="folder-new"]');
  await page.fill('#folderName', ' Hem / Kök ');
  await page.press('#folderName', 'Enter');
  assert.equal(await page.isVisible('#folderDlg'), false);
  assert.ok((await treeRows(page)).includes('Hem Kök:0'), 'a slash cannot make a folder by accident');
  assert.deepEqual((await stored(page)).settings.noteFolders, ['Hem Kök'], 'an empty folder is kept (and syncs)');
  assert.match(await page.locator('#noteList li.nhint').innerText(), /Inga anteckningar i mappen/);
  // the same name twice is refused
  await page.evaluate(() => openNoteFolder(null));
  await page.click('#noteTree [data-act="folder-new"]');
  await page.fill('#folderName', 'arbete'); await page.press('#folderName', 'Enter');
  assert.equal(await page.isVisible('#folderDlg'), true, 'still open');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#folderDlg'), false);
  // rename Arbete: its notes and its folders follow
  await page.hover('#noteTree .nf[data-folder="Arbete"]');
  await page.click('#noteTree .nf[data-folder="Arbete"] [data-folder-more]');
  await page.click('#pop button:has-text("Byt namn")');
  await page.fill('#folderName', 'Jobb'); await page.press('#folderName', 'Enter');
  let d = await stored(page);
  assert.deepEqual(d.notes.filter(n => n.folder).map(n => n.id + ':' + n.folder).sort(), ['a:Jobb', 'b:Jobb/Projekt']);
  // move Projekt to the top level
  await page.click('#noteTree .nf[data-folder="Jobb/Projekt"] [data-folder-more]');
  await page.click('#pop button:has-text("Flytta mappen")');
  await page.click('#pop button:has-text("Översta nivån")');
  assert.equal((await stored(page)).notes.find(n => n.id === 'b').folder, 'Projekt');
  // delete Jobb: its note goes to the top level, and Ångra brings it back
  await page.click('#noteTree .nf[data-folder="Jobb"] [data-folder-more]');
  await page.click('#pop button:has-text("Ta bort mappen")');
  assert.match(await page.textContent('#toastMsg'), /Mappen ”Jobb” togs bort/);
  d = await stored(page);
  assert.equal(d.notes.length, 4, 'no note was deleted');
  assert.equal(d.notes.find(n => n.id === 'a').folder, undefined);
  await page.click('#toastAct');
  assert.equal((await stored(page)).notes.find(n => n.id === 'a').folder, 'Jobb');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes folders: drag a note onto a folder, or move it with the 📁 button; new notes go into the open folder', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: FOLDER_NOTES } });
  await tab(page, 'notes');
  await page.dragAndDrop('#noteList li[data-id="c"]', '#noteTree .nf[data-folder="Arbete/Projekt"]');
  assert.equal((await stored(page)).notes.find(n => n.id === 'c').folder, 'Arbete/Projekt');
  assert.match(await page.textContent('#toastMsg'), /Flyttad till Arbete › Projekt/);
  await page.click('#toastAct');
  assert.equal((await stored(page)).notes.find(n => n.id === 'c').folder, undefined, 'undone');
  // the button above the note, for phones and keyboards
  await page.click('#noteList li[data-id="d"]');
  assert.match(await page.innerText('#noteFolderBtn'), /Ingen mapp/);
  await page.click('#noteFolderBtn');
  await page.click('#pop button:has-text("Projekt")');
  assert.equal((await stored(page)).notes.find(n => n.id === 'd').folder, 'Arbete/Projekt');
  assert.match(await page.innerText('#noteFolderBtn'), /Projekt/);
  // dropping on "All notes" takes it out of its folder
  await page.dragAndDrop('#noteList li[data-id="d"]', '#noteTree .nf[data-folder=""]');
  assert.equal((await stored(page)).notes.find(n => n.id === 'd').folder, undefined);
  // a new note written in the open folder lands there
  await page.click('#noteTree .nf[data-folder="Arbete"]');
  await page.click('.note-side [data-act="new-note"]');
  await page.keyboard.type('Ny idé');
  await page.waitForTimeout(400);
  const n = (await stored(page)).notes.find(x => x.text === 'Ny idé');
  assert.equal(n && n.folder, 'Arbete');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes: sort by last changed, newest or title (å ä ö last); list, cards and compact views; pinned stay on top', async () => {
  const notes = FOLDER_NOTES.map(n => ({ ...n, folder: undefined }));
  notes[3].pinned = true; notes[2].created = 9;
  // a folder list that is not a list (an imported file, another device) is ignored
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes, settings: { lang: 'sv', onboarded: true, driveGuideSeen: true, uxV: 1, noteFolders: 'oops' } } });
  await tab(page, 'notes');
  assert.deepEqual(await treeRows(page), []);
  assert.deepEqual(await listIds(page), ['d', 'a', 'b', 'c']);
  await page.click('#noteOrg [data-act="note-sort"]');
  await page.click('#pop button:has-text("Titel A–Ö")');
  assert.deepEqual(await listIds(page), ['d', 'a', 'b', 'c'], 'pinned, then Budget, Sprint, Ärtsoppa');
  await page.click('#noteOrg [data-act="note-sort"]');
  await page.click('#pop button:has-text("Senast skapad")');
  assert.deepEqual(await listIds(page), ['d', 'c', 'a', 'b']);
  // views
  await page.click('#noteOrg [data-note-view="cards"]');
  assert.equal(await page.getAttribute('#noteList', 'class'), 'note-list cards');
  assert.match(await page.locator('#noteList li[data-id="b"] .npv').innerText(), /demo\n#ekonomi rapport/, 'a card shows the first lines, without the list signs');
  const w = await page.locator('.note-side').evaluate(e => e.getBoundingClientRect().width);
  assert.ok(w > 350, 'the list is wider for cards: ' + w);
  await page.click('#noteOrg [data-note-view="compact"]');
  assert.equal(await page.locator('#noteList li[data-id="a"] .ns').count(), 0, 'compact: just the title and the date');
  assert.equal(await page.locator('#noteList li[data-id="a"] .nd').count(), 1);
  await page.reload(); await tab(page, 'notes');
  assert.equal(await page.getAttribute('#noteList', 'class'), 'note-list compact', 'the view is remembered');
  // the folders can be hidden
  await page.click('#noteOrg [data-act="note-tree"]');
  assert.equal(await page.isVisible('#noteTree'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes folders sync: a folder is part of the note, and an older device that drops the folder list loses no note\'s place', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: FOLDER_NOTES } });
  const r = await page.evaluate(() => {
    const base = JSON.parse(JSON.stringify(S));
    const local = JSON.parse(JSON.stringify(S)); local.settings.noteFolders = ['Tom'];
    local.settingsUpdated = 1;
    const remote = JSON.parse(JSON.stringify(base)); delete remote.settings.noteFolders; remote.settingsUpdated = 2;   // an older app version
    const m = mergeData(local, remote);
    return { folders: m.notes.map(n => n.folder || ''), kept: m.settings.noteFolders };
  });
  assert.deepEqual(r.folders, ['Arbete', 'Arbete/Projekt', '', '']);
  assert.equal(r.kept, undefined, 'only the empty folder is lost, never a note\'s folder');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ------------------------------------------------------------------ notes and boards (M20)
const noteTextNow = page => page.evaluate(() => { noteSync(); return curNote && curNote.text; });

test('notes and boards: a note becomes a board, the note shows it as a card, and the board\'s text comes back as a note', async () => {
  const text = '# Retro\n\n## Bra\n\n- Snabb demo\n- [x] Klart i tid\n\n## Bättre\n\n- Fler tester';
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'r', text, created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  await page.evaluate(() => NE.focus('end'));
  await page.keyboard.press('Enter');
  await page.click('#noteTools [data-act="note-tools-more"]');
  await page.click('#pop button:has-text("Tavla")');
  await page.click('#pop button:has-text("Ny tavla gjord av anteckningen")');
  await page.waitForSelector('#noteText .board-card');
  assert.match(await noteTextNow(page), /- Fler tester\n\n\[Retro\]\(ping-board:[\w-]+\)$/);
  assert.equal(await page.locator('#noteText .board-card .bc-title').innerText(), 'Retro');
  await page.waitForFunction(() => document.querySelector('#noteText .board-card .bc-thumb svg rect'));
  assert.match(await page.locator('#noteText .board-card .bc-meta').innerText(), /\d+ saker/);
  // Open goes to that board, with the note's sections as columns of sticky notes
  await page.click('#noteText .board-card .bc-open');
  await page.waitForFunction(() => !$('view-board').hidden && wb.board && wb.board.title === 'Retro');
  const b = await page.evaluate(() => Object.values(wb.board.items).map(i => i.type + ':' + (i.text || '')).sort());
  assert.deepEqual(b, ['rect:Bra', 'rect:Bättre', 'sticky:Fler tester', 'sticky:Klart i tid', 'sticky:Snabb demo', 'text:Retro']);
  // the board knows the note
  assert.match(await page.innerText('#wbNotesBtn'), /Anteckningar 1/);
  await page.click('#wbNotesBtn');
  assert.ok((await page.locator('#pop button').allInnerTexts()).includes('📝 Retro'));
  // and its text becomes a new note, linked back
  await page.click('#pop button:has-text("Spara tavlans text som anteckning")');
  await page.waitForFunction(() => !$('view-notes').hidden);
  const md = await noteTextNow(page);
  assert.match(md, /^# Retro\n\n\[Retro\]\(ping-board:[\w-]+\)\n\n## Bra\n\n- Snabb demo\n- Klart i tid\n\n## Bättre\n\n- Fler tester$/);
  assert.equal(await page.evaluate(() => liveNotes().length), 2);
  assert.match(await page.innerText('#toastMsg'), /Tavlans text är nu en anteckning/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('notes and boards: link a note from the board; / Tavla lists the boards; a deleted board leaves a card that says so', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: '# Inköp\n\n- mjölk', created: 1, modified: 2 }, { id: 'b', text: '# Resa', created: 1, modified: 1 }] } });
  await tab(page, 'board');
  await page.waitForFunction(() => wb.board);
  await page.fill('#wbTitle', 'Plan [Q1]');
  await page.evaluate(() => wbSaveNow());
  const id = await page.evaluate(() => wb.board.id);
  assert.match(await page.innerText('#wbNotesBtn'), /^📝 Anteckningar$/, 'no notes yet');
  await page.click('#wbNotesBtn');
  await page.click('#pop button:has-text("Länka i en anteckning")');
  await page.click('#pop button:has-text("Inköp")');
  assert.equal((await stored(page)).notes.find(n => n.id === 'a').text, `# Inköp\n\n- mjölk\n\n[Plan (Q1)](ping-board:${id})`);
  assert.match(await page.innerText('#wbNotesBtn'), /Anteckningar 1/);
  await page.click('#toastAct');                         // Öppna: the note
  await page.waitForFunction(() => !$('view-notes').hidden && curNote && curNote.id === 'a');
  await page.waitForSelector('#noteText .board-card');
  assert.equal(await page.locator('#noteText .board-card .bc-title').innerText(), 'Plan [Q1]', 'the card shows the board\'s own name');
  // the / menu: Tavla lists the boards on this device
  await page.click('#noteList li[data-id="b"]');
  await page.evaluate(() => NE.focus('end'));
  await page.keyboard.press('Enter');
  await page.keyboard.type('/tavla'); await page.keyboard.press('Enter');
  await page.click('#pop button:has-text("Plan [Q1]")');
  assert.equal(await noteTextNow(page), `# Resa\n\n[Plan (Q1)](ping-board:${id})`);
  // delete the board: the card stays and says the board is gone; printing shows its name
  await page.evaluate(i => wbDeleteBoard(i), id);
  await tab(page, 'notes');
  await page.waitForFunction(() => document.querySelector('#noteText .board-card.missing'));
  assert.match(await page.innerText('#noteText .board-card'), /Tavlan finns inte på den här enheten/);
  assert.equal(await page.locator('#noteText .board-card .bc-open').isVisible(), false);
  assert.match(await page.evaluate(() => renderMarkdown(curNote.text)), /<p class="board-ref" data-sl="2">▦ Plan \(Q1\)<\/p>/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ------------------------------------------------------------------ found in the edge-case hunt
test('hunt: a link right after a web address cannot inject attributes; addresses with (brackets) work; CSV cells are not formulas', async () => {
  const text = 'Hover: https://a.com/[click me](https://b.com/onmouseover=window.PWNED=2//) end\n\n[wiki](https://en.wikipedia.org/wiki/Foo_(bar)) and https://en.wikipedia.org/wiki/Baz_(qux).';
  const { ctx, page, errors } = await open({ seed: { reminders: [{ id: 'f', title: '=HYPERLINK("http://x","y")', notes: '+cmd', due: Date.now() + 3600e3, repeat: 'none', tags: [], fired: false }], notes: [{ id: 'a', text, created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  const r = await page.evaluate(() => ({ attrs: [...document.querySelectorAll('#noteText a')].map(a => a.getAttributeNames().join(',')), hrefs: [...document.querySelectorAll('#noteText a, #noteText .nurl')].map(a => a.getAttribute('href') || a.dataset.href) }));
  for (const names of r.attrs) assert.equal(names, 'href,target,rel', 'only the link attributes we write');
  assert.ok(r.hrefs.includes('https://en.wikipedia.org/wiki/Foo_(bar)'), JSON.stringify(r.hrefs));
  assert.ok(r.hrefs.includes('https://en.wikipedia.org/wiki/Baz_(qux)'), JSON.stringify(r.hrefs));
  for (const a of await page.locator('#noteText a, #noteText .nurl').all()) await a.hover();
  assert.equal(await page.evaluate(() => window.PWNED), undefined);
  const csv = await page.evaluate(() => { let out = ''; const dl = window.downloadFile; window.downloadFile = (n, c) => { out = c; }; exportCsv(); window.downloadFile = dl; return out; });
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"",""y"")"`), 'formula cell neutralised: ' + csv.split('\n')[1]);
  assert.ok(csv.includes(`,'+cmd`), 'notes cell neutralised');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('hunt: undo of a deleted note keeps later edits; an emptied note goes to the trash with its text', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text: 'Note A', created: 2, modified: 2 }, { id: 'b', text: 'Note B', created: 1, modified: 1, history: [{ t: 1, text: 'Note B old' }] }] } });
  await tab(page, 'notes');
  await page.click('#noteList li[data-id="a"]');
  await page.click('[data-act="del-note"]');
  await page.evaluate(() => { loadNote(S.notes.find(n => n.id === 'b')); NE.focus('end'); });
  await page.keyboard.type(' plus edit');
  await page.waitForTimeout(400);
  await page.click('#toastAct');               // Undo the delete
  let d = await stored(page);
  assert.ok(!d.notes.find(n => n.id === 'a').trashed, 'A is back');
  assert.equal(d.notes.find(n => n.id === 'b').text, 'Note B plus edit', 'the edit to B is kept');
  // empty B completely and switch away: it goes to the trash with its last saved text
  await page.evaluate(() => { loadNote(S.notes.find(n => n.id === 'b')); NE.focus('start'); });
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  await page.waitForTimeout(400);
  await page.click('#noteList li[data-id="a"]');
  d = await stored(page);
  const b = d.notes.find(n => n.id === 'b');
  assert.ok(b && b.trashed, 'B is in the trash, not gone');
  assert.ok(b.text.startsWith('Note B'), 'with its last text: ' + (b && b.text));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('hunt: Markdown: fence info, list numbers, backslash escapes, h5/h6, * * *, bold/italic buttons, find with İ', async () => {
  const text = ['```js title="a.js"', 'const x = 1;', '```', '# After', '', '3. three', '4. four', '', String.raw`\*not italic\* and a\_b`, '', '##### five', '###### six', '', '* * *', '', 'İİİ prefix target here; target again'].join('\n');
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'a', text, created: 1, modified: 1 }] } });
  await tab(page, 'notes');
  const r = await page.evaluate(() => ({
    code: document.querySelector('#noteText pre code')?.textContent,
    h1: document.querySelector('#noteText h1')?.textContent, ol: document.querySelector('#noteText ol')?.start,
    p: [...document.querySelectorAll('#noteText p')].map(p => p.textContent), h5: document.querySelector('#noteText h5')?.textContent,
    h6: document.querySelector('#noteText h6')?.textContent, hr: document.querySelectorAll('#noteText hr').length, em: document.querySelectorAll('#noteText p em').length,
    back: (noteSync(), curNote.text) }));
  assert.equal(r.code, 'const x = 1;'); assert.equal(r.h1, 'After');
  assert.equal(r.ol, 3, 'the list starts at 3');
  assert.ok(r.p.includes('*not italic* and a_b'), JSON.stringify(r.p)); assert.equal(r.em, 0, 'escaped stars are not italic');
  assert.equal(r.h5, 'five'); assert.equal(r.h6, 'six'); assert.equal(r.hr, 1);
  assert.equal(r.back, text, 'opening the note changes nothing in it');
  // find: highlights cover "target", even after letters whose lower case is longer
  await page.evaluate(() => NE.focus('start'));
  await page.keyboard.press('Control+f'); await page.keyboard.type('target');
  assert.deepEqual(await page.evaluate(() => NE.findInfo().hits.map(h => NE.view.state.doc.textBetween(h.from, h.to))), ['target', 'target']);
  await page.keyboard.press('Escape');
  // bold on two lines marks each line; italic on **bold** adds italic
  const fmt = (val, kind) => page.evaluate(([val, kind]) => { NE.setText(val); NE.selectAll(); applyFmt(kind); noteSync(); return curNote.text; }, [val, kind]);
  assert.equal(await fmt('line1\n\nline2', 'bold'), '**line1**\n\n**line2**');
  assert.equal(await fmt('- a\n- b', 'bold'), '- **a**\n- **b**');
  assert.equal(await fmt('**bold**', 'italic'), '**_bold_**');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('hunt: reminders: title-only edit keeps the snooze, reopened repeats come back, keys skip hidden rows, dialogs sit above alerts', async () => {
  const now = Date.now(), snoozed = now + 86400e3;
  const { ctx, page, errors } = await open({ seed: { reminders: [
    { id: 's', title: 'Tea', due: now + 7200e3 + 37000, repeat: 'none', tags: [], fired: true, snoozeUntil: snoozed },
    { id: 'd', title: 'Daily', due: now - 7200e3, repeat: 'daily', tags: [], fired: true, done: true, completedAt: now - 3600e3 },
    { id: 'k1', title: 'Repeating', due: now + 3600e3, repeat: 'daily', tags: [], fired: false },
    { id: 'k2', title: 'One-off', due: now + 3600e3, repeat: 'none', tags: [], fired: false }], notes: [] }, lang: 'en' });
  // edit only the title
  await page.evaluate(() => openEditor(find('s'), false));
  await page.fill('#edTitle', 'Green tea');
  await page.evaluate(() => $('editForm').requestSubmit());
  let r = await page.evaluate(() => find('s'));
  assert.equal(r.title, 'Green tea'); assert.equal(r.snoozeUntil, snoozed, 'still snoozed'); assert.equal(r.fired, true);
  // reopen a done daily reminder whose time has passed: it moves to its next time and will go off
  await page.evaluate(() => reopen(find('d')));
  r = await page.evaluate(() => find('d'));
  assert.ok(r.due > Date.now(), 'moved to the next day'); assert.equal(r.fired, false);
  // a key acts only on a reminder you can see: select k2, hide it with a search, press x
  await page.evaluate(() => { selId = 'k2'; $('search').value = 'Repeating'; renderReminders(); });
  assert.equal(await page.locator('.rem[data-id="k2"]').count(), 0, 'k2 is hidden');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('x');
  assert.ok(!(await page.evaluate(() => find('k2'))).done, 'the hidden reminder was not marked done');
  // the editor is above a reminder alert
  const z = await page.evaluate(() => [getComputedStyle($('editor')).zIndex, getComputedStyle(document.querySelector('.alerts')).zIndex].map(Number));
  assert.ok(z[0] > z[1], 'editor ' + z[0] + ' over alerts ' + z[1]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('hunt: daily 02:30 comes back to 02:30 after the spring clock change', async () => {
  const { ctx, page } = await open();
  const runs = await page.evaluate(() => {
    const r = { repeat: 'daily', due: new Date(2026, 2, 28, 2, 30).getTime(), wall: [2, 30] }, out = [];
    for (let k = 0; k < 3; k++) { r.due = nextAfter(r, r.due, r.due); const d = new Date(r.due); out.push(`${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`); }
    return out;
  });
  assert.deepEqual(runs, ['29 3:30', '30 2:30', '31 2:30']);
  await ctx.close();
});

test('hunt: damaged backups are refused cleanly; Replace on the open board shows it, and Undo brings boards back', async () => {
  const { ctx, page, errors } = await open({ seed: { reminders: [], notes: [{ id: 'g', text: 'Good note', created: 1, modified: 1 }] }, lang: 'en' });
  // a damaged entry is dropped, the rest restores
  await page.evaluate(() => { pendingRestore = { reminders: [null, { id: 'r', title: 'Kept', due: Date.now() + 1e6, repeat: 'none' }], notes: [null, { id: 'n', text: 12345 }] }; document.querySelector('input[name=restoreMode][value=add]').checked = true; });
  await page.evaluate(() => doRestore());
  await tab(page, 'notes');
  const d = await stored(page);
  assert.ok(d.reminders.some(r => r.id === 'r'), 'the good reminder was added');
  assert.equal(d.notes.find(n => n.id === 'n').text, '12345', 'a number as text is repaired');
  assert.equal(await page.locator('#noteList li[data-id="g"]').count(), 1, 'the note list still works');
  // boards: Replace while the board is open
  await tab(page, 'board'); await page.waitForFunction(() => wb.board);
  const id = await page.evaluate(() => { wb.board.items.x = { id: 'x', type: 'sticky', x: 0, y: 0, w: 100, h: 100, text: 'OLD', z: 1, author: 'a' }; wbChanged(); return wb.board.id; });
  await page.evaluate(() => wbSaveNow());
  await page.evaluate(id => { pendingRestore = { reminders: [], notes: [], boards: [{ id, title: 'B', items: { y: { id: 'y', type: 'sticky', x: 0, y: 0, w: 100, h: 100, text: 'FROM BACKUP', z: 1, author: 'a' } } }] }; document.querySelector('input[name=restoreMode][value=replace]').checked = true; }, id);
  await page.evaluate(() => doRestore());
  assert.deepEqual(await page.evaluate(() => Object.values(wb.board.items).map(i => i.text)), ['FROM BACKUP'], 'the open board shows the restored one');
  await page.evaluate(() => wbSaveNow());
  assert.match(await page.evaluate(id => kv.get('board-' + id), id), /FROM BACKUP/, 'and storage keeps it');
  await page.click('#toastAct');               // Undo
  await page.waitForFunction(() => wb.board && Object.values(wb.board.items).some(i => i.text === 'OLD'));
  assert.match(await page.evaluate(id => kv.get('board-' + id), id), /OLD/, 'Undo put the board back');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('hunt: whiteboard: a long unbroken word wraps fast; dragging a tied arrow moves it loose and Undo ties it again', async () => {
  const { ctx, page, errors } = await open({ lang: 'en' });
  await tab(page, 'board'); await page.waitForFunction(() => wb.board);
  const ms = await page.evaluate(() => { const t0 = performance.now(); wbFitCache.clear(); wbStickyFs({ text: 'x'.repeat(4000), w: 200, h: 200 }); return performance.now() - t0; });
  assert.ok(ms < 1500, `a 4000-letter word took ${Math.round(ms)} ms`);
  await page.evaluate(() => {
    const it = wb.board.items;
    it.a = { id: 'a', type: 'rect', x: 0, y: 0, w: 100, h: 60, z: 1, author: wb.me.cid };
    it.b = { id: 'b', type: 'rect', x: 400, y: 0, w: 100, h: 60, z: 2, author: wb.me.cid };
    it.l = { id: 'l', type: 'arrow', x1: 0, y1: 0, x2: 0, y2: 0, from: 'a', to: 'b', z: 3, author: wb.me.cid };
    wbCenterOn(250, 30, 1); wbDraw();
  });
  const box = await page.locator('#wbCanvas').boundingBox();
  const mid = await page.evaluate(() => { const [p, q] = Board.ends(wb.board.items.l, wb.board.items); return wbToScreen((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); });
  await page.mouse.move(box.x + mid[0], box.y + mid[1]); await page.mouse.down();
  await page.mouse.move(box.x + mid[0], box.y + mid[1] + 120, { steps: 6 }); await page.mouse.up();
  let l = await page.evaluate(() => wb.board.items.l);
  assert.ok(!l.from && !l.to, 'the arrow came loose'); assert.ok(l.y1 > 60, 'and moved down: ' + l.y1);
  await page.keyboard.press('Control+z');
  l = await page.evaluate(() => wb.board.items.l);
  assert.equal(l.from, 'a'); assert.equal(l.to, 'b');
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---- Phase 7a: install as an app
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
// Safari on an iPhone has no Notification API unless Pinglapp is on the home screen.
const noNotification = () => { delete window.Notification; };
const iphone = { viewport: { width: 390, height: 844 }, userAgent: IPHONE_UA, hasTouch: true, isMobile: true };

test('install: the manifest has an id, maskable icons and an Apple icon, and the service worker caches them all', async () => {
  const m = JSON.parse(await readFile(join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.id, '/', 'the id matches what older installs computed from start_url, so they stay the same app');
  assert.equal(m.display, 'standalone');
  assert.doesNotMatch(m.description, /utvecklare|cron|Markdown/, 'plain language');
  const size = async f => { const b = await readFile(join(ROOT, f)); assert.equal(b.toString('latin1', 1, 4), 'PNG', f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const purpose of ['any', 'maskable']) for (const px of [192, 512]) {
    const icon = m.icons.find(i => i.purpose === purpose && i.sizes === `${px}x${px}`);
    assert.ok(icon, `${purpose} ${px}`);
    assert.deepEqual(await size(icon.src), [px, px], icon.src);
  }
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const apple = html.match(/<link rel="apple-touch-icon" href="([^"]+)">/)[1];
  assert.deepEqual(await size(apple), [180, 180]);
  assert.match(html, /viewport-fit=cover/);
  const sw = await readFile(join(ROOT, 'sw.js'), 'utf8');
  for (const f of [...m.icons.map(i => i.src), apple]) assert.ok(sw.includes(`'./${f}'`), `sw.js caches ${f}`);
});

test('install: on an iPhone, a banner, the Mer menu and Settings show how to add Pinglapp to the home screen', async () => {
  const { ctx, page, errors } = await open({ ctxOpts: iphone, init: noNotification });
  assert.equal(await page.evaluate(() => installKind()), 'ios');
  assert.equal(await page.isVisible('#installBanner'), true);
  assert.match(await page.textContent('#installBannerText'), /hemskärmen/);
  await page.click('#installBannerBtn');
  assert.equal(await page.isVisible('#installDlg'), true);
  assert.match(await page.textContent('#installDlg'), /Lägg till på hemskärmen/);
  assert.match(await page.textContent('#installDlg'), /egen lagring/, 'warns that the home-screen app starts with its own storage');
  await page.keyboard.press('Escape');
  assert.equal(await page.isHidden('#installDlg'), true);
  // Mer menu
  await page.click('#bnavMore');
  assert.ok((await page.locator('#pop button').allInnerTexts()).includes('Installera som app'));
  await page.click('#pop button:has-text("Installera som app")');
  assert.equal(await page.isVisible('#installDlg'), true);
  await page.click('#installDlg [data-act="close-install"]');
  // Settings: the card, and the notification status says why there are no notifications yet
  await page.evaluate(() => showTab('settings'));
  assert.equal(await page.isVisible('#installCard'), true);
  assert.equal((await page.textContent('#installBtn')).trim(), 'Visa hur');
  assert.match(await page.textContent('#notifStatus'), /hemskärmen/);
  // "Inte nu" hides the banner for good on this device
  await page.click('#installBanner [data-act="hide-install"]');
  assert.equal(await page.isHidden('#installBanner'), true);
  assert.equal((await stored(page)).settings.installHidden, true);
  await page.reload(); await page.waitForFunction(() => typeof isActiveWindow !== 'undefined' && isActiveWindow && fileInitDone);
  assert.equal(await page.isHidden('#installBanner'), true);
  assert.equal(await page.isVisible('#installCard'), false, 'the card is in Settings, not on the start screen');
  // English
  await page.evaluate(() => { S.settings.lang = 'en'; renderAll(); showTab('settings'); });
  assert.equal((await page.textContent('#installBtn')).trim(), 'Show me how');
  assert.match(await page.textContent('#installDlg'), /Add to Home Screen/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('install: no banner during the welcome, and nothing at all once Pinglapp runs from the home screen', async () => {
  let { ctx, page, errors } = await open({ ctxOpts: iphone, init: noNotification, onboarded: false });
  assert.equal(await page.isVisible('#setupDlg'), true);
  assert.equal(await page.isHidden('#installBanner'), true, 'not on top of the welcome');
  await page.evaluate(() => finishSetup());
  assert.equal(await page.isVisible('#installBanner'), true, 'shown once the welcome is done');
  assert.deepEqual(errors, []);
  await ctx.close();
  ({ ctx, page, errors } = await open({ ctxOpts: iphone, init: () => { Object.defineProperty(navigator, 'standalone', { value: true }); } }));
  assert.equal(await page.evaluate(() => installKind()), '');
  assert.equal(await page.isHidden('#installBanner'), true);
  await page.click('#bnavMore');
  assert.equal((await page.locator('#pop button').allInnerTexts()).includes('Installera som app'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('install: where the browser offers an install prompt, the button opens it; a computer gets no banner', async () => {
  const { ctx, page, errors } = await open();
  assert.equal(await page.isHidden('#installCard'), true, 'nothing to offer before the browser says it can install');
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => { window.prompted = (window.prompted || 0) + 1; };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    dispatchEvent(e);
  });
  assert.equal(await page.evaluate(() => installKind()), 'prompt');
  assert.equal(await page.isHidden('#installBanner'), true, 'no banner on a computer');
  await tab(page, 'settings');
  assert.equal(await page.isVisible('#installCard'), true);
  assert.equal((await page.textContent('#installBtn')).trim(), 'Installera');
  await page.click('#installBtn');
  await page.waitForFunction(() => window.prompted === 1);
  assert.equal(await page.isHidden('#installCard'), true, 'a prompt can be used once');
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  assert.match(await page.textContent('#toast'), /installerad/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ---- phase 7b: when a reminder goes off next (what the server is asked to send)
test('push: upcomingTimes follows the app’s own scheduler: repeats, clock changes, snooze, cron, limits', async () => {
  const { ctx, page, errors } = await open();
  const got = await page.evaluate(() => {
    const L = (...a) => new Date(...a).getTime(), F = ms => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const now = L(2026, 2, 27, 12, 0);   // Friday 27 March 2026, two days before summer time in Stockholm
    return {
      daily: upcomingTimes({ repeat: 'daily', due: L(2026, 2, 28, 2, 30) }, now, 4).map(F),
      weekdays: upcomingTimes({ repeat: 'weekdays', due: L(2026, 2, 27, 9, 0) }, now, 3).map(F),
      missed: upcomingTimes({ repeat: 'daily', due: L(2026, 2, 20, 8, 0) }, now, 2).map(F),
      interval: upcomingTimes({ repeat: 'interval', every: 30, due: L(2026, 2, 27, 12, 10) }, now).length,
      intervalDays: upcomingTimes({ repeat: 'interval', every: 60 * 24 * 7, due: L(2026, 2, 28, 10, 0) }, now).length,
      monthly31: upcomingTimes({ repeat: 'monthly', due: L(2026, 2, 31, 10, 0) }, now, 3, 400).map(F),
      cron: upcomingTimes({ repeat: 'cron', cron: '0 9 * * 1-5', due: L(2026, 2, 30, 9, 0) }, now, 3).map(F),
      oneOff: upcomingTimes({ repeat: 'none', due: L(2026, 2, 27, 18, 0) }, now).map(F),
      pastOneOff: upcomingTimes({ repeat: 'none', due: L(2026, 2, 27, 11, 0), fired: false }, now),
      snoozed: upcomingTimes({ repeat: 'none', due: L(2026, 2, 27, 11, 0), fired: true, snoozeUntil: L(2026, 2, 27, 12, 15) }, now).map(F),
      snoozedBeforeDue: upcomingTimes({ repeat: 'none', due: L(2026, 2, 27, 18, 0), snoozeUntil: L(2026, 2, 27, 13, 0) }, now).map(F),
      done: upcomingTimes({ repeat: 'daily', due: L(2026, 2, 28, 9, 0), done: true }, now),
      far: upcomingTimes({ repeat: 'none', due: L(2026, 5, 1, 9, 0) }, now),
      title: [pushTitle({ title: 'x'.repeat(300), priority: 3 }).length, pushTitle({ title: 'Ring', priority: 3 }), pushTitle({ title: 'Ring', priority: 1 })],
    };
  });
  assert.deepEqual(got.daily, ['3/28 2:30', '3/29 3:30', '3/30 2:30', '3/31 2:30'], 'the night without 02:30 comes at 03:30, then back');
  assert.deepEqual(got.weekdays, ['3/30 9:00', '3/31 9:00', '4/1 9:00'], 'today’s 09:00 has passed: fires in the app; then weekdays');
  assert.deepEqual(got.missed, ['3/28 8:00', '3/29 8:00'], 'missed while closed: the next ones after now');
  assert.equal(got.interval, 20, 'at most 20');
  assert.equal(got.intervalDays, 5, 'within 30 days');
  assert.deepEqual(got.monthly31, ['3/31 10:00', '4/30 10:00', '5/31 10:00']);
  assert.deepEqual(got.cron, ['3/30 9:00', '3/31 9:00', '4/1 9:00']);
  assert.deepEqual(got.oneOff, ['3/27 18:00']);
  assert.deepEqual(got.pastOneOff, []);
  assert.deepEqual(got.snoozed, ['3/27 12:15']);
  assert.deepEqual(got.snoozedBeforeDue, ['3/27 13:00', '3/27 18:00'], 'both go off');
  assert.deepEqual(got.done, []);
  assert.deepEqual(got.far, [], 'more than 30 days ahead: later');
  assert.deepEqual(got.title, [200, '‼ Ring', 'Ring']);
  assert.deepEqual(errors, []);
  await ctx.close();
});
