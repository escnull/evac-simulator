/**
 * Display options (colour mode, floor overlay, labels, minimap) and the
 * legend that explains them. Options are remembered between visits.
 */
import { AGENT_SCALES } from '../render/sceneView.js';
import { DENSITY_SCALE_MAX } from '../render/heatmap.js';
import { colormapCSS } from '../utils/colormap.js';
import { loadSetting, saveSetting } from '../utils/storage.js';
import { $ } from '../utils/dom.js';

const KEY = 'evacsim-display';

export const display = { colorBy: 'state', floor: 'off', labels: true, minimap: true };

/** Layout kind of the current run ('interior' or 'site'); density scales differ. */
let kind = 'interior';
export function setLegendKind(k) {
  kind = k;
  renderLegend();
}

/** @param onChange  called with the full options object whenever one changes */
export function initDisplayOptions(onChange) {
  try { Object.assign(display, JSON.parse(loadSetting(KEY, '{}'))); } catch { /* ignore */ }

  const color = $('sel-color'), floor = $('sel-floor'), labels = $('chk-labels'), minimap = $('chk-minimap');
  color.value = display.colorBy;
  floor.value = display.floor;
  labels.checked = display.labels;
  minimap.checked = display.minimap;

  const changed = () => {
    display.colorBy = color.value;
    display.floor = floor.value;
    display.labels = labels.checked;
    display.minimap = minimap.checked;
    saveSetting(KEY, JSON.stringify(display));
    $('minimap-wrap').classList.toggle('hidden', !display.minimap);
    renderLegend();
    onChange(display);
  };
  [color, floor, labels, minimap].forEach(el => el.addEventListener('change', changed));
  $('minimap-wrap').classList.toggle('hidden', !display.minimap);
  renderLegend();
}

let lastUsageMax = null;

/** Keep the usage legend's maximum in sync with the heatmap. */
export function updateLegendScale(usageMax) {
  if (display.floor !== 'usage') return;
  const rounded = Math.round(usageMax);
  if (rounded === lastUsageMax) return;
  lastUsageMax = rounded;
  const el = document.getElementById('legend-usage-max');
  if (el) el.textContent = `${rounded} s`;
}

function scale(title, min, max, maxId = '') {
  return `<div class="legend-group">
    <div class="legend-sub">${title}</div>
    <div class="legend-scale" style="background:${colormapCSS()}"></div>
    <div class="legend-scale-labels"><span>${min}</span><span${maxId ? ` id="${maxId}"` : ''}>${max}</span></div>
  </div>`;
}

export function renderLegend() {
  const parts = [];
  if (display.colorBy === 'state') {
    parts.push(`<div class="legend-group legend-list">
      <div class="legend-item"><i class="legend-swatch" style="background:var(--agent-idle)"></i>Waiting</div>
      <div class="legend-item"><i class="legend-swatch" style="background:var(--agent-staying)"></i>Ignoring or missed alarm</div>
      <div class="legend-item"><i class="legend-swatch" style="background:var(--agent-help)"></i>Needs help to leave</div>
      <div class="legend-item"><i class="legend-swatch" style="background:var(--agent-moving)"></i>Evacuating</div>
      <div class="legend-item"><i class="legend-swatch" style="background:var(--agent-danger)"></i>In hazard zone</div>
      <div class="legend-item"><i class="legend-swatch" style="background:var(--agent-casualty)"></i>Casualty</div>
    </div>`);
  } else if (display.colorBy === 'mobility') {
    const names = { none: 'No impairment', walking: 'Walks slowly or with an aid', chair: 'Wheelchair user', assisted: 'Needs assistance' };
    parts.push(`<div class="legend-group legend-list">${Object.entries(names).map(([k, n]) =>
      `<div class="legend-item"><i class="legend-swatch" style="background:var(--mobility-${k})"></i>${n}</div>`).join('')}</div>`);
  } else if (display.colorBy === 'density') {
    parts.push(scale('People: local density (p/m²)', '0', `${AGENT_SCALES.density.max[kind]}+`));
  } else {
    parts.push(scale('People: speed (m/s)', '0', `${AGENT_SCALES.speed.max}+`));
  }
  if (display.floor === 'density') parts.push(scale('Floor: live density (p/m²)', '0', `${DENSITY_SCALE_MAX[kind]}+`));
  if (display.floor === 'usage') { lastUsageMax = null; parts.push(scale('Floor: usage (person-seconds)', '0', 'max', 'legend-usage-max')); }
  parts.push(`<div class="legend-group legend-list">
    <div class="legend-item"><i class="legend-swatch" style="background:var(--exit-zone)"></i>Exit zone</div>
    <div class="legend-item"><i class="legend-swatch sq" style="background:var(--building)"></i>${kind === 'interior' ? 'Walls and furniture' : 'Building'}</div>
    <div class="legend-item"><i class="legend-swatch sq" style="background:var(--hazard-zone)"></i>Hazard zone</div>
  </div>`);
  $('legend').innerHTML = parts.join('');
}
