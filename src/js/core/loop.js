/**
 * Main animation loop.
 *
 * Each frame:
 *   1. compute dt (real time, capped at 50 ms, scaled by sim speed; 0 when paused)
 *   2. update the orbit camera
 *   3. if running: step agents, grow the hazard, animate particles, check completion
 *   4. animate exits, refresh HUD + minimap, render
 */
import { state } from './state.js';
import { stepAgents } from '../sim/agents.js';
import { growHazard, animateHazardParticles } from '../sim/hazards.js';
import { updateCamera, renderFrame } from '../render/scene.js';
import { animateExits } from '../render/layout.js';
import { drawMinimap } from '../render/minimap.js';
import { updateHUD, updatePhaseUI, setStatusBadge, showCompletion } from '../ui/hud.js';
import { log } from '../ui/log.js';

const MAX_FRAME_DT = 0.05;

export function startLoop() {
  state.lastTime = performance.now();
  state.animRunning = true;
  animate();
}

function animate() {
  const s = state;
  if (!s.animRunning) return;
  requestAnimationFrame(animate);

  const now = performance.now();
  const rawDt = Math.min((now - s.lastTime)/1000, MAX_FRAME_DT);
  s.lastTime = now;
  const dt = s.simRunning ? rawDt * s.simSpeed : 0;

  s.simTime += dt;
  s.fireAnimT += rawDt;
  s.exitPulseT += rawDt;

  updateCamera();

  let inDangerCount = 0;

  if (s.simRunning && !s.simComplete) {
    inDangerCount = stepAgents(dt);
    growHazard(dt);
    animateHazardParticles();
    checkCompletion();
  }

  animateExits();
  updateHUD(inDangerCount);
  drawMinimap();
  renderFrame();
}

/** End the run once every agent is either evacuated or a casualty. */
function checkCompletion() {
  const s = state;
  const allDone = s.agents.every(a => a.evacuated || a.casualty);
  if (allDone && s.simPhase === 'evacuating') {
    s.simPhase = 'done';
    s.simComplete = true;
    updatePhaseUI();
    setStatusBadge('complete', '✓ COMPLETE');
    showCompletion();
    log(`✓ Evacuation complete — ${s.evacuatedCount}/${s.agentCount} survived`, 'good');
  }
}
