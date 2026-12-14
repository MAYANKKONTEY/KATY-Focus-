/*
 * Instagram: best-effort detection of feed elements. Instagram's class names are
 * machine-generated and change often, so nothing here uses them. Detection
 * relies on semantic tags (<article>, <main>), link addresses and visible
 * English wording. Each match is marked with data-kf-tag="<reason>"; the
 * CSS in instagram.css decides whether a marked element is hidden.
 */
(function (root) {
  'use strict';

  const TAG_ATTR = 'data-kf-tag';

  // Labels Instagram shows on ads. Only "Sponsored" (English) is covered by the
  // tests; the other languages are unverified translations.
  const SPONSORED = new Set([
    'Sponsored', 'Gesponsert', 'Sponsorisé', 'Sponsorizzato', 'Patrocinado', 'प्रायोजित',
  ]);
  const SUGGESTED_IN_POST = new Set(['Suggested for you', 'Suggested post', 'Suggested posts']);
  const SUGGESTED_HEADER = new Set(['Suggested posts', 'Suggested Posts']);
  const MORE_POSTS_PREFIX = 'More posts from';
  // An account-suggestion box never contains any of these.
  const STOP_ACCOUNTS = 'article, header, nav, a[href="/direct/inbox/"], a[href^="/stories/"], [aria-label*="story" i]';

  // Boxes (not posts) found in this pass, reason by reason. Applied at the end of
  // scan(), so a box that no longer matches (for example once the feed has loaded)
  // is un-marked instead of staying hidden.
  const BOX_REASONS = ['stories', 'accounts', 'more'];
  let found = null;

  function addTag(el, reason) {
    if (!found.has(el)) found.set(el, new Set());
    found.get(el).add(reason);
  }

  function applyBoxTags(doc) {
    const touched = new Set(found.keys());
    for (const el of doc.querySelectorAll('[' + TAG_ATTR + ']')) if (el.tagName !== 'ARTICLE') touched.add(el);
    for (const el of touched) {
      const keep = (el.getAttribute(TAG_ATTR) || '').split(' ').filter((r) => r && !BOX_REASONS.includes(r));
      const next = keep.concat(Array.from(found.get(el) || [])).join(' ');
      if ((el.getAttribute(TAG_ATTR) || '') === next) continue;
      if (next) el.setAttribute(TAG_ATTR, next);
      else el.removeAttribute(TAG_ATTR);
    }
  }

  /** Visible text pieces under el, trimmed, skipping our own UI. */
  function texts(el, limit = 400) {
    const out = [];
    const doc = el.ownerDocument;
    const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    let n;
    while ((n = walker.nextNode()) && out.length < limit) {
      const t = n.nodeValue.trim();
      if (t) out.push({ text: t, node: n });
    }
    return out;
  }

  function hasText(el, set) {
    return texts(el).some(({ text }) => set.has(text));
  }

  function lowestCommonAncestor(nodes) {
    if (!nodes.length) return null;
    let anc = nodes[0];
    while (anc && !nodes.every((n) => anc.contains(n))) anc = anc.parentElement;
    return anc;
  }

  /** Re-checks every post each pass, because Instagram may reuse post elements. */
  function tagArticles(doc) {
    const main = doc.querySelector('main') || doc.body;
    if (!main) return;
    const articles = Array.from(main.querySelectorAll('article'));

    // Every post after a "Suggested posts" heading (outside any post) is a suggestion.
    let suggestedHeader = null;
    for (const { text, node } of texts(main, 4000)) {
      if (SUGGESTED_HEADER.has(text) && !node.parentElement.closest('article')) {
        suggestedHeader = node;
        break;
      }
    }

    for (const a of articles) {
      const reasons = [];
      const pieces = texts(a);
      if (pieces.some(({ text }) => SPONSORED.has(text))) reasons.push('sponsored');
      const afterHeader = suggestedHeader &&
        (suggestedHeader.compareDocumentPosition(a) & 4 /* FOLLOWING */);
      if (afterHeader || pieces.some(({ text }) => SUGGESTED_IN_POST.has(text))) reasons.push('suggested');
      if (a.querySelector('video')) reasons.push('video');

      const next = reasons.join(' ');
      if ((a.getAttribute(TAG_ATTR) || '') !== next) {
        if (next) a.setAttribute(TAG_ATTR, next);
        else a.removeAttribute(TAG_ATTR);
      }
    }
  }

  /** The row of story circles: the smallest box holding all story links, outside any post. */
  function tagStoriesTray(doc) {
    const main = doc.querySelector('main');
    if (!main) return;
    const items = Array.from(
      main.querySelectorAll('a[href^="/stories/"], [aria-label*="story" i]'),
    ).filter((el) => !el.closest('article'));
    if (items.length < 2) return;
    const tray = lowestCommonAncestor(items);
    if (!tray || tray === main || !main.contains(tray) || tray.querySelector('article')) return;
    addTag(tray, 'stories');
  }

  /**
   * "Suggested for you" account lists link to /explore/people/ ("See all").
   * Climb from that link while the box still holds no posts, profile header or post grid.
   */
  function tagSuggestedAccounts(doc) {
    const links = Array.from(doc.querySelectorAll('a[href^="/explore/people"]'))
      .filter((link) => !link.closest('article'));
    if (!links.length) return;
    const width = (el) => el.getBoundingClientRect().width;
    // Measure with our own hiding lifted (a hidden box has no width). This happens
    // inside one task, so nothing is painted in between and nothing flickers.
    const html = doc.documentElement;
    html.setAttribute('data-kf-measuring', '');
    try {
      for (const link of links) {
        let box = link;
        for (let depth = 0; depth < 12; depth++) {
          const up = box.parentElement;
          if (!up || up === doc.body || up === html || up.tagName === 'MAIN') break;
          if (up.querySelector(STOP_ACCOUNTS)) break;
          if (up.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').length >= 3) break;
          // Much wider than the box so far: we would be leaving the side column.
          if (box !== link && width(up) > width(box) * 1.5 + 1) break;
          box = up;
        }
        if (box !== link) addTag(box, 'accounts');
      }
    } finally {
      html.removeAttribute('data-kf-measuring');
    }
  }

  /** "More posts from <user>" under an opened post: climb until a sibling holds the post itself. */
  function tagMorePosts(doc) {
    const scope = doc.querySelector('main') || doc.body;
    if (!scope) return;
    for (const { text, node } of texts(scope, 4000)) {
      if (!text.startsWith(MORE_POSTS_PREFIX)) continue;
      let box = node.parentElement;
      if (box.closest('article')) continue;
      for (let depth = 0; depth < 12; depth++) {
        const up = box.parentElement;
        if (!up || up === scope) break;
        const hasOtherPost = Array.from(up.querySelectorAll('article')).some((a) => !box.contains(a));
        if (hasOtherPost) break;
        box = up;
      }
      if (box.querySelector('a[href*="/p/"], a[href*="/reel/"]')) addTag(box, 'more');
    }
  }

  function scan(doc) {
    tagArticles(doc);
    found = new Map();
    try {
      tagStoriesTray(doc);
      tagSuggestedAccounts(doc);
      tagMorePosts(doc);
      applyBoxTags(doc);
    } finally {
      found = null;
    }
  }

  function counts(doc) {
    const out = { stories: 0, suggested: 0, sponsored: 0, video: 0, accounts: 0, more: 0 };
    for (const el of doc.querySelectorAll('[' + TAG_ATTR + ']')) {
      for (const r of el.getAttribute(TAG_ATTR).split(' ')) if (r in out) out[r]++;
    }
    return out;
  }

  const api = { scan, counts, TAG_ATTR, SPONSORED };
  root.KF = Object.assign(root.KF || {}, { instagramDetect: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
