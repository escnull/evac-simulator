/** Setup screen: layout tabs and cards, hazard picker, parameter sliders, seed and launch. */
import { LAYOUTS, LAYOUT_KINDS } from '../config/layouts/index.js';
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { drawPreview } from '../render/preview.js';
import { randomSeed, parseSeed } from '../sim/random.js';
import { currentTheme, onThemeChange } from './theme.js';
import { $ } from '../utils/dom.js';

/** Current setup selections. */
export const setup = {
  preset: LAYOUTS[0],
  hazardType: 'fire',
  agentCount: 60,
  panicLevel: 3,
  exitCount: 3,
  hazardDelay: 0,
};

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
    const layout = LAYOUTS.find(l => l.id === card.dataset.id);
    drawPreview(card.querySelector('canvas'), layout, setup.exitCount, theme);
  });
  refreshSummary();
}

const exitTotal = layout => (layout.kind === 'interior' ? layout.exits.length : layout.defaultExits.length);

/** One-line summary of the current choices next to the Run button. */
function refreshSummary() {
  const el = $('setup-summary');
  if (!el) return;
  const exits = Math.min(setup.exitCount, exitTotal(setup.preset));
  const delay = setup.hazardDelay > 0 ? `auto-hazard after ${setup.hazardDelay} s` : 'manual hazard trigger';
  el.innerHTML = `<strong>${setup.preset.name}</strong> · ${HAZARD_TYPES[setup.hazardType].label} · ` +
    `${setup.agentCount} occupants · panic ${setup.panicLevel} · ${exits} of ${exitTotal(setup.preset)} exits open · ${delay}`;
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
    el.addEventListener('click', () => select(el));
    el.addEventListener('keydown', e => {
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

/** Show the layout cards for one kind ('interior' or 'site'). */
function showLayoutCards(kind) {
  const grid = $('preset-grid');
  grid.innerHTML = '';
  document.querySelectorAll('#layout-tabs [role=tab]').forEach(tab => {
    const on = tab.dataset.kind === kind;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  const layouts = LAYOUT_KINDS[kind].layouts;
  if (setup.preset.kind !== kind) setup.preset = layouts[0];

  const cards = layouts.map(p => {
    const card = document.createElement('div');
    card.className = 'preset-card' + (p === setup.preset ? ' selected' : '');
    card.dataset.id = p.id;
    card.setAttribute('aria-label', `${p.name}: ${p.desc}`);

    const tags = p.tags.map(t => `<div class="preset-tag">${t}</div>`).join('');
    const size = p.kind === 'interior' ? `${p.width} × ${p.depth} m · ${p.rooms.length} areas · ${p.exits.length} exits` : `60 × 60 m site · ${p.defaultExits.length} exits`;
    card.innerHTML = `
      <div class="preset-name">${p.name}</div>
      <div class="preset-desc">${p.desc}</div>
      <div class="preset-meta">${size}</div>
      <div class="preset-tags">${tags}</div>
    `;
    const pv = document.createElement('div');
    pv.className = 'preset-preview';
    const cvs = document.createElement('canvas');
    cvs.width = 440; cvs.height = 220;
    cvs.setAttribute('aria-hidden', 'true');
    pv.appendChild(cvs);
    card.insertBefore(pv, card.querySelector('.preset-tags'));
    grid.appendChild(card);
    return card;
  });
  radioGroup(cards, c => c.dataset.id === setup.preset.id, c => {
    setup.preset = LAYOUTS.find(p => p.id === c.dataset.id);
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
  bindLayoutTabs();
  showLayoutCards(setup.preset.kind);
  bindHazardOptions();

  hookSlider('sl-agents', 'lbl-agents', 'agentCount');
  hookSlider('sl-panic',  'lbl-panic',  'panicLevel');
  hookSlider('sl-exits',  'lbl-exits',  'exitCount');
  hookSlider('sl-delay',  'lbl-delay',  'hazardDelay');

  setSeed(randomSeed());
  $('btn-new-seed').addEventListener('click', () => setSeed(randomSeed()));
  $('inp-seed').addEventListener('input', e => {
    e.target.setAttribute('aria-invalid', String(getSeed() === null));
  });

  const launch = () => {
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
