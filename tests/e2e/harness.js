'use strict';
// Loads the unpacked extension into Chromium and serves the mock Instagram app at
// https://www.instagram.com/ and the mock YouTube app at https://www.youtube.com/,
// so the real content scripts run against them.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const EXT = path.resolve(__dirname, '../..');
const MOCK = path.join(__dirname, 'mock');
const IG = 'https://www.instagram.com';
const YT = 'https://www.youtube.com';
const BASES = { instagram: IG, youtube: YT };

// Strict policies, so the extension's on-page UI is shown to work without inline styles,
// and (on YouTube, as on the real site) with Trusted Types enforced.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:";
const PAGES = {
  [IG]: { file: 'instagram.html', csp: CSP },
  [YT]: { file: 'youtube.html', csp: CSP + "; require-trusted-types-for 'script'" },
};

async function launch(options = {}) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-e2e-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [
      `--disable-extensions-except=${EXT}`,
      `--load-extension=${EXT}`,
      '--autoplay-policy=no-user-gesture-required', // the mocks' videos start by themselves, like the real sites'
    ],
    ...options,
  });

  for (const [origin, { file, csp }] of Object.entries(PAGES)) {
    await context.route(`${origin}/**`, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/__mock/')) {
        const asset = path.join(MOCK, path.basename(url.pathname));
        const type = asset.endsWith('.js') ? 'text/javascript' : 'text/css';
        return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(asset) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        headers: { 'content-security-policy': csp },
        body: fs.readFileSync(path.join(MOCK, file)),
      });
    });
  }

  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  const extensionId = new URL(worker.url()).host;

  // An extension page we can run chrome.* calls from (sturdier than the worker, which can sleep).
  const ext = await context.newPage();
  await ext.goto(`chrome-extension://${extensionId}/popup/popup.html`);

  const page = await context.newPage();

  return {
    context,
    page,
    base: `chrome-extension://${extensionId}`,
    ext,
    extensionId,
    async settings(patch) {
      await ext.evaluate((p) => chrome.storage.sync.clear().then(() => chrome.storage.sync.set(p)), patch || {});
    },
    /** Opens a page of the mock site ('instagram' by default). */
    async open(p, site = 'instagram') {
      await page.goto(BASES[site] + p);
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-kf-page'));
      await page.waitForTimeout(500); // stored settings + first scan
    },
    async openYT(p) {
      return this.open(p, 'youtube');
    },
    async nav(p) {
      await page.evaluate((x) => window.__nav(x), p);
      await page.waitForTimeout(800); // route check runs every 400 ms, scan after 250 ms
    },
    /** Sets today's counted time and block count for one site (others keep theirs). */
    async setUsage(seconds, blocks = 0, site = 'instagram') {
      await ext.evaluate(async ([sec, b, s]) => {
        const KF = globalThis.KF;
        const u = KF.todayUsage((await chrome.storage.local.get('usage')).usage);
        u[s] = { seconds: sec, blocks: b };
        await chrome.storage.local.set({ usage: u });
      }, [seconds, blocks, site]);
    },
    async clearUsage() {
      await ext.evaluate(() => chrome.storage.local.remove('usage'));
    },
    /** Today's { seconds, blocks } for one site. */
    async usage(site = 'instagram') {
      return ext.evaluate(async (s) => globalThis.KF.todayUsage((await chrome.storage.local.get('usage')).usage)[s], site);
    },
    async diagnose(site = 'instagram') {
      return ext.evaluate(async (pattern) => {
        const [tab] = await chrome.tabs.query({ url: pattern });
        return chrome.tabs.sendMessage(tab.id, { type: 'kf:diagnose' });
      }, BASES[site] + '/*');
    },
    async close() {
      await context.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

module.exports = { launch, IG, YT };
