'use strict';
// Loads the unpacked extension into Chromium and serves the mock Instagram app
// at https://www.instagram.com/ so the real content scripts run against it.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const EXT = path.resolve(__dirname, '../..');
const MOCK = path.join(__dirname, 'mock');
const IG = 'https://www.instagram.com';

// A strict policy, so the extension's on-page UI is shown to work without inline styles.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:";

async function launch(options = {}) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-e2e-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    ...options,
  });

  await context.route(`${IG}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/__mock/')) {
      const file = path.join(MOCK, path.basename(url.pathname));
      const type = file.endsWith('.js') ? 'text/javascript' : 'text/css';
      return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      headers: { 'content-security-policy': CSP },
      body: fs.readFileSync(path.join(MOCK, 'instagram.html')),
    });
  });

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
    ext,
    extensionId,
    async settings(patch) {
      await ext.evaluate((p) => chrome.storage.sync.clear().then(() => chrome.storage.sync.set(p)), patch || {});
    },
    async open(p) {
      await page.goto(IG + p);
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-kf-page'));
      await page.waitForTimeout(500); // stored settings + first scan
    },
    async nav(p) {
      await page.evaluate((x) => window.__nav(x), p);
      await page.waitForTimeout(800); // route check runs every 400 ms, scan after 250 ms
    },
    async diagnose() {
      return ext.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ url: 'https://www.instagram.com/*' });
        return chrome.tabs.sendMessage(tab.id, { type: 'kf:diagnose' });
      });
    },
    async close() {
      await context.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

module.exports = { launch, IG };
