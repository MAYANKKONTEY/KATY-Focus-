'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  DEFAULTS, FEATURES, ATTR_KEYS, PRESET_KEYS, PRESETS, LIMIT_CHOICES,
  normalize, isActive, presetOf, attrName, dayKey, todayUsage, formatDuration,
} = require('../../src/settings.js');

test('normalize fills defaults and drops unknown or invalid values', () => {
  assert.deepEqual(normalize(undefined), { ...DEFAULTS });
  assert.deepEqual(normalize(null), { ...DEFAULTS });
  const s = normalize({
    homeFeed: 'weird', hideSponsored: 'yes', pausedUntil: -5, extra: 1, blockStories: true,
    dailyLimitMinutes: 7, grayscale: 1,
  });
  assert.equal(s.homeFeed, DEFAULTS.homeFeed);
  assert.equal(s.hideSponsored, DEFAULTS.hideSponsored);
  assert.equal(s.pausedUntil, 0);
  assert.equal(s.blockStories, true);
  assert.equal(s.dailyLimitMinutes, 0, 'only listed limits are allowed');
  assert.equal(s.grayscale, false);
  assert.ok(!('extra' in s));
  assert.equal(normalize({ dailyLimitMinutes: 30 }).dailyLimitMinutes, 30);
});

test('isActive: off, paused and expired pause', () => {
  const now = 1_000_000;
  assert.equal(isActive({}, now), true);
  assert.equal(isActive({ enabled: false }, now), false);
  assert.equal(isActive({ pausedUntil: now + 1 }, now), false);
  assert.equal(isActive({ pausedUntil: now - 1 }, now), true);
});

test('every setting except on/off and pause appears once in the option list', () => {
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
  assert.ok(ATTR_KEYS.includes('hideReelsButton'));
  assert.ok(ATTR_KEYS.includes('grayscale'));
  assert.ok(!ATTR_KEYS.includes('blockReelsFeed'));
});

test('content.css has a rule for every attribute setting', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../src/content.css'), 'utf8');
  for (const key of ATTR_KEYS) {
    assert.ok(css.includes('[' + attrName(key) + ']'), key + ' has no CSS rule');
  }
});

test('presets: complete, valid, recognised, and never touch on/off, pause or the limit', () => {
  assert.deepEqual(Object.keys(PRESETS), ['gentle', 'focused', 'strict']);
  for (const [name, p] of Object.entries(PRESETS)) {
    assert.deepEqual(Object.keys(p.values).sort(), [...PRESET_KEYS].sort(), name + ' covers every option');
    assert.deepEqual(normalize(p.values), normalize({ ...DEFAULTS, ...p.values }), name + ' values are valid');
    assert.equal(presetOf({ ...DEFAULTS, ...p.values }), name);
    for (const k of ['enabled', 'pausedUntil', 'dailyLimitMinutes']) assert.ok(!(k in p.values), name + ' sets ' + k);
  }
  assert.equal(presetOf(DEFAULTS), 'focused', 'the defaults are the Focused mode');
  assert.equal(presetOf({ ...DEFAULTS, blockStories: true }), 'custom');
  assert.equal(presetOf({ ...DEFAULTS, dailyLimitMinutes: 30 }), 'focused', 'the limit does not change the mode');
});

test('presets go from loose to strict', () => {
  const blocks = (p) => Object.values(p.values).filter((v) => v === true || v === 'hide').length;
  assert.ok(blocks(PRESETS.gentle) < blocks(PRESETS.focused));
  assert.ok(blocks(PRESETS.focused) < blocks(PRESETS.strict));
  assert.equal(PRESETS.strict.values.allowOpenAnyway, false);
  assert.equal(PRESETS.gentle.values.blockReelsFeed, false);
});

test('limit choices start with "no limit"', () => {
  assert.equal(LIMIT_CHOICES[0], 0);
  assert.ok(LIMIT_CHOICES.every((m, i) => i === 0 || m > LIMIT_CHOICES[i - 1]));
});

test('dayKey and todayUsage reset at local midnight', () => {
  const d = new Date(2026, 11, 13, 23, 59);
  assert.equal(dayKey(d), '2026-12-13');
  assert.deepEqual(todayUsage({ day: '2026-12-13', seconds: 90, blocks: 2 }, d), { day: '2026-12-13', seconds: 90, blocks: 2 });
  assert.deepEqual(todayUsage({ day: '2026-12-12', seconds: 90, blocks: 2 }, d), { day: '2026-12-13', seconds: 0, blocks: 0 });
  assert.deepEqual(todayUsage(undefined, d), { day: '2026-12-13', seconds: 0, blocks: 0 });
  assert.deepEqual(todayUsage({ day: '2026-12-13', seconds: -4, blocks: 'x' }, d), { day: '2026-12-13', seconds: 0, blocks: 0 });
});

test('formatDuration', () => {
  assert.equal(formatDuration(0), '0 s');
  assert.equal(formatDuration(45), '45 s');
  assert.equal(formatDuration(60), '1 min');
  assert.equal(formatDuration(17 * 60 + 20), '17 min');
  assert.equal(formatDuration(3600), '1 h');
  assert.equal(formatDuration(3900), '1 h 5 min');
});
