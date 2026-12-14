/*
 * Shared content script for Instagram and YouTube. Runs at document_start in the
 * top frame, after settings.js and the site's own files (src/sites/<site>.js),
 * which register KF.sites.<site>.
 *  - puts feature attributes on <html> (the site's CSS file does the hiding)
 *  - blocks whole sections with a full-page cover and pauses their videos
 *  - follows the site's in-page navigation, which never reloads the page
 *  - lets the site mark best-effort parts of the page
 *  - counts time on the site (only this browser, only while the tab is in front)
 *    and enforces the site's optional daily limit
 */
(function () {
  'use strict';
  if (window.__katyFocus) return; // never run twice in one page
  window.__katyFocus = true;

  const KF = globalThis.KF;
  const siteId = KF.siteOf(location.href);
  const site = siteId && KF.sites && KF.sites[siteId];
  if (!site) return;
  const SITE = KF.SITES[siteId];
  const ATTR_KEYS = KF.attrKeys(siteId);
  const html = document.documentElement;
  const FLUSH_EVERY = 5; // seconds of use sent to the service worker at a time

  let settings = KF.normalize(KF.DEFAULTS);
  let active = true;
  let page = 'other';
  let blocked = null; // reason, while a block screen is up
  let calm = null; // the card over a hidden feed, while it is up
  let redirecting = false;
  let loaded = false; // the stored settings have arrived (until then the defaults hide things, so nothing flashes)
  let usage = KF.todayUsage(null);
  let pending = 0; // counted seconds not yet sent
  const passes = {}; // reason -> time an "Open for 5 min" pass ends (this tab only)
  let pauseTimer = 0;

  // ---------- messages to the service worker (fail quietly after an extension update) ----------

  function send(msg) {
    try {
      const p = chrome.runtime.sendMessage({ ...msg, site: siteId });
      if (p && p.catch) p.catch(() => {});
    } catch (_) { /* extension was reloaded; this old script just stops reporting */ }
  }

  // ---------- attributes ----------

  function applyAttributes() {
    for (const key of ATTR_KEYS) {
      const name = KF.attrName(key);
      const value = settings[key];
      if (active && value) html.setAttribute(name, value === true ? '' : String(value));
      else html.removeAttribute(name);
    }
    if (active) html.setAttribute('data-kf-on', siteId);
    else html.removeAttribute('data-kf-on');
    html.setAttribute('data-kf-page', page);
  }

  // ---------- daily limit ----------

  function mine() {
    if (usage.day !== KF.dayKey()) usage = KF.todayUsage(null); // midnight
    return usage[siteId];
  }

  function usedSeconds() {
    return mine().seconds + pending;
  }

  function limitReached() {
    const minutes = settings[SITE.limitKey];
    return minutes > 0 && usedSeconds() >= minutes * 60;
  }

  function hasPass(reason) {
    return passes[reason] > Date.now();
  }

  function computeBlock(loc) {
    if (!active) return null;
    if (limitReached() && !site.openAfterLimit(page) && !hasPass('limit')) return 'limit';
    const reason = site.blockReason(page, settings, loc);
    return reason && !hasPass(reason) ? reason : null;
  }

  // ---------- our own on-page UI (shadow DOM, outside the site's app) ----------

  const UI_CSS = `
    :host { all: initial; }
    .shield { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center;
      background: #FFEDD8; color: #583101; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .card { max-width: 440px; margin: 24px; padding: 28px; border-radius: 20px; background: #FFF7EE;
      box-shadow: 0 10px 40px rgba(88, 49, 1, .18); text-align: center; pointer-events: auto; }
    .calm { position: fixed; inset: 0; z-index: 2147483646; display: grid; place-items: center;
      pointer-events: none; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #583101; }
    .calm .card { background: #FFEDD8; }
    .mark { line-height: 0; margin-bottom: 10px; }
    h1 { font-size: 22px; margin: 0 0 6px; }
    p { margin: 0 0 18px; color: #7a4a12; }
    .row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    button { font: inherit; font-weight: 600; border: 0; border-radius: 999px; padding: 10px 18px; cursor: pointer;
      background: #583101; color: #FFEDD8; }
    button.alt { background: transparent; color: #583101; box-shadow: inset 0 0 0 2px #583101; }
    button.quiet { background: transparent; color: #8a5a22; box-shadow: none; text-decoration: underline;
      padding: 6px 10px; font-weight: 500; font-size: 14px; }
    button:disabled { opacity: .55; cursor: default; text-decoration: none; }
    button:focus-visible { outline: 3px solid #FF7B00; outline-offset: 2px; }
    .hint { margin: 16px 0 0; font-size: 13px; color: #8a5a22; }
    .today { margin: -8px 0 18px; font-size: 14px; color: #8a5a22; }
    @media (prefers-color-scheme: dark) {
      .shield { background: #1f1203; color: #FFEDD8; }
      .card, .calm .card { background: #2e1b05; color: #FFEDD8; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
      .calm { color: #FFEDD8; }
      p, .hint, .today, button.quiet { color: #f3cf9f; }
      button { background: #FFB347; color: #2e1b05; }
      button.alt { background: transparent; color: #FFEDD8; box-shadow: inset 0 0 0 2px #FFEDD8; }
    }`;

  let host = null;
  let shadow = null;
  let countdown = 0;
  let lastCounted = '';

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('katy-focus');
    host.setAttribute('aria-live', 'polite');
    shadow = host.attachShadow({ mode: 'open' });
    try {
      // Constructable sheets are not affected by the site's style-src policy.
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(UI_CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch (_) {
      const style = document.createElement('style');
      style.textContent = UI_CSS;
      shadow.appendChild(style);
    }
    html.appendChild(host);
  }

  function el(tag, props, children) {
    const node = document.createElement(tag);
    Object.assign(node, props || {});
    for (const c of children || []) node.append(c);
    return node;
  }

  // The toolbar cat, drawn in place (no extension files are exposed to the page).
  function catMark() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 128 128');
    svg.setAttribute('width', '56');
    svg.setAttribute('height', '56');
    svg.setAttribute('aria-hidden', 'true');
    const shapes = [
      ['rect', { x: 4, y: 4, width: 120, height: 120, rx: 28, fill: '#FF9A1F' }],
      ['path', { d: 'M28 52 L33 20 L55 38 Q64 35 73 38 L95 20 L100 52 Q106 64 102 78 Q94 104 64 106 Q34 104 26 78 Q22 64 28 52 Z', fill: '#583101' }],
      ['path', { d: 'M42 68 Q50 76 58 68', stroke: '#FFEDD8', 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round' }],
      ['path', { d: 'M70 68 Q78 76 86 68', stroke: '#FFEDD8', 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round' }],
      ['path', { d: 'M59 83 L69 83 L64 89 Z', fill: '#FFB347' }],
    ];
    for (const [tag, attrs] of shapes) {
      const node = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      svg.append(node);
    }
    return el('div', { className: 'mark' }, [svg]);
  }

  function siteButton(b) {
    return el('button', { className: b.primary ? '' : 'alt', textContent: b.label, onclick: () => location.assign(b.path) });
  }

  /** "Open for 5 min", enabled after a short wait so it is a choice, not a reflex. */
  function openAnywayButton(reason) {
    const label = 'Open for ' + KF.OPEN_PASS_MINUTES + ' min';
    let left = KF.OPEN_WAIT_SECONDS;
    const btn = el('button', { className: 'quiet', disabled: true, textContent: label + ' (' + left + ')' });
    btn.dataset.kfOpen = reason;
    clearInterval(countdown);
    countdown = setInterval(() => {
      if (!btn.isConnected) return clearInterval(countdown);
      left -= 1;
      if (left > 0) {
        btn.textContent = label + ' (' + left + ')';
      } else {
        clearInterval(countdown);
        btn.disabled = false;
        btn.textContent = label;
      }
    }, 1000);
    btn.onclick = () => {
      passes[reason] = Date.now() + KF.OPEN_PASS_MINUTES * 60_000;
      setTimeout(refresh, KF.OPEN_PASS_MINUTES * 60_000 + 50);
      refresh();
    };
    return btn;
  }

  function todayLine(withReset) {
    return el('p', {
      className: 'today',
      textContent: KF.formatDuration(usedSeconds()) + ' on ' + SITE.name + ' today.' + (withReset ? ' It resets at midnight.' : ''),
    });
  }

  function renderUI() {
    if (!blocked && !calm) {
      clearInterval(countdown);
      if (shadow) shadow.replaceChildren();
      if (host) delete host.dataset.view;
      return;
    }
    ensureHost();
    const view = blocked ? 'block:' + blocked : 'calm:' + page;
    if (host.dataset.view === view && shadow.childElementCount) return;
    host.dataset.view = view;

    if (blocked) {
      // Count each block once per address, not on every redraw.
      const key = blocked + '|' + location.pathname;
      if (loaded && key !== lastCounted) { // the defaults alone never count as a block
        lastCounted = key;
        flush();
        send({ type: 'kf:blocked', reason: blocked });
      }

      const copy = site.copy[blocked];
      const buttons = [];
      if (history.length > 1) buttons.push(el('button', { className: 'alt', textContent: 'Go back', onclick: () => history.back() }));
      for (const b of site.buttons(blocked, location)) buttons.push(siteButton(b));

      const parts = [catMark(), el('h1', { textContent: copy.title }), el('p', { textContent: copy.body })];
      if (blocked === 'limit') parts.push(todayLine(true));
      parts.push(el('div', { className: 'row' }, buttons));
      if (settings.allowOpenAnyway) parts.push(el('div', { className: 'row' }, [openAnywayButton(blocked)]));
      parts.push(el('p', { className: 'hint', textContent: 'Change this in the KATY Focus button in your toolbar.' }));

      const card = el('div', { className: 'card', role: 'dialog', ariaLabel: copy.title }, parts);
      shadow.replaceChildren(el('div', { className: 'shield', part: 'shield' }, [card]));
      (card.querySelector('button:not(.alt):not(.quiet)') || card.querySelector('button'))?.focus({ preventScroll: true });
    } else {
      const parts = [catMark(), el('h1', { textContent: calm.title }), el('p', { textContent: calm.body })];
      if (usedSeconds() >= 60) parts.push(todayLine(false));
      parts.push(el('div', { className: 'row' }, calm.buttons.map(siteButton)));
      shadow.replaceChildren(el('div', { className: 'calm', part: 'calm' }, [el('div', { className: 'card' }, parts)]));
    }
  }

  // ---------- videos must not keep playing behind a cover ----------

  const mutedByUs = new Set(); // only these are unmuted again when the cover goes
  const pausedEarly = new Set(); // paused on the defaults alone, before the stored settings arrived

  function mediaSuppressed() {
    return active && !!(blocked || redirecting || (calm && site.calmPausesMedia));
  }

  function quiet(m) {
    if (!m.paused) {
      m.pause();
      if (!loaded) pausedEarly.add(m);
    }
    if (!m.muted) {
      m.muted = true;
      mutedByUs.add(m);
    }
  }

  function pauseAllMedia() {
    for (const m of document.querySelectorAll('video, audio')) quiet(m);
  }

  function releaseMedia() {
    for (const m of mutedByUs) if (m.isConnected) m.muted = false;
    mutedByUs.clear();
    // A video stopped only because the settings had not loaded yet carries on.
    if (loaded) {
      for (const m of pausedEarly) if (m.isConnected && m.paused) m.play().catch(() => {});
      pausedEarly.clear();
    }
  }

  // Media events do not bubble, but a capturing listener on the document still sees them.
  document.addEventListener('play', (e) => {
    if (mediaSuppressed() && e.target instanceof HTMLMediaElement) quiet(e.target);
  }, true);

  // ---------- routing ----------

  let lastHref = '';

  function refresh() {
    const loc = { pathname: location.pathname, search: location.search };
    page = site.classify(loc);
    blocked = computeBlock(loc);
    calm = active && !blocked ? site.calm(page, settings) : null;
    redirecting = false;
    if (active && !blocked) {
      const target = site.redirectFor(page, loc, settings);
      if (target && target !== loc.pathname + loc.search) {
        redirecting = true;
        pauseAllMedia();
        // Never leave a page on the defaults alone: the stored choice may be different.
        if (loaded) {
          location.replace(target);
          return;
        }
      }
    }
    applyAttributes();
    renderUI();
    if (mediaSuppressed()) {
      pauseAllMedia();
      if (loaded) pausedEarly.clear(); // the stored settings want it stopped too
    } else if (mutedByUs.size || pausedEarly.size) {
      releaseMedia();
    }
    scheduleScan();
  }

  function checkRoute() {
    if (location.href !== lastHref) {
      lastHref = location.href;
      refresh();
    }
  }

  setInterval(checkRoute, 400);
  window.addEventListener('popstate', checkRoute);
  try {
    if (window.navigation) {
      window.navigation.addEventListener('navigatesuccess', checkRoute);
      window.navigation.addEventListener('currententrychange', checkRoute);
    }
  } catch (_) { /* the interval above still catches every change */ }

  // ---------- time on the site ----------

  function flush() {
    if (!pending) return;
    const seconds = pending;
    pending = 0;
    mine().seconds += seconds;
    send({ type: 'kf:usage', seconds });
  }

  /** A video with sound is playing (someone watching from another window still counts). */
  function mediaPlaying() {
    for (const v of document.querySelectorAll('video')) {
      if (!v.paused && !v.ended && !v.muted && v.readyState > 2) return true;
    }
    return false;
  }

  let wasLimited = false;
  setInterval(() => {
    // Counts only while KATY is on for this site, the tab is in front (focused, or playing a
    // video with sound), and no cover is up.
    if (settings.enabled && settings[SITE.onKey] && !blocked && document.visibilityState === 'visible' &&
        (document.hasFocus() || mediaPlaying())) {
      pending += 1;
      if (pending >= FLUSH_EVERY) flush();
    }
    const limited = limitReached();
    if (limited !== wasLimited) {
      wasLimited = limited;
      flush(); // save the last seconds now; counting stops behind the cover
      refresh();
    }
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  // ---------- best-effort scanning ----------

  let scanTimer = 0;

  function scheduleScan() {
    if (scanTimer || !active) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      if (!active) return;
      try { site.scan(document, settings, page); } catch (_) { /* never break the site */ }
      if (mediaSuppressed()) pauseAllMedia();
    }, 250);
  }

  new MutationObserver(() => {
    scheduleScan();
    if (host && !host.isConnected && (blocked || calm)) {
      host = null;
      renderUI();
    }
  }).observe(html, { childList: true, subtree: true });

  // ---------- settings ----------

  function applySettings(raw) {
    loaded = true;
    settings = KF.normalize(raw);
    active = KF.isActive(settings, Date.now(), siteId);
    wasLimited = limitReached();
    clearTimeout(pauseTimer);
    if (settings.enabled && settings.pausedUntil > Date.now()) {
      pauseTimer = setTimeout(() => applySettings(settings), settings.pausedUntil - Date.now() + 50);
    }
    if (host) delete host.dataset.view;
    refresh();
  }

  function applyUsage(raw) {
    const fresh = KF.todayUsage(raw);
    const own = mine();
    if (fresh.day !== usage.day || fresh[siteId].seconds >= own.seconds) {
      usage = fresh;
    } else {
      // Our own newer count wins until the service worker has caught up with it.
      usage = { ...fresh, [siteId]: { seconds: own.seconds, blocks: fresh[siteId].blocks } };
    }
    const limited = limitReached();
    if (limited !== wasLimited) {
      wasLimited = limited;
      refresh();
    }
  }

  // Site-specific listeners (for example YouTube's own navigation event).
  if (site.install) {
    site.install({
      checkRoute,
      refresh,
      settings: () => settings,
      active: () => active,
      page: () => page,
    });
  }

  // Defaults first, synchronously, so the page never flashes; stored choices follow.
  lastHref = location.href;
  refresh();
  Promise.all([chrome.storage.sync.get(null), chrome.storage.local.get('usage')]).then(
    ([s, local]) => { usage = KF.todayUsage(local.usage); applySettings(s); },
    () => applySettings({}),
  );
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync') chrome.storage.sync.get(null).then(applySettings);
    if (area === 'local' && changes.usage) applyUsage(changes.usage.newValue);
  });

  // ---------- "This tab" check in the popup ----------

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || msg.type !== 'kf:diagnose') return;
    let details = { items: [], marked: 0 };
    try { details = site.report(document, settings); } catch (_) { /* report what we have */ }
    reply({
      version: chrome.runtime.getManifest().version,
      site: siteId,
      path: location.pathname,
      page,
      pageName: (site.PAGE_NAMES && site.PAGE_NAMES[page]) || page,
      active,
      siteOn: settings[SITE.onKey],
      paused: settings.enabled && settings.pausedUntil > Date.now(),
      blocked,
      todaySeconds: usedSeconds(),
      limitMinutes: settings[SITE.limitKey],
      ...details,
    });
  });
})();
