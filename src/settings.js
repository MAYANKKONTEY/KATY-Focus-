/*
 * Shared settings: the sites, defaults, validation, presets and the option list
 * shown in the popup, settings page and welcome page. Loaded by both content
 * scripts, every extension page, the service worker and the unit tests.
 */
(function (root) {
  'use strict';

  const LIMIT_CHOICES = [0, 10, 15, 20, 30, 45, 60, 90, 120]; // minutes a day; 0 = no limit
  const PAUSE_CHOICES = [5, 15, 60]; // minutes
  const OPEN_PASS_MINUTES = 5; // "Open for 5 min" on a block screen
  const OPEN_WAIT_SECONDS = 10; // …after waiting this long

  /**
   * The sites KATY works on. Settings for Instagram keep their 0.2 names;
   * YouTube settings start with "yt".
   */
  const SITES = Object.freeze({
    instagram: Object.freeze({
      id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/',
      hosts: ['www.instagram.com', 'instagram.com'],
      tabPatterns: ['https://www.instagram.com/*', 'https://instagram.com/*'],
      onKey: 'instagramOn', limitKey: 'dailyLimitMinutes',
    }),
    youtube: Object.freeze({
      id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/',
      hosts: ['www.youtube.com'],
      tabPatterns: ['https://www.youtube.com/*'],
      onKey: 'youtubeOn', limitKey: 'ytDailyLimitMinutes',
    }),
  });
  const SITE_IDS = Object.keys(SITES);

  const DEFAULTS = Object.freeze({
    enabled: true,
    pausedUntil: 0,
    instagramOn: true,
    youtubeOn: true,

    // ----- Instagram -----
    homeFeed: 'hide',
    hideStoriesTray: false,
    hideSuggestedPosts: true,
    hideSponsored: true,
    hideFeedVideos: false,
    hideSuggestedAccounts: true,
    blockReelsFeed: true,
    hideReelsButton: true,
    blockSingleReels: false,
    hideProfileReelsTab: false,
    blockExplore: true,
    hideExploreButton: true,
    blockTagPages: false,
    blockStories: false,
    hideMorePosts: true,
    hideThreadsButton: false,
    dailyLimitMinutes: 0,
    grayscale: false,

    // ----- YouTube -----
    ytHomeFeed: 'hide',
    ytShorts: 'watch',
    ytHideShorts: true,
    ytHideRelated: true,
    ytHideEndScreen: true,
    ytNoAutoplay: true,
    ytHideComments: false,
    ytHideLiveChat: false,
    ytBlockExplore: true,
    ytHideExploreSection: true,
    ytHideNotifications: false,
    ytDailyLimitMinutes: 0,
    ytGrayscale: false,

    // ----- Both -----
    allowOpenAnyway: true,
  });

  /*
   * site:        'instagram' | 'youtube' | 'all'
   * type:        'switch' (default) | 'mode' | 'limit'
   * modes:       for type 'mode': [value, button label] pairs
   * css:         the value is put on <html> as an attribute while active (the site's CSS does the work)
   * reliability: 'solid'       – keyed on the page address, a link address or a named page element.
   *              'best-effort' – reads the page layout or English wording; may stop working
   *                              when the site changes.
   */
  const FEATURES = [
    // ----- Instagram -----
    { site: 'instagram', group: 'Home', key: 'homeFeed', type: 'mode', css: true,
      modes: [['hide', 'Hide'], ['following', 'Following'], ['show', 'Show']],
      label: 'Home feed', help: 'Hide the feed, show only accounts you follow, or leave it.', reliability: 'solid' },
    { site: 'instagram', group: 'Home', key: 'hideStoriesTray', css: true, label: 'Hide the stories bar',
      help: 'The row of story circles above the feed.', reliability: 'best-effort' },
    { site: 'instagram', group: 'Home', key: 'hideSuggestedPosts', css: true, label: 'Hide suggested posts',
      help: 'Posts from accounts you don’t follow.', reliability: 'best-effort' },
    { site: 'instagram', group: 'Home', key: 'hideSponsored', css: true, label: 'Hide sponsored posts',
      help: 'Ads in the feed.', reliability: 'best-effort' },
    { site: 'instagram', group: 'Home', key: 'hideFeedVideos', css: true, label: 'Hide videos and reels in the feed',
      help: 'Any feed post with a video in it.', reliability: 'best-effort' },
    { site: 'instagram', group: 'Home', key: 'hideSuggestedAccounts', css: true, label: 'Hide “Suggested for you” accounts',
      help: 'The follow suggestions beside and inside the feed.', reliability: 'best-effort' },

    { site: 'instagram', group: 'Reels', key: 'blockReelsFeed', label: 'Block the Reels tab',
      help: 'The endless Reels scroll.', reliability: 'solid' },
    { site: 'instagram', group: 'Reels', key: 'hideReelsButton', css: true, label: 'Hide the Reels button',
      help: 'The Reels link in Instagram’s menu.', reliability: 'solid' },
    { site: 'instagram', group: 'Reels', key: 'blockSingleReels', label: 'Block reels opened from links',
      help: 'Off: a reel someone sends you still opens.', reliability: 'solid' },
    { site: 'instagram', group: 'Reels', key: 'hideProfileReelsTab', css: true, label: 'Hide Reels on profiles',
      help: 'The Reels tab on people’s profiles.', reliability: 'solid' },

    { site: 'instagram', group: 'Explore', key: 'blockExplore', label: 'Block the Explore grid',
      help: 'Search still works.', reliability: 'solid' },
    { site: 'instagram', group: 'Explore', key: 'hideExploreButton', css: true, label: 'Hide the Explore button',
      help: 'The Explore link in Instagram’s menu.', reliability: 'solid' },
    { site: 'instagram', group: 'Explore', key: 'blockTagPages', label: 'Block hashtag and place pages',
      help: 'Endless grids for a #tag or a location.', reliability: 'solid' },

    { site: 'instagram', group: 'More', key: 'blockStories', label: 'Block stories',
      help: 'Opening any story or highlight.', reliability: 'solid' },
    { site: 'instagram', group: 'More', key: 'hideMorePosts', css: true, label: 'Hide “More posts from …”',
      help: 'The grid under a post you opened.', reliability: 'best-effort' },
    { site: 'instagram', group: 'More', key: 'hideThreadsButton', css: true, label: 'Hide the Threads link',
      help: 'The Threads shortcut in Instagram’s menu.', reliability: 'solid' },

    { site: 'instagram', group: 'Habits', key: 'dailyLimitMinutes', type: 'limit', label: 'Daily limit',
      help: 'After this much Instagram in a day, only Messages stay open.', reliability: 'solid' },
    { site: 'instagram', group: 'Habits', key: 'grayscale', css: true, label: 'Grey mode',
      help: 'Instagram in black and white, so it pulls at you less.', reliability: 'solid' },

    // ----- YouTube -----
    { site: 'youtube', group: 'Home', key: 'ytHomeFeed', type: 'mode', css: true,
      modes: [['hide', 'Hide'], ['subscriptions', 'Subscriptions'], ['show', 'Show']],
      label: 'Home page', help: 'Hide the recommended videos, open Subscriptions instead, or leave it.', reliability: 'solid' },
    { site: 'youtube', group: 'Home', key: 'ytHideExploreSection', css: true, label: 'Hide “Explore” in the menu',
      help: 'The Music, Live, Gaming and other topic links in the side menu.', reliability: 'solid' },
    { site: 'youtube', group: 'Home', key: 'ytBlockExplore', label: 'Block topic and #hashtag pages',
      help: 'Gaming, Trending, Explore and #hashtag pages.', reliability: 'solid' },

    { site: 'youtube', group: 'Shorts', key: 'ytShorts', type: 'mode',
      modes: [['block', 'Block'], ['watch', 'Normal player'], ['show', 'Show']],
      label: 'Opening a Short', shortLabel: 'Shorts',
      help: 'Normal player: a Short opens as a regular video, with no swiping to the next one.', reliability: 'solid' },
    { site: 'youtube', group: 'Shorts', key: 'ytHideShorts', css: true, label: 'Hide Shorts everywhere else',
      help: 'The Shorts button, Shorts shelves, Shorts in search and the Shorts tab on channels.', reliability: 'solid' },

    { site: 'youtube', group: 'Watching', key: 'ytHideRelated', css: true, label: 'Hide related videos',
      help: 'The column of suggestions next to a video. Playlists stay.', reliability: 'solid' },
    { site: 'youtube', group: 'Watching', key: 'ytHideEndScreen', css: true, label: 'Hide end-screen videos',
      help: 'The video cards at the end of a video and the “More videos” grid in full screen.', reliability: 'solid' },
    { site: 'youtube', group: 'Watching', key: 'ytNoAutoplay', label: 'Turn off autoplay',
      help: 'Switches off YouTube’s own Autoplay, so the next video does not start by itself.', reliability: 'best-effort' },
    { site: 'youtube', group: 'Watching', key: 'ytHideComments', css: true, label: 'Hide comments',
      help: 'The comments under a video.', reliability: 'solid' },
    { site: 'youtube', group: 'Watching', key: 'ytHideLiveChat', css: true, label: 'Hide live chat',
      help: 'The chat next to live streams and premieres.', reliability: 'solid' },

    { site: 'youtube', group: 'More', key: 'ytHideNotifications', css: true, label: 'Hide the notification bell',
      help: 'The bell at the top, with its unread count.', reliability: 'solid' },

    { site: 'youtube', group: 'Habits', key: 'ytDailyLimitMinutes', type: 'limit', label: 'Daily limit',
      help: 'After this much YouTube in a day, YouTube closes until midnight.', reliability: 'solid' },
    { site: 'youtube', group: 'Habits', key: 'ytGrayscale', css: true, label: 'Grey thumbnails',
      help: 'Video thumbnails in black and white. The video you watch keeps its colours.', reliability: 'solid' },

    // ----- Both -----
    { site: 'all', group: 'Block screens', key: 'allowOpenAnyway', label: 'Offer “Open for 5 min”',
      help: 'Block screens offer a 5-minute pass after a 10-second wait.', reliability: 'solid' },
  ];

  const FEATURE = Object.fromEntries(FEATURES.map((f) => [f.key, f]));
  const LIMIT_KEYS = FEATURES.filter((f) => f.type === 'limit').map((f) => f.key);

  /** Keys that become attributes on <html> on that site (its CSS file does the work). */
  function attrKeys(site) {
    return FEATURES.filter((f) => f.css && f.site === site).map((f) => f.key);
  }

  /** Keys a preset sets: every option except on/off, pause and the daily limits. */
  const PRESET_KEYS = FEATURES.map((f) => f.key).filter((k) => !LIMIT_KEYS.includes(k));

  const PRESETS = {
    gentle: {
      label: 'Gentle',
      blurb: 'Feeds show only people you follow. Ads, suggestions and autoplay go. Reels, Shorts and Explore stay.',
      short: 'Only people you follow. Reels and Shorts stay.',
      values: {
        homeFeed: 'following', hideStoriesTray: false, hideSuggestedPosts: true, hideSponsored: true,
        hideFeedVideos: false, hideSuggestedAccounts: true, blockReelsFeed: false, hideReelsButton: false,
        blockSingleReels: false, hideProfileReelsTab: false, blockExplore: false, hideExploreButton: false,
        blockTagPages: false, blockStories: false, hideMorePosts: true, hideThreadsButton: false,
        grayscale: false,
        ytHomeFeed: 'subscriptions', ytShorts: 'show', ytHideShorts: false, ytHideRelated: false,
        ytHideEndScreen: true, ytNoAutoplay: true, ytHideComments: false, ytHideLiveChat: false,
        ytBlockExplore: false, ytHideExploreSection: false, ytHideNotifications: false, ytGrayscale: false,
        allowOpenAnyway: true,
      },
    },
    focused: {
      label: 'Focused',
      blurb: 'No feeds, Reels, Shorts, Explore or related videos. Messages, search, subscriptions and links still work.',
      short: 'No feeds, Reels, Shorts or related videos.',
      values: Object.fromEntries(PRESET_KEYS.map((k) => [k, DEFAULTS[k]])),
    },
    strict: {
      label: 'Strict',
      blurb: 'Everything optional is blocked, in grey, with no “Open for 5 min”. Messages and search stay.',
      short: 'Everything optional blocked, in grey.',
      values: {
        homeFeed: 'hide', hideStoriesTray: true, hideSuggestedPosts: true, hideSponsored: true,
        hideFeedVideos: true, hideSuggestedAccounts: true, blockReelsFeed: true, hideReelsButton: true,
        blockSingleReels: true, hideProfileReelsTab: true, blockExplore: true, hideExploreButton: true,
        blockTagPages: true, blockStories: true, hideMorePosts: true, hideThreadsButton: true,
        grayscale: true,
        ytHomeFeed: 'hide', ytShorts: 'block', ytHideShorts: true, ytHideRelated: true,
        ytHideEndScreen: true, ytNoAutoplay: true, ytHideComments: true, ytHideLiveChat: true,
        ytBlockExplore: true, ytHideExploreSection: true, ytHideNotifications: true, ytGrayscale: true,
        allowOpenAnyway: false,
      },
    },
  };

  /** Returns a complete, valid settings object; unknown keys are dropped. */
  function normalize(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    for (const [key, def] of Object.entries(DEFAULTS)) {
      const v = input[key];
      const f = FEATURE[key];
      if (key === 'pausedUntil') {
        out[key] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
      } else if (f && f.type === 'mode') {
        out[key] = f.modes.some(([m]) => m === v) ? v : def;
      } else if (f && f.type === 'limit') {
        out[key] = LIMIT_CHOICES.includes(v) ? v : def;
      } else {
        out[key] = typeof v === 'boolean' ? v : def;
      }
    }
    return out;
  }

  /** True when KATY should be hiding things right now (on one site, if given). */
  function isActive(settings, now, site) {
    const s = normalize(settings);
    if (!s.enabled || s.pausedUntil > (now ?? Date.now())) return false;
    return site ? s[SITES[site].onKey] : true;
  }

  /** 'gentle' | 'focused' | 'strict' | 'custom' */
  function presetOf(settings) {
    const s = normalize(settings);
    for (const [name, p] of Object.entries(PRESETS)) {
      if (PRESET_KEYS.every((k) => s[k] === p.values[k])) return name;
    }
    return 'custom';
  }

  /** hideStoriesTray -> data-kf-hide-stories-tray, ytHideShorts -> data-kf-yt-hide-shorts */
  function attrName(key) {
    return 'data-kf-' + key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  }

  /** 'instagram' | 'youtube' | null for a page address. */
  function siteOf(url) {
    let host;
    try { host = new URL(url).hostname; } catch (_) { return null; }
    return SITE_IDS.find((id) => SITES[id].hosts.includes(host)) || null;
  }

  /** Local calendar day, e.g. 2026-12-13 (usage resets at local midnight). */
  function dayKey(date) {
    const d = date || new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function count(v) {
    return Number.isFinite(v) && v > 0 ? v : 0;
  }

  /**
   * Today's usage, per site: { day, instagram: { seconds, blocks }, youtube: { … } }.
   * A record from another day starts fresh. A 0.2 record ({ day, seconds, blocks })
   * was Instagram only.
   */
  function todayUsage(stored, date) {
    const day = dayKey(date);
    const u = stored && typeof stored === 'object' && stored.day === day ? stored : {};
    const out = { day };
    for (const id of SITE_IDS) {
      let rec = u[id] && typeof u[id] === 'object' ? u[id] : {};
      if (id === 'instagram' && !u.instagram && ('seconds' in u || 'blocks' in u)) rec = u;
      out[id] = { seconds: count(rec.seconds), blocks: count(rec.blocks) };
    }
    return out;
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
    SITES, SITE_IDS, DEFAULTS, FEATURES, FEATURE, PRESET_KEYS, PRESETS, LIMIT_CHOICES, LIMIT_KEYS,
    PAUSE_CHOICES, OPEN_PASS_MINUTES, OPEN_WAIT_SECONDS,
    normalize, isActive, presetOf, attrKeys, attrName, siteOf, dayKey, todayUsage, formatDuration,
  };
  root.KF = Object.assign(root.KF || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
