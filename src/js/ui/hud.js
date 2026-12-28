/**
 * Workspace HUD: sidebar statistics, viewport overlays, playback bar state,
 * status bar and the results dialog. Everything is derived from the
 * simulation state each frame; DOM writes happen only when a value changes.
 */
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { responseStats } from '../sim/behaviour.js';
import { formatClock, formatDuration } from '../utils/format.js';
import { ICONS } from './icons.js';
import { $ } from '../utils/dom.js';

const PHASES = ['standby', 'alert', 'evacuating', 'done'];
const PHASE_ELS = { standby: 'ph-standby', alert: 'ph-alert', evacuating: 'ph-evac', done: 'ph-done' };
const PHASE_LABEL = { standby: 'Standby', alert: 'Alert', evacuating: 'Evacuating', done: 'Complete' };

const cache = new Map();

function text(id, value) {
  const v = String(value);
  if (cache.get(id) === v) return;
  cache.set(id, v);
  $(id).textContent = v;
}

function prop(id, key, value, apply) {
  const k = id + '|' + key;
  if (cache.get(k) === value) return;
  cache.set(k, value);
  apply($(id), value);
}

const seconds = v => (v === null ? '—' : `${v < 10 ? v.toFixed(1) : Math.round(v)} s`);

/** Forget cached DOM values (call when a new run starts). */
export function resetHUD() {
  cache.clear();
}

/** Refresh everything from the simulation and app state. */
export function updateHUD(sim, { running, speed, fps, soundOn }) {
  const s = sim.stats;
  const total = sim.agents.length;
  const pct = Math.round(s.evacuated / total * 100);

  // Sidebar: occupants
  text('stat-safe', s.evacuated);
  text('stat-total', total);
  text('evac-pct', pct + '%');
  prop('evac-bar', 'width', pct, (el, v) => { el.style.width = v + '%'; });
  prop('evac-progress', 'aria', pct, (el, v) => el.setAttribute('aria-valuenow', String(v)));
  text('s-waiting', s.waiting - s.staying - s.awaitingHelp);
  text('s-staying', s.staying);
  text('s-help', s.awaitingHelp);
  text('s-moving', s.moving);
  text('s-evac', s.evacuated);
  text('s-danger', s.inDanger);
  text('s-cas', s.casualties);
  text('s-peak', s.peakDensity.toFixed(1));

  // Sidebar: response time
  if (cache.get('rt') !== sim.responseTimes.length) {
    cache.set('rt', sim.responseTimes.length);
    const r = responseStats(sim);
    text('rt-count', `${r.count} responded`);
    for (const k of ['mean', 'median', 'p90']) text(`rt-${k}`, seconds(r[k]));
  }

  // Sidebar: hazard
  const hz = sim.hazard;
  const cfg = HAZARD_TYPES[hz.type];
  text('hazard-type-label', cfg?.label ?? hz.type);
  prop('hazard-type-label', 'active', hz.active, (el, v) => el.classList.toggle('active', v));
  text('hz-status', hz.active ? 'Active' : hz.triggeredAt !== null ? 'Cleared' : sim.hazardAutoAt !== null ? `Auto at ${formatClock(sim.hazardAutoAt)}` : 'Not triggered');
  text('hz-origin', hz.room ?? `(${hz.x.toFixed(0)}, ${hz.z.toFixed(0)})`);
  text('hz-radius', hz.radius.toFixed(1));
  text('hz-growth', (hz.active && hz.radius < hz.targetRadius ? hz.growthRate : 0).toFixed(1));
  text('hz-inzone', s.inDanger);

  // Viewport overlays
  text('ov-exited', s.evacuated);
  text('ov-total', total);
  const idx = PHASES.indexOf(sim.phase);
  PHASES.forEach((ph, i) => {
    prop(PHASE_ELS[ph], 'class', i < idx ? 'done' : i === idx ? 'active' : '', (el, v) => { el.className = v; });
  });
  let chip;
  if (sim.phase === 'done') chip = ['complete', s.waiting + s.moving ? 'Run over' : 'Evacuation complete'];
  else if (sim.phase === 'standby') chip = ['standby', 'Standby — awaiting hazard'];
  else if (sim.phase === 'alert') chip = ['alert', `${cfg?.label ?? hz.type} detected — alarm raised`];
  else chip = ['evacuating', hz.active ? `Evacuating — ${(cfg?.label ?? hz.type).toLowerCase()} active` : 'Evacuating'];
  prop('status-badge', 'class', chip[0], (el, v) => { el.className = 'chip chip-' + v; });
  text('status-badge', chip[1]);

  // Playback bar
  prop('btn-play', 'running', running, (el, r) => {
    el.innerHTML = r ? ICONS.pause : ICONS.play;
    el.setAttribute('aria-label', r ? 'Pause' : 'Play');
    el.setAttribute('aria-pressed', String(!r));
  });
  prop('btn-hazard', 'armed', hz.active, (el, armed) => {
    el.innerHTML = (armed ? ICONS.clear : ICONS.hazard) + `<span>${armed ? 'Clear hazard' : 'Trigger hazard'}</span>`;
    el.classList.toggle('armed', armed);
  });
  prop('btn-hazard', 'disabled', sim.complete, (el, v) => { el.disabled = v; });
  prop('btn-sound', 'on', soundOn, (el, v) => {
    el.innerHTML = v ? ICONS.soundOn : ICONS.soundOff;
    el.setAttribute('aria-pressed', String(v));
  });
  text('speed-display', speed + '×');

  // Status bar
  text('sb-phase', PHASE_LABEL[sim.phase]);
  text('stat-time', formatClock(sim.time));
  text('sb-speed', speed + '×');
  text('stat-risk', s.inDanger);
  text('stat-casualties', s.casualties);
  text('sb-fps', fps ? Math.round(fps) : '—');
}

