'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  SITES, SITE_IDS, DEFAULTS, FEATURES, PRESET_KEYS, PRESETS, LIMIT_CHOICES, LIMIT_KEYS,
  normalize, isActive, presetOf, attrKeys, attrName, siteOf, dayKey, todayUsage, formatDuration,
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
  assert.equal(normalize({ ytShorts: 'block' }).ytShorts, 'block');
  assert.equal(normalize({ ytShorts: 'following' }).ytShorts, DEFAULTS.ytShorts, 'modes are checked per option');
  assert.equal(normalize({ ytHomeFeed: 'subscriptions' }).ytHomeFeed, 'subscriptions');
  assert.equal(normalize({ homeFeed: 'subscriptions' }).homeFeed, DEFAULTS.homeFeed);
});

test('a 0.2 settings object keeps its choices and gets the YouTube defaults', () => {
  const old = { enabled: true, pausedUntil: 0, homeFeed: 'following', blockStories: true, dailyLimitMinutes: 30 };
  const s = normalize(old);
  assert.equal(s.homeFeed, 'following');
  assert.equal(s.blockStories, true);
  assert.equal(s.dailyLimitMinutes, 30);
  assert.equal(s.youtubeOn, true);
  assert.equal(s.ytHomeFeed, 'hide');
});

test('isActive: off, paused, expired pause, and each site on its own', () => {
  const now = 1_000_000;
  assert.equal(isActive({}, now), true);
  assert.equal(isActive({ enabled: false }, now), false);
  assert.equal(isActive({ pausedUntil: now + 1 }, now), false);
  assert.equal(isActive({ pausedUntil: now - 1 }, now), true);
  assert.equal(isActive({ youtubeOn: false }, now, 'youtube'), false);
  assert.equal(isActive({ youtubeOn: false }, now, 'instagram'), true);
  assert.equal(isActive({ instagramOn: false }, now, 'instagram'), false);
  assert.equal(isActive({ enabled: false }, now, 'youtube'), false);
});

test('siteOf: only the sites KATY runs on', () => {
  assert.equal(siteOf('https://www.instagram.com/reels/'), 'instagram');
  assert.equal(siteOf('https://instagram.com/'), 'instagram');
  assert.equal(siteOf('https://www.youtube.com/watch?v=x'), 'youtube');
  assert.equal(siteOf('https://music.youtube.com/'), null);
  assert.equal(siteOf('https://www.youtube.com.evil.example/'), null);
  assert.equal(siteOf('not a url'), null);
  assert.deepEqual(SITE_IDS, ['instagram', 'youtube']);
  for (const id of SITE_IDS) {
    assert.ok(SITES[id].onKey in DEFAULTS && SITES[id].limitKey in DEFAULTS, id);
    assert.ok(LIMIT_KEYS.includes(SITES[id].limitKey), id);
  }
});

test('every setting except on/off and pause appears once in the option list', () => {
  const listed = FEATURES.map((f) => f.key);
  assert.equal(new Set(listed).size, listed.length, 'no duplicates');
  const expected = Object.keys(DEFAULTS)
    .filter((k) => !['enabled', 'pausedUntil', 'instagramOn', 'youtubeOn'].includes(k));
  assert.deepEqual([...listed].sort(), [...expected].sort());
  for (const f of FEATURES) {
    assert.ok(['solid', 'best-effort'].includes(f.reliability), f.key);
    assert.ok(f.label && f.help && f.group, f.key);
    assert.ok(['instagram', 'youtube', 'all'].includes(f.site), f.key);
    if (f.site === 'youtube') assert.ok(f.key.startsWith('yt'), f.key + ' is a YouTube option');
    if (f.type === 'mode') assert.ok(f.modes.some(([m]) => m === DEFAULTS[f.key]), f.key + ' default is a mode');
  }
});

test('attribute names used by the site CSS files', () => {
  assert.equal(attrName('hideStoriesTray'), 'data-kf-hide-stories-tray');
  assert.equal(attrName('ytHideShorts'), 'data-kf-yt-hide-shorts');
  assert.ok(attrKeys('instagram').includes('hideReelsButton'));
  assert.ok(attrKeys('instagram').includes('grayscale'));
  assert.ok(!attrKeys('instagram').includes('blockReelsFeed'));
  assert.ok(!attrKeys('instagram').includes('ytHideShorts'));
  assert.ok(attrKeys('youtube').includes('ytHideRelated'));
  assert.ok(!attrKeys('youtube').includes('ytNoAutoplay'), 'autoplay is switched in the page, not with CSS');
});

test('each site CSS file has a rule for every attribute setting', () => {
  for (const site of SITE_IDS) {
    const css = fs.readFileSync(path.join(__dirname, '../../src/sites/' + site + '.css'), 'utf8');
    for (const key of attrKeys(site)) {
      const f = FEATURES.find((x) => x.key === key);
      const needle = f.type === 'mode' ? '[' + attrName(key) + '="hide"]' : '[' + attrName(key) + ']';
      assert.ok(css.includes(needle), site + ': ' + key + ' has no CSS rule');
    }
  }
});

