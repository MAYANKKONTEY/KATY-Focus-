'use strict';

const KF = globalThis.KF;
const UI = globalThis.KFUI;
const $ = (sel) => document.querySelector(sel);

const QUICK_KEYS = {
  instagram: ['homeFeed', 'blockReelsFeed', 'blockExplore', 'grayscale', 'dailyLimitMinutes'],
  youtube: ['ytHomeFeed', 'ytShorts', 'ytHideRelated', 'ytNoAutoplay', 'ytDailyLimitMinutes'],
};
const SITE_KEY = 'kf-popup-site'; // the site tab last chosen in the popup

let state = { settings: KF.normalize({}), usage: KF.todayUsage(null) };
let lastReport = null;

// ---------- build ----------

const renderPresets = UI.buildPresets($('#mode'), { short: true });
const renderToday = {};
for (const site of KF.SITE_IDS) {
  const panel = $('#panel-' + site);
  // The site's on/off switch sits at the top right of its panel, beside today's time.
  const head = UI.node('div', { className: 'site-head' }, [
    UI.node('span', { className: 'site-name', id: 'site-label-' + site, textContent: 'On' }),
    UI.siteSwitch(site),
  ]);
  const today = UI.node('div', { className: 'site-today' });
  const quick = UI.node('div', { className: 'quick' });
  panel.append(head, today, quick);
  renderToday[site] = UI.buildToday(today, site, { compact: true });
  UI.buildOptions(quick, { keys: QUICK_KEYS[site], compact: true });
}

function showSite(site) {
  for (const id of KF.SITE_IDS) {
    $('#tab-' + id).setAttribute('aria-selected', String(id === site));
    $('#panel-' + id).hidden = id !== site;
  }
  try { localStorage.setItem(SITE_KEY, site); } catch (_) { /* not important */ }
}

for (const site of KF.SITE_IDS) $('#tab-' + site).addEventListener('click', () => showSite(site));
document.querySelector('.site-tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const current = KF.SITE_IDS.findIndex((id) => $('#tab-' + id).getAttribute('aria-selected') === 'true');
  const next = KF.SITE_IDS[(current + (e.key === 'ArrowRight' ? 1 : KF.SITE_IDS.length - 1)) % KF.SITE_IDS.length];
  showSite(next);
  $('#tab-' + next).focus();
});

// ---------- status line: on / paused / off ----------

function renderStatus() {
  const s = state.settings;
  const box = $('#status');
  const text = document.createElement('span');
  const say = (bold, rest) => text.replaceChildren(UI.node('strong', { textContent: bold }), ' ' + rest);

  if (!s.enabled) {
    say('Off.', 'Instagram and YouTube are shown as normal.');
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
  for (const site of KF.SITE_IDS) {
    renderToday[site](s, state.usage);
    $('#panel-' + site).classList.toggle('site-off', !s[KF.SITES[site].onKey]);
    $('#site-label-' + site).textContent = s[KF.SITES[site].onKey] ? 'On' : 'Off';
  }
  document.body.classList.toggle('inactive', !KF.isActive(s));
  renderStatus();
}

// ---------- "This tab" check ----------

function item([label, value, good]) {
  const b = UI.node('span', { textContent: value });
  if (good === true) b.className = 'ok';
  if (good === false) b.className = 'miss';
  return UI.node('li', {}, [UI.node('span', { textContent: label }), b]);
}

async function checkTab({ follow = false } = {}) {
  const summary = $('#tab-summary');
  const details = $('#tab-details');
  const toggle = $('#tab-toggle');
  lastReport = null;
  const noDetails = () => { details.hidden = true; toggle.hidden = true; toggle.setAttribute('aria-expanded', 'false'); };

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = tab && tab.url ? KF.siteOf(tab.url) : null;
  if (!site) {
    summary.textContent = 'Open Instagram or YouTube to check a tab.';
    noDetails();
    return;
  }
  if (follow) showSite(site);
  let r;
  try {
    r = await chrome.tabs.sendMessage(tab.id, { type: 'kf:diagnose' });
  } catch (_) {
    summary.textContent = 'Reload the ' + KF.SITES[site].name + ' tab to start KATY Focus there.';
    noDetails();
    return;
  }
  if (!r) return;
  lastReport = r;

  let line = KF.SITES[r.site].name + ': ' + r.pageName;
  if (!r.active) line += r.paused ? ' · paused' : !r.siteOn ? ' · KATY is off here' : ' · off';
  else if (r.blocked) line += ' · blocked';
  if (r.active && r.marked) line += ' · ' + r.marked + ' hidden';
  summary.textContent = line;

  const ul = UI.node('ul', {}, (r.items || []).map(item));
  $('#tab-body').replaceChildren(ul);
  toggle.hidden = false;
  details.hidden = toggle.getAttribute('aria-expanded') !== 'true';
}

function toggleDetails() {
  const toggle = $('#tab-toggle');
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.textContent = open ? 'Hide details' : 'Details';
  $('#tab-details').hidden = !open;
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
$('#check').addEventListener('click', () => checkTab());
$('#copy').addEventListener('click', copyReport);
$('#tab-toggle').addEventListener('click', toggleDetails);

chrome.commands.getAll().then((cmds) => {
  const c = cmds.find((x) => x.name === 'toggle-pause');
  if (c && c.shortcut) {
    $('#shortcut').replaceChildren('Pause: ', UI.node('kbd', { textContent: c.shortcut }));
  }
});

let remembered = null;
try { remembered = localStorage.getItem(SITE_KEY); } catch (_) { /* not important */ }
showSite(KF.SITE_IDS.includes(remembered) ? remembered : 'instagram');

UI.loadState().then((s) => { state = s; render(); checkTab({ follow: true }); });
UI.onStateChange((s) => {
  const settingsChanged = JSON.stringify(s.settings) !== JSON.stringify(state.settings);
  state = s;
  render();
  if (settingsChanged) setTimeout(() => checkTab(), 350); // let the page apply the change first
});
