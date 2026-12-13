'use strict';

const UI = globalThis.KFUI;
const $ = (sel) => document.querySelector(sel);
const IG_TABS = ['https://www.instagram.com/*', 'https://instagram.com/*'];

const renderPresets = UI.buildPresets($('#mode'));
UI.buildOptions($('#limit'), { keys: ['dailyLimitMinutes'] });

function render({ settings }) {
  UI.renderValues(settings);
  renderPresets(settings);
}

async function showTabs() {
  const tabs = await chrome.tabs.query({ url: IG_TABS });
  const reload = $('#reload');
  if (!tabs.length) {
    $('#tabs-line').textContent = 'You’re all set. Open Instagram and KATY starts working.';
    reload.hidden = true;
    return;
  }
  $('#tabs-line').textContent = tabs.length === 1
    ? 'You have 1 Instagram tab open. It needs one reload before KATY can work there.'
    : 'You have ' + tabs.length + ' Instagram tabs open. They need one reload before KATY can work there.';
  reload.hidden = false;
}

$('#reload').addEventListener('click', async () => {
  const tabs = await chrome.tabs.query({ url: IG_TABS });
  await Promise.all(tabs.map((t) => chrome.tabs.reload(t.id)));
  $('#tabs-line').textContent = 'Reloaded. KATY is working in your Instagram tabs.';
  $('#reload').hidden = true;
});

chrome.commands.getAll().then((cmds) => {
  const c = cmds.find((x) => x.name === 'toggle-pause');
  if (c && c.shortcut) {
    $('#shortcut-tip').replaceChildren('Need Instagram for a moment? Press ', UI.node('kbd', { textContent: c.shortcut }),
      ' to pause for 15 minutes, and again to resume.');
  }
});

UI.loadState().then(render);
UI.onStateChange(render);
showTabs();
