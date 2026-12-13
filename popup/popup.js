'use strict';

const KF = globalThis.KF;
const UI = globalThis.KFUI;
const $ = (sel) => document.querySelector(sel);

const QUICK_KEYS = ['homeFeed', 'blockReelsFeed', 'blockExplore', 'grayscale', 'dailyLimitMinutes'];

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

let state = { settings: KF.normalize({}), usage: KF.todayUsage(null) };
let lastReport = null;

// ---------- build ----------

const renderPresets = UI.buildPresets($('#mode'));
const renderToday = UI.buildToday($('#today'));
UI.buildOptions($('#quick'), { keys: QUICK_KEYS, title: 'Quick switches' });

// ---------- status line: on / paused / off ----------

function renderStatus() {
  const s = state.settings;
  const box = $('#status');
  const text = document.createElement('span');
  const say = (bold, rest) => text.replaceChildren(UI.node('strong', { textContent: bold }), ' ' + rest);

  if (!s.enabled) {
    say('Off.', 'Instagram is shown as normal.');
    box.replaceChildren(text);
    return;
  }
  if (s.pausedUntil > Date.now()) {
    const until = new Date(s.pausedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    say('Paused', 'until ' + until + '.');
    const resume = UI.node('button', { type: 'button', className: 'btn', id: 'resume', textContent: 'Resume now' });
    resume.addEventListener('click', () => UI.save({ pausedUntil: 0 }));
    box.replaceChildren(text, resume);
    return;
  }
  say('On.', 'Pause:');
  const pauses = UI.node('span', { className: 'pauses' });
  for (const m of KF.PAUSE_CHOICES) {
    const b = UI.node('button', {
      type: 'button', className: 'btn', id: 'pause-' + m, textContent: m < 60 ? m + ' min' : m / 60 + ' h',
    });
    b.setAttribute('aria-label', 'Pause for ' + (m < 60 ? m + ' minutes' : m / 60 + ' hour'));
    b.addEventListener('click', () => UI.save({ pausedUntil: Date.now() + m * 60_000 }));
    pauses.append(b);
  }
  box.replaceChildren(text, pauses);
}

function render() {
  const s = state.settings;
  $('#enabled').checked = s.enabled;
  UI.renderValues(s);
  renderPresets(s);
  renderToday(s, state.usage);
  document.body.classList.toggle('inactive', !KF.isActive(s));
  renderStatus();
}

// ---------- "This tab" check ----------

function item(label, value, good) {
  const b = UI.node('span', { textContent: value });
  if (good === true) b.className = 'ok';
  if (good === false) b.className = 'miss';
  return UI.node('li', {}, [UI.node('span', { textContent: label }), b]);
}

async function checkTab() {
  const summary = $('#tab-summary');
  const details = $('#tab-details');
  lastReport = null;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || !/^https:\/\/(www\.)?instagram\.com\//.test(tab.url)) {
    summary.textContent = 'Open Instagram to see what is hidden there.';
    details.hidden = true;
    return;
  }
  let r;
  try {
    r = await chrome.tabs.sendMessage(tab.id, { type: 'kf:diagnose' });
  } catch (_) {
    summary.textContent = 'Reload the Instagram tab to start KATY Focus there.';
    details.hidden = true;
    return;
  }
  if (!r) return;
  lastReport = r;

  const marked = Object.values(r.tagged).reduce((a, b) => a + b, 0);
  let line = PAGE_NAMES[r.page] || r.page;
  if (!r.active) line += r.paused ? ' · paused' : ' · off';
  else if (r.blocked) line += ' · blocked';
  else if (r.page === 'home') line += ' · feed: ' + UI.MODE_NAMES[r.homeFeed].toLowerCase();
  if (marked) line += ' · ' + marked + ' hidden (best-effort)';
  summary.textContent = line;

  const ul = UI.node('ul');
  if (r.page === 'home') ul.append(item('Main column', r.found.main ? 'found' : 'not found', r.found.main));
  ul.append(item('Posts on the page', String(r.found.posts)));
  ul.append(item('Reels button', r.found.reelsButton ? 'found' : 'not found', r.found.reelsButton > 0));
  ul.append(item('Explore button', r.found.exploreButton ? 'found' : 'not found', r.found.exploreButton > 0));
  for (const [key, name] of Object.entries(TAG_NAMES)) {
    if (r.tagged[key]) ul.append(item(name, 'marked ×' + r.tagged[key], true));
  }
  $('#tab-body').replaceChildren(ul);
  details.hidden = false;
}

async function copyReport() {
  if (!lastReport) return;
  const report = { extension: 'KATY Focus', report: lastReport, settings: state.settings, browser: navigator.userAgent };
  await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
  $('#copy').textContent = 'Copied';
  setTimeout(() => { $('#copy').textContent = 'Copy report'; }, 1500);
}

// ---------- start ----------

$('#version').textContent = 'v' + chrome.runtime.getManifest().version;
$('#enabled').addEventListener('change', (e) => UI.save({ enabled: e.target.checked, pausedUntil: 0 }));
$('#all-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('#check').addEventListener('click', checkTab);
$('#copy').addEventListener('click', copyReport);

chrome.commands.getAll().then((cmds) => {
  const c = cmds.find((x) => x.name === 'toggle-pause');
  if (c && c.shortcut) {
    $('#shortcut').replaceChildren('Pause: ', UI.node('kbd', { textContent: c.shortcut }));
  }
});

UI.loadState().then((s) => { state = s; render(); checkTab(); });
UI.onStateChange((s) => {
  const settingsChanged = JSON.stringify(s.settings) !== JSON.stringify(state.settings);
  state = s;
  render();
  if (settingsChanged) setTimeout(checkTab, 350); // let the page apply the change first
});
