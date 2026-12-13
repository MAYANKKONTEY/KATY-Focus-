/*
 * Shared settings: defaults, validation and the feature list shown in the popup.
 * Loaded by the content script, the popup, the service worker and the unit tests.
 */
(function (root) {
  'use strict';

  const HOME_FEED_MODES = ['show', 'following', 'hide'];

  const DEFAULTS = Object.freeze({
    enabled: true,
    pausedUntil: 0,

    // Home
    homeFeed: 'hide',
    hideStoriesTray: false,
    hideSuggestedPosts: true,
    hideSponsored: true,
    hideFeedVideos: false,
    hideSuggestedAccounts: true,

    // Reels
    blockReelsFeed: true,
    hideReelsButton: true,
    blockSingleReels: false,
    hideProfileReelsTab: false,

    // Explore
    blockExplore: true,
    hideExploreButton: true,
    blockTagPages: false,

    // Stories, posts, other
    blockStories: false,
    hideMorePosts: true,
    hideThreadsButton: false,
  });

  /*
   * reliability:
   *   'solid'       – keyed on the page address or a link address; unlikely to break.
   *   'best-effort' – depends on Instagram's page layout or English wording; may break
   *                   when Instagram changes its site.
   */
  const FEATURES = [
    { group: 'Home', key: 'homeFeed', type: 'mode', label: 'Home feed',
      help: 'Hide the feed, show only accounts you follow, or leave it.', reliability: 'solid' },
    { group: 'Home', key: 'hideStoriesTray', label: 'Hide the stories bar',
      help: 'The row of story circles above the feed.', reliability: 'best-effort' },
    { group: 'Home', key: 'hideSuggestedPosts', label: 'Hide suggested posts',
      help: 'Posts from accounts you don’t follow.', reliability: 'best-effort' },
    { group: 'Home', key: 'hideSponsored', label: 'Hide sponsored posts',
      help: 'Ads in the feed.', reliability: 'best-effort' },
    { group: 'Home', key: 'hideFeedVideos', label: 'Hide videos and reels in the feed',
      help: 'Any feed post with a video in it.', reliability: 'best-effort' },
    { group: 'Home', key: 'hideSuggestedAccounts', label: 'Hide “Suggested for you” accounts',
      help: 'The follow suggestions beside and inside the feed.', reliability: 'best-effort' },

    { group: 'Reels', key: 'blockReelsFeed', label: 'Block the Reels tab',
      help: 'The endless Reels scroll.', reliability: 'solid' },
    { group: 'Reels', key: 'hideReelsButton', label: 'Hide the Reels button',
      help: 'The Reels link in Instagram’s menu.', reliability: 'solid' },
    { group: 'Reels', key: 'blockSingleReels', label: 'Block reels opened from links',
      help: 'Off: a reel someone sends you still opens.', reliability: 'solid' },
    { group: 'Reels', key: 'hideProfileReelsTab', label: 'Hide Reels on profiles',
      help: 'The Reels tab on people’s profiles.', reliability: 'solid' },

    { group: 'Explore', key: 'blockExplore', label: 'Block the Explore grid',
      help: 'Search still works.', reliability: 'solid' },
    { group: 'Explore', key: 'hideExploreButton', label: 'Hide the Explore button',
      help: 'The Explore link in Instagram’s menu.', reliability: 'solid' },
    { group: 'Explore', key: 'blockTagPages', label: 'Block hashtag and place pages',
      help: 'Endless grids for a #tag or a location.', reliability: 'solid' },

    { group: 'More', key: 'blockStories', label: 'Block stories',
      help: 'Opening any story or highlight.', reliability: 'solid' },
    { group: 'More', key: 'hideMorePosts', label: 'Hide “More posts from …”',
      help: 'The grid under a post you opened.', reliability: 'best-effort' },
    { group: 'More', key: 'hideThreadsButton', label: 'Hide the Threads link',
      help: 'The Threads shortcut in Instagram’s menu.', reliability: 'solid' },
  ];

  /** Keys that become attributes on <html> (CSS does the hiding). */
  const HIDE_KEYS = Object.keys(DEFAULTS).filter((k) => k.startsWith('hide'));

  /** Returns a complete, valid settings object; unknown keys are dropped. */
  function normalize(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    for (const [key, def] of Object.entries(DEFAULTS)) {
      const v = input[key];
      if (key === 'homeFeed') {
        out[key] = HOME_FEED_MODES.includes(v) ? v : def;
      } else if (key === 'pausedUntil') {
        out[key] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
      } else {
        out[key] = typeof v === 'boolean' ? v : def;
      }
    }
    return out;
  }

  /** True when the extension should be hiding things right now. */
  function isActive(settings, now) {
    const s = normalize(settings);
    return s.enabled && !(s.pausedUntil > (now ?? Date.now()));
  }

  /** hideStoriesTray -> data-kf-hide-stories-tray */
  function attrName(key) {
    return 'data-kf-' + key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  }

  const api = { DEFAULTS, FEATURES, HIDE_KEYS, HOME_FEED_MODES, normalize, isActive, attrName };
  root.KF = Object.assign(root.KF || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
