'use strict';
// Grey mode, "Open for 5 min", the daily limit and today's counters, on the mock Instagram.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./harness');

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.page.goto('about:blank'); // the last page saves its count as it closes
  await h.page.waitForTimeout(200);
  await h.settings({});
  await h.clearUsage();
});

const cover = (text) => h.page.getByText(text);
const openBtn = () => h.page.locator('button[data-kf-open]');

test('grey mode turns the whole page grey, and back', async () => {
  await h.settings({ grayscale: true });
  await h.open('/alice/');
  assert.equal(await h.page.evaluate(() => getComputedStyle(document.documentElement).filter), 'grayscale(1)');
  await h.settings({});
  await h.page.waitForTimeout(500);
  assert.equal(await h.page.evaluate(() => getComputedStyle(document.documentElement).filter), 'none');
});

test('"Open for 5 min" unlocks after a 10-second wait, for that section only', async () => {
  await h.open('/reels/');
  assert.ok(await cover('Reels are switched off').isVisible());
  assert.equal(await openBtn().isDisabled(), true, 'not clickable straight away');
  assert.match(await openBtn().innerText(), /Open for 5 min \(\d+\)/);

  await h.page.waitForTimeout(10_500);
  assert.equal(await openBtn().isDisabled(), false);
  await openBtn().click();
  await h.page.waitForTimeout(300);
  assert.equal(await cover('Reels are switched off').count(), 0, 'cover gone');
  await h.page.waitForTimeout(800);
  assert.equal(await h.page.evaluate(() => document.querySelector('video').paused), false, 'video may play now');

  await h.nav('/explore/');
  assert.ok(await cover('Explore is switched off').isVisible(), 'the pass was for Reels only');
});

test('Strict mode has no "Open for 5 min"', async () => {
  await h.settings({ allowOpenAnyway: false });
  await h.open('/reels/');
  assert.ok(await cover('Reels are switched off').isVisible());
  assert.equal(await openBtn().count(), 0);
});

test('daily limit: everything but Messages closes once the time is used', async () => {
  await h.settings({ dailyLimitMinutes: 10 });
  await h.setUsage(10 * 60);
  await h.open('/alice/');
  assert.ok(await cover('That’s your Instagram for today').isVisible());
  assert.ok(await cover('10 min on Instagram today').isVisible());

  await h.nav('/direct/inbox/');
  assert.equal(await cover('That’s your Instagram for today').count(), 0);
  assert.ok(await h.page.getByText('Messages inbox').isVisible());

  await h.nav('/');
  assert.ok(await cover('That’s your Instagram for today').isVisible(), 'home is closed too');

  await h.settings({ dailyLimitMinutes: 10, pausedUntil: Date.now() + 60_000 });
  await h.page.waitForTimeout(500);
  assert.equal(await cover('That’s your Instagram for today').count(), 0, 'a pause lifts it');
});

test('time is counted while Instagram is in front, and the limit kicks in by itself', async () => {
  await h.settings({ dailyLimitMinutes: 10 });
  await h.setUsage(10 * 60 - 3);
  await h.open('/alice/');
  await h.page.bringToFront();
  assert.equal(await cover('That’s your Instagram for today').count(), 0);
  await h.page.waitForTimeout(5_500);
  assert.ok(await cover('That’s your Instagram for today').isVisible());
  const u = await h.usage();
  assert.ok(u.seconds >= 10 * 60, 'usage saved: ' + u.seconds);
});

test('time on a block screen is not counted; each block is counted once', async () => {
  await h.open('/reels/');
  await h.page.bringToFront();
  await h.page.waitForTimeout(6_000);
  let u = await h.usage();
  assert.equal(u.seconds, 0, 'no time counted behind the cover');
  assert.equal(u.blocks, 1);

  await h.settings({ hideThreadsButton: true }); // a settings change redraws the cover
  await h.page.waitForTimeout(600);
  u = await h.usage();
  assert.equal(u.blocks, 1, 'a redraw is not a new block');

  await h.nav('/explore/');
  await h.page.waitForTimeout(300);
  assert.equal((await h.usage()).blocks, 2);
});

test('a page that is open in your settings never counts as a block, even before they load', async () => {
  await h.settings({ blockReelsFeed: false });
  await h.open('/reels/');
  await h.page.waitForTimeout(600);
  assert.equal(await cover('Reels are switched off').count(), 0);
  assert.equal((await h.usage()).blocks, 0);
});
