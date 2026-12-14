'use strict';

const KF = globalThis.KF;
const UI = globalThis.KFUI;
const $ = (sel) => document.querySelector(sel);

const renderPresets = UI.buildPresets($('#mode'));
const renderToday = {};
for (const site of KF.SITE_IDS) {
  const bar = $('#site-' + site + ' .site-bar');
  bar.append(UI.siteSwitch(site));
  renderToday[site] = UI.buildToday($('#today-' + site), site);
  UI.buildOptions($('#site-' + site + ' .grid'), { site });
}
// Options for both sites go first in the "Both sites" grid.
const both = document.createDocumentFragment();
UI.buildOptions(both, { site: 'all' });
$('#options-all').prepend(both);

function render({ settings, usage }) {
  $('#enabled').checked = settings.enabled;
  UI.renderValues(settings);
  renderPresets(settings);
  for (const site of KF.SITE_IDS) {
    renderToday[site](settings, usage);
    const on = settings[KF.SITES[site].onKey];
    $('#site-' + site).classList.toggle('site-off', !on);
    $('#site-state-' + site).textContent = on ? 'KATY is on here' : 'KATY is off here: ' + KF.SITES[site].name + ' is shown as normal';
  }
  document.body.classList.toggle('inactive', !KF.isActive(settings));
}

function message(text) {
  $('#backup-msg').textContent = text;
}

// ---------- backup ----------

$('#export').addEventListener('click', async () => {
  const { settings } = await UI.loadState();
  const { enabled, pausedUntil, ...choices } = settings; // on/off and pause are not part of a backup
  const blob = new Blob([JSON.stringify({ app: 'KATY Focus', version: 2, settings: choices }, null, 2)],
    { type: 'application/json' });
  const a = UI.node('a', { href: URL.createObjectURL(blob), download: 'katy-focus-settings.json' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  message('Settings saved to katy-focus-settings.json.');
});

$('#import').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const raw = data && data.settings;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('no settings');
    // Only known options with valid values are taken; everything else is ignored.
    const clean = KF.normalize(raw);
    const patch = {};
    for (const k of Object.keys(raw)) {
      if (k in clean && k !== 'enabled' && k !== 'pausedUntil' && clean[k] === raw[k]) patch[k] = clean[k];
    }
    if (!Object.keys(patch).length) throw new Error('nothing usable');
    await UI.save(patch);
    const n = Object.keys(patch).length;
    message('Loaded ' + n + (n === 1 ? ' setting' : ' settings') + ' from ' + file.name + '.');
  } catch (_) {
    message('That file is not a KATY Focus settings file.');
  }
});

$('#reset').addEventListener('click', async () => {
  await UI.save({ ...KF.DEFAULTS });
  message('Back to the defaults (Focused mode, on for both sites).');
});

// ---------- keyboard ----------

$('#change-shortcut').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
chrome.commands.getAll().then((cmds) => {
  const c = cmds.find((x) => x.name === 'toggle-pause');
  if (c && c.shortcut) $('#shortcut').replaceChildren(UI.node('kbd', { textContent: c.shortcut }));
});

// ---------- start ----------

$('#version').textContent = 'KATY Focus v' + chrome.runtime.getManifest().version;
$('#enabled').addEventListener('change', (e) => UI.save({ enabled: e.target.checked, pausedUntil: 0 }));
UI.loadState().then(render);
UI.onStateChange(render);
