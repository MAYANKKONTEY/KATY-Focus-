/*
 * Service worker:
 *  - fills in missing settings on install/update and opens the welcome page on first install
 *  - keeps the toolbar icon in step with on / off / paused (an alarm ends a pause)
 *  - adds up today's time and block count per site from all tabs (chrome.storage.local)
 *  - handles the keyboard shortcut (pause / resume)
 */
importScripts('settings.js');

const KF = globalThis.KF;
const PAUSE_ALARM = 'kf-pause-end';
const SHORTCUT_PAUSE_MINUTES = 15;

const ICONS_ON = { 16: '/icons/icon-16.png', 32: '/icons/icon-32.png', 48: '/icons/icon-48.png', 128: '/icons/icon-128.png' };
const ICONS_OFF = { 16: '/icons/icon-off-16.png', 32: '/icons/icon-off-32.png', 48: '/icons/icon-off-48.png', 128: '/icons/icon-off-128.png' };

async function getSettings() {
  return KF.normalize(await chrome.storage.sync.get(null));
}

async function refreshIcon() {
  const s = await getSettings();
  const paused = s.enabled && s.pausedUntil > Date.now();
  const on = s.enabled && !paused;

  await chrome.action.setIcon({ path: on ? ICONS_ON : ICONS_OFF });
  await chrome.action.setBadgeText({ text: paused ? 'II' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#FF7B00' });
  await chrome.action.setTitle({
    title: on ? 'KATY Focus: on' : paused ? 'KATY Focus: paused (Alt+Shift+K resumes)' : 'KATY Focus: off',
  });

  await chrome.alarms.clear(PAUSE_ALARM);
  if (paused) chrome.alarms.create(PAUSE_ALARM, { when: s.pausedUntil + 500 });
}

// ---------- today's usage: one queue, so updates from several tabs never overwrite each other ----------

let usageQueue = Promise.resolve();

function updateUsage(change) {
  usageQueue = usageQueue
    .then(async () => {
      const { usage } = await chrome.storage.local.get('usage');
      const today = KF.todayUsage(usage);
      change(today);
      await chrome.storage.local.set({ usage: today });
    })
    .catch(() => {});
  return usageQueue;
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || !sender.tab) return; // only content scripts report usage
  // The site must be one KATY runs on, and the message must come from a tab on that site.
  const site = KF.SITE_IDS.includes(msg.site) ? msg.site : null;
  if (!site || KF.siteOf(sender.url || sender.tab.url || '') !== site) return;
  if (msg.type === 'kf:usage') {
    const seconds = Math.min(Math.max(Number(msg.seconds) || 0, 0), 60);
    if (seconds) updateUsage((u) => { u[site].seconds += seconds; });
  } else if (msg.type === 'kf:blocked') {
    updateUsage((u) => { u[site].blocks += 1; });
  }
});

// ---------- keyboard shortcut ----------

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-pause') return;
  const s = await getSettings();
  if (!s.enabled) {
    await chrome.storage.sync.set({ enabled: true, pausedUntil: 0 });
  } else if (s.pausedUntil > Date.now()) {
    await chrome.storage.sync.set({ pausedUntil: 0 });
  } else {
    await chrome.storage.sync.set({ pausedUntil: Date.now() + SHORTCUT_PAUSE_MINUTES * 60_000 });
  }
});

// ---------- install / startup ----------

chrome.runtime.onInstalled.addListener(async (details) => {
  // Keep any choices from an earlier version; add new options with their defaults.
  const stored = await chrome.storage.sync.get(null);
  await chrome.storage.sync.set(KF.normalize(stored));
  await refreshIcon();
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('welcome/welcome.html') });
  }
});

chrome.runtime.onStartup.addListener(refreshIcon);
chrome.storage.onChanged.addListener((_, area) => { if (area === 'sync') refreshIcon(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === PAUSE_ALARM) refreshIcon(); });
