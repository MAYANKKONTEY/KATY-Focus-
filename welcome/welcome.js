'use strict';

const KF = globalThis.KF;
const UI = globalThis.KFUI;
const $ = (sel) => document.querySelector(sel);
const TAB_PATTERNS = KF.SITE_IDS.flatMap((id) => KF.SITES[id].tabPatterns);

const renderPresets = UI.buildPresets($('#mode'));
UI.buildOptions($('#limit'), { keys: KF.LIMIT_KEYS, withSite: true });

function render({ settings }) {
  UI.renderValues(settings);
  renderPresets(settings);
}

async function showTabs() {
  const tabs = await chrome.tabs.query({ url: TAB_PATTERNS });
  const reload = $('#reload');
  if (!tabs.length) {
    $('#tabs-line').textContent = 'You’re all set. Open Instagram or YouTube and KATY starts working.';
    reload.hidden = true;
    return;
  }
  $('#tabs-line').textContent = tabs.length === 1
    ? 'You have 1 Instagram or YouTube tab open. It needs one reload before KATY can work there.'
    : 'You have ' + tabs.length + ' Instagram and YouTube tabs open. They need one reload before KATY can work there.';
  reload.hidden = false;
}

$('#reload').addEventListener('click', async () => {
  const tabs = await chrome.tabs.query({ url: TAB_PATTERNS });
  await Promise.all(tabs.map((t) => chrome.tabs.reload(t.id)));
  $('#tabs-line').textContent = 'Reloaded. KATY is working in those tabs now.';
  $('#reload').hidden = true;
});

chrome.commands.getAll().then((cmds) => {
  const c = cmds.find((x) => x.name === 'toggle-pause');
  if (c && c.shortcut) {
    $('#shortcut-tip').replaceChildren('Need a site for a moment? Press ', UI.node('kbd', { textContent: c.shortcut }),
      ' to pause for 15 minutes, and again to resume.');
  }
});

UI.loadState().then(render);
UI.onStateChange(render);
showTabs();
