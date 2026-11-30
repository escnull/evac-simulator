/** HUD updates: statistics, phase indicator, status badge, hazard panel, completion overlay. */
import { state } from '../core/state.js';
import { formatClock, formatDuration } from '../utils/format.js';
import { $ } from '../utils/dom.js';

const PHASES = ['standby', 'alert', 'evacuating', 'done'];
const PHASE_ELS = { standby: 'ph-standby', alert: 'ph-alert', evacuating: 'ph-evac', done: 'ph-done' };

/** Refresh all numeric readouts. */
export function updateHUD(inDangerCount) {
  const s = state;
  const total = s.agentCount;
  const evac = s.evacuatedCount;
  const cas = s.casualtyCount;
  const moving = s.agents.filter(a => !a.evacuated && !a.casualty && a.moving).length;
  const waiting = s.agents.filter(a => !a.evacuated && !a.casualty && !a.moving).length;
  const pct = Math.round(evac / total * 100);

  $('stat-total').textContent = total;
  $('stat-safe').textContent = evac;
  $('stat-risk').textContent = inDangerCount;
  $('stat-casualties').textContent = cas;
  $('s-waiting').textContent = waiting;
  $('s-moving').textContent = moving;
  $('s-evac').textContent = evac;
  $('s-danger').textContent = inDangerCount;
  $('s-cas').textContent = cas;
  $('evac-pct').textContent = pct + '%';
  $('evac-bar').style.width = pct + '%';

  if (s.hazardActive) {
    $('hz-radius').textContent = s.hazardRadius.toFixed(1) + 'm';
    $('hz-inzone').textContent = inDangerCount;
    $('hz-growth').textContent = s.hazardGrowthRate.toFixed(1) + 'm/s';
  }

  $('stat-time').textContent = formatClock(s.simTime);
}

/** Light up the phase dots according to state.simPhase. */
export function updatePhaseUI() {
  const idx = PHASES.indexOf(state.simPhase);
  PHASES.forEach((ph, i) => {
    const el = $(PHASE_ELS[ph]);
    if (i < idx) { el.className = 'phase-dot done'; }
    else if (i === idx) { el.className = 'phase-dot active' + (ph === 'alert' ? ' alert' : ''); }
    else { el.className = 'phase-dot'; }
  });
}

/** @param {'standby'|'hazard'|'evacuating'|'complete'} cls */
export function setStatusBadge(cls, text) {
  const el = $('status-badge');
  el.className = cls;
  el.textContent = text;
}

export function showHazardInfo(label) {
  $('hazard-type-label').textContent = label;
  $('hazard-info').classList.add('visible');
}

export function hideHazardInfo() {
  $('hazard-info').classList.remove('visible');
}

/** Toggle the hazard button between "Trigger" and "Clear". */
export function setHazardButtonArmed(armed) {
  const btn = $('btn-hazard');
  btn.textContent = armed ? '✕ Clear Hazard' : '⚠ Trigger Hazard';
  btn.className = armed ? 'ctrl-btn hazard-armed' : 'ctrl-btn danger';
}

export function setPlayButton(running) {
  const btn = $('btn-play');
  btn.textContent = running ? '❚❚ Pause' : '▶ Play';
  btn.className = running ? 'ctrl-btn active' : 'ctrl-btn';
}

export function setSpeedDisplay(speed) {
  $('speed-display').textContent = speed + '×';
}

export function showCompletion() {
  const s = state;
  const pct = Math.round(s.evacuatedCount / s.agentCount * 100);
  $('comp-safe').textContent = s.evacuatedCount;
  $('comp-cas').textContent = s.casualtyCount;
  $('comp-time').textContent = formatDuration(s.simTime);
  $('complete-sub').textContent = `${pct}% survival rate`;
  $('completion-overlay').classList.add('visible');
}

export function hideCompletion() {
  $('completion-overlay').classList.remove('visible');
}

/** Switch between the setup screen and the simulator HUD. */
export function showSetupScreen(show) {
  $('setup-screen').style.display = show ? 'flex' : 'none';
  $('hud').style.display = show ? 'none' : 'block';
}
