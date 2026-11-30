/** Run lifecycle: launching a simulation from the setup config, and stopping it. */
import { state } from './state.js';
import { startLoop } from './loop.js';
import { initScene } from '../render/scene.js';
import { buildLayout } from '../render/layout.js';
import { buildHazard, triggerHazard } from '../sim/hazards.js';
import { spawnAgents } from '../sim/agents.js';
import { log, clearLog } from '../ui/log.js';
import {
  updatePhaseUI, setStatusBadge, hideHazardInfo, setHazardButtonArmed,
  setPlayButton, setSpeedDisplay, hideCompletion, showSetupScreen,
} from '../ui/hud.js';
import { $ } from '../utils/dom.js';

/** Start a fresh run using the current setup-screen selections. */
export function launchSim() {
  const s = state;
  const preset = s.selectedPreset;

  // Read config
  s.agentCount = s.configAgents;
  s.panicLevel = s.configPanic;
  s.exitCount = s.configExits;
  s.autoHazardDelay = s.configDelay;
  s.hazardType = s.selectedHazard;
  const activeExits = Math.min(s.exitCount, preset.defaultExits.length);

  showSetupScreen(false);
  hideCompletion();

  // Build the world
  initScene();
  buildLayout(preset, activeExits);
  buildHazard(s.hazardType);
  spawnAgents(s.agentCount, s.panicLevel);

  // Reset run state (simSpeed and camera angle intentionally persist between runs)
  s.simRunning = true;
  s.simTime = 0;
  s.evacuatedCount = 0;
  s.casualtyCount = 0;
  s.simComplete = false;
  s.simPhase = 'standby';
  s.lastEvacLogged = 0;
  s.lastCasLogged = 0;

  // Reset HUD
  $('struct-name-display').textContent = preset.name.toUpperCase();
  clearLog();
  setPlayButton(true);
  setHazardButtonArmed(false);
  setStatusBadge('standby', '● STANDBY');
  hideHazardInfo();
  setSpeedDisplay(s.simSpeed);
  updatePhaseUI();

  log(`Simulation loaded: ${preset.name}`, '');
  log(`${s.agentCount} agents spawned (panic level ${s.panicLevel})`, '');
  log(`${activeExits} exit zones active`, 'good');
  log(`Hazard type: ${s.hazardType.toUpperCase()} — awaiting trigger`, 'warn');

  if (s.autoHazardDelay > 0) {
    log(`Auto-hazard in ${s.autoHazardDelay}s`, 'warn');
    s.autoHazardTimer = setTimeout(triggerHazard, s.autoHazardDelay * 1000);
  }

  startLoop();
}

/** Stop the animation loop and cancel any pending auto-hazard. */
export function stopSim() {
  state.animRunning = false;
  if (state.autoHazardTimer) clearTimeout(state.autoHazardTimer);
}