test('the manifest loads each site its own files, with the core last', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../manifest.json'), 'utf8'));
  for (const site of SITE_IDS) {
    const cs = manifest.content_scripts.find((c) => c.css.includes('src/sites/' + site + '.css'));
    assert.ok(cs, site + ' has content scripts');
    assert.equal(cs.js[0], 'src/settings.js');
    assert.equal(cs.js[cs.js.length - 1], 'src/core.js');
    assert.ok(cs.js.includes('src/sites/' + site + '.js'));
    for (const m of cs.matches) assert.equal(siteOf(m.replace('*', '')), site, m);
    for (const p of SITES[site].tabPatterns) assert.ok(manifest.host_permissions.includes(p), p);
  }
});

test('presets: complete, valid, recognised, and never touch on/off, pause or the limits', () => {
  assert.deepEqual(Object.keys(PRESETS), ['gentle', 'focused', 'strict']);
  for (const [name, p] of Object.entries(PRESETS)) {
    assert.deepEqual(Object.keys(p.values).sort(), [...PRESET_KEYS].sort(), name + ' covers every option');
    assert.deepEqual(normalize(p.values), normalize({ ...DEFAULTS, ...p.values }), name + ' values are valid');
    assert.equal(presetOf({ ...DEFAULTS, ...p.values }), name);
    for (const k of ['enabled', 'pausedUntil', 'instagramOn', 'youtubeOn', ...LIMIT_KEYS]) {
      assert.ok(!(k in p.values), name + ' sets ' + k);
    }
  }
  assert.equal(presetOf(DEFAULTS), 'focused', 'the defaults are the Focused mode');
  assert.equal(presetOf({ ...DEFAULTS, blockStories: true }), 'custom');
  assert.equal(presetOf({ ...DEFAULTS, dailyLimitMinutes: 30, ytDailyLimitMinutes: 60 }), 'focused',
    'the limits do not change the mode');
  assert.equal(presetOf({ ...DEFAULTS, youtubeOn: false }), 'focused', 'a site switch does not change the mode');
  assert.equal(presetOf({ ...DEFAULTS, ytHideComments: true }), 'custom');
});

test('presets go from loose to strict', () => {
  const blocks = (p) => Object.values(p.values).filter((v) => v === true || v === 'hide' || v === 'block').length;
  assert.ok(blocks(PRESETS.gentle) < blocks(PRESETS.focused));
  assert.ok(blocks(PRESETS.focused) < blocks(PRESETS.strict));
  assert.equal(PRESETS.strict.values.allowOpenAnyway, false);
  assert.equal(PRESETS.gentle.values.blockReelsFeed, false);
  assert.equal(PRESETS.gentle.values.ytShorts, 'show');
  assert.equal(PRESETS.strict.values.ytShorts, 'block');
});

test('limit choices start with "no limit"', () => {
  assert.equal(LIMIT_CHOICES[0], 0);
  assert.ok(LIMIT_CHOICES.every((m, i) => i === 0 || m > LIMIT_CHOICES[i - 1]));
});

test('dayKey and todayUsage: per site, reset at local midnight', () => {
  const d = new Date(2026, 11, 13, 23, 59);
  const zero = { seconds: 0, blocks: 0 };
  assert.equal(dayKey(d), '2026-12-13');
  const today = { day: '2026-12-13', instagram: { seconds: 90, blocks: 2 }, youtube: { seconds: 30, blocks: 1 } };
  assert.deepEqual(todayUsage(today, d), today);
  assert.deepEqual(todayUsage({ ...today, day: '2026-12-12' }, d), { day: '2026-12-13', instagram: zero, youtube: zero });
  assert.deepEqual(todayUsage(undefined, d), { day: '2026-12-13', instagram: zero, youtube: zero });
  assert.deepEqual(todayUsage({ day: '2026-12-13', instagram: { seconds: -4, blocks: 'x' }, youtube: 5 }, d),
    { day: '2026-12-13', instagram: zero, youtube: zero });
});

test('todayUsage reads a 0.2 record as Instagram time', () => {
  const d = new Date(2026, 11, 13, 12, 0);
  assert.deepEqual(todayUsage({ day: '2026-12-13', seconds: 90, blocks: 2 }, d),
    { day: '2026-12-13', instagram: { seconds: 90, blocks: 2 }, youtube: { seconds: 0, blocks: 0 } });
});

test('formatDuration', () => {
  assert.equal(formatDuration(0), '0 s');
  assert.equal(formatDuration(45), '45 s');
  assert.equal(formatDuration(60), '1 min');
  assert.equal(formatDuration(17 * 60 + 20), '17 min');
  assert.equal(formatDuration(3600), '1 h');
  assert.equal(formatDuration(3900), '1 h 5 min');
});
