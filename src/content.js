/*
 * Content script for instagram.com. Runs at document_start in the top frame.
 *  - puts feature attributes on <html> (content.css does the hiding)
 *  - blocks whole sections (Reels, Explore, …) with a full-page cover and pauses their videos
 *  - follows Instagram's in-page navigation, which never reloads the page
 *  - marks best-effort parts of the page (detect.js)
 */
(function () {
  'use strict';
  if (window.__katyFocus) return; // never run twice in one page
  window.__katyFocus = true;

  const KF = globalThis.KF;
  const html = document.documentElement;

  let settings = KF.normalize(KF.DEFAULTS);
  let active = true;
  let page = 'other';
  let blocked = null;
  let pauseTimer = 0;

  // ---------- attributes ----------

  function applyAttributes() {
    for (const key of KF.HIDE_KEYS) {
      const name = KF.attrName(key);
      if (active && settings[key]) html.setAttribute(name, '');
      else html.removeAttribute(name);
    }
    if (active) {
      html.setAttribute('data-kf-on', '');
      html.setAttribute('data-kf-home-feed', settings.homeFeed);
    } else {
      html.removeAttribute('data-kf-on');
      html.removeAttribute('data-kf-home-feed');
    }
    html.setAttribute('data-kf-page', page);
  }

  // ---------- our own on-page UI (shadow DOM, outside Instagram's app) ----------

  const UI_CSS = `
    :host { all: initial; }
    .shield { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center;
      background: #FFEDD8; color: #583101; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .card { max-width: 420px; margin: 24px; padding: 28px; border-radius: 20px; background: #FFF7EE;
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
    button:focus-visible { outline: 3px solid #FF7B00; outline-offset: 2px; }
    .hint { margin: 16px 0 0; font-size: 13px; color: #8a5a22; }
    @media (prefers-color-scheme: dark) {
      .shield { background: #1f1203; color: #FFEDD8; }
      .card, .calm .card { background: #2e1b05; color: #FFEDD8; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
      .calm { color: #FFEDD8; }
      p, .hint { color: #f3cf9f; }
      button { background: #FFB347; color: #2e1b05; }
      button.alt { background: transparent; color: #FFEDD8; box-shadow: inset 0 0 0 2px #FFEDD8; }
    }`;

  let host = null;
  let shadow = null;

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('katy-focus');
    host.setAttribute('aria-live', 'polite');
    shadow = host.attachShadow({ mode: 'open' });
    try {
      // Constructable sheets are not affected by Instagram's style-src policy.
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

  function go(path) {
    location.assign(path);
  }

  function renderUI() {
    const showCalm = active && page === 'home' && settings.homeFeed === 'hide' && !blocked;
    if (!blocked && !showCalm) {
      if (shadow) shadow.replaceChildren();
      return;
    }
    ensureHost();
    const view = blocked ? 'block:' + blocked : 'calm';
    if (host.dataset.view === view && shadow.childElementCount) return;
    host.dataset.view = view;

    if (blocked) {
      const copy = KF.BLOCK_COPY[blocked];
      const buttons = [];
      if (history.length > 1) buttons.push(el('button', { className: 'alt', textContent: 'Go back', onclick: () => history.back() }));
      if (blocked === 'profileReels') {
        const user = location.pathname.split('/').filter(Boolean)[0];
        buttons.push(el('button', { textContent: 'Open profile', onclick: () => go('/' + user + '/') }));
      } else {
        buttons.push(el('button', { textContent: 'Home', onclick: () => go('/') }));
      }
      buttons.push(el('button', { className: 'alt', textContent: 'Messages', onclick: () => go('/direct/inbox/') }));
      const card = el('div', { className: 'card', role: 'dialog', ariaLabel: copy.title }, [
        catMark(),
        el('h1', { textContent: copy.title }),
        el('p', { textContent: copy.body }),
        el('div', { className: 'row' }, buttons),
        el('p', { className: 'hint', textContent: 'Change this in the KATY Focus button in your toolbar.' }),
      ]);
      shadow.replaceChildren(el('div', { className: 'shield', part: 'shield' }, [card]));
      card.querySelector('button:not(.alt)')?.focus({ preventScroll: true });
    } else {
      const card = el('div', { className: 'card' }, [
        catMark(),
        el('h1', { textContent: 'Your feed is hidden' }),
        el('p', { textContent: 'Here for something specific? Search, Messages and your profile are still in the menu.' }),
        el('div', { className: 'row' }, [
          el('button', { textContent: 'Messages', onclick: () => go('/direct/inbox/') }),
        ]),
      ]);
      shadow.replaceChildren(el('div', { className: 'calm', part: 'calm' }, [card]));
    }
  }

  // ---------- videos must not keep playing behind a cover ----------

  function mediaSuppressed() {
    return active && (blocked || (page === 'home' && settings.homeFeed === 'hide'));
  }

  function pauseAllMedia() {
    for (const m of document.querySelectorAll('video, audio')) {
      if (!m.paused) m.pause();
      m.muted = true;
    }
  }

  // Media events do not bubble, but a capturing listener on the document still sees them.
  document.addEventListener('play', (e) => {
    if (mediaSuppressed() && e.target instanceof HTMLMediaElement) {
      e.target.pause();
      e.target.muted = true;
    }
  }, true);

  // ---------- routing ----------

  let lastHref = '';

  function onRoute() {
    page = KF.classifyPath(location.pathname);
    blocked = active ? KF.blockReason(page, settings) : null;
    if (active) {
      const target = KF.redirectFor(page, location.search, settings);
      if (target && target !== location.pathname + location.search) {
        location.replace(target);
        return;
      }
    }
    applyAttributes();
    renderUI();
    if (mediaSuppressed()) pauseAllMedia();
    scheduleScan();
  }

  function checkRoute() {
    if (location.href !== lastHref) {
      lastHref = location.href;
      onRoute();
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

  // ---------- best-effort scanning ----------

  let scanTimer = 0;

  function scheduleScan() {
    if (scanTimer || !active) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      try { KF.detect.scan(document); } catch (_) { /* never break Instagram */ }
      if (mediaSuppressed()) pauseAllMedia();
    }, 250);
  }

  new MutationObserver(() => {
    scheduleScan();
    if (host && !host.isConnected && (blocked || page === 'home')) renderUI();
  }).observe(html, { childList: true, subtree: true });

  // ---------- settings ----------

  function applySettings(raw) {
    settings = KF.normalize(raw);
    active = KF.isActive(settings);
    clearTimeout(pauseTimer);
    if (settings.enabled && settings.pausedUntil > Date.now()) {
      pauseTimer = setTimeout(() => applySettings(settings), settings.pausedUntil - Date.now() + 50);
    }
    if (host) delete host.dataset.view;
    onRoute();
  }

  // Defaults first, synchronously, so the page never flashes; stored choices follow.
  lastHref = location.href;
  onRoute();
  chrome.storage.sync.get(null).then(applySettings, () => applySettings({}));
  chrome.storage.onChanged.addListener((_, area) => {
    if (area === 'sync') chrome.storage.sync.get(null).then(applySettings);
  });

  // ---------- "Check this tab" in the popup ----------

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || msg.type !== 'kf:diagnose') return;
    try { KF.detect.scan(document); } catch (_) { /* report what we have */ }
    reply({
      version: chrome.runtime.getManifest().version,
      path: location.pathname,
      page,
      active,
      paused: settings.enabled && settings.pausedUntil > Date.now(),
      blocked,
      homeFeed: settings.homeFeed,
      found: {
        main: !!document.querySelector('main'),
        posts: document.querySelectorAll('main article').length,
        reelsButton: document.querySelectorAll('a[href="/reels/"]').length,
        exploreButton: document.querySelectorAll('a[href="/explore/"]').length,
        threadsButton: document.querySelectorAll('a[href*="threads.net"], a[href*="threads.com"]').length,
      },
      tagged: KF.detect.counts(document),
    });
  });
})();
