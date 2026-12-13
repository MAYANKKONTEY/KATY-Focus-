/*
 * Service worker: fills in missing settings on install and keeps the toolbar
 * icon in step with on / off / paused. A pause ends with a chrome.alarms alarm,
 * because the worker may be asleep when the time is up.
 */
importScripts('settings.js');

const KF = globalThis.KF;
const PAUSE_ALARM = 'kf-pause-end';

const ICONS_ON = { 16: '/icons/icon-16.png', 32: '/icons/icon-32.png', 48: '/icons/icon-48.png', 128: '/icons/icon-128.png' };
const ICONS_OFF = { 16: '/icons/icon-off-16.png', 32: '/icons/icon-off-32.png', 48: '/icons/icon-off-48.png', 128: '/icons/icon-off-128.png' };

async function refreshIcon() {
  const s = KF.normalize(await chrome.storage.sync.get(null));
  const paused = s.enabled && s.pausedUntil > Date.now();
  const on = s.enabled && !paused;

  await chrome.action.setIcon({ path: on ? ICONS_ON : ICONS_OFF });
  await chrome.action.setBadgeText({ text: paused ? 'II' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#FF7B00' });
  await chrome.action.setTitle({
    title: on ? 'KATY Focus: on' : paused ? 'KATY Focus: paused' : 'KATY Focus: off',
  });

  await chrome.alarms.clear(PAUSE_ALARM);
  if (paused) chrome.alarms.create(PAUSE_ALARM, { when: s.pausedUntil + 500 });
}

chrome.runtime.onInstalled.addListener(async () => {
  // Keep any choices from an earlier version; add new options with their defaults.
  const stored = await chrome.storage.sync.get(null);
  await chrome.storage.sync.set(KF.normalize(stored));
  await refreshIcon();
});

chrome.runtime.onStartup.addListener(refreshIcon);
chrome.storage.onChanged.addListener((_, area) => { if (area === 'sync') refreshIcon(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === PAUSE_ALARM) refreshIcon(); });
