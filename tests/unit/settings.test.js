'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULTS, FEATURES, HIDE_KEYS, normalize, isActive, attrName } = require('../../src/settings.js');

test('normalize fills defaults and drops unknown or invalid values', () => {
  assert.deepEqual(normalize(undefined), { ...DEFAULTS });
  assert.deepEqual(normalize(null), { ...DEFAULTS });
  const s = normalize({ homeFeed: 'weird', hideSponsored: 'yes', pausedUntil: -5, extra: 1, blockStories: true });
  assert.equal(s.homeFeed, DEFAULTS.homeFeed);
  assert.equal(s.hideSponsored, DEFAULTS.hideSponsored);
  assert.equal(s.pausedUntil, 0);
  assert.equal(s.blockStories, true);
  assert.ok(!('extra' in s));
});

test('isActive: off, paused and expired pause', () => {
  const now = 1_000_000;
  assert.equal(isActive({}, now), true);
  assert.equal(isActive({ enabled: false }, now), false);
  assert.equal(isActive({ pausedUntil: now + 1 }, now), false);
  assert.equal(isActive({ pausedUntil: now - 1 }, now), true);
});

test('every setting except internal ones appears once in the popup list', () => {
  const listed = FEATURES.map((f) => f.key);
  assert.equal(new Set(listed).size, listed.length, 'no duplicates');
  const expected = Object.keys(DEFAULTS).filter((k) => k !== 'enabled' && k !== 'pausedUntil');
  assert.deepEqual([...listed].sort(), [...expected].sort());
  for (const f of FEATURES) {
    assert.ok(['solid', 'best-effort'].includes(f.reliability), f.key);
    assert.ok(f.label && f.help && f.group, f.key);
  }
});

test('attribute names used by content.css', () => {
  assert.equal(attrName('hideStoriesTray'), 'data-kf-hide-stories-tray');
  assert.ok(HIDE_KEYS.includes('hideReelsButton'));
  assert.ok(!HIDE_KEYS.includes('blockReelsFeed'));
});

test('content.css has a rule for every hide setting', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../src/content.css'), 'utf8');
  for (const key of HIDE_KEYS) {
    assert.ok(css.includes('[' + attrName(key) + ']'), key + ' has no CSS rule');
  }
});
