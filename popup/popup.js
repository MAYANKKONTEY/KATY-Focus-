'use strict';

const KF = globalThis.KF;
const PAUSE_MINUTES = 15;
const $ = (sel) => document.querySelector(sel);

const PAGE_NAMES = {
  home: 'Home', 'reels-feed': 'Reels tab', reel: 'A single reel', explore: 'Explore',
  'explore-tag': 'Hashtag or place page', search: 'Search', people: 'Suggested people',
  stories: 'Stories', post: 'A post', direct: 'Messages', profile: 'A profile',
  'profile-reels': 'Profile reels', other: 'Other page',
};
const TAG_NAMES = {
  sponsored: 'Sponsored posts', suggested: 'Suggested posts', video: 'Video posts',
  stories: 'Stories bar', accounts: 'Account suggestions', more: '“More posts from” grid',
};
const MODE_NAMES = { hide: 'Hide', following: 'Following', show: 'Show' };

let settings = KF.normalize({});
let lastReport = null;

function save(patch) {
  return chrome.storage.sync.set(patch);
}

// ---------- build the option list from FEATURES ----------

function buildGroups() {
  const groups = new Map();
  for (const f of KF.FEATURES) {
    if (!groups.has(f.group)) groups.set(f.group, []);
    groups.get(f.group).push(f);
  }
  const main = $('#groups');
  for (const [name, features] of groups) {
    const card = document.createElement('section');
    card.className = 'card';
    const h = document.createElement('h2');
    h.textContent = name;
    card.append(h);
    for (const f of features) card.append(f.type === 'mode' ? modeRow(f) : switchRow(f));
    main.append(card);
  }
}

function textBlock(f) {
  const text = document.createElement('div');
  text.className = 'text';
  const label = document.createElement('div');
  label.className = 'label';
  label.id = 'lbl-' + f.key;
  label.textContent = f.label + ' ';
  if (f.reliability === 'best-effort') {
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = 'best-effort';
    label.append(tag);
  }
  const help = document.createElement('div');
  help.className = 'help';
  help.textContent = f.help;
  text.append(label, help);
  return text;
}

function switchRow(f) {
  const row = document.createElement('div');
  row.className = 'row';
  const sw = document.createElement('label');
  sw.className = 'switch';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('role', 'switch');
  input.id = 'opt-' + f.key;
  input.dataset.key = f.key;
  input.setAttribute('aria-labelledby', 'lbl-' + f.key);
  input.addEventListener('change', () => save({ [f.key]: input.checked }));
  sw.append(input, document.createElement('span'));
  row.append(textBlock(f), sw);
  return row;
}

function modeRow(f) {
  const row = document.createElement('div');
  row.className = 'row';
  const text = textBlock(f);
  const seg = document.createElement('div');
  seg.className = 'seg';
  seg.setAttribute('role', 'radiogroup');
  seg.setAttribute('aria-labelledby', 'lbl-' + f.key);
  for (const mode of KF.HOME_FEED_MODES.slice().reverse()) { // hide, following, show
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = f.key;
    input.value = mode;
    input.id = 'opt-' + f.key + '-' + mode;
    input.addEventListener('change', () => { if (input.checked) save({ [f.key]: mode }); });
    const span = document.createElement('span');
    span.textContent = MODE_NAMES[mode];
    label.append(input, span);
    seg.append(label);
  }
  text.append(seg);
  row.append(text);
  return row;
}

// ---------- show current settings ----------

function render() {
  $('#enabled').checked = settings.enabled;
  for (const input of document.querySelectorAll('input[data-key]')) {
    input.checked = !!settings[input.dataset.key];
  }
  for (const input of document.querySelectorAll('input[name="homeFeed"]')) {
    input.checked = input.value === settings.homeFeed;
  }
  document.body.classList.toggle('inactive', !KF.isActive(settings));
  renderStatus();
}

