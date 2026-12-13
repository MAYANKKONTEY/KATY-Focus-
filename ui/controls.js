/*
 * Shared controls for the popup, settings page and welcome page. Everything is
 * built from KF.FEATURES, so a new option appears everywhere at once.
 */
(function (root) {
  'use strict';
  const KF = root.KF;
  const MODE_NAMES = { hide: 'Hide', following: 'Following', show: 'Show' };

  function save(patch) {
    return chrome.storage.sync.set(patch);
  }

  async function loadState() {
    const [s, local] = await Promise.all([chrome.storage.sync.get(null), chrome.storage.local.get('usage')]);
    return { settings: KF.normalize(s), usage: KF.todayUsage(local.usage) };
  }

  /** Calls back with fresh state whenever settings or today's usage change. */
  function onStateChange(cb) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' || (area === 'local' && changes.usage)) loadState().then(cb);
    });
  }

  function node(tag, props, children) {
    const n = document.createElement(tag);
    Object.assign(n, props || {});
    for (const c of children || []) n.append(c);
    return n;
  }

  function limitLabel(m) {
    if (!m) return 'No limit';
    return m < 60 ? m + ' min a day' : (m / 60) + (m === 60 ? ' hour' : ' hours') + ' a day';
  }

  function textBlock(f) {
    const label = node('div', { className: 'label', id: 'lbl-' + f.key, textContent: f.label + ' ' });
    if (f.reliability === 'best-effort') label.append(node('span', { className: 'tag', textContent: 'best-effort' }));
    return node('div', { className: 'text' }, [label, node('div', { className: 'help', textContent: f.help })]);
  }

  function switchRow(f) {
    const input = node('input', { type: 'checkbox', id: 'opt-' + f.key });
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-labelledby', 'lbl-' + f.key);
    input.dataset.key = f.key;
    input.addEventListener('change', () => save({ [f.key]: input.checked }));
    const sw = node('label', { className: 'switch' }, [input, node('span')]);
    return node('div', { className: 'row' }, [textBlock(f), sw]);
  }

  function modeRow(f) {
    const seg = node('div', { className: 'seg' });
    seg.setAttribute('role', 'radiogroup');
    seg.setAttribute('aria-labelledby', 'lbl-' + f.key);
    for (const mode of ['hide', 'following', 'show']) {
      const input = node('input', { type: 'radio', name: f.key, value: mode, id: 'opt-' + f.key + '-' + mode });
      input.addEventListener('change', () => { if (input.checked) save({ [f.key]: mode }); });
      seg.append(node('label', {}, [input, node('span', { textContent: MODE_NAMES[mode] })]));
    }
    const text = textBlock(f);
    text.append(seg);
    return node('div', { className: 'row' }, [text]);
  }

  function limitRow(f) {
    const select = node('select', { id: 'opt-' + f.key });
    select.setAttribute('aria-labelledby', 'lbl-' + f.key);
    select.dataset.key = f.key;
    for (const m of KF.LIMIT_CHOICES) select.append(node('option', { value: String(m), textContent: limitLabel(m) }));
    select.addEventListener('change', () => save({ [f.key]: Number(select.value) }));
    return node('div', { className: 'row' }, [textBlock(f), select]);
  }

  function featureRow(f) {
    if (f.type === 'mode') return modeRow(f);
    if (f.type === 'limit') return limitRow(f);
    return switchRow(f);
  }

  /** Option cards. keys: only these options (in this order), as one card titled `title`. */
  function buildOptions(container, { keys, title } = {}) {
    if (keys) {
      const card = node('section', { className: 'card' });
      if (title) card.append(node('h2', { textContent: title }));
      for (const k of keys) card.append(featureRow(KF.FEATURES.find((f) => f.key === k)));
      container.append(card);
      return;
    }
    const groups = new Map();
    for (const f of KF.FEATURES) {
      if (!groups.has(f.group)) groups.set(f.group, []);
      groups.get(f.group).push(f);
    }
    for (const [name, features] of groups) {
      const card = node('section', { className: 'card', id: 'group-' + name.toLowerCase() });
      card.append(node('h2', { textContent: name }));
      for (const f of features) card.append(featureRow(f));
      container.append(card);
    }
  }

  /** Puts the current settings into every control on the page. */
  function renderValues(settings) {
    for (const input of document.querySelectorAll('input[type="checkbox"][data-key]')) {
      input.checked = !!settings[input.dataset.key];
    }
    for (const input of document.querySelectorAll('input[name="homeFeed"]')) {
      input.checked = input.value === settings.homeFeed;
    }
    for (const select of document.querySelectorAll('select[data-key]')) {
      select.value = String(settings[select.dataset.key]);
    }
  }

  /** Gentle / Focused / Strict buttons. Returns a render(settings) function. */
  function buildPresets(container, { note = true } = {}) {
    const row = node('div', { className: 'presets', role: 'group' });
    row.setAttribute('aria-label', 'Mode');
    const blurb = note ? node('p', { className: 'preset-note', id: 'preset-note' }) : null;
    const buttons = {};
    for (const [name, p] of Object.entries(KF.PRESETS)) {
      const b = node('button', { type: 'button', className: 'preset', textContent: p.label, id: 'preset-' + name });
      b.setAttribute('aria-pressed', 'false');
      b.title = p.blurb;
      b.addEventListener('click', () => save({ ...p.values }));
      buttons[name] = b;
      row.append(b);
    }
    container.append(row);
    if (blurb) container.append(blurb);
    return (settings) => {
      const current = KF.presetOf(settings);
      for (const [name, b] of Object.entries(buttons)) b.setAttribute('aria-pressed', String(name === current));
      if (blurb) {
        blurb.textContent = current === 'custom'
          ? 'Custom: your own mix. Pick a mode above to start over from it.'
          : KF.PRESETS[current].blurb;
      }
    };
  }

  /** Today's time (and limit meter) and blocks. Returns a render(settings, usage) function. */
  function buildToday(container) {
    const time = node('div', { className: 'stat', id: 'today-time' });
    const meter = node('div', { className: 'meter', id: 'today-meter', hidden: true }, [node('div')]);
    const blocks = node('div', { className: 'muted', id: 'today-blocks' });
    container.append(time, meter, blocks);
    return (settings, usage) => {
      const used = usage.seconds;
      const limit = settings.dailyLimitMinutes * 60;
      time.replaceChildren(node('strong', { textContent: KF.formatDuration(used) }),
        (limit ? ' of ' + KF.formatDuration(limit) : '') + ' on Instagram today');
      meter.hidden = !limit;
      if (limit) {
        meter.firstChild.style.width = Math.min(100, (used / limit) * 100) + '%';
        meter.classList.toggle('over', used >= limit);
      }
      blocks.textContent = usage.blocks
        ? 'KATY stepped in ' + usage.blocks + (usage.blocks === 1 ? ' time' : ' times') + ' today.'
        : 'Counted only in this browser, while Instagram is in front.';
    };
  }

  root.KFUI = { save, loadState, onStateChange, node, buildOptions, renderValues, buildPresets, buildToday, limitLabel, MODE_NAMES };
})(globalThis);
