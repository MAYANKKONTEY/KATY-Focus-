'use strict';
// YouTube, on the mock YouTube app (structure as found on youtube.com; see mock/youtube.html).
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { launch, YT } = require('./harness');

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
beforeEach(async () => {
  await h.page.goto('about:blank'); // the last page saves its count as it closes
  await h.page.waitForTimeout(200);
  await h.settings({}); // defaults
  await h.clearUsage();
});

const visible = (sel) => h.page.locator(sel).first().isVisible();
const text = (t) => h.page.getByText(t);
const videoState = () => h.page.evaluate(() => {
  const v = document.querySelector('video');
  return { paused: v.paused, muted: v.muted };
});

test('home: recommendations hidden with a calm card; menu Shorts and Explore hidden; search stays', async () => {
  await h.openYT('/');
  assert.equal(await visible('ytd-rich-item-renderer'), false, 'recommended videos hidden');
  assert.equal(await visible('ytd-feed-filter-chip-bar-renderer'), false, 'topic chips hidden');
  assert.ok(await text('Your recommendations are hidden').isVisible());
  assert.equal(await visible('ytd-guide-entry-renderer:has(.shorts-entry)'), false, 'Shorts in the side menu');
  assert.equal(await visible('ytd-mini-guide-entry-renderer:has(a[href="/shorts/"])'), false, 'Shorts in the mini menu');
  assert.equal(await visible('.explore-section'), false, 'Explore section');
  assert.ok(await visible('a[title="Subscriptions"]'), 'Subscriptions stays');
  assert.ok(await visible('input[name="search_query"]'), 'search stays');
  assert.ok(await visible('ytd-notification-topbar-button-renderer'), 'bell stays by default');

  await h.page.locator('katy-focus').getByRole('button', { name: 'Subscriptions' }).click();
  await h.page.waitForURL(/\/feed\/subscriptions$/);
  await h.page.waitForTimeout(600);
  assert.ok(await text('From a channel you follow').isVisible(), 'subscriptions feed is shown');
  assert.equal(await visible('.shorts-shelf'), false, 'but not its Shorts shelf');
  assert.equal(await text('Your recommendations are hidden').count(), 0);
});

test('the Shorts menu entry is found in any language', async () => {
  await h.openYT('/');
  await h.page.evaluate(() => { document.querySelector('.shorts-entry').title = 'शॉर्ट्स'; });
  await h.page.evaluate(() => document.querySelector('ytd-guide-renderer').append(document.createElement('div')));
  await h.page.waitForTimeout(500);
  assert.equal(await visible('ytd-guide-entry-renderer:has(.shorts-entry)'), false);
  assert.ok(await visible('ytd-guide-entry-renderer:has(a[title="Home"])'), 'other menu entries stay');
  assert.ok(await visible('ytd-guide-entry-renderer:has(a[title="You"])'));
});

test('search: Shorts results and shelves hidden, videos stay', async () => {
  await h.openYT('/results?search_query=python');
  assert.ok(await visible('[data-result="r1"]'));
  assert.ok(await visible('[data-result="r2"]'));
  assert.equal(await visible('[data-result="r-short"]'), false);
  assert.equal(await visible('.search-shorts'), false);

  await h.settings({ ytHideShorts: false });
  await h.page.waitForTimeout(500);
  assert.ok(await visible('[data-result="r-short"]'));
  assert.ok(await visible('.search-shorts'));
});

