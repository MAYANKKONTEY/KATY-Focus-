/*
 * YouTube: page rules keyed on the address, best-effort marking, and what the
 * shared core needs to know about the site.
 *
 * Element and class names used here and in youtube.css were checked against
 * YouTube's own page and scripts (December 2026): ytd-browse[page-subtype],
 * ytd-rich-grid-renderer, ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer,
 * grid-shelf-view-model, ytm-shorts-lockup-view-model, #secondary-inner > #related,
 * ytd-watch-next-secondary-results-renderer, ytd-comments#comments, #chat-container,
 * .ytp-autonav-toggle-button, .ytp-ce-element, .html5-endscreen, yt-navigate-finish.
 */
(function (root) {
  'use strict';

  const TAG_ATTR = 'data-kf-tag';
  const SUBSCRIPTIONS = '/feed/subscriptions';
  const LIBRARY = new Set(['history', 'you', 'library', 'playlists', 'downloads', 'channels', 'clips', 'courses']);
  const TOPIC_FEEDS = new Set(['trending', 'explore', 'storefront']);

  /**
   * Classifies a YouTube path:
   * home | subscriptions | shorts | watch | search | playlist | library | explore | hashtag |
   * channel | channel-shorts | post | feed-other | other
   */
  function classifyPath(pathname) {
    const segs = String(pathname || '/').split('/').filter(Boolean);
    if (segs.length === 0) return 'home';
    const s0 = segs[0].toLowerCase();
    const s1 = (segs[1] || '').toLowerCase();

    if (s0.startsWith('@')) return s1 === 'shorts' ? 'channel-shorts' : 'channel';
    switch (s0) {
      case 'shorts': return 'shorts';          // /shorts/<id>, and /shorts/ before YouTube adds the id
      case 'watch': return 'watch';
      case 'live': return s1 ? 'watch' : 'other';
      case 'results': return 'search';
      case 'playlist': return 'playlist';
      case 'gaming': return 'explore';
      case 'hashtag': return 'hashtag';
      case 'post': return 'post';
      case 'channel':
      case 'c':
      case 'user': return (segs[2] || '').toLowerCase() === 'shorts' ? 'channel-shorts' : 'channel';
      case 'feed':
        if (s1 === 'subscriptions') return 'subscriptions';
        if (LIBRARY.has(s1)) return 'library';
        if (TOPIC_FEEDS.has(s1)) return 'explore';
        return 'feed-other';
      default: return 'other';
    }
  }

  /** Why this page is blocked, or null. Assumes KATY is active here. */
  function blockReason(page, s) {
    switch (page) {
      case 'shorts': return s.ytShorts === 'block' ? 'shorts' : null;
      case 'channel-shorts': return s.ytHideShorts ? 'channelShorts' : null;
      case 'explore': return s.ytBlockExplore ? 'explore' : null;
      case 'hashtag': return s.ytBlockExplore ? 'hashtag' : null;
      default: return null;
    }
  }

  /** After the daily limit only account and sign-in pages stay open. */
  function openAfterLimit(page) {
    return page === 'other';
  }

  /** The id in /shorts/<id>, or ''. */
  function shortId(pathname) {
    const id = String(pathname || '').split('/').filter(Boolean)[1] || '';
    return /^[\w-]+$/.test(id) ? id : '';
  }

  /** Address to switch to, or null. */
  function redirectFor(page, loc, s) {
    if (page === 'home' && s.ytHomeFeed === 'subscriptions') return SUBSCRIPTIONS;
    if (page === 'shorts' && s.ytShorts === 'watch') {
      const id = shortId(loc.pathname);
      return id ? '/watch?v=' + id : null;
    }
    return null;
  }

  const BLOCK_COPY = {
    shorts: { title: 'Shorts are switched off', body: 'The endless Shorts scroll is blocked.' },
    channelShorts: { title: 'Shorts are switched off', body: 'This channel’s videos are still one click away.' },
    explore: { title: 'Topic pages are switched off', body: 'Search and your subscriptions still work.' },
    hashtag: { title: 'Hashtag pages are switched off', body: 'These lists never end, so they are blocked.' },
    limit: { title: 'That’s your YouTube for today', body: 'You reached your daily limit. YouTube opens again at midnight.' },
  };

  /** Buttons on a block screen (the core adds "Go back" first). */
  function buttons(reason, loc) {
    if (reason === 'limit') return [];
    if (reason === 'channelShorts') {
      const segs = String(loc.pathname).split('/').filter(Boolean);
      const channel = '/' + segs.slice(0, segs[0].startsWith('@') ? 1 : 2).join('/');
      return [{ label: 'Open channel', path: channel, primary: true }, { label: 'Subscriptions', path: SUBSCRIPTIONS }];
    }
    return [{ label: 'Subscriptions', path: SUBSCRIPTIONS, primary: true }];
  }

  /** The card over the hidden home page, or null. */
  function calm(page, s) {
    if (page !== 'home' || s.ytHomeFeed !== 'hide') return null;
    return {
      title: 'Your recommendations are hidden',
      body: 'Search for what you came for, or open your subscriptions.',
      buttons: [
        { label: 'Subscriptions', path: SUBSCRIPTIONS, primary: true },
        { label: 'Watch later', path: '/playlist?list=WL' },
      ],
    };
  }

  // ---------- best-effort marking ----------

  /**
   * The Shorts button in the full side menu has no link address. It is the entry
   * right after Home in the first menu section; this works in every language.
   */
  function findShortsEntry(doc) {
    const section = doc.querySelector('ytd-guide-renderer ytd-guide-section-renderer');
    if (!section) return null;
    const entries = Array.from(section.querySelectorAll('ytd-guide-entry-renderer'))
      .filter((e) => !e.closest('ytd-guide-collapsible-entry-renderer'));
    const home = entries.findIndex((e) => e.querySelector('a[href="/"]'));
    const next = home >= 0 ? entries[home + 1] : null;
    const link = next && next.querySelector('a');
    return link && !link.hasAttribute('href') ? next : null;
  }

  function setTag(el, on) {
    const has = el.getAttribute(TAG_ATTR) === 'shorts';
    if (on && !has) el.setAttribute(TAG_ATTR, 'shorts');
    if (!on && has) el.removeAttribute(TAG_ATTR);
  }

  let autoplaySwitchedFor = '';

  /** Switches YouTube's Autoplay off once per video (a later manual switch-on is respected). */
  function switchOffAutoplay(doc, page) {
    if (page !== 'watch') return;
    const loc = doc.location;
    const video = new URLSearchParams(loc.search).get('v') || loc.pathname;
    if (video === autoplaySwitchedFor) return;
    const toggle = doc.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]');
    if (!toggle) {
      if (doc.querySelector('.ytp-autonav-toggle-button[aria-checked="false"]')) autoplaySwitchedFor = video;
      return;
    }
    autoplaySwitchedFor = video;
    toggle.click();
  }

  function scan(doc, s, page) {
    const entry = findShortsEntry(doc);
    for (const el of doc.querySelectorAll('[' + TAG_ATTR + '="shorts"]')) if (el !== entry) setTag(el, false);
    if (entry) setTag(entry, true);
    if (s && s.ytNoAutoplay) switchOffAutoplay(doc, page);
  }

  // ---------- "This tab" check ----------

  const SHORTS_SHELVES = 'ytd-reel-shelf-renderer, ytd-rich-shelf-renderer, grid-shelf-view-model, ytd-rich-section-renderer';

  function report(doc) {
    scan(doc, null, null);
    const shelves = Array.from(doc.querySelectorAll(SHORTS_SHELVES))
      .filter((e) => e.querySelector('a[href^="/shorts/"], ytm-shorts-lockup-view-model'));
    const shown = (sel) => Array.from(doc.querySelectorAll(sel)).filter((e) => e.getClientRects().length > 0).length;
    const toggle = doc.querySelector('.ytp-autonav-toggle-button');
    const found = {
      homeGrid: !!doc.querySelector('ytd-browse[page-subtype="home"] ytd-rich-grid-renderer'),
      shortsButtons: doc.querySelectorAll('ytd-mini-guide-entry-renderer a[href^="/shorts"]').length + (findShortsEntry(doc) ? 1 : 0),
      shortsButtonsShown: shown('ytd-mini-guide-entry-renderer a[href^="/shorts"]') + shown('[' + TAG_ATTR + '="shorts"]'),
      shortsShelves: shelves.length,
      shortsShelvesShown: shelves.filter((e) => e.getClientRects().length > 0).length,
      related: !!doc.querySelector('ytd-watch-next-secondary-results-renderer'),
      relatedShown: shown('ytd-watch-next-secondary-results-renderer') > 0,
      comments: !!doc.querySelector('ytd-comments#comments'),
      autoplay: toggle ? (toggle.getAttribute('aria-checked') === 'true' ? 'on' : 'off') : 'not found',
    };
    const items = [
      ['Shorts buttons', found.shortsButtons ? found.shortsButtons + ' found, ' + found.shortsButtonsShown + ' shown' : 'not found',
        found.shortsButtons ? true : undefined],
      ['Shorts shelves', found.shortsShelves + ' found, ' + found.shortsShelvesShown + ' shown'],
    ];
    if (found.related) items.push(['Related videos', found.relatedShown ? 'shown' : 'hidden']);
    if (toggle) items.push(['Autoplay', found.autoplay, found.autoplay === 'off']);
    const marked = (found.shortsButtons - found.shortsButtonsShown) + (found.shortsShelves - found.shortsShelvesShown);
    return { found, items, marked };
  }

  // ---------- listeners ----------

  /** YouTube's own navigation event, and opening Shorts links in the normal player. */
  function install(ctx) {
    root.document.addEventListener('yt-navigate-finish', ctx.checkRoute);
    root.document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!ctx.active() || ctx.settings().ytShorts !== 'watch') return;
      const link = e.target instanceof Element ? e.target.closest('a[href^="/shorts/"]') : null;
      const id = link && shortId(new URL(link.href).pathname);
      if (!id) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      root.location.assign('/watch?v=' + id);
    }, true);
  }

  const PAGE_NAMES = {
    home: 'Home', subscriptions: 'Subscriptions', shorts: 'Shorts', watch: 'A video', search: 'Search',
    playlist: 'A playlist', library: 'You / history', explore: 'A topic page', hashtag: 'A hashtag page',
    channel: 'A channel', 'channel-shorts': 'Channel Shorts', post: 'A post', 'feed-other': 'A feed', other: 'Other page',
  };

  const site = {
    id: 'youtube',
    PAGE_NAMES,
    classify: (loc) => classifyPath(loc.pathname),
    blockReason,
    redirectFor,
    openAfterLimit,
    copy: BLOCK_COPY,
    buttons,
    calm,
    calmPausesMedia: false, // the mini player may be playing a video you chose
    scan,
    report,
    install,
  };

  const api = { classifyPath, blockReason, redirectFor, openAfterLimit, shortId, BLOCK_COPY, PAGE_NAMES, site };
  root.KF = root.KF || {};
  root.KF.sites = Object.assign(root.KF.sites || {}, { youtube: site });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