function renderStatus() {
  const box = $('#status');
  box.replaceChildren();
  const text = document.createElement('span');
  const say = (bold, rest) => {
    const b = document.createElement('strong');
    b.textContent = bold;
    text.replaceChildren(b, ' ' + rest);
  };
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';

  if (!settings.enabled) {
    say('Off.', 'Instagram is shown as normal.');
    box.append(text);
    return;
  }
  if (settings.pausedUntil > Date.now()) {
    const until = new Date(settings.pausedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    say('Paused', 'until ' + until + '.');
    btn.id = 'resume';
    btn.textContent = 'Resume now';
    btn.addEventListener('click', () => save({ pausedUntil: 0 }));
  } else {
    say('On.', 'Hooks are hidden.');
    btn.id = 'pause';
    btn.textContent = 'Pause ' + PAUSE_MINUTES + ' min';
    btn.addEventListener('click', () => save({ pausedUntil: Date.now() + PAUSE_MINUTES * 60_000 }));
  }
  box.append(text, btn);
}

// ---------- "This tab" check ----------

function item(label, value, good) {
  const li = document.createElement('li');
  const a = document.createElement('span');
  a.textContent = label;
  const b = document.createElement('span');
  b.textContent = value;
  if (good === true) b.className = 'ok';
  if (good === false) b.className = 'miss';
  li.append(a, b);
  return li;
}

async function checkTab() {
  const body = $('#tab-body');
  const copy = $('#copy');
  copy.hidden = true;
  lastReport = null;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  // Without the "tabs" permission, tab.url is only visible for Instagram tabs (our host).
  if (!tab || !tab.url || !/^https:\/\/(www\.)?instagram\.com\//.test(tab.url)) {
    body.textContent = 'Open Instagram to see what is hidden there.';
    return;
  }
  let r;
  try {
    r = await chrome.tabs.sendMessage(tab.id, { type: 'kf:diagnose' });
  } catch (_) {
    body.textContent = 'Reload the Instagram tab to start KATY Focus there.';
    return;
  }
  if (!r) {
    body.textContent = 'No answer from this tab. Reload it and try again.';
    return;
  }
  lastReport = r;

  const ul = document.createElement('ul');
  let pageLine = PAGE_NAMES[r.page] || r.page;
  if (!r.active) pageLine += r.paused ? ' · paused' : ' · off';
  else if (r.blocked) pageLine += ' · blocked';
  else if (r.page === 'home') pageLine += ' · feed: ' + MODE_NAMES[r.homeFeed].toLowerCase();
  ul.append(item('Page', pageLine));

  if (r.page === 'home') ul.append(item('Main column', r.found.main ? 'found' : 'not found', r.found.main));
  ul.append(item('Posts on the page', String(r.found.posts)));
  ul.append(item('Reels button', r.found.reelsButton ? 'found' : 'not found', r.found.reelsButton > 0));
  ul.append(item('Explore button', r.found.exploreButton ? 'found' : 'not found', r.found.exploreButton > 0));

  for (const [key, name] of Object.entries(TAG_NAMES)) {
    if (r.tagged[key]) ul.append(item(name, 'marked ×' + r.tagged[key], true));
  }
  body.replaceChildren(ul);
  copy.hidden = false;
}

async function copyReport() {
  if (!lastReport) return;
  const report = { extension: 'KATY Focus', report: lastReport, settings, browser: navigator.userAgent };
  await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
  $('#copy').textContent = 'Copied';
  setTimeout(() => { $('#copy').textContent = 'Copy report'; }, 1500);
}

// ---------- start ----------

buildGroups();
$('#version').textContent = 'v' + chrome.runtime.getManifest().version;
$('#enabled').addEventListener('change', (e) => save({ enabled: e.target.checked, pausedUntil: 0 }));
$('#reset').addEventListener('click', () => save({ ...KF.DEFAULTS }));
$('#check').addEventListener('click', checkTab);
$('#copy').addEventListener('click', copyReport);

chrome.storage.sync.get(null).then((s) => { settings = KF.normalize(s); render(); checkTab(); });
chrome.storage.onChanged.addListener((_, area) => {
  if (area !== 'sync') return;
  chrome.storage.sync.get(null).then((s) => {
    settings = KF.normalize(s);
    render();
    setTimeout(checkTab, 350); // let the page apply the change first
  });
});
