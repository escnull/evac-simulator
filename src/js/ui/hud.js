/**
 * HUD rendering: statistics, phase indicator, status badge, hazard panel,
 * buttons and the completion overlay. Everything is derived from the
 * simulation state each frame; DOM writes happen only when a value changes.
 */
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { formatClock, formatDuration } from '../utils/format.js';
import { $ } from '../utils/dom.js';

const PHASES = ['standby', 'alert', 'evacuating', 'done'];
const PHASE_ELS = { standby: 'ph-standby', alert: 'ph-alert', evacuating: 'ph-evac', done: 'ph-done' };

const cache = new Map();

/** Set an element's text only if it changed. */
function text(id, value) {
  const v = String(value);
  if (cache.get(id) === v) return;
  cache.set(id, v);
  $(id).textContent = v;
}

/** Set an attribute/property only if it changed. */
function prop(id, key, value, apply) {
  const k = id + '|' + key;
  if (cache.get(k) === value) return;
  cache.set(k, value);
  apply($(id), value);
}

/** Forget cached DOM values (call when a new run starts). */
export function resetHUD() {
  cache.clear();
}

/** Refresh the whole HUD from the simulation and app state. */
export function updateHUD(sim, { running, speed }) {
  const s = sim.stats;
  const total = sim.agents.length;
  const pct = Math.round(s.evacuated / total * 100);

  text('stat-time', formatClock(sim.time));
  text('stat-total', total);
  text('stat-safe', s.evacuated);
  text('stat-casualties', s.casualties);
  text('stat-risk', s.inDanger);
  text('s-waiting', s.waiting);
  text('s-moving', s.moving);
  text('s-evac', s.evacuated);
  text('s-danger', s.inDanger);
  text('s-cas', s.casualties);
  text('evac-pct', pct + '%');
  prop('evac-bar', 'width', pct, (el, v) => { el.style.width = v + '%'; });
  prop('evac-progress', 'aria', pct, (el, v) => el.setAttribute('aria-valuenow', String(v)));

  // Phase dots
  const idx = PHASES.indexOf(sim.phase);
  PHASES.forEach((ph, i) => {
    const cls = i < idx ? 'phase-dot done'
      : i === idx ? 'phase-dot active' + (ph === 'alert' ? ' alert' : '')
      : 'phase-dot';
    prop(PHASE_ELS[ph], 'class', cls, (el, v) => { el.className = v; });
  });

  // Status badge
  const hz = sim.hazard;
  const typeName = hz.type.toUpperCase();
  let badge;
  if (sim.phase === 'done') badge = ['complete', '✓ COMPLETE'];
  else if (sim.phase === 'standby') badge = ['standby', '● STANDBY'];
  else if (sim.phase === 'alert' && hz.active) badge = ['hazard', `⚠ ${typeName} ACTIVE`];
  else badge = ['evacuating', '▶ EVACUATING'];
  prop('status-badge', 'class', badge[0], (el, v) => { el.className = v; });
  text('status-badge', badge[1]);

  // Hazard panel
  prop('hazard-info', 'visible', hz.active, (el, v) => el.classList.toggle('visible', v));
  if (hz.active) {
    text('hazard-type-label', `⚠ ${typeName} ACTIVE`);
    text('hz-radius', hz.radius.toFixed(1) + 'm');
    text('hz-inzone', s.inDanger);
    text('hz-growth', (HAZARD_TYPES[hz.type]?.growthRate ?? hz.growthRate).toFixed(1) + 'm/s');
  }

  // Buttons
  prop('btn-hazard', 'armed', hz.active, (el, armed) => {
    el.textContent = armed ? '✕ Clear Hazard' : '⚠ Trigger Hazard';
    el.className = armed ? 'ctrl-btn hazard-armed' : 'ctrl-btn danger';
  });
  prop('btn-hazard', 'disabled', sim.complete, (el, v) => { el.disabled = v; });
  prop('btn-play', 'running', running, (el, r) => {
    el.textContent = r ? '❚❚ Pause' : '▶ Play';
    el.className = r ? 'ctrl-btn active' : 'ctrl-btn';
    el.setAttribute('aria-pressed', String(!r));
  });
  text('speed-display', speed + '×');
}

export function setStructureLabel(name, seed) {
  $('struct-name-display').textContent = `${name.toUpperCase()} · SEED ${seed}`;
}

export function showCompletion(sim) {
  const s = sim.stats;
  $('comp-safe').textContent = s.evacuated;
  $('comp-cas').textContent = s.casualties;
  $('comp-time').textContent = formatDuration(sim.time);
  $('complete-sub').textContent = `${Math.round(s.evacuated / sim.agents.length * 100)}% survival rate`;
  $('completion-overlay').classList.add('visible');
  $('btn-again').focus({ preventScroll: true });
}

export function hideCompletion() {
  $('completion-overlay').classList.remove('visible');
}

/** Switch between the setup screen and the simulator HUD. */
export function showSetupScreen(show) {
  $('setup-screen').style.display = show ? 'flex' : 'none';
  $('hud').style.display = show ? 'none' : 'block';
}
