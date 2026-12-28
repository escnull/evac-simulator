/**
 * Setup screen: layout tabs and cards (built-in interiors, outdoor sites and
 * imported floor plans), floor-plan import/export, hazard picker, parameter
 * sliders, seed and launch.
 */
import { LAYOUTS, LAYOUT_KINDS, IMPORTED_LAYOUTS, allLayouts } from '../config/layouts/index.js';
import { RESPONSE_TIMES, DEFAULT_OCCUPANCY, meanResponseTime } from '../config/occupants.js';
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { drawPreview } from '../render/preview.js';
import { randomSeed, parseSeed } from '../sim/random.js';
import { importLayoutFile, removeImportedLayout, downloadLayout } from './importedLayouts.js';
import { currentTheme, onThemeChange } from './theme.js';
import { escapeHTML } from '../utils/html.js';
import { $ } from '../utils/dom.js';

/** Current setup selections. */
export const setup = {
  preset: null,     // set once layouts have loaded
  hazardType: 'fire',
  agentCount: 60,
  panicLevel: 3,
  exitCount: 3,
  hazardDelay: 0,
  mobilityPct: 10,
  unheardPct: 5,
  scepticalPct: 10,
  closedExits: 0,
  responseModel: 'observed',
};

let activeTab = 'interior';

/** Seed currently in the seed field, or null if it isn't valid. */
export function getSeed() {
  return parseSeed($('inp-seed').value);
}

/** Put a seed into the seed field. */
export function setSeed(seed) {
  const inp = $('inp-seed');
  inp.value = String(seed);
  inp.removeAttribute('aria-invalid');
}

function refreshPreviews() {
  const theme = currentTheme();
  document.querySelectorAll('.preset-card').forEach(card => {
    const layout = allLayouts().find(l => l.id === card.dataset.id);
    if (layout) drawPreview(card.querySelector('canvas'), layout, setup.exitCount, theme);
  });
  refreshSummary();
}

/** One-line summary of the current choices next to the Run button. */
function refreshSummary() {
  const el = $('setup-summary');
  if (!el) return;
  const p = setup.preset;
  if (!p) { el.textContent = 'Choose or import a layout to run.'; return; }
  const exits = Math.min(setup.exitCount, p.exits.length);
  const closed = Math.min(setup.closedExits, exits - 1);
  const delay = setup.hazardDelay > 0 ? `auto-hazard after ${setup.hazardDelay} s` : 'manual hazard trigger';
  el.innerHTML = `<strong>${escapeHTML(p.name)}</strong> · ${HAZARD_TYPES[setup.hazardType].label} · ` +
    `${setup.agentCount} occupants · panic ${setup.panicLevel} · ${exits} of ${p.exits.length} exits in use` +
    `${closed > 0 ? `, ${closed} of them closed` : ''} · ${delay}`;
  refreshResponseHelp();
  $('launch-btn').disabled = false;
}

/** Explain the chosen response time for the selected building type. */
function refreshResponseHelp() {
  const kind = Object.hasOwn(RESPONSE_TIMES, setup.preset.occupancy) ? setup.preset.occupancy : DEFAULT_OCCUPANCY;
  $('response-help').textContent = setup.responseModel === 'observed'
    ? `Average ${Math.round(meanResponseTime(kind))} s, from published drills in ${RESPONSE_TIMES[kind].label}.`
    : 'Everyone who responds sets off within about 3 s of the alarm.';
}

/**
 * Make a group of [role=radio] elements behave like a radio group:
 * click, Enter/Space to select; arrow keys to move between options.
 */
