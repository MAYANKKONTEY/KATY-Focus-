'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyPath, blockReason, redirectFor, openAfterLimit, BLOCK_COPY } = require('../../src/sites/instagram.js');
const { DEFAULTS, normalize } = require('../../src/settings.js');

test('classifyPath: Instagram sections', () => {
  const cases = {
    '/': 'home',
    '': 'home',
    '/reels/': 'reels-feed',
    '/reels/C1a2B3/': 'reels-feed',
    '/reel/C1a2B3/': 'reel',
    '/explore/': 'explore',
    '/explore': 'explore',
    '/explore/tags/sunset/': 'explore-tag',
    '/explore/locations/123/delhi/': 'explore-tag',
    '/explore/search/': 'search',
    '/explore/people/': 'people',
    '/explore/something/': 'explore-other',
    '/stories/someone/123/': 'stories',
    '/stories/highlights/987/': 'stories',
    '/p/C1a2B3/': 'post',
    '/tv/C1a2B3/': 'post',
    '/direct/inbox/': 'direct',
    '/direct/t/123/': 'direct',
    '/accounts/edit/': 'other',
    '/Reels/': 'reels-feed',
  };
  for (const [path, page] of Object.entries(cases)) {
    assert.equal(classifyPath(path), page, path);
  }
});

test('classifyPath: profiles and their sub-pages', () => {
  assert.equal(classifyPath('/natgeo/'), 'profile');
  assert.equal(classifyPath('/natgeo/tagged/'), 'profile');
  assert.equal(classifyPath('/natgeo/reels/'), 'profile-reels');
  assert.equal(classifyPath('/natgeo/reel/C1a2B3/'), 'reel');
  assert.equal(classifyPath('/natgeo/p/C1a2B3/'), 'post');
});

test('blockReason follows each setting', () => {
  const s = normalize(DEFAULTS);
  assert.equal(blockReason('reels-feed', s), 'reels');
  assert.equal(blockReason('explore', s), 'explore');
  assert.equal(blockReason('reel', s), null, 'single reels from links open by default');
  assert.equal(blockReason('explore-tag', s), null);
  assert.equal(blockReason('stories', s), null);
  assert.equal(blockReason('search', s), null, 'search is never blocked');
  assert.equal(blockReason('direct', s), null, 'messages are never blocked');
  assert.equal(blockReason('home', s), null);

  const strict = normalize({
    blockSingleReels: true, blockTagPages: true, blockStories: true, hideProfileReelsTab: true,
  });
  assert.equal(blockReason('reel', strict), 'reel');
  assert.equal(blockReason('explore-tag', strict), 'tags');
  assert.equal(blockReason('stories', strict), 'stories');
  assert.equal(blockReason('profile-reels', strict), 'profileReels');

  const open = normalize({ blockReelsFeed: false, blockExplore: false });
  assert.equal(blockReason('reels-feed', open), null);
  assert.equal(blockReason('explore', open), null);
});

test('every block reason has page copy', () => {
  for (const r of ['reels', 'reel', 'explore', 'tags', 'stories', 'profileReels', 'limit']) {
    assert.ok(BLOCK_COPY[r] && BLOCK_COPY[r].title && BLOCK_COPY[r].body, r);
  }
});

test('redirectFor: only "Following" mode, only home, never loops', () => {
  const following = normalize({ homeFeed: 'following' });
  const at = (search) => ({ pathname: '/', search });
  assert.equal(redirectFor('home', at(''), following), '/?variant=following');
  assert.equal(redirectFor('home', at('?variant=following'), following), null);
  assert.equal(redirectFor('home', at('?variant=favorites'), following), null, 'respects a feed the user picked');
  assert.equal(redirectFor('explore', at(''), following), null);
  assert.equal(redirectFor('home', at(''), normalize({ homeFeed: 'hide' })), null);
  assert.equal(redirectFor('home', at(''), normalize({ homeFeed: 'show' })), null);
});

test('after the daily limit only Messages and account pages stay open', () => {
  assert.equal(openAfterLimit('direct'), true);
  assert.equal(openAfterLimit('other'), true, 'login and account settings');
  for (const p of ['home', 'reels-feed', 'reel', 'explore', 'search', 'post', 'profile', 'stories']) {
    assert.equal(openAfterLimit(p), false, p);
  }
});
