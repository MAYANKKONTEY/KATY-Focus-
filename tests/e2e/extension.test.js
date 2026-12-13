'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./harness');

let h;
before(async () => { h = await launch(); });
after(async () => { await h?.close(); });
beforeEach(async () => { await h.settings({}); }); // defaults

const visible = (sel) => h.page.locator(sel).first().isVisible();
const count = (sel) => h.page.locator(sel).count();
const visibleCount = (sel) => h.page.locator(sel).evaluateAll(
  (els) => els.filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').length,
);
const posts = () => h.page.locator('article').evaluateAll(
  (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.user),
);

test('defaults: home feed hidden with a calm card; Reels and Explore buttons hidden', async () => {
  await h.open('/');
  assert.deepEqual(await posts(), []);
  assert.equal(await visible('.tray'), false, 'stories bar hidden with the feed');
  assert.ok(await h.page.getByText('Your feed is hidden').isVisible());
  assert.equal(await visible('a[href="/reels/"]'), false);
  assert.equal(await visible('a[href="/explore/"]'), false);
  assert.ok(await visible('a[href="/direct/inbox/"]'), 'Messages stays');
  assert.ok(await visible('a[href="/explore/search/"]'), 'Search stays');
  assert.ok(await visible('a[href*="threads.net"]'), 'Threads link stays by default');
});

test('Reels tab is blocked after in-page navigation and its video stays paused', async () => {
  await h.open('/');
  await h.nav('/reels/');
  assert.ok(await h.page.getByText('Reels are switched off').isVisible());
  await h.page.waitForTimeout(1200); // the mock keeps trying to autoplay
  const state = await h.page.evaluate(() => {
    const v = document.querySelector('video');
    return { paused: v.paused, muted: v.muted, attempts: window.__playAttempts };
  });
  assert.equal(state.paused, true);
  assert.equal(state.muted, true);
  assert.ok(state.attempts > 0, 'the page did try to play it');

  await h.nav('/direct/inbox/');
  assert.equal(await h.page.getByText('Reels are switched off').count(), 0, 'cover goes away on other pages');
  assert.ok(await h.page.getByText('Messages inbox').isVisible());
});

test('a reel opened from a link plays by default, and is blocked when chosen', async () => {
  await h.open('/reel/ABC123/');
  assert.equal(await h.page.getByText('Reels from links are switched off').count(), 0);
  assert.ok(await h.page.getByText('A reel from a link').isVisible());

  await h.settings({ blockSingleReels: true });
  await h.page.waitForTimeout(600);
  assert.ok(await h.page.getByText('Reels from links are switched off').isVisible());
});

test('feed shown: sponsored, suggested and later suggestions hidden; normal posts stay', async () => {
  await h.settings({ homeFeed: 'show' });
  await h.open('/');
  assert.deepEqual(await posts(), ['alice', 'videoguy', 'bob']);
  assert.equal(await h.page.getByText('Your feed is hidden').count(), 0);
  assert.ok(await visible('.tray'), 'stories bar is shown by default');
  // On home the whole side column is suggestions plus a footer, so it goes as one box.
  assert.equal(await visible('.rightcol a[href="/explore/people/"]'), false, 'suggested accounts hidden');
  assert.equal(await visible('a[href="/sugg_0/"]'), false);

  await h.settings({ homeFeed: 'show', hideStoriesTray: true, hideFeedVideos: true });
  await h.page.waitForTimeout(600);
  assert.equal(await visible('.tray'), false, 'stories bar hidden');
  assert.deepEqual(await posts(), ['alice', 'bob']);
});

test('a feed that loads after the side column is not hidden with it', async () => {
  await h.settings({ homeFeed: 'show' });
  await h.open('/?slowfeed=1');
  await h.page.waitForTimeout(1800);
  assert.deepEqual(await posts(), ['alice', 'videoguy', 'bob']);
  assert.ok(await visible('.tray'));
  assert.equal(await visible('a[href="/sugg_0/"]'), false);

  // Many later passes (Instagram changes the page all the time) must not flip anything.
  for (let i = 0; i < 6; i++) {
    await h.page.evaluate(() => document.querySelector('main').append(document.createElement('div')));
    await h.page.waitForTimeout(300);
  }
  assert.deepEqual(await posts(), ['alice', 'videoguy', 'bob']);
  assert.equal(await visible('a[href="/sugg_0/"]'), false);
  assert.ok(await visible('.tray'));
});