/** Show the scenario in the app bar and status bar. */
export function setScenarioInfo(sim) {
  const c = sim.config;
  const hz = HAZARD_TYPES[c.hazardType]?.label ?? c.hazardType;
  $('struct-name-display').innerHTML =
    `<strong>${c.preset.name}</strong> · ${sim.world.kind === 'interior' ? 'Interior' : 'Outdoor site'} · ${hz} · ${sim.agents.length} occupants · panic ${c.panicLevel} · ${sim.world.exits.length} exits in use${c.closedExits ? `, ${c.closedExits} closed` : ''}`;
  $('sb-seed').textContent = c.seed;
}

export function showCompletion(sim) {
  const s = sim.stats;
  $('comp-safe').textContent = s.evacuated;
  $('comp-cas').textContent = s.casualties;
  $('comp-time').textContent = formatDuration(sim.time);
  $('comp-peak').textContent = s.peakDensity.toFixed(1);
  const left = s.waiting + s.moving;
  $('complete-title').textContent = left ? 'Not everyone got out' : 'Evacuation complete';
  $('comp-left').textContent = left;
  $('comp-response').textContent = seconds(responseStats(sim).mean);
  showTimeSplit(sim);
  $('comp-note').textContent = remainingNote(s);
  $('complete-sub').textContent =
    `${Math.round(s.evacuated / sim.agents.length * 100)}% evacuated · ${sim.config.preset.name} · seed ${sim.config.seed}`;
  $('completion-overlay').classList.add('visible');
  $('btn-again').focus({ preventScroll: true });
}

/** Split the average evacuation time into responding and travelling. */
function showTimeSplit(sim) {
  const out = sim.agents.filter(a => a.evacuated);
  $('comp-split').hidden = !out.length;
  if (!out.length) return;
  const mean = f => out.reduce((n, a) => n + f(a), 0) / out.length;
  const response = mean(a => a.respondedAt - sim.alarmStartedAt), travel = mean(a => a.evacuatedAt - a.respondedAt);
  $('split-response').style.flexGrow = response;
  $('split-travel').style.flexGrow = travel;
  $('split-response-label').textContent = `${seconds(response)} to respond`;
  $('split-travel-label').textContent = `${seconds(travel)} to get out`;
}

/** Say why people are still inside. */
function remainingNote(s) {
  const parts = [];
  if (s.staying) parts.push(`${s.staying} never responded to the alarm`);
  if (s.awaitingHelp) parts.push(`${s.awaitingHelp} could not leave without help`);
  return parts.length ? `Still inside: ${parts.join(', ')}.` : '';
}

export function hideCompletion() {
  $('completion-overlay').classList.remove('visible');
}

/** Switch between the setup screen and the simulation workspace. */
export function showSetupScreen(show) {
  $('app').dataset.screen = show ? 'setup' : 'sim';
  if (show) {
    $('struct-name-display').textContent = '';
    $('app').classList.remove('sidebar-open');
  }
}
