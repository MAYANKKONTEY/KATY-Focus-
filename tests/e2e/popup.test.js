'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./harness');
const { PRESETS, DEFAULTS } = require('../../src/settings.js');

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.settings({});
  await h.clearUsage();
  await h.ext.evaluate(() => localStorage.removeItem('kf-popup-site'));
  await h.ext.goto(`${h.base}/popup/popup.html`);
  await h.ext.waitForTimeout(300);
});

const p = () => h.ext;
const stored = () => h.ext.evaluate(() => chrome.storage.sync.get(null));
const pressed = (name) => p().locator('#preset-' + name).getAttribute('aria-pressed');

test('popup shows mode, today, quick switches and status, and fits Chrome’s 600 px', async () => {
  assert.equal(await pressed('focused'), 'true');
  assert.equal(await pressed('gentle'), 'false');
  assert.match(await p().locator('#preset-note').innerText(), /No feeds, Reels, Shorts/);
  assert.equal(await p().locator('#tab-instagram').getAttribute('aria-selected'), 'true');
  assert.equal(await p().locator('#panel-youtube').isVisible(), false);
  assert.equal(await p().locator('#site-instagram').isChecked(), true);
  assert.equal(await p().locator('#opt-homeFeed-hide').isChecked(), true);
  assert.equal(await p().locator('#opt-blockReelsFeed').isChecked(), true);
  assert.equal(await p().locator('#opt-grayscale').isChecked(), false);
  assert.equal(await p().locator('#opt-dailyLimitMinutes').inputValue(), '0');
  assert.match(await p().locator('#status').innerText(), /On\./);
  assert.match(await p().locator('#today-time-instagram').innerText(), /0 s on Instagram today/);

  // Tallest states: limit meter and block count shown, a checked tab with its Details link,
  // on either site's panel. Kept 20 px under Chrome's 600 px, because fonts differ by system.
  await h.settings({ dailyLimitMinutes: 120, ytDailyLimitMinutes: 120 });
  await h.setUsage(17 * 60, 4, 'instagram');
  await h.setUsage(42 * 60, 6, 'youtube');
  await p().waitForTimeout(300);
  await p().evaluate(() => {
    document.querySelector('#tab-summary').textContent = 'YouTube: Home · 12 hidden';
    document.querySelector('#tab-toggle').hidden = false;
  });
  for (const site of ['instagram', 'youtube']) {
    await p().locator('#tab-' + site).click();
    await p().waitForTimeout(100);
    const height = await p().evaluate(() => Math.ceil(document.body.getBoundingClientRect().height));
    assert.ok(height <= 580, site + ': popup is ' + height + ' px tall');
    const wrapped = await p().evaluate(() => [...document.querySelectorAll('.site-panel:not([hidden]) .text:has(> .seg)')]
      .filter((t) => t.querySelector('.seg').offsetTop > t.querySelector('.label').offsetTop + 4)
      .map((t) => t.querySelector('.label').textContent.trim()));
    assert.deepEqual(wrapped, [], site + ': mode choices sit beside their label');
  }
});

test('YouTube panel: its own switches, today and on/off', async () => {
  await p().locator('#tab-youtube').click();
  assert.equal(await p().locator('#panel-youtube').isVisible(), true);
  assert.equal(await p().locator('#panel-instagram').isVisible(), false);
  assert.equal(await p().locator('#opt-ytHomeFeed-hide').isChecked(), true);
  assert.equal(await p().locator('#opt-ytShorts-watch').isChecked(), true);
  assert.equal(await p().locator('#opt-ytHideRelated').isChecked(), true);
  assert.equal(await p().locator('#opt-ytNoAutoplay').isChecked(), true);
  assert.match(await p().locator('#today-time-youtube').innerText(), /0 s on YouTube today/);

  await p().locator('label:has(#opt-ytShorts-block)').click();
  await p().waitForTimeout(250);
  assert.equal((await stored()).ytShorts, 'block');

  await p().locator('label:has(#site-youtube)').click();
  await p().waitForTimeout(250);
  assert.equal((await stored()).youtubeOn, false);
  assert.equal(await p().locator('#panel-youtube .site-name').innerText(), 'Off');

  // The popup reopens on the site chosen last.
  await h.ext.goto(`${h.base}/popup/popup.html`);
  await h.ext.waitForTimeout(300);
  assert.equal(await p().locator('#tab-youtube').getAttribute('aria-selected'), 'true');
});