test('watching: related videos and end screens hidden, autoplay switched off once, video plays', async () => {
  await h.openYT('/watch?v=abc');
  assert.ok(await text('Watching abc').isVisible());
  assert.equal(await visible('ytd-watch-next-secondary-results-renderer'), false, 'related column');
  for (const sel of ['.ytp-ce-element', '.html5-endscreen', '.ytp-autonav-endscreen-countdown-overlay']) {
    assert.equal(await visible(sel), false, sel);
  }
  assert.ok(await visible('ytd-comments#comments'), 'comments stay by default');
  assert.ok(await visible('#chat-container'), 'live chat stays by default');
  await h.page.waitForTimeout(500);
  assert.equal(await h.page.locator('.ytp-autonav-toggle-button').getAttribute('aria-checked'), 'false');
  assert.equal(await h.page.evaluate(() => window.__autonavClicks), 1);
  assert.deepEqual(await videoState(), { paused: false, muted: false }, 'the chosen video plays with sound');

  // Switching Autoplay back on by hand is respected for this video.
  await h.page.locator('.ytp-autonav-toggle-button').click({ force: true });
  await h.page.evaluate(() => document.body.append(document.createElement('div')));
  await h.page.waitForTimeout(700);
  assert.equal(await h.page.locator('.ytp-autonav-toggle-button').getAttribute('aria-checked'), 'true');

  // The next video gets it switched off again.
  await h.nav('/watch?v=def');
  assert.equal(await h.page.locator('.ytp-autonav-toggle-button').getAttribute('aria-checked'), 'false');

  await h.settings({ ytHideComments: true, ytHideLiveChat: true, ytHideRelated: false });
  await h.page.waitForTimeout(500);
  assert.equal(await visible('ytd-comments#comments'), false);
  assert.equal(await visible('#comment-teaser'), false);
  assert.equal(await visible('#chat-container'), false);
  assert.ok(await visible('ytd-watch-next-secondary-results-renderer'));
  assert.equal(await visible('ytd-reel-shelf-renderer'), false, 'Shorts among related videos still hidden');
});

test('autoplay is left alone when that option is off', async () => {
  await h.settings({ ytNoAutoplay: false });
  await h.openYT('/watch?v=abc');
  await h.page.waitForTimeout(500);
  assert.equal(await h.page.locator('.ytp-autonav-toggle-button').getAttribute('aria-checked'), 'true');
  assert.equal(await h.page.evaluate(() => window.__autonavClicks), 0);
});

test('Shorts open in the normal player: by address, by link and from the menu', async () => {
  await h.openYT('/');
  await h.nav('/shorts/abc_123');
  await h.page.waitForURL(/\/watch\?v=abc_123$/);
  await h.page.waitForTimeout(500);
  assert.ok(await text('Watching abc_123').isVisible());

  await h.settings({ ytHideShorts: false }); // so the links can be clicked
  await h.openYT('/results?search_query=python');
  const seen = [];
  h.page.on('framenavigated', (f) => { if (f === h.page.mainFrame()) seen.push(f.url()); });
  await h.page.locator('.search-shorts a[href="/shorts/s2"]').click();
  await h.page.waitForURL(/\/watch\?v=s2$/);
  assert.ok(!seen.some((u) => u.includes('/shorts/')), 'never went through the Shorts player: ' + seen.join(' '));

  await h.openYT('/');
  await h.page.locator('.shorts-entry').click();
  await h.page.waitForURL(/\/watch\?v=s1$/);
});

test('Shorts blocked: cover, video paused and muted, then unmuted when allowed again', async () => {
  await h.settings({ ytShorts: 'block' });
  await h.openYT('/shorts/xyz');
  assert.ok(await text('Shorts are switched off').isVisible());
  await h.page.waitForTimeout(1000); // the page keeps trying to play
  assert.deepEqual(await videoState(), { paused: true, muted: true });
  assert.ok(await h.page.evaluate(() => window.__playAttempts) > 0);

  await h.settings({ ytShorts: 'show' });
  await h.page.waitForTimeout(800);
  assert.equal(await text('Shorts are switched off').count(), 0);
  const v = await videoState();
  assert.equal(v.muted, false, 'KATY gives the sound back');
});

test('"Subscriptions" mode opens Subscriptions instead of the home page', async () => {
  await h.settings({ ytHomeFeed: 'subscriptions' });
  await h.page.goto(YT + '/');
  await h.page.waitForURL(/\/feed\/subscriptions$/);
});

