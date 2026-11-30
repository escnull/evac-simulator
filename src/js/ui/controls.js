/** Simulator control bar: setup, reset, play/pause, speed and hazard buttons. */
import { state } from '../core/state.js';
import { launchSim, stopSim } from '../core/simulation.js';
import { triggerHazard, clearHazard } from '../sim/hazards.js';
import { log } from './log.js';
import { setPlayButton, setSpeedDisplay, showSetupScreen } from './hud.js';
import { $ } from '../utils/dom.js';

const MIN_SPEED = 0.5;
const MAX_SPEED = 6;
const SPEED_STEP = 0.5;

function changeSpeed(delta) {
  state.simSpeed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, state.simSpeed + delta));
  setSpeedDisplay(state.simSpeed);
  log(`Speed: ${state.simSpeed}×`);
}

export function initControls() {
  $('btn-play').addEventListener('click', () => {
    state.simRunning = !state.simRunning;
    setPlayButton(state.simRunning);
  });

  $('btn-hazard').addEventListener('click', () => {
    if (!state.hazardActive) triggerHazard();
    else clearHazard();
  });

  $('btn-reset').addEventListener('click', () => {
    stopSim();
    launchSim();
  });

  $('btn-setup').addEventListener('click', () => {
    stopSim();
    showSetupScreen(true);
  });

  $('btn-again').addEventListener('click', () => {
    stopSim();
    launchSim();
  });

  $('btn-faster').addEventListener('click', () => changeSpeed(+SPEED_STEP));
  $('btn-slower').addEventListener('click', () => changeSpeed(-SPEED_STEP));
}