function radioGroup(items, isSelected, onSelect) {
  const select = el => {
    items.forEach(x => {
      const on = x === el;
      x.classList.toggle('selected', on);
      x.setAttribute('aria-checked', String(on));
      x.tabIndex = on ? 0 : -1;
    });
    onSelect(el);
  };
  items.forEach((el, i) => {
    el.setAttribute('role', 'radio');
    el.setAttribute('aria-checked', String(isSelected(el)));
    el.tabIndex = isSelected(el) ? 0 : -1;
    el.addEventListener('click', e => { if (!e.target.closest('button')) select(el); });
    el.addEventListener('keydown', e => {
      if (e.target !== el) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(el); }
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (dir) {
        e.preventDefault();
        const next = items[(i + dir + items.length) % items.length];
        select(next);
        next.focus();
      }
    });
  });
}

function layoutMeta(p) {
  return p.kind === 'interior'
    ? `${p.width} × ${p.depth} m · ${p.rooms.length} areas · ${p.exits.length} exits`
    : `60 × 60 m site · ${p.exits.length} exits`;
}

/** Show the layout cards for one tab ('interior', 'site' or 'imported'). */
function showLayoutCards(tab) {
  activeTab = tab;
  const grid = $('preset-grid');
  grid.innerHTML = '';
  document.querySelectorAll('#layout-tabs [role=tab]').forEach(t => {
    const on = t.dataset.kind === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  });
  $('tab-imported-count').textContent = IMPORTED_LAYOUTS.length ? ` (${IMPORTED_LAYOUTS.length})` : '';

  const layouts = LAYOUT_KINDS[tab].layouts;
  if (!layouts.includes(setup.preset)) setup.preset = layouts[0] ?? null;

  if (!layouts.length) {
    grid.innerHTML = `
      <div class="empty-state">
        <strong>No imported floor plans yet</strong>
        <p>Import an <code>evac-sim-layout/1</code> JSON file. To start one, download a built-in layout with
        <em>Download JSON</em>, edit it, and import it here. Imported plans stay in this browser only.</p>
      </div>`;
    refreshSummary();
    $('launch-btn').disabled = true;
    return;
  }

  const cards = layouts.map(p => {
    const card = document.createElement('div');
    card.className = 'preset-card' + (p === setup.preset ? ' selected' : '');
    card.dataset.id = p.id;
    card.setAttribute('aria-label', `${p.name}: ${p.desc ?? ''}`);
    const tags = (p.tags ?? []).map(t => `<div class="preset-tag">${escapeHTML(t)}</div>`).join('');
    card.innerHTML = `
      <div class="preset-name">${escapeHTML(p.name)}</div>
      <div class="preset-desc">${escapeHTML(p.desc ?? '')}</div>
      <div class="preset-meta">${escapeHTML(layoutMeta(p))}</div>
      <div class="preset-tags">${tags}</div>
      ${p.source === 'imported' ? '<button class="link-btn card-remove" type="button">Remove</button>' : ''}
    `;
    const pv = document.createElement('div');
    pv.className = 'preset-preview';
    const cvs = document.createElement('canvas');
    cvs.width = 440; cvs.height = 220;
    cvs.setAttribute('aria-hidden', 'true');
    pv.appendChild(cvs);
    card.insertBefore(pv, card.querySelector('.preset-tags'));
    card.querySelector('.card-remove')?.addEventListener('click', () => {
      removeImportedLayout(p.id);
      showMessage('info', `Removed "${p.name}".`);
      showLayoutCards('imported');
    });
    grid.appendChild(card);
    return card;
  });
  radioGroup(cards, c => c.dataset.id === setup.preset?.id, c => {
    setup.preset = layouts.find(p => p.id === c.dataset.id);
    refreshPreviews();
  });
  refreshPreviews();
}

function bindLayoutTabs() {
  const tabs = [...document.querySelectorAll('#layout-tabs [role=tab]')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => showLayoutCards(tab.dataset.kind));
    tab.addEventListener('keydown', e => {
      const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!dir) return;
      const next = tabs[(i + dir + tabs.length) % tabs.length];
      next.focus();
      showLayoutCards(next.dataset.kind);
    });
  });
}