test('channel Shorts tab hidden and blocked; topic and hashtag pages blocked', async () => {
  await h.openYT('/@someone');
  assert.ok(await visible('yt-tab-shape[tab-title="Videos"]'));
  assert.equal(await visible('yt-tab-shape[tab-title="Shorts"]'), false);

  await h.nav('/@someone/shorts');
  assert.ok(await text('Shorts are switched off').isVisible());
  await h.page.locator('katy-focus').getByRole('button', { name: 'Open channel' }).click();
  await h.page.waitForURL(/\/@someone$/);

  await h.openYT('/gaming');
  assert.ok(await text('Topic pages are switched off').isVisible());
  await h.nav('/hashtag/study');
  assert.ok(await text('Hashtag pages are switched off').isVisible());

  await h.settings({ ytBlockExplore: false });
  await h.page.waitForTimeout(600);
  assert.equal(await text('switched off').count(), 0);
});

test('grey thumbnails keep the video in colour; the bell can be hidden', async () => {
  await h.settings({ ytGrayscale: true, ytHideNotifications: true, ytHideRelated: false });
  await h.openYT('/watch?v=abc');
  const filter = (sel) => h.page.locator(sel).first().evaluate((e) => getComputedStyle(e).filter);
  assert.equal(await filter('yt-thumbnail-view-model'), 'grayscale(1)');
  assert.equal(await filter('#movie_player'), 'none');
  assert.equal(await h.page.evaluate(() => getComputedStyle(document.documentElement).filter), 'none');
  assert.equal(await visible('ytd-notification-topbar-button-renderer'), false);
});

test('YouTube can be switched off on its own; Instagram keeps working', async () => {
  await h.settings({ youtubeOn: false });
  await h.openYT('/');
  assert.ok(await visible('ytd-rich-item-renderer'), 'YouTube shown as normal');
  assert.equal(await text('Your recommendations are hidden').count(), 0);
  const attrs = await h.page.evaluate(() =>
    Array.from(document.documentElement.attributes).map((a) => a.name).filter((n) => n.startsWith('data-kf-')));
  assert.deepEqual(attrs, ['data-kf-page']);

  await h.open('/');
  assert.ok(await text('Your feed is hidden').isVisible(), 'Instagram still filtered');
});

test('daily limit: YouTube has its own, and time is counted per site', async () => {
  await h.settings({ ytDailyLimitMinutes: 10 });
  await h.setUsage(10 * 60, 0, 'youtube');
  await h.openYT('/watch?v=abc');
  assert.ok(await text('That’s your YouTube for today').isVisible());
  assert.ok(await text('10 min on YouTube today').isVisible());
  assert.deepEqual(await videoState(), { paused: true, muted: true });
  await h.nav('/account');
  assert.equal(await text('That’s your YouTube for today').count(), 0, 'account pages stay open');

  await h.open('/alice/');
  assert.equal(await text('That’s your Instagram for today').count(), 0, 'Instagram has no limit set');

  await h.clearUsage();
  await h.settings({});
  await h.openYT('/watch?v=abc');
  await h.page.bringToFront();
  await h.page.waitForTimeout(6_000);
  const yt = await h.usage('youtube');
  const ig = await h.usage('instagram');
  assert.ok(yt.seconds >= 5, 'YouTube time counted: ' + yt.seconds);
  assert.equal(ig.seconds, 0);
});

test('"This tab" report on YouTube', async () => {
  await h.openYT('/watch?v=abc');
  await h.page.waitForTimeout(400);
  const r = await h.diagnose('youtube');
  assert.equal(r.site, 'youtube');
  assert.equal(r.page, 'watch');
  assert.equal(r.pageName, 'A video');
  assert.equal(r.active, true);
  assert.equal(r.found.related, true);
  assert.equal(r.found.relatedShown, false);
  assert.equal(r.found.autoplay, 'off');
  assert.equal(r.found.shortsButtons, 2);
  assert.equal(r.found.shortsButtonsShown, 0);
  assert.ok(r.items.some(([label]) => label === 'Autoplay'));
});