test('modes apply in one click, and editing an option shows Custom', async () => {
  await p().locator('#preset-strict').click();
  await p().waitForTimeout(250);
  let s = await stored();
  for (const [k, v] of Object.entries(PRESETS.strict.values)) assert.equal(s[k], v, k);
  assert.equal(await pressed('strict'), 'true');
  assert.equal(await p().locator('#opt-grayscale').isChecked(), true);

  await p().locator('label:has(#opt-grayscale)').click();
  await p().waitForTimeout(250);
  assert.equal(await pressed('strict'), 'false');
  assert.match(await p().locator('#preset-note').innerText(), /Custom/);

  await p().locator('#preset-gentle').click();
  await p().waitForTimeout(250);
  s = await stored();
  assert.equal(s.homeFeed, 'following');
  assert.equal(s.blockReelsFeed, false);
});

test('pause for 5 min, 15 min or 1 hour, and resume', async () => {
  for (const [id, minutes] of [['#pause-5', 5], ['#pause-15', 15], ['#pause-60', 60]]) {
    await p().locator(id).click();
    await p().waitForTimeout(200);
    const left = ((await stored()).pausedUntil - Date.now()) / 60_000;
    assert.ok(left > minutes - 1 && left <= minutes, id + ' paused ' + left.toFixed(1) + ' min');
    assert.match(await p().locator('#status').innerText(), /Paused/);
    await p().locator('#resume').click();
    await p().waitForTimeout(200);
    assert.equal((await stored()).pausedUntil, 0);
  }
});

test('daily limit is set from the popup and today’s meter follows', async () => {
  await h.setUsage(15 * 60, 3);
  await p().locator('#opt-dailyLimitMinutes').selectOption('30');
  await p().waitForTimeout(300);
  assert.equal((await stored()).dailyLimitMinutes, 30);
  assert.match(await p().locator('#today-time-instagram').innerText(), /15 min of 30 min on Instagram today/);
  assert.equal(await p().locator('#today-meter-instagram').isVisible(), true);
  const width = await p().locator('#today-meter-instagram > div').evaluate((el) => el.style.width);
  assert.equal(width, '50%');
  assert.match(await p().locator('#today-blocks-instagram').innerText(), /3 times/);
});

test('master switch, and "All settings" opens the settings page', async () => {
  await p().locator('label:has(#enabled)').click();
  await p().waitForTimeout(200);
  assert.equal((await stored()).enabled, false);
  assert.match(await p().locator('#status').innerText(), /Off\./);

  await p().locator('#all-settings').click();
  let settingsPage = null;
  for (const deadline = Date.now() + 10_000; !settingsPage && Date.now() < deadline;) {
    settingsPage = h.context.pages().find((pg) => /options\/options\.html$/.test(pg.url()));
    if (!settingsPage) await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(settingsPage, 'settings page opened');
  await settingsPage.close();
});

test('toolbar icon follows on / paused', async () => {
  const badge = () => h.ext.evaluate(() => chrome.action.getBadgeText({}));
  await h.settings({ pausedUntil: Date.now() + 60_000 });
  await h.ext.waitForTimeout(400);
  assert.equal(await badge(), 'II');
  await h.settings({});
  await h.ext.waitForTimeout(400);
  assert.equal(await badge(), '');
  assert.ok(DEFAULTS.enabled);
});

test('"Details" in This tab opens and closes the report', async () => {
  assert.equal(await p().locator('#tab-toggle').isVisible(), false, 'no Details link before a tab is checked');
  await p().evaluate(() => { document.querySelector('#tab-toggle').hidden = false; });
  await p().locator('#tab-toggle').click();
  assert.equal(await p().locator('#tab-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal(await p().locator('#tab-details').isVisible(), true);
  assert.equal(await p().locator('#copy').isVisible(), true);
  await p().locator('#tab-toggle').click();
  assert.equal(await p().locator('#tab-toggle').innerText(), 'Details');
  assert.equal(await p().locator('#tab-details').isVisible(), false);
});