/** Status message under the layout cards: 'error', 'warn', 'ok' or 'info'. */
function showMessage(kind, title, items = []) {
  const box = $('layout-message');
  if (!kind) { box.hidden = true; return; }
  box.hidden = false;
  box.className = `layout-message msg-${kind}`;
  const list = items.slice(0, 10).map(i => `<li>${escapeHTML(i)}</li>`).join('');
  const more = items.length > 10 ? `<li>…and ${items.length - 10} more</li>` : '';
  box.innerHTML = `<strong>${escapeHTML(title)}</strong>${list || more ? `<ul>${list}${more}</ul>` : ''}`;
}

function bindImportExport() {
  const input = $('inp-layout-file');
  $('btn-import-layout').addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const result = await importLayoutFile(file);
    if (!result.ok) {
      showMessage('error', `Couldn't import ${file.name}`, result.errors);
      return;
    }
    setup.preset = result.layout;
    showLayoutCards('imported');
    const verb = result.replaced ? 'Updated' : 'Imported';
    if (result.warnings.length) showMessage('warn', `${verb} "${result.layout.name}" with warnings`, result.warnings);
    else showMessage('ok', `${verb} "${result.layout.name}". It's selected and ready to run.`);
  });
  $('btn-export-layout').addEventListener('click', () => {
    if (setup.preset) downloadLayout(setup.preset);
  });
}

function bindHazardOptions() {
  const opts = [...document.querySelectorAll('.hazard-option')];
  radioGroup(opts, el => el.dataset.hazard === setup.hazardType, el => { setup.hazardType = el.dataset.hazard; refreshSummary(); });
}

function hookSlider(id, lblId, key) {
  const sl = $(id), lbl = $(lblId);
  sl.addEventListener('input', () => {
    lbl.textContent = sl.value;
    setup[key] = parseInt(sl.value, 10);
    refreshPreviews();
  });
}

/** Build the setup screen and wire its inputs. `onLaunch` runs when the user launches. */
export function initSetupScreen(onLaunch) {
  setup.preset = LAYOUTS[0];
  bindLayoutTabs();
  bindImportExport();
  showLayoutCards(activeTab);
  bindHazardOptions();

  hookSlider('sl-agents', 'lbl-agents', 'agentCount');
  hookSlider('sl-panic',  'lbl-panic',  'panicLevel');
  hookSlider('sl-exits',  'lbl-exits',  'exitCount');
  hookSlider('sl-delay',  'lbl-delay',  'hazardDelay');

  hookSlider('sl-mobility', 'lbl-mobility', 'mobilityPct');
  hookSlider('sl-unheard', 'lbl-unheard', 'unheardPct');
  hookSlider('sl-sceptical', 'lbl-sceptical', 'scepticalPct');
  hookSlider('sl-closed', 'lbl-closed', 'closedExits');
  $('sel-response').value = setup.responseModel;
  $('sel-response').addEventListener('change', e => { setup.responseModel = e.target.value; refreshSummary(); });

  setSeed(randomSeed());
  $('btn-new-seed').addEventListener('click', () => setSeed(randomSeed()));
  $('inp-seed').addEventListener('input', e => {
    e.target.setAttribute('aria-invalid', String(getSeed() === null));
  });

  const launch = () => {
    if (!setup.preset) return;
    if (getSeed() === null) {
      $('inp-seed').setAttribute('aria-invalid', 'true');
      $('inp-seed').focus();
      return;
    }
    onLaunch();
  };
  $('launch-btn').addEventListener('click', launch);
  $('inp-seed').addEventListener('keydown', e => { if (e.key === 'Enter') launch(); });

  onThemeChange(refreshPreviews);
}

/** Show a fatal start-up error on the setup screen (e.g. layouts failed to load). */
export function showStartupError(message) {
  showMessage('error', 'EVAC SIM could not start', [message]);
  $('launch-btn').disabled = true;
}
