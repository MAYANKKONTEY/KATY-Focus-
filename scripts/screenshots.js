// Captures README screenshots (popup, settings, welcome, on-page screens) using the test harness.
// Usage: node scripts/screenshots.js
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('../tests/e2e/harness');

(async () => {
  const out = path.resolve(__dirname, '../docs/screenshots');
  fs.mkdirSync(out, { recursive: true });
  const h = await launch({ deviceScaleFactor: 2 });
  const base = `chrome-extension://${h.extensionId}`;
  try {
    await h.settings({});
    await h.ext.evaluate(() => chrome.storage.local.set({
      usage: { day: globalThis.KF.dayKey(), seconds: 17 * 60, blocks: 4 },
    }));

    await h.settings({ dailyLimitMinutes: 30 });
    await h.ext.setViewportSize({ width: 360, height: 600 });
    await h.ext.goto(`${base}/popup/popup.html`);
    await h.ext.waitForTimeout(500);
    await h.ext.screenshot({ path: path.join(out, 'popup.png'), fullPage: true });

    await h.ext.setViewportSize({ width: 1100, height: 900 });
    await h.ext.goto(`${base}/options/options.html`);
    await h.ext.waitForTimeout(400);
    await h.ext.screenshot({ path: path.join(out, 'settings.png'), fullPage: true });

    await h.ext.setViewportSize({ width: 900, height: 900 });
    await h.ext.goto(`${base}/welcome/welcome.html`);
    await h.ext.waitForTimeout(400);
    await h.ext.screenshot({ path: path.join(out, 'welcome.png'), fullPage: true });

    await h.open('/');
    await h.page.screenshot({ path: path.join(out, 'home-feed-hidden.png') });
    await h.nav('/reels/');
    await h.page.screenshot({ path: path.join(out, 'reels-blocked.png') });
  } finally {
    await h.close();
  }
  console.log('screenshots in', out);
})();
