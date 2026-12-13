'use strict';

const KF = globalThis.KF;
const UI = globalThis.KFUI;
const $ = (sel) => document.querySelector(sel);

const renderPresets = UI.buildPresets($('#mode'));
const renderToday = UI.buildToday($('#today'));
UI.buildOptions($('#options'));

function render({ settings, usage }) {
  $('#enabled').checked = settings.enabled;
  UI.renderValues(settings);
  renderPresets(settings);
  renderToday(settings, usage);
  document.body.classList.toggle('inactive', !KF.isActive(settings));
}

function message(text) {
  $('#backup-msg').textContent = text;
}

// ---------- backup ----------

$('#export').addEventListener('click', async () => {
  const { settings } = await UI.loadState();
  const { enabled, pausedUntil, ...choices } = settings; // on/off and pause are not part of a backup
  const blob = new Blob([JSON.stringify({ app: 'KATY Focus', version: 1, settings: choices }, null, 2)],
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
    if (!raw || typeof raw !== 'object') throw new Error('no settings');
    // Only known options with valid values are taken; everything else is ignored.
    const clean = KF.normalize(raw);
    const patch = {};
    for (const k of Object.keys(raw)) if (k in clean && k !== 'enabled' && k !== 'pausedUntil') patch[k] = clean[k];
    await UI.save(patch);
    message('Loaded ' + Object.keys(patch).length + ' settings from ' + file.name + '.');
  } catch (_) {
    message('That file is not a KATY Focus settings file.');
  }
});

$('#reset').addEventListener('click', async () => {
  await UI.save({ ...KF.DEFAULTS });
  message('Back to the defaults (Focused mode).');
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
