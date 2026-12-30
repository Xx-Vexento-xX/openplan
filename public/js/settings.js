// settings.js — planner preferences and the data controls.
// The look-and-feel half of this page (brightness, accent, presets, button
// size) is wired by theme.js; this file owns the rest.

import * as store from './store.js';
import { el, esc, toast, confirmDialog } from './ui.js';
import { DEFAULT_LOAD_METER, LABEL_MAX, loadMeterConfig, classifyLoad } from './load.js';
import { occurrencesOn } from './recurring.js';
import { todayKey, weekDays } from './dates.js';

export function render() {
  const page = el('settingsPage');
  if (!page || !page.classList.contains('active')) return;

  const s = store.getSettings();
  el('setWeekStart').value = String(s.weekStart);
  el('setCarryOver').checked = !!s.carryOver;
  el('setDoneLast').checked = !!s.showDoneLast;
  el('setHolidays').checked = !!s.showHolidays;
  el('setSessionLen').value = String(s.defaultSessionMin);
  renderMeter(s);

  const st = store.getState();
  el('dataSummary').textContent =
    `${st.tasks.length} tasks · ${st.assignments.length} assignments · ${st.rules.length} repeating`;
}

function download(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking immediately can cancel the download in some browsers; one tick is
  // enough for the click to have been consumed.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** One section group at a time: the page was a single long scroll of six cards. */
function initSettingsTabs() {
  const tabs = [...document.querySelectorAll('.settings-tab')];
  const show = (name) => {
    tabs.forEach(t => {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.settings-section[data-tab]').forEach(sec => { sec.hidden = sec.dataset.tab !== name; });
  };
  tabs.forEach(t => t.addEventListener('click', () => show(t.dataset.tab)));
  show('general');
}

// ── Schedule meter ───────────────────────────────────────────────────────────
//
// Every store change re-renders this page, so the level rows are only rebuilt
// when the saved meter differs from what is on screen. Otherwise a save on
// blur would replace the field focus just moved to.
let shownMeter = '';

function meterNow() {
  const today = todayKey();
  const days = weekDays(today, store.getSettings().weekStart).filter(d => d >= today);
  const open = new Map();
  for (const d of days) {
    [...occurrencesOn(d), ...store.tasksOn(d)].filter(t => !t.done).forEach(t => open.set(t.id, t));
  }
  return classifyLoad([...open.values()], days.length, store.getSettings().loadMeter);
}

function renderMeter(s) {
  const m = loadMeterConfig(s.loadMeter);
  const key = JSON.stringify(m);
  if (key !== shownMeter) {
    shownMeter = key;
    el('meterBy').value = m.by;
    const unit = m.by === 'items' ? 'items a day' : 'min a day';
    const limits = m.limits[m.by];
    const bars = (level) => [1, 2, 3, 4, 5]
      .map(n => `<span class="week-load-bar${n <= level ? ' on' : ''}"></span>`).join('');
    el('meterLevels').innerHTML = m.labels.map((label, level) => {
      let when;
      if (level === 0) when = '<span class="meter-when">Nothing open</span>';
      else if (level === 5) when = `<span class="meter-when">More than ${esc(String(limits[3]))} ${unit}</span>`;
      else when = `<label class="meter-when">Up to
          <input class="text-input meter-limit" type="number" min="${m.by === 'items' ? '0.5' : '5'}" step="${m.by === 'items' ? '0.5' : '5'}"
                 data-limit="${level - 1}" value="${esc(String(limits[level - 1]))}" aria-label="Level ${level} upper limit" />
          ${unit}</label>`;
      return `
        <div class="meter-level week-load" data-level="${level}">
          <span class="week-load-bars" aria-hidden="true">${bars(level)}</span>
          <input class="text-input meter-label" type="text" maxlength="${LABEL_MAX}" data-label="${level}"
                 value="${esc(label)}" placeholder="${esc(DEFAULT_LOAD_METER.labels[level])}" aria-label="Level ${level} text" />
          ${when}
        </div>`;
    }).join('');
  }
  const now = meterNow();
  el('meterNow').textContent = now
    ? `This week right now: ${now.by === 'items' ? `~${now.itemsPerDay} items` : `~${now.minutesPerDay} min`} a day, so it says “${now.label}”.`
    : 'The week is over, so there is nothing to rate.';
}

/** Reads the rows back. Limits that do not rise are refused rather than
 *  sorted, since sorting would quietly move a label to another level. */
function saveMeter() {
  const m = loadMeterConfig(store.getSettings().loadMeter);
  const limits = [...el('meterLevels').querySelectorAll('[data-limit]')].map(i => Number(i.value));
  if (limits.some(n => !(n > 0)) || limits.some((n, i) => i && n <= limits[i - 1])) {
    toast('Each level needs a higher limit than the one before it', 'danger');
    shownMeter = '';
    render();
    return;
  }
  const labels = [...el('meterLevels').querySelectorAll('[data-label]')].map(i => i.value.trim());
  const next = { by: m.by, limits: { ...m.limits, [m.by]: limits }, labels: labels.map((l, i) => l || DEFAULT_LOAD_METER.labels[i]) };
  shownMeter = JSON.stringify(loadMeterConfig(next));
  store.setSetting('loadMeter', next);
}

function initMeter() {
  el('meterLevels').addEventListener('change', saveMeter);
  el('meterBy').addEventListener('change', (e) => {
    const m = loadMeterConfig(store.getSettings().loadMeter);
    store.setSetting('loadMeter', { ...m, by: e.target.value });
  });
  el('meterReset').addEventListener('click', () => {
    store.setSetting('loadMeter', null);
    toast('Schedule meter reset', 'success');
  });
}

export function initSettingsPage() {
  initSettingsTabs();
  initMeter();
  el('setWeekStart').addEventListener('change', (e) =>
    store.setSetting('weekStart', Number(e.target.value)));

  el('setCarryOver').addEventListener('change', (e) =>
    store.setSetting('carryOver', e.target.checked));

  el('setDoneLast').addEventListener('change', (e) =>
    store.setSetting('showDoneLast', e.target.checked));

  el('setHolidays').addEventListener('change', (e) =>
    store.setSetting('showHolidays', e.target.checked));

  el('setSessionLen').addEventListener('change', (e) => {
    const v = Math.max(5, Math.min(240, Number(e.target.value) || 30));
    e.target.value = String(v);
    store.setSetting('defaultSessionMin', v);
  });

  el('exportBtn').addEventListener('click', () => {
    const stamp = new Date().toISOString().slice(0, 10);
    download(`openplan-${stamp}.json`, store.exportJSON());
    toast('Exported your planner', 'success');
  });

  el('importInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await confirmDialog({
      title: 'Replace everything?',
      message: `Importing “${file.name}” replaces the tasks, assignments and repeating tasks you have now. Export first if you want a copy.`,
      confirmLabel: 'Import',
    });
    // Clearing the input matters: picking the same file twice in a row fires
    // no change event otherwise, and the second import silently does nothing.
    e.target.value = '';
    if (!ok) return;

    const text = await file.text();
    const result = store.importJSON(text);
    if (result.ok) toast('Planner imported', 'success');
    else toast(result.error, 'danger');
  });

  el('clearBtn').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Delete everything?',
      message: 'Every task, assignment and repeating task is removed from this browser. This cannot be undone.',
      confirmLabel: 'Delete it all',
    });
    if (!ok) return;
    store.clearAll();
    toast('All planner data cleared', 'danger');
  });
}
