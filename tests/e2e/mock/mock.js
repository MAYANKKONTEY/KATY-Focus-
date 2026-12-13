// Mock Instagram single-page app: renders by address and navigates with pushState,
// like the real site does, so the extension's in-page navigation handling is exercised.
(function () {
  'use strict';
  const main = document.getElementById('main');

  const article = (user, extra = '', body = 'A photo') => `
    <article data-user="${user}">
      <div><a href="/${user}/">${user}</a>${extra}</div>
      <div class="media">${body}</div>
      <section><span>Like</span> <span>Comment</span> <span>Share</span></section>
    </article>`;

  const accounts = (n) => Array.from({ length: n }, (_, i) =>
    `<div><a href="/sugg_${i}/">sugg_${i}</a> <button>Follow</button></div>`).join('');

  const grid = (n, kind = 'p') => `<div class="grid">${Array.from({ length: n }, (_, i) =>
    `<a href="/${kind}/G${i}/"></a>`).join('')}</div>`;

  const views = {
    home: () => `
      <div class="feedwrap">
        <div class="feedcol">
          <div class="tray"><div><ul>
            ${['alice', 'bob', 'carol', 'dan', 'eve'].map((u) =>
              `<li><div role="button" aria-label="Story by ${u}, not seen"></div></li>`).join('')}
          </ul></div></div>
          ${article('alice')}
          ${article('brand_x', ' <span>Sponsored</span>')}
          ${article('stranger', ' <span>Suggested for you</span>')}
          ${article('videoguy', '', '<video data-autoplay></video>')}
          ${article('bob')}
          <div><span>You're all caught up</span></div>
          <div><h4><span>Suggested posts</span></h4></div>
          ${article('carol_suggested')}
        </div>
        <div class="rightcol">
          <div><a href="/me_user/">me_user</a> <span>Switch</span></div>
          <div>
            <div><span>Suggested for you</span> <a href="/explore/people/">See All</a></div>
            ${accounts(3)}
          </div>
          <footer><span>About · Help · Privacy</span></footer>
        </div>
      </div>`,
    reelsFeed: () => `<div class="reels"><video data-autoplay></video><span>Reel caption</span></div>`,
    reel: () => `<article data-user="alice"><video data-autoplay></video><span>A reel from a link</span></article>`,
    post: () => `
      <div>
        <article data-user="alice"><div class="media">The post you opened</div><ul><li>nice comment</li></ul></article>
        <div>
          <div><span>More posts from </span><a href="/alice/">alice</a></div>
          ${grid(6)}
        </div>
      </div>`,
    explore: () => `<div class="explore">${grid(9)}</div>`,
    search: () => `<div><input aria-label="Search input" placeholder="Search"></div>`,
    stories: () => `<div class="story"><video data-autoplay></video><span>Story viewer</span></div>`,
    direct: () => `<div class="inbox"><span>Messages inbox</span></div>`,
    profile: (user) => `
      <div>
        <header><h2>${user}</h2><span>120 posts</span></header>
        <div>
          <div><span>Suggested for you</span> <a href="/explore/people/">See all</a></div>
          ${accounts(3)}
        </div>
        <div class="tabs">
          <a href="/${user}/">Posts</a><a href="/${user}/reels/">Reels</a><a href="/${user}/tagged/">Tagged</a>
        </div>
        ${grid(6)}
      </div>`,
    profileReels: (user) => `<div><header><h2>${user}</h2></header>${grid(6, 'reel')}</div>`,
  };

  function viewFor(path) {
    const segs = path.split('/').filter(Boolean);
    if (!segs.length) return views.home();
    switch (segs[0]) {
      case 'reels': return views.reelsFeed();
      case 'reel': return views.reel();
      case 'p': return views.post();
      case 'explore':
        if (!segs[1]) return views.explore();
        if (segs[1] === 'search') return views.search();
        return views.explore();
      case 'stories': return views.stories();
      case 'direct': return views.direct();
      default:
        if (segs[1] === 'reels') return views.profileReels(segs[0]);
        return views.profile(segs[0]);
    }
  }

  // A real, playable video without any file: a canvas stream.
  function wireVideos() {
    for (const v of main.querySelectorAll('video[data-autoplay]')) {
      const c = document.createElement('canvas');
      c.width = 32; c.height = 32;
      const g = c.getContext('2d');
      let t = 0;
      setInterval(() => { g.fillStyle = `hsl(${(t += 20) % 360},80%,50%)`; g.fillRect(0, 0, 32, 32); }, 100);
      v.muted = true;
      v.srcObject = c.captureStream(10);
      v.play().catch(() => {});
    }
  }

  // Like Instagram, keep trying to autoplay visible videos.
  window.__playAttempts = 0;
  setInterval(() => {
    for (const v of main.querySelectorAll('video[data-autoplay]')) {
      if (v.paused) { window.__playAttempts++; v.play().catch(() => {}); }
    }
  }, 300);

  function render() {
    main.innerHTML = viewFor(location.pathname);
    // ?slowfeed=1: like a slow connection, the side column arrives before the feed.
    if (location.pathname === '/' && /slowfeed/.test(location.search)) {
      const col = main.querySelector('.feedcol');
      const full = col.innerHTML;
      col.innerHTML = '';
      setTimeout(() => { col.innerHTML = full; wireVideos(); }, 1200);
    }
    wireVideos();
  }

  window.__nav = (path) => { history.pushState({}, '', path); render(); };

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href && href.startsWith('/')) { e.preventDefault(); window.__nav(href); }
  });
  window.addEventListener('popstate', render);
  render();
})();
