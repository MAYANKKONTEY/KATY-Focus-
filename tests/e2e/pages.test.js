'use strict';
// The welcome page (first install) and the full settings page.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch } = require('./harness');
const { FEATURES, PRESETS } = require('../../src/settings.js');

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });

const stored = () => h.ext.evaluate(() => chrome.storage.sync.get(null));

test('the welcome page opens on first install', async () => {
  const deadline = Date.now() + 5000;
  let found = false;
  while (!found && Date.now() < deadline) {
    found = h.context.pages().some((pg) => pg.url().endsWith('/welcome/welcome.html'));
    if (!found) await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(found);
});

test('welcome: pick a mode and a limit, then reload open Instagram tabs', async () => {
  await h.settings({});
  await h.open('/alice/'); // one Instagram tab is open
  const w = await h.context.newPage();
  await w.goto(`${h.base}/welcome/welcome.html`);
  await w.waitForTimeout(400);

  assert.equal(await w.locator('#preset-focused').getAttribute('aria-pressed'), 'true');
  await w.locator('#preset-gentle').click();
  await w.locator('#opt-dailyLimitMinutes').selectOption('45');
  await w.waitForTimeout(300);
  const s = await stored();
  assert.equal(s.homeFeed, PRESETS.gentle.values.homeFeed);
  assert.equal(s.dailyLimitMinutes, 45);

  assert.match(await w.locator('#tabs-line').innerText(), /1 Instagram tab open/);
  const reloaded = h.page.waitForEvent('load');
  await w.locator('#reload').click();
  await reloaded;
  assert.match(await w.locator('#tabs-line').innerText(), /Reloaded/);
  await w.close();
});

test('settings page: every option is there and saves', async () => {
  await h.settings({});
  const o = await h.context.newPage();
  await o.goto(`${h.base}/options/options.html`);
  await o.waitForTimeout(400);
  for (const f of FEATURES) {
    const sel = f.type === 'mode' ? `input[name="${f.key}"]` : `#opt-${f.key}`;
    assert.ok(await o.locator(sel).first().count(), f.key + ' missing');
  }
  const bestEffort = FEATURES.filter((f) => f.reliability === 'best-effort').length;
  assert.equal(await o.locator('#options .tag').count(), bestEffort);

  await o.locator('label:has(#opt-blockStories)').click();
  await o.waitForTimeout(200);
  assert.equal((await stored()).blockStories, true);
  assert.match(await o.locator('#preset-note').innerText(), /Custom/);
  await o.close();
});

test('settings page: export, import and reset', async () => {
  await h.settings({ blockStories: true, dailyLimitMinutes: 20 });
  const o = await h.context.newPage();
  await o.goto(`${h.base}/options/options.html`);
  await o.waitForTimeout(300);

  const [download] = await Promise.all([o.waitForEvent('download'), o.locator('#export').click()]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kf-dl-')), 'settings.json');
  await download.saveAs(file);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(data.app, 'KATY Focus');
  assert.equal(data.settings.blockStories, true);
  assert.equal(data.settings.dailyLimitMinutes, 20);
  assert.ok(!('enabled' in data.settings) && !('pausedUntil' in data.settings));

  await o.locator('#reset').click();
  await o.waitForTimeout(200);
  let s = await stored();
  assert.equal(s.blockStories, false);
  assert.equal(s.dailyLimitMinutes, 0);

  await o.locator('#import-file').setInputFiles(file);
  await o.waitForTimeout(300);
  s = await stored();
  assert.equal(s.blockStories, true);
  assert.equal(s.dailyLimitMinutes, 20);
  assert.match(await o.locator('#backup-msg').innerText(), /Loaded/);

  const bad = path.join(path.dirname(file), 'bad.json');
  fs.writeFileSync(bad, '{"hello": 1}');
  await o.locator('#import-file').setInputFiles(bad);
  await o.waitForTimeout(300);
  assert.match(await o.locator('#backup-msg').innerText(), /not a KATY Focus settings file/);
  await o.close();
});
