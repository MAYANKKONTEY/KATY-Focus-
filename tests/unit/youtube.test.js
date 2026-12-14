'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyPath, blockReason, redirectFor, openAfterLimit, shortId, BLOCK_COPY, PAGE_NAMES, site } =
  require('../../src/sites/youtube.js');
const { DEFAULTS, normalize } = require('../../src/settings.js');

test('classifyPath: YouTube sections', () => {
  const cases = {
    '/': 'home',
    '': 'home',
    '/feed/subscriptions': 'subscriptions',
    '/shorts/abc_DEF-123': 'shorts',
    '/shorts/': 'shorts',
    '/watch': 'watch',
    '/live/abc123': 'watch',
    '/results': 'search',
    '/playlist': 'playlist',
    '/feed/history': 'library',
    '/feed/you': 'library',
    '/feed/playlists': 'library',
    '/feed/trending': 'explore',
    '/feed/explore': 'explore',
    '/gaming': 'explore',
    '/hashtag/study': 'hashtag',
    '/@someone': 'channel',
    '/@someone/videos': 'channel',
    '/@someone/shorts': 'channel-shorts',
    '/channel/UC123': 'channel',
    '/channel/UC123/shorts': 'channel-shorts',
    '/c/legacy/shorts': 'channel-shorts',
    '/user/legacy': 'channel',
    '/post/Ugk123': 'post',
    '/feed/something_new': 'feed-other',
    '/account': 'other',
    '/embed/abc': 'other',
    '/SHORTS/abc': 'shorts',
  };
  for (const [path, page] of Object.entries(cases)) assert.equal(classifyPath(path), page, path);
  for (const page of new Set(Object.values(cases))) assert.ok(PAGE_NAMES[page], 'name for ' + page);
});

test('blockReason follows each setting', () => {
  const s = normalize(DEFAULTS);
  assert.equal(blockReason('shorts', s), null, 'by default a Short opens in the normal player instead');
  assert.equal(blockReason('channel-shorts', s), 'channelShorts');
  assert.equal(blockReason('explore', s), 'explore');
  assert.equal(blockReason('hashtag', s), 'hashtag');
  for (const p of ['home', 'subscriptions', 'watch', 'search', 'playlist', 'library', 'channel', 'other']) {
    assert.equal(blockReason(p, s), null, p + ' is never blocked');
  }
  assert.equal(blockReason('shorts', normalize({ ytShorts: 'block' })), 'shorts');
  assert.equal(blockReason('shorts', normalize({ ytShorts: 'show' })), null);
  const open = normalize({ ytHideShorts: false, ytBlockExplore: false });
  assert.equal(blockReason('channel-shorts', open), null);
  assert.equal(blockReason('explore', open), null);
  assert.equal(blockReason('hashtag', open), null);
});

test('every block reason has page copy and buttons', () => {
  for (const r of ['shorts', 'channelShorts', 'explore', 'hashtag', 'limit']) {
    assert.ok(BLOCK_COPY[r] && BLOCK_COPY[r].title && BLOCK_COPY[r].body, r);
    assert.ok(Array.isArray(site.buttons(r, { pathname: '/@someone/shorts' })), r);
  }
  assert.deepEqual(site.buttons('channelShorts', { pathname: '/@someone/shorts' })[0],
    { label: 'Open channel', path: '/@someone', primary: true });
  assert.equal(site.buttons('channelShorts', { pathname: '/channel/UC123/shorts' })[0].path, '/channel/UC123');
});

test('redirectFor: Subscriptions mode and Shorts in the normal player, never loops', () => {
  const loc = (pathname, search = '') => ({ pathname, search });
  const subs = normalize({ ytHomeFeed: 'subscriptions' });
  assert.equal(redirectFor('home', loc('/'), subs), '/feed/subscriptions');
  assert.equal(redirectFor('subscriptions', loc('/feed/subscriptions'), subs), null);
  assert.equal(redirectFor('home', loc('/'), normalize({ ytHomeFeed: 'hide' })), null);

  const s = normalize(DEFAULTS);
  assert.equal(redirectFor('shorts', loc('/shorts/abc_DEF-123'), s), '/watch?v=abc_DEF-123');
  assert.equal(redirectFor('shorts', loc('/shorts/'), s), null, 'waits until YouTube adds the id');
  assert.equal(redirectFor('watch', loc('/watch', '?v=abc'), s), null);
  assert.equal(redirectFor('shorts', loc('/shorts/abc'), normalize({ ytShorts: 'show' })), null);
  assert.equal(redirectFor('shorts', loc('/shorts/abc'), normalize({ ytShorts: 'block' })), null);
});

test('shortId only accepts video ids', () => {
  assert.equal(shortId('/shorts/abc_DEF-123'), 'abc_DEF-123');
  assert.equal(shortId('/shorts/'), '');
  assert.equal(shortId('/shorts/a"b<c'), '');
});

test('after the daily limit only account pages stay open', () => {
  assert.equal(openAfterLimit('other'), true);
  for (const p of ['home', 'subscriptions', 'watch', 'search', 'shorts', 'channel', 'playlist']) {
    assert.equal(openAfterLimit(p), false, p);
  }
});

test('calm card only over a hidden home page', () => {
  assert.ok(site.calm('home', normalize(DEFAULTS)));
  assert.equal(site.calm('home', normalize({ ytHomeFeed: 'show' })), null);
  assert.equal(site.calm('watch', normalize(DEFAULTS)), null);
  assert.equal(site.calmPausesMedia, false, 'the mini player keeps playing');
});
