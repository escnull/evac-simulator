/**
 * App controller: owns the current run, the frame loop and the wiring
 * between the simulation, the 3D view and the interface.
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
import { updateHUD, resetHUD, setScenarioInfo, showCompletion, hideCompletion, showSetupScreen } from '../ui/hud.js';
import { display, initDisplayOptions, updateLegendScale, setLegendKind } from '../ui/display.js';
import { log, clearLog } from '../ui/log.js';
import { currentTheme, onThemeChange, toggleTheme } from '../ui/theme.js';
import { unlockAlarm, updateAlarm, toggleSound, isSoundOn } from '../ui/alarm.js';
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
  fps: 0,
  completionShown: false,
  viewName: 'default',
};

/** Start a run from the setup screen. `seed` defaults to the seed field. */
export function launch(seed = getSeed()) {
  stop();
  unlockAlarm();
  showSetupScreen(false); // the viewport must be visible before it can size itself
  if (!app.viewport) app.viewport = createViewport($('canvas-container'));
  app.viewport.resize();
  setSeed(seed);

  app.sim = createSimulation({ ...setup, seed });
  const theme = currentTheme();
  app.viewport.renderer.setClearColor(theme.clear);
  app.view = createSceneView(app.sim, theme);
  app.view.setDisplay(display);
  app.viewport.setFraming(app.sim.world.bounds, app.sim.world.kind === 'interior');
  app.viewName = 'default';
  setLegendKind(app.sim.world.kind);

  app.running = true;
  app.accumulator = 0;
  app.realTime = 0;
  app.fxTime = 0;
  app.fps = 0;
  app.completionShown = false;

  hideCompletion();
  resetHUD();
  clearLog();
  setScenarioInfo(app.sim);
  flushEvents();

  app.active = true;
  app.lastTime = performance.now();
  app.frame = requestAnimationFrame(tick);
}

/** Stop the loop and free the current run's GPU resources. */
function stop() {
  app.active = false;
  cancelAnimationFrame(app.frame);
  updateAlarm(false);
  if (app.view) { app.view.dispose(); app.view = null; }
}

function tick(now) {
  if (!app.active) return;
  app.frame = requestAnimationFrame(tick);

  const raw = (now - app.lastTime) / 1000;
  app.lastTime = now;
  if (raw > 0) app.fps = app.fps ? app.fps * 0.92 + (1 / raw) * 0.08 : 1 / raw;
  const frameTime = Math.min(raw, MAX_FRAME_TIME);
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
  updateLegendScale(app.view.heatmapMax);
  updateHUD(sim, { ...app, soundOn: isSoundOn() });
  updateAlarm(app.running && sim.alarmStartedAt !== null && !sim.complete);
  if (display.minimap) drawMinimap($('minimap'), sim, currentTheme(), app.view.hazardCanvas);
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

/** Actions used by the interface and keyboard shortcuts. */
export const actions = {
  isActive: () => app.active,
  resultsOpen: () => $('completion-overlay').classList.contains('visible'),
  togglePlay() { app.running = !app.running; },
  toggleHazard() {
    if (app.sim.complete) return;
    if (app.sim.hazard.active) clearHazard(app.sim);
    else triggerHazard(app.sim);
    flushEvents();
  },
  toggleSound() { unlockAlarm(); toggleSound(); },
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
  closeResults: () => hideCompletion(),
  setView(name) {
    app.viewName = name === 'toggle' ? (app.viewName === 'top' ? 'default' : 'top') : name;
    app.viewport?.setView(app.viewName);
  },
  exportRun() {
    const sim = app.sim;
    downloadJSON(`evac-sim_${sim.config.preset.id}_${sim.config.hazardType}_seed-${sim.config.seed}.json`, summarizeRun(sim));
  },
  toggleTheme,
};

export function initApp() {
  initDisplayOptions(opts => app.view?.setDisplay(opts));
}

onThemeChange(theme => {
  if (app.viewport) app.viewport.renderer.setClearColor(theme.clear);
  if (app.view) app.view.applyTheme(theme);
});
