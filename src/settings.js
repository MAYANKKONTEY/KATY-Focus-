/*
 * Shared settings: defaults, validation, presets and the option list shown in
 * the popup, settings page and welcome page. Loaded by the content script,
 * every extension page, the service worker and the unit tests.
 */
(function (root) {
  'use strict';

  const HOME_FEED_MODES = ['show', 'following', 'hide'];
  const LIMIT_CHOICES = [0, 10, 15, 20, 30, 45, 60, 90, 120]; // minutes a day; 0 = no limit
  const PAUSE_CHOICES = [5, 15, 60]; // minutes
  const OPEN_PASS_MINUTES = 5; // "Open for 5 min" on a block screen
  const OPEN_WAIT_SECONDS = 10; // …after waiting this long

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

    // More
    blockStories: false,
    hideMorePosts: true,
    hideThreadsButton: false,

    // Habits
    dailyLimitMinutes: 0,
    grayscale: false,
    allowOpenAnyway: true,
  });

  /*
   * reliability:
   *   'solid'       – keyed on the page address or a link address; unlikely to break.
   *   'best-effort' – depends on Instagram's page layout or English wording; may break
   *                   when Instagram changes its site.
   * type: 'switch' (default) | 'mode' (home feed) | 'limit' (daily minutes)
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

    { group: 'Habits', key: 'dailyLimitMinutes', type: 'limit', label: 'Daily limit',
      help: 'After this much Instagram in a day, only Messages stay open.', reliability: 'solid' },
    { group: 'Habits', key: 'grayscale', label: 'Grey mode',
      help: 'Instagram in black and white, so it pulls at you less.', reliability: 'solid' },
    { group: 'Habits', key: 'allowOpenAnyway', label: 'Offer “Open for 5 min”',
      help: 'Block screens offer a 5-minute pass after a 10-second wait.', reliability: 'solid' },
  ];

  /** Keys that become attributes on <html> (content.css does the work). */
  const ATTR_KEYS = Object.keys(DEFAULTS).filter((k) => k.startsWith('hide') || k === 'grayscale');

  /** Keys a preset sets: every option except on/off, pause and the daily limit. */
  const PRESET_KEYS = FEATURES.map((f) => f.key).filter((k) => k !== 'dailyLimitMinutes');

  const PRESETS = {
    gentle: {
      label: 'Gentle',
      blurb: 'Ads and suggestions go. Feed shows only people you follow. Reels and Explore stay.',
      values: {
        homeFeed: 'following', hideStoriesTray: false, hideSuggestedPosts: true, hideSponsored: true,
        hideFeedVideos: false, hideSuggestedAccounts: true, blockReelsFeed: false, hideReelsButton: false,
        blockSingleReels: false, hideProfileReelsTab: false, blockExplore: false, hideExploreButton: false,
        blockTagPages: false, blockStories: false, hideMorePosts: true, hideThreadsButton: false,
        grayscale: false, allowOpenAnyway: true,
      },
    },
    focused: {
      label: 'Focused',
      blurb: 'No feed, Reels or Explore. Messages, search, profiles and shared posts stay.',
      values: Object.fromEntries(PRESET_KEYS.map((k) => [k, DEFAULTS[k]])),
    },
    strict: {
      label: 'Strict',
      blurb: 'Everything optional is blocked, in grey, with no “Open for 5 min”. Messages stay.',
      values: {
        homeFeed: 'hide', hideStoriesTray: true, hideSuggestedPosts: true, hideSponsored: true,
        hideFeedVideos: true, hideSuggestedAccounts: true, blockReelsFeed: true, hideReelsButton: true,
        blockSingleReels: true, hideProfileReelsTab: true, blockExplore: true, hideExploreButton: true,
        blockTagPages: true, blockStories: true, hideMorePosts: true, hideThreadsButton: true,
        grayscale: true, allowOpenAnyway: false,
      },
    },
  };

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
      } else if (key === 'dailyLimitMinutes') {
        out[key] = LIMIT_CHOICES.includes(v) ? v : def;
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

  /** 'gentle' | 'focused' | 'strict' | 'custom' */
  function presetOf(settings) {
    const s = normalize(settings);
    for (const [name, p] of Object.entries(PRESETS)) {
      if (PRESET_KEYS.every((k) => s[k] === p.values[k])) return name;
    }
    return 'custom';
  }

  /** hideStoriesTray -> data-kf-hide-stories-tray */
  function attrName(key) {
    return 'data-kf-' + key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  }

  /** Local calendar day, e.g. 2026-12-13 (usage resets at local midnight). */
  function dayKey(date) {
    const d = date || new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /** Today's usage record, or a fresh one if the stored one is from another day. */
  function todayUsage(stored, date) {
    const day = dayKey(date);
    const u = stored && typeof stored === 'object' ? stored : {};
    if (u.day !== day) return { day, seconds: 0, blocks: 0 };
    return {
      day,
      seconds: Number.isFinite(u.seconds) && u.seconds > 0 ? u.seconds : 0,
      blocks: Number.isFinite(u.blocks) && u.blocks > 0 ? u.blocks : 0,
    };
  }

  /** "45 s", "12 min", "1 h 5 min" */
  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(seconds));
    if (s < 60) return s + ' s';
    const m = Math.floor(s / 60);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    return h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }

  const api = {
    DEFAULTS, FEATURES, ATTR_KEYS, PRESET_KEYS, PRESETS, HOME_FEED_MODES, LIMIT_CHOICES,
    PAUSE_CHOICES, OPEN_PASS_MINUTES, OPEN_WAIT_SECONDS,
    normalize, isActive, presetOf, attrName, dayKey, todayUsage, formatDuration,
  };
  root.KF = Object.assign(root.KF || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
