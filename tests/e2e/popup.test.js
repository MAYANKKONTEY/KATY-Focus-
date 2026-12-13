'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./harness');
const { FEATURES } = require('../../src/settings.js');

let h;
before(async () => { h = await launch(); await h.settings({}); await h.ext.reload(); });
after(async () => { await h?.close(); });

const stored = () => h.ext.evaluate(() => chrome.storage.sync.get(null));

test('popup lists every option, marks best-effort ones, and shows defaults', async () => {
  const p = h.ext;
  for (const f of FEATURES) {
    const sel = f.type === 'mode' ? `input[name="${f.key}"]` : `#opt-${f.key}`;
    assert.ok(await p.locator(sel).first().count(), f.key + ' missing');
  }
  const tags = await p.locator('.tag').count();
  assert.equal(tags, FEATURES.filter((f) => f.reliability === 'best-effort').length + 1 /* legend */);
  assert.equal(await p.locator('#enabled').isChecked(), true);
  assert.equal(await p.locator('#opt-homeFeed-hide').isChecked(), true);
  assert.equal(await p.locator('#opt-blockReelsFeed').isChecked(), true);
  assert.equal(await p.locator('#opt-blockStories').isChecked(), false);
  assert.match(await p.locator('#status').innerText(), /On\./);
});

test('switches save straight away', async () => {
  const p = h.ext;
  await p.locator('label:has(#opt-blockStories)').click();
  await p.locator('label:has(#opt-homeFeed-following)').click();
  await p.waitForTimeout(200);
  const s = await stored();
  assert.equal(s.blockStories, true);
  assert.equal(s.homeFeed, 'following');
});

test('pause, resume, off and reset', async () => {
  const p = h.ext;
  await p.locator('#pause').click();
  await p.waitForTimeout(200);
  let s = await stored();
  const mins = (s.pausedUntil - Date.now()) / 60_000;
  assert.ok(mins > 14 && mins <= 15, 'paused about 15 minutes');
  assert.match(await p.locator('#status').innerText(), /Paused/);

  await p.locator('#resume').click();
  await p.waitForTimeout(200);
  assert.equal((await stored()).pausedUntil, 0);

  await p.locator('label:has(#enabled)').click();
  await p.waitForTimeout(200);
  assert.equal((await stored()).enabled, false);
  assert.match(await p.locator('#status').innerText(), /Off\./);

  await p.locator('#reset').click();
  await p.waitForTimeout(200);
  s = await stored();
  assert.equal(s.enabled, true);
  assert.equal(s.blockStories, false);
  assert.equal(s.homeFeed, 'hide');
});

test('toolbar icon follows on / paused', async () => {
  const badge = () => h.ext.evaluate(() => chrome.action.getBadgeText({}));
  await h.settings({ pausedUntil: Date.now() + 60_000 });
  await h.ext.waitForTimeout(400);
  assert.equal(await badge(), 'II');
  await h.settings({});
  await h.ext.waitForTimeout(400);
  assert.equal(await badge(), '');
});