test('"Following" mode switches home to the following feed', async () => {
  await h.open('/direct/inbox/'); // so the settings change below cannot redirect mid-test
  await h.settings({ homeFeed: 'following' });
  await h.page.goto('https://www.instagram.com/');
  await h.page.waitForURL(/variant=following/);
  await h.page.waitForTimeout(500);
  assert.match(h.page.url(), /\/\?variant=following$/);
  assert.equal(await posts().then((p) => p.length > 0), true, 'feed is visible in this mode');
});

test('an opened post stays; "More posts from" grid is hidden', async () => {
  await h.open('/p/XYZ/');
  assert.ok(await h.page.getByText('The post you opened').isVisible());
  assert.equal(await h.page.getByText('More posts from').isVisible(), false);
  assert.equal(await visibleCount('.grid a'), 0);
});

test('profiles stay usable; suggestions box hidden; Reels tab optional', async () => {
  await h.open('/alice/');
  assert.ok(await visible('header h2'), 'profile header stays');
  assert.equal(await visibleCount('.grid a'), 6, 'post grid stays');
  assert.equal(await visible('a[href="/sugg_0/"]'), false, 'account suggestions hidden');
  assert.ok(await visible('a[href="/alice/reels/"]'), 'profile Reels tab shown by default');

  await h.settings({ hideProfileReelsTab: true });
  await h.page.waitForTimeout(600);
  assert.equal(await visible('a[href="/alice/reels/"]'), false);
  await h.nav('/alice/reels/');
  assert.ok(await h.page.getByText('Profile reels are switched off').isVisible());
});

test('Explore grid blocked, search allowed; hashtag pages and stories optional', async () => {
  await h.open('/explore/');
  assert.ok(await h.page.getByText('Explore is switched off').isVisible());
  await h.nav('/explore/search/');
  assert.equal(await h.page.getByText('Explore is switched off').count(), 0);
  assert.ok(await visible('input[aria-label="Search input"]'));

  await h.nav('/explore/tags/sunset/');
  assert.equal(await h.page.getByText('switched off').count(), 0, 'tag pages open by default');
  await h.nav('/stories/alice/1/');
  assert.equal(await h.page.getByText('switched off').count(), 0, 'stories open by default');

  await h.settings({ blockTagPages: true, blockStories: true });
  await h.page.waitForTimeout(600);
  assert.ok(await h.page.getByText('Stories are switched off').isVisible());
  await h.nav('/explore/tags/sunset/');
  assert.ok(await h.page.getByText('Hashtag and place pages are switched off').isVisible());
});

test('Threads link can be hidden', async () => {
  await h.settings({ hideThreadsButton: true });
  await h.open('/');
  assert.equal(await visible('a[href*="threads.net"]'), false);
});

test('pause and off show Instagram as normal; resume hides again', async () => {
  await h.settings({ pausedUntil: Date.now() + 60_000 });
  await h.open('/');
  assert.equal((await posts()).length, 6, 'everything shown while paused');
  assert.ok(await visible('a[href="/reels/"]'));
  await h.nav('/reels/');
  assert.equal(await h.page.getByText('Reels are switched off').count(), 0);

  await h.settings({}); // resume
  await h.page.waitForTimeout(600);
  assert.ok(await h.page.getByText('Reels are switched off').isVisible());

  await h.settings({ enabled: false });
  await h.page.waitForTimeout(600);
  assert.equal(await h.page.getByText('Reels are switched off').count(), 0);
  const attrs = await h.page.evaluate(() =>
    Array.from(document.documentElement.attributes).map((a) => a.name).filter((n) => n.startsWith('data-kf-')));
  assert.deepEqual(attrs, ['data-kf-page'], 'no hiding attributes left when off');
});

test('a pause ends by itself', async () => {
  await h.settings({ pausedUntil: Date.now() + 1500 });
  await h.open('/reels/');
  assert.equal(await h.page.getByText('Reels are switched off').count(), 0);
  await h.page.waitForTimeout(2000);
  assert.ok(await h.page.getByText('Reels are switched off').isVisible());
});

test('"This tab" report describes what was found and marked', async () => {
  await h.settings({ homeFeed: 'show' });
  await h.open('/');
  const r = await h.diagnose();
  assert.equal(r.page, 'home');
  assert.equal(r.active, true);
  assert.equal(r.found.main, true);
  assert.equal(r.found.posts, 6);
  assert.equal(r.found.reelsButton, 1);
  assert.deepEqual(r.tagged, { stories: 1, suggested: 2, sponsored: 1, video: 1, accounts: 1, more: 0 });
});
