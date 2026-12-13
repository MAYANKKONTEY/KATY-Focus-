// Renders icons/icon.svg to the PNG sizes Chrome needs, plus grey "off" versions.
// Usage: node scripts/build-icons.mjs
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const svg = await readFile(path.join(root, 'icons/icon.svg'), 'utf8');

const off = svg
  .replace(/#FF7B00/g, '#c9bfb2').replace(/#FFEA00/g, '#e6ded3')
  .replace(/#583101/g, '#5a5149').replace(/#FFEDD8/g, '#f2ede7').replace(/#FFB347/g, '#9a9088');

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, source] of [['icon', svg], ['icon-off', off]]) {
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    const sized = source.replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`);
    await page.locator('svg').screenshot({
      path: path.join(root, 'icons', `${name}-${size}.png`),
      omitBackground: true,
    });
  }
}
await browser.close();
console.log('icons written');
