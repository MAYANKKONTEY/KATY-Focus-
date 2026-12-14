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
    await h.setUsage(17 * 60, 4, 'instagram');
    await h.setUsage(42 * 60, 6, 'youtube');

    await h.settings({ dailyLimitMinutes: 30, ytDailyLimitMinutes: 60 });
    await h.ext.setViewportSize({ width: 360, height: 600 });
    for (const site of ['instagram', 'youtube']) {
      await h.ext.evaluate((s) => localStorage.setItem('kf-popup-site', s), site);
      await h.ext.goto(`${base}/popup/popup.html`);
      await h.ext.waitForTimeout(500);
      await h.ext.screenshot({ path: path.join(out, site === 'instagram' ? 'popup.png' : 'popup-youtube.png'), fullPage: true });
    }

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

    await h.openYT('/');
    await h.page.screenshot({ path: path.join(out, 'youtube-home.png') });
    await h.openYT('/watch?v=lesson');
    await h.page.screenshot({ path: path.join(out, 'youtube-watch.png') });
  } finally {
    await h.close();
  }
  console.log('screenshots in', out);
})();
