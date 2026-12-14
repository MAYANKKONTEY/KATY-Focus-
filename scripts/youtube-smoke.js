'use strict';
/*
 * Loads the extension into Chromium and checks it against the REAL youtube.com
 * (signed out, default settings). Needs internet; not part of CI.
 *   npm install --no-save playwright && npm run smoke:youtube
 * YouTube sometimes answers automated browsers with a "unusual traffic" page;
 * checks on such a page are reported as skipped, not failed.
 */
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const EXT = path.resolve(__dirname, '..');
const results = [];
const report = (status, name, detail = '') => {
  results.push({ status, name });
  console.log(`${status.padEnd(4)} ${name}${detail ? ' (' + detail + ')' : ''}`);
};
const check = (name, ok, detail) => report(ok ? 'PASS' : 'FAIL', name, detail);

async function visibleCount(page, sel) {
  return page.locator(sel).evaluateAll((els) => els.filter((e) => e.getClientRects().length > 0).length);
}

async function blockedByGoogle(page) {
  return /google\.com\/sorry/.test(page.url());
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-smoke-'));
  const context = await chromium.launchPersistentContext(dir, {
    channel: 'chromium',
    headless: true,
    locale: 'en-US',
    viewport: { width: 1366, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  const page = await context.newPage();
  try {
    // 1. Home page
    await page.goto('https://www.youtube.com/?hl=en', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    if (await blockedByGoogle(page)) {
      report('SKIP', 'home page', 'YouTube refused this automated browser');
    } else {
      check('KATY is on', (await page.evaluate(() => document.documentElement.getAttribute('data-kf-on'))) === 'youtube');
      check('calm card on the home page', await page.getByText('Your recommendations are hidden').isVisible());
      check('recommended grid hidden', (await visibleCount(page, 'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer')) === 0);
      const entries = await page.locator('ytd-guide-entry-renderer').count();
      const shortsShown = await visibleCount(page, 'ytd-guide-entry-renderer:has(a[title="Shorts"])');
      const tagged = await page.locator('ytd-guide-entry-renderer[data-kf-tag~="shorts"]').count();
      check('Shorts entry in the side menu hidden', entries > 0 && shortsShown === 0,
        `${entries} menu entries, Shorts shown: ${shortsShown}, found without English: ${tagged}`);
      check('Explore section hidden', (await visibleCount(page, 'ytd-guide-section-renderer:has(a[href="/gaming"])')) === 0);
      check('search box still there', await page.locator('input[name="search_query"]').first().isVisible());
    }

    // 2. Search results (a second query if the first has no Shorts in it)
    let shortHref = null;
    for (const q of ['python tutorial', 'funny cats shorts']) {
      await page.goto('https://www.youtube.com/results?hl=en&search_query=' + encodeURIComponent(q), { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(6000);
      if (await blockedByGoogle(page)) {
        report('SKIP', 'search page', 'YouTube refused this automated browser');
        break;
      }
      const shortsLinks = await page.locator('ytd-search a[href^="/shorts/"]').count();
      const shortsShown = await visibleCount(page, 'ytd-search a[href^="/shorts/"]');
      const videosShown = await visibleCount(page, 'ytd-search a[href^="/watch"]');
      check(`search "${q}": Shorts hidden`, shortsShown === 0, `${shortsLinks} Shorts links on the page, ${shortsShown} shown`);
      check(`search "${q}": videos stay`, videosShown > 0, `${videosShown} video links shown`);
      if (shortsLinks) {
        shortHref = await page.locator('ytd-search a[href^="/shorts/"]').first().getAttribute('href');
        break;
      }
    }

    // 3. A Short opens in the normal player
    if (shortHref) {
      await page.goto('https://www.youtube.com' + shortHref, { waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(5000);
      const id = shortHref.split('/')[2].split('?')[0];
      const url = page.url();
      // On a rate-limit page the address we were sent to is in its "continue" part.
      check('a Short opens as a normal video', decodeURIComponent(url).includes('youtube.com/watch?v=' + id), url.slice(0, 90));
      // 4. The watch page itself
      if (await blockedByGoogle(page)) {
        report('SKIP', 'watch page', 'YouTube refused this automated browser');
      } else {
        await page.waitForTimeout(3000);
        const related = await page.locator('ytd-watch-next-secondary-results-renderer').count();
        check('related videos hidden', related > 0 && (await visibleCount(page, 'ytd-watch-next-secondary-results-renderer')) === 0,
          `${related} related containers`);
        const toggle = page.locator('.ytp-autonav-toggle-button');
        if (await toggle.count()) check('autoplay switched off', (await toggle.first().getAttribute('aria-checked')) === 'false');
        else report('SKIP', 'autoplay switched off', 'no Autoplay switch on this page');
      }
    } else {
      report('SKIP', 'a Short opens as a normal video', 'no Short found in the results');
    }
  } finally {
    await context.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const failed = results.filter((r) => r.status === 'FAIL').length;
  const skipped = results.filter((r) => r.status === 'SKIP').length;
  console.log(`\n${results.length - failed - skipped} passed, ${failed} failed, ${skipped} skipped`);
  process.exitCode = failed ? 1 : 0;
})();
