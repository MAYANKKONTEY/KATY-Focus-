/*
 * Page rules keyed on the address only. These do not depend on Instagram's
 * page layout, so they keep working when the site's design changes.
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

  /** Why this page is blocked, or null. Assumes the extension is active. */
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
  function redirectFor(page, search, s) {
    if (page !== 'home' || s.homeFeed !== 'following') return null;
    const params = new URLSearchParams(search || '');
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

  const api = { classifyPath, blockReason, redirectFor, openAfterLimit, BLOCK_COPY };
  root.KF = Object.assign(root.KF || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
