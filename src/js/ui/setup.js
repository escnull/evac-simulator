/** Setup screen: preset cards, hazard selection, parameter sliders and launch. */
import { state } from '../core/state.js';
import { PRESETS } from '../config/presets.js';
import { buildPreviewCanvas } from '../render/preview.js';
import { $ } from '../utils/dom.js';

/** Redraw every preset card's preview (exit count depends on the slider). */
function refreshPreviews() {
  document.querySelectorAll('.preset-preview canvas').forEach((cvs, i) => {
    buildPreviewCanvas(PRESETS[i], cvs);
  });
}

function buildPresetCards() {
  const presetGrid = $('preset-grid');
  PRESETS.forEach(p => {
    const card = document.createElement('div');
    card.className = 'preset-card' + (p === state.selectedPreset ? ' selected' : '');
    card.dataset.id = p.id;

    const tags = p.tags.map(t => `<div class="preset-tag">${t}</div>`).join('');
    card.innerHTML = `
      <div class="preset-name">${p.name}</div>
      <div class="preset-desc">${p.desc}</div>
      <div class="preset-tags">${tags}</div>
    `;
    const pv = document.createElement('div');
    pv.className = 'preset-preview';
    const cvs = document.createElement('canvas');
    cvs.width = 300; cvs.height = 80;
    pv.appendChild(cvs);
    card.insertBefore(pv, card.querySelector('.preset-tags'));

    card.addEventListener('click', () => {
      document.querySelectorAll('.preset-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      state.selectedPreset = p;
      refreshPreviews();
    });

    presetGrid.appendChild(card);
  });
}

function bindHazardOptions() {
  document.querySelectorAll('.hazard-option').forEach(el => {
    el.addEventListener('click', () => {
      document.querySelectorAll('.hazard-option').forEach(x => x.classList.remove('selected'));
      el.classList.add('selected');
      state.selectedHazard = el.dataset.hazard;
    });
  });
}

function hookSlider(id, lblId, setter) {
  const sl = $(id);
  const lbl = $(lblId);
  sl.addEventListener('input', () => {
    lbl.textContent = sl.value;
    setter(parseInt(sl.value));
    refreshPreviews();
  });
}

/** Build the setup screen and wire its inputs. `onLaunch` runs when the user clicks Launch. */
export function initSetupScreen(onLaunch) {
  buildPresetCards();
  refreshPreviews();
  bindHazardOptions();

  hookSlider('sl-agents', 'lbl-agents', v => state.configAgents = v);
  hookSlider('sl-panic',  'lbl-panic',  v => state.configPanic = v);
  hookSlider('sl-exits',  'lbl-exits',  v => state.configExits = v);
  hookSlider('sl-delay',  'lbl-delay',  v => state.configDelay = v);

  $('launch-btn').addEventListener('click', onLaunch);
}
