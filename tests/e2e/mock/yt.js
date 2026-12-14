// Mock YouTube single-page app: renders by address, navigates with pushState and fires
// YouTube's own "yt-navigate-finish" event, like the real site.
(function () {
  'use strict';
  // The real site enforces Trusted Types; this mock lets its own markup through.
  if (window.trustedTypes && !trustedTypes.defaultPolicy) {
    trustedTypes.createPolicy('default', { createHTML: (s) => s });
  }
  const manager = document.getElementById('page-manager');

  const video = (id, title) => `
    <ytd-rich-item-renderer data-video="${id}">
      <yt-lockup-view-model>
        <a href="/watch?v=${id}"><yt-thumbnail-view-model></yt-thumbnail-view-model></a>
        <a href="/watch?v=${id}" class="title">${title}</a>
      </yt-lockup-view-model>
    </ytd-rich-item-renderer>`;
  const short = (id) => `
    <ytm-shorts-lockup-view-model-v2><ytm-shorts-lockup-view-model>
      <a href="/shorts/${id}" class="short" aria-hidden="true">Short ${id}</a>
    </ytm-shorts-lockup-view-model></ytm-shorts-lockup-view-model-v2>`;
  const shortsShelf = (ids) => `
    <ytd-rich-section-renderer class="shorts-shelf">
      <ytd-rich-shelf-renderer is-shorts><h2>Shorts</h2>${ids.map(short).join('')}</ytd-rich-shelf-renderer>
    </ytd-rich-section-renderer>`;
  const grid = (subtype, items) => `
    <ytd-browse page-subtype="${subtype}" role="main">
      <ytd-two-column-browse-results-renderer page-subtype="${subtype}"><div id="primary">
        <ytd-rich-grid-renderer>
          <div id="header"><ytd-feed-filter-chip-bar-renderer><span>All</span> <span>Music</span></ytd-feed-filter-chip-bar-renderer></div>
          <div id="contents">${items}</div>
        </ytd-rich-grid-renderer>
      </div></ytd-two-column-browse-results-renderer>
    </ytd-browse>`;

  const views = {
    home: () => grid('home', video('h1', 'Recommended one') + video('h2', 'Recommended two') + shortsShelf(['s1', 's2']) + video('h3', 'Recommended three')),
    subscriptions: () => grid('subscriptions', video('sub1', 'From a channel you follow') + shortsShelf(['s3']) + video('sub2', 'Another subscription video')),
    search: () => `
      <ytd-search><ytd-item-section-renderer><div id="contents">
        <ytd-video-renderer data-result="r1"><a href="/watch?v=r1"><ytd-thumbnail></ytd-thumbnail></a><a href="/watch?v=r1">Python tutorial</a></ytd-video-renderer>
        <ytd-video-renderer data-result="r-short"><a href="/shorts/s9"><ytd-thumbnail></ytd-thumbnail></a><a href="/shorts/s9">A short in the results</a></ytd-video-renderer>
        <grid-shelf-view-model class="search-shorts"><h2>Shorts</h2>${short('s2')}${short('s4')}</grid-shelf-view-model>
        <ytd-video-renderer data-result="r2"><a href="/watch?v=r2"><ytd-thumbnail></ytd-thumbnail></a><a href="/watch?v=r2">Python projects</a></ytd-video-renderer>
      </div></ytd-item-section-renderer></ytd-search>`,
    watch: (id) => `
      <ytd-watch-flexy video-id="${id}">
        <div id="columns">
          <div id="primary"><div id="primary-inner">
            <div id="player"><div id="movie_player" class="html5-video-player">
              <video data-autoplay data-sound></video>
              <div class="ytp-ce-element ytp-ce-video">End card</div>
              <div class="html5-endscreen ytp-player-content videowall-endscreen"><div class="ytp-endscreen-content">Video wall</div></div>
              <div class="ytp-autonav-endscreen-countdown-overlay">Up next in 5</div>
              <button class="ytp-autonav-toggle-button" aria-checked="true" aria-label="Autoplay is on">Autoplay</button>
            </div></div>
            <div id="below">
              <ytd-watch-metadata><h1>Watching ${id}</h1><div id="comment-teaser">Top comment teaser</div></ytd-watch-metadata>
              <ytd-comments id="comments"><div class="comment">First comment</div></ytd-comments>
            </div>
          </div></div>
          <div id="secondary"><div id="secondary-inner">
            <div id="chat-container"><ytd-live-chat-frame>Live chat</ytd-live-chat-frame></div>
            <div id="related"><ytd-watch-next-secondary-results-renderer>
              ${video('rel1', 'Related one')}${video('rel2', 'Related two')}
              <ytd-reel-shelf-renderer>${short('s5')}</ytd-reel-shelf-renderer>
            </ytd-watch-next-secondary-results-renderer></div>
          </div></div>
        </div>
      </ytd-watch-flexy>`,
    shorts: (id) => `<ytd-shorts><video data-autoplay data-sound></video><p>A Short: ${id}</p></ytd-shorts>`,
    channel: (base) => `
      <ytd-browse page-subtype="channels"><h1>${base.slice(1)}</h1>
        <div class="tabs"><yt-tab-shape tab-title="Videos"><span>Videos</span></yt-tab-shape><yt-tab-shape tab-title="Shorts"><span>Shorts</span></yt-tab-shape></div>
        <div id="contents">${video('c1', 'Channel video')}</div>
      </ytd-browse>`,
    channelShorts: () => `<ytd-browse page-subtype="channels"><div id="contents">${short('cs1')}${short('cs2')}</div></ytd-browse>`,
    topic: (name) => `<ytd-browse page-subtype="${name}"><div id="contents">${video('t1', 'Topic video')}</div></ytd-browse>`,
    playlist: () => `<ytd-browse page-subtype="playlist"><h1>Watch later</h1><div id="contents">${video('wl1', 'Saved video')}</div></ytd-browse>`,
    other: () => `<div class="account">Account settings</div>`,
  };

  function viewFor(path, search) {
    const segs = path.split('/').filter(Boolean);
    if (!segs.length) return views.home();
    if (segs[0].startsWith('@')) return segs[1] === 'shorts' ? views.channelShorts() : views.channel('/' + segs[0]);
    switch (segs[0]) {
      case 'feed': return segs[1] === 'subscriptions' ? views.subscriptions() : views.topic(segs[1] || 'feed');
      case 'results': return views.search();
      case 'watch': return views.watch(new URLSearchParams(search).get('v') || 'none');
      case 'shorts': return views.shorts(segs[1] || '');
      case 'gaming': return views.topic('gaming');
      case 'hashtag': return views.topic('hashtag');
      case 'playlist': return views.playlist();
      default: return views.other();
    }
  }

  // A real, playable video without any file: a canvas stream.
  function wireVideos() {
    for (const v of manager.querySelectorAll('video[data-autoplay]')) {
      const c = document.createElement('canvas');
      c.width = 32; c.height = 32;
      const g = c.getContext('2d');
      let t = 0;
      setInterval(() => { g.fillStyle = `hsl(${(t += 20) % 360},80%,50%)`; g.fillRect(0, 0, 32, 32); }, 100);
      v.muted = !v.hasAttribute('data-sound');
      v.srcObject = c.captureStream(10);
      v.play().catch(() => {});
    }
  }

  // Like YouTube, keep trying to play the current video.
  window.__playAttempts = 0;
  setInterval(() => {
    for (const v of manager.querySelectorAll('video[data-autoplay]')) {
      if (v.paused) { window.__playAttempts++; v.play().catch(() => {}); }
    }
  }, 300);

  // The Autoplay switch flips on click, like the real one.
  window.__autonavClicks = 0;
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('.ytp-autonav-toggle-button');
    if (!t) return;
    window.__autonavClicks++;
    const on = t.getAttribute('aria-checked') !== 'true';
    t.setAttribute('aria-checked', String(on));
  });

  function render() {
    manager.innerHTML = viewFor(location.pathname, location.search);
    wireVideos();
    document.dispatchEvent(new CustomEvent('yt-navigate-finish'));
  }

  window.__nav = (path) => { history.pushState({}, '', path); render(); };

  // In-page navigation, as YouTube does it. The side menu's Shorts entry has no address.
  document.addEventListener('click', (e) => {
    if (e.target.closest('.shorts-entry')) { e.preventDefault(); window.__nav('/shorts/s1'); return; }
    const a = e.target.closest('a');
    const href = a && a.getAttribute('href');
    if (href && href.startsWith('/')) { e.preventDefault(); window.__nav(href === '/shorts/' ? '/shorts/s1' : href); }
  });
  window.addEventListener('popstate', render);
  render();
})();
