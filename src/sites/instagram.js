/*
 * Instagram: page rules keyed on the address, and what the shared core needs to
 * know about the site. The address rules do not depend on Instagram's page
 * layout, so they keep working when the site's design changes.
 */
(function (root) {
  'use strict';

  // First path segments that are Instagram sections, not usernames.
  const RESERVED = new Set([
    'reels', 'reel', 'explore', 'stories', 'p', 'tv', 'direct', 'accounts', 'about',
    'legal', 'web', 'emails', 'challenge', 'api', 'graphql', 'ar', 'create', 'session',
    'privacy', 'developer', 'oauth', 'static', 'data', 'nametag', 'topics',
    'your_activity', 'notifications', 'lite', 'download', 'qr', 'threads', 'meta',
  ]);

  /**
   * Classifies an Instagram path:
   * home | reels-feed | reel | explore | explore-tag | search | people | explore-other |
   * stories | post | direct | profile | profile-reels | other
   */
  function classifyPath(pathname) {
    const segs = String(pathname || '/').split('/').filter(Boolean);
    if (segs.length === 0) return 'home';
    const s0 = segs[0].toLowerCase();
    const s1 = (segs[1] || '').toLowerCase();

    switch (s0) {
      case 'reels': return 'reels-feed';       // /reels/ and /reels/<code>/ (the endless tab)
      case 'reel': return 'reel';              // /reel/<code>/ (one reel from a link)
      case 'explore':
        if (!s1) return 'explore';
        if (s1 === 'tags' || s1 === 'locations') return 'explore-tag';
        if (s1 === 'search') return 'search';
        if (s1 === 'people') return 'people';
        return 'explore-other';
      case 'stories': return 'stories';        // /stories/<user>/<id>/ and /stories/highlights/<id>/
      case 'p':
      case 'tv': return 'post';
      case 'direct': return 'direct';
      default:
        if (RESERVED.has(s0)) return 'other';
        if (s1 === 'reels') return 'profile-reels';
        if (s1 === 'reel') return 'reel';      // /<user>/reel/<code>/
        if (s1 === 'p') return 'post';         // /<user>/p/<code>/
        return 'profile';
    }
  }

  /** Why this page is blocked, or null. Assumes KATY is active here. */
  function blockReason(page, s) {
    switch (page) {
      case 'reels-feed': return s.blockReelsFeed ? 'reels' : null;
      case 'reel': return s.blockSingleReels ? 'reel' : null;
      case 'explore': return s.blockExplore ? 'explore' : null;
      case 'explore-tag': return s.blockTagPages ? 'tags' : null;
      case 'stories': return s.blockStories ? 'stories' : null;
      case 'profile-reels': return s.hideProfileReelsTab ? 'profileReels' : null;
      default: return null;
    }
  }

  /** Pages that stay open after the daily limit: Messages, and account/login pages. */
  function openAfterLimit(page) {
    return page === 'direct' || page === 'other';
  }

  /** Address to switch to, or null. Only "Following only" redirects. */
  function redirectFor(page, loc, s) {
    if (page !== 'home' || s.homeFeed !== 'following') return null;
    const params = new URLSearchParams((loc && loc.search) || '');
    if (params.has('variant')) return null; // already on a chosen feed; never loop
    return '/?variant=following';
  }

  const BLOCK_COPY = {
    reels: { title: 'Reels are switched off', body: 'The endless Reels scroll is blocked.' },
    reel: { title: 'Reels from links are switched off', body: 'You chose to block single reels too.' },
    explore: { title: 'Explore is switched off', body: 'Search still works from the menu.' },
    tags: { title: 'Hashtag and place pages are switched off', body: 'These grids never end, so they are blocked.' },
    stories: { title: 'Stories are switched off', body: 'Opening stories and highlights is blocked.' },
    profileReels: { title: 'Profile reels are switched off', body: 'Posts on this profile are still one tap away.' },
    limit: { title: 'That’s your Instagram for today', body: 'You reached your daily limit. Messages still work.' },
  };

  const MESSAGES = '/direct/inbox/';

  /** Buttons on a block screen (the core adds "Go back" first). */
  function buttons(reason, loc) {
    if (reason === 'limit') return [{ label: 'Messages', path: MESSAGES, primary: true }];
    const first = reason === 'profileReels'
      ? { label: 'Open profile', path: '/' + String(loc.pathname).split('/').filter(Boolean)[0] + '/', primary: true }
      : { label: 'Home', path: '/', primary: true };
    return [first, { label: 'Messages', path: MESSAGES }];
  }

  /** The card over a hidden home feed, or null. */
  function calm(page, s) {
    if (page !== 'home' || s.homeFeed !== 'hide') return null;
    return {
      title: 'Your feed is hidden',
      body: 'Here for something specific? Search, Messages and your profile are still in the menu.',
      buttons: [{ label: 'Messages', path: MESSAGES, primary: true }],
    };
  }

  /** For the popup's "This tab" check. */
  function report(doc) {
    const detect = root.KF.instagramDetect;
    detect.scan(doc);
    const found = {
      main: !!doc.querySelector('main'),
      posts: doc.querySelectorAll('main article').length,
      reelsButton: doc.querySelectorAll('a[href="/reels/"]').length,
      exploreButton: doc.querySelectorAll('a[href="/explore/"]').length,
      threadsButton: doc.querySelectorAll('a[href*="threads.net"], a[href*="threads.com"]').length,
    };
    const tagged = detect.counts(doc);
    const names = {
      sponsored: 'Sponsored posts', suggested: 'Suggested posts', video: 'Video posts',
      stories: 'Stories bar', accounts: 'Account suggestions', more: '“More posts from” grid',
    };
    const items = [
      ['Main column', found.main ? 'found' : 'not found', found.main],
      ['Posts on the page', String(found.posts)],
      ['Reels button', found.reelsButton ? 'found' : 'not found', found.reelsButton > 0],
      ['Explore button', found.exploreButton ? 'found' : 'not found', found.exploreButton > 0],
    ];
    for (const [k, name] of Object.entries(names)) if (tagged[k]) items.push([name, 'marked ×' + tagged[k], true]);
    return { found, tagged, items, marked: Object.values(tagged).reduce((a, b) => a + b, 0) };
  }

  const PAGE_NAMES = {
    home: 'Home', 'reels-feed': 'Reels tab', reel: 'A single reel', explore: 'Explore',
    'explore-tag': 'Hashtag or place page', search: 'Search', people: 'Suggested people',
    'explore-other': 'Explore', stories: 'Stories', post: 'A post', direct: 'Messages',
    profile: 'A profile', 'profile-reels': 'Profile reels', other: 'Other page',
  };

  const site = {
    id: 'instagram',
    PAGE_NAMES,
    classify: (loc) => classifyPath(loc.pathname),
    blockReason,
    redirectFor,
    openAfterLimit,
    copy: BLOCK_COPY,
    buttons,
    calm,
    calmPausesMedia: true, // nothing should play under the card on Instagram's home
    scan: (doc) => root.KF.instagramDetect && root.KF.instagramDetect.scan(doc),
    report,
  };

  const api = { classifyPath, blockReason, redirectFor, openAfterLimit, BLOCK_COPY, PAGE_NAMES, site };
  root.KF = root.KF || {};
  root.KF.sites = Object.assign(root.KF.sites || {}, { instagram: site });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
