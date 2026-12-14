/*
 * Shared controls for the popup, settings page and welcome page. Everything is
 * built from KF.FEATURES, so a new option appears everywhere at once.
 */
(function (root) {
  'use strict';
  const KF = root.KF;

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

  /** `withSite`: "YouTube: daily limit". `compact`: the popup's shorter label, if the option has one. */
  function labelOf(f, withSite, compact) {
    if (compact && f.shortLabel) return f.shortLabel;
    return withSite && KF.SITES[f.site] ? KF.SITES[f.site].name + ': ' + f.label.toLowerCase() : f.label;
  }

  function textBlock(f, withSite, compact) {
    const label = node('div', { className: 'label', id: 'lbl-' + f.key, textContent: labelOf(f, withSite, compact) + ' ' });
    if (f.reliability === 'best-effort') label.append(node('span', { className: 'tag', textContent: 'best-effort' }));
    return node('div', { className: 'text' }, [label, node('div', { className: 'help', textContent: f.help })]);
  }

  /** An on/off switch saved under `key`. */
  function switchInput(key, id, labelledBy) {
    const input = node('input', { type: 'checkbox', id });
    input.setAttribute('role', 'switch');
    if (labelledBy) input.setAttribute('aria-labelledby', labelledBy);
    input.dataset.key = key;
    input.addEventListener('change', () => save({ [key]: input.checked }));
    return node('label', { className: 'switch' }, [input, node('span', { ariaHidden: 'true' })]);
  }

  function switchRow(f, withSite) {
    return node('div', { className: 'row' }, [textBlock(f, withSite), switchInput(f.key, 'opt-' + f.key, 'lbl-' + f.key)]);
  }

  function modeRow(f, withSite, compact) {
    const seg = node('div', { className: 'seg' });
    seg.setAttribute('role', 'radiogroup');
    seg.setAttribute('aria-labelledby', 'lbl-' + f.key);
    for (const [mode, name] of f.modes) {
      const input = node('input', { type: 'radio', name: f.key, value: mode, id: 'opt-' + f.key + '-' + mode });
      input.dataset.key = f.key;
      input.addEventListener('change', () => { if (input.checked) save({ [f.key]: mode }); });
      seg.append(node('label', {}, [input, node('span', { textContent: name })]));
    }
    const text = textBlock(f, withSite, compact);
    text.append(seg);
    return node('div', { className: 'row' }, [text]);
  }

  function limitRow(f, withSite) {
    const select = node('select', { id: 'opt-' + f.key });
    select.setAttribute('aria-labelledby', 'lbl-' + f.key);
    select.dataset.key = f.key;
    for (const m of KF.LIMIT_CHOICES) select.append(node('option', { value: String(m), textContent: limitLabel(m) }));
    select.addEventListener('change', () => save({ [f.key]: Number(select.value) }));
    return node('div', { className: 'row' }, [textBlock(f, withSite), select]);
  }

  function featureRow(f, withSite, compact) {
    if (f.type === 'mode') return modeRow(f, withSite, compact);
    if (f.type === 'limit') return limitRow(f, withSite);
    return switchRow(f, withSite);
  }

  /**
   * Option cards.
   *   keys:     only these options (in this order), as one card titled `title`
   *   site:     every option of one site ('instagram' | 'youtube' | 'all'), one card per group
   *   withSite: put the site's name in each label (for lists that mix sites)
   */
  function buildOptions(container, { keys, title, site, withSite = false, compact = false } = {}) {
    if (keys) {
      const card = node('section', { className: 'card' });
      if (title) card.append(node('h2', { textContent: title }));
      for (const k of keys) card.append(featureRow(KF.FEATURE[k], withSite, compact));
      container.append(card);
      return;
    }
    const groups = new Map();
    for (const f of KF.FEATURES) {
      if (site && f.site !== site) continue;
      if (!groups.has(f.group)) groups.set(f.group, []);
      groups.get(f.group).push(f);
    }
    for (const [name, features] of groups) {
      const id = 'group-' + (site ? site + '-' : '') + name.toLowerCase().replace(/\s+/g, '-');
      const card = node('section', { className: 'card', id });
      card.append(node('h2', { textContent: name }));
      for (const f of features) card.append(featureRow(f, withSite));
      container.append(card);
    }
  }

  /** The on/off switch for one site (id site-<site>). */
  function siteSwitch(site) {
    const s = KF.SITES[site];
    const sw = switchInput(s.onKey, 'site-' + site);
    sw.querySelector('input').setAttribute('aria-label', 'KATY Focus on ' + s.name);
    sw.title = 'Turn KATY Focus on or off for ' + s.name;
    return sw;
  }

  /** Puts the current settings into every control on the page. */
  function renderValues(settings) {
    for (const input of document.querySelectorAll('input[type="checkbox"][data-key]')) {
      input.checked = !!settings[input.dataset.key];
    }
    for (const input of document.querySelectorAll('input[type="radio"][data-key]')) {
      input.checked = input.value === settings[input.dataset.key];
    }
    for (const select of document.querySelectorAll('select[data-key]')) {
      select.value = String(settings[select.dataset.key]);
    }
  }

  /**
   * Gentle / Focused / Strict buttons. Returns a render(settings) function.
   * `short` shows the one-line description (the popup); the full one is on each button's tooltip.
   */
  function buildPresets(container, { note = true, short = false } = {}) {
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
        const p = KF.PRESETS[current];
        blurb.textContent = !p
          ? (short ? 'Custom: your own mix.' : 'Custom: your own mix. Pick a mode above to start over from it.')
          : short ? p.short : p.blurb;
      }
    };
  }

  /**
   * One site's time today (and limit meter) and blocks. Returns a render(settings, usage) function.
   * compact: leave out the explanation line while nothing was blocked (the popup is short on room).
   */
  function buildToday(container, site, { compact = false } = {}) {
    const s = KF.SITES[site];
    const time = node('div', { className: 'stat', id: 'today-time-' + site });
    const meter = node('div', { className: 'meter', id: 'today-meter-' + site, hidden: true }, [node('div')]);
    const blocks = node('div', { className: 'muted', id: 'today-blocks-' + site });
    container.append(time, meter, blocks);
    return (settings, usage) => {
      const used = usage[site].seconds;
      const count = usage[site].blocks;
      const limit = settings[s.limitKey] * 60;
      time.replaceChildren(node('strong', { textContent: KF.formatDuration(used) }),
        (limit ? ' of ' + KF.formatDuration(limit) : '') + ' on ' + s.name + ' today');
      meter.hidden = !limit;
      if (limit) {
        meter.firstChild.style.width = Math.min(100, (used / limit) * 100) + '%';
        meter.classList.toggle('over', used >= limit);
      }
      blocks.textContent = count
        ? 'KATY stepped in ' + count + (count === 1 ? ' time' : ' times') + ' today.'
        : 'Counted only in this browser, while ' + s.name + ' is in front.';
      blocks.hidden = compact && !count;
    };
  }

  root.KFUI = {
    save, loadState, onStateChange, node, buildOptions, renderValues, buildPresets, buildToday,
    siteSwitch, limitLabel,
  };
})(globalThis);
