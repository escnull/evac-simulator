/**
 * App controller: owns the current run, the frame loop and the wiring
 * between the simulation, the 3D view and the HUD.
 *
 * The loop advances the simulation in fixed steps (FIXED_DT) using an
 * accumulator, so outcomes don't depend on frame rate, and speed only changes
 * how many steps run per frame.
 */
import {
  FIXED_DT, MAX_STEPS_PER_FRAME, MAX_FRAME_TIME, SPEED_MIN, SPEED_MAX, SPEED_STEP,
} from './constants.js';
import { createSimulation, stepSimulation, triggerHazard, clearHazard, drainEvents, summarizeRun } from '../sim/simulation.js';
import { randomSeed } from '../sim/random.js';
import { createViewport } from '../render/viewport.js';
import { createSceneView } from '../render/sceneView.js';
import { drawMinimap } from '../render/minimap.js';
import { setup, getSeed, setSeed } from '../ui/setup.js';
import { updateHUD, resetHUD, setStructureLabel, showCompletion, hideCompletion, showSetupScreen } from '../ui/hud.js';
import { log, clearLog } from '../ui/log.js';
import { currentTheme, onThemeChange, toggleTheme } from '../ui/theme.js';
import { downloadJSON } from '../utils/download.js';
import { $ } from '../utils/dom.js';

const app = {
  viewport: null,
  view: null,
  sim: null,
  running: true,
  speed: 1,
  active: false,
  frame: 0,
  lastTime: 0,
  accumulator: 0,
  realTime: 0,
  fxTime: 0,
  completionShown: false,
};

/** Start a run from the setup screen. `seed` defaults to the seed field. */
export function launch(seed = getSeed()) {
  stop();
  if (!app.viewport) app.viewport = createViewport($('canvas-container'));
  setSeed(seed);

  app.sim = createSimulation({ ...setup, seed });
  const theme = currentTheme();
  app.viewport.renderer.setClearColor(theme.clear);
  app.view = createSceneView(app.sim, theme);

  app.running = true;
  app.accumulator = 0;
  app.realTime = 0;
  app.fxTime = 0;
  app.completionShown = false;

  showSetupScreen(false);
  hideCompletion();
  resetHUD();
  clearLog();
  setStructureLabel(setup.preset.name, seed);
  flushEvents();

  app.active = true;
  app.lastTime = performance.now();
  app.frame = requestAnimationFrame(tick);
}

/** Stop the loop and free the current run's GPU resources. */
function stop() {
  app.active = false;
  cancelAnimationFrame(app.frame);
  if (app.view) { app.view.dispose(); app.view = null; }
}

function tick(now) {
  if (!app.active) return;
  app.frame = requestAnimationFrame(tick);

  const frameTime = Math.min((now - app.lastTime) / 1000, MAX_FRAME_TIME);
  app.lastTime = now;
  app.realTime += frameTime;
  const sim = app.sim;

  if (app.running && !sim.complete) {
    app.fxTime += frameTime;
    app.accumulator += frameTime * app.speed;
    let steps = 0;
    while (app.accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME && !sim.complete) {
      stepSimulation(sim, FIXED_DT);
      app.accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) app.accumulator = 0; // device can't keep up; drop the backlog
  }

  flushEvents();
  app.view.update(app.realTime, app.fxTime);
  updateHUD(sim, app);
  drawMinimap($('minimap'), sim, currentTheme());
  app.viewport.render(app.view.scene);

  if (sim.complete && !app.completionShown) {
    app.completionShown = true;
    showCompletion(sim);
  }
}

function flushEvents() {
  for (const ev of drainEvents(app.sim)) log(ev.msg, ev.type, ev.time);
}

function changeSpeed(delta) {
  app.speed = Math.max(SPEED_MIN, Math.min(SPEED_MAX, app.speed + delta));
  log(`Speed: ${app.speed}×`, '', app.sim.time);
}

/** Actions used by the control bar and keyboard shortcuts. */
export const actions = {
  isActive: () => app.active,
  togglePlay() { app.running = !app.running; },
  toggleHazard() {
    if (app.sim.hazard.active) clearHazard(app.sim);
    else triggerHazard(app.sim);
    flushEvents();
  },
  faster: () => changeSpeed(+SPEED_STEP),
  slower: () => changeSpeed(-SPEED_STEP),
  /** Restart with the same seed and settings (identical starting state). */
  replay: () => launch(app.sim.config.seed),
  /** Restart with a new random seed. */
  newRun: () => launch(randomSeed()),
  setup() {
    stop();
    showSetupScreen(true);
  },
  exportRun() {
    const sim = app.sim;
    downloadJSON(`evac-sim_${sim.config.preset.id}_${sim.config.hazardType}_seed-${sim.config.seed}.json`, summarizeRun(sim));
  },
  toggleTheme,
};

onThemeChange(theme => {
  if (app.viewport) app.viewport.renderer.setClearColor(theme.clear);
  if (app.view) app.view.applyTheme(theme);
});
