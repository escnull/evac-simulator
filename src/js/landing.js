/** Landing page: a live run behind the opening words. */
import { loadLayouts, findLayout } from './config/layouts/index.js';
import { createSimulation, stepSimulation, triggerHazard } from './sim/simulation.js';
import { createViewport } from './render/viewport.js';
import { createSceneView } from './render/sceneView.js';
import { renderIcons } from './ui/icons.js';
import { currentTheme, initTheme, onThemeChange, toggleTheme } from './ui/theme.js';

const $ = id => document.getElementById(id);

renderIcons();
initTheme();
$('theme-toggle').addEventListener('click', toggleTheme);

// The page still reads well without 3D (no WebGL, or Three.js blocked).
try {
  if (typeof THREE !== 'undefined') {
    await loadLayouts();
    startDemo();
  }
} catch (e) {
  console.error(e);
}

/* ── Live run behind the opening ───────────────────────────────── */
function startDemo() {
  // Runs where everyone gets out, picked by seed so they repeat exactly.
  const RUNS = [
    { id: 'school-wing', seed: 2 },
    { id: 'office-floor', seed: 3 },
    { id: 'retail-store', seed: 2 },
  ];
  const BEFORE = 1.5, AFTER = 3, DT = 1 / 60; // seconds before the alarm, and after the last person
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const viewport = createViewport($('stage'));
  let sim, view, run = -1, clock = 0, owed = 0, after = 0, last = 0;
  let playing = !still, onScreen = true;

  function frameCamera() {
    viewport.setFraming(sim.world.bounds, true);
    // On wide screens the words sit on the left, so slide the building right.
    const w = $('stage').clientWidth, h = $('stage').clientHeight;
    if (w > 860) { viewport.zoom(12); viewport.camera.setViewOffset(w, h, -w * 0.2, -h * 0.02, w, h); }
    else { viewport.zoom(w < 500 ? 9 : 3); viewport.camera.clearViewOffset(); }
  }
  function next() {
    run = (run + 1) % RUNS.length;
    const { id, seed } = RUNS[run];
    const layout = findLayout(id);
    view?.dispose();
    sim = createSimulation({ preset: layout, hazardType: 'fire', agentCount: 120, panicLevel: 5, exitCount: layout.exits.length, hazardDelay: 0, seed });
    view = createSceneView(sim, currentTheme());
    view.setDisplay({ labels: false });
    viewport.renderer.setClearColor(currentTheme().clear);
    clock = owed = after = 0;
    $('r-place').textContent = layout.name;
    frameCamera();
  }
  function advance(dt) {
    clock += dt;
    if (clock < BEFORE) return;
    if (!sim.stats.started) { sim.stats.started = true; triggerHazard(sim); }
    if (sim.complete) { after += dt; if (after > AFTER) next(); return; }
    owed += dt;
    while (owed >= DT && !sim.complete) { stepSimulation(sim, DT); owed -= DT; }
  }
  function draw() {
    view.update(clock, clock);
    viewport.render(view.scene);
    const text = `${sim.stats.evacuated} of ${sim.agents.length} out, ${Math.floor(sim.time)} s`;
    if ($('r-status').textContent !== text) $('r-status').textContent = text;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!playing || !onScreen) return;
    advance(dt);
    viewport.rotate(-dt * 3, 0);
    draw();
  }
  function setPlaying(on) {
    playing = on;
    $('demo-toggle').textContent = on ? 'Pause' : 'Play';
  }

  next();
  if (still) { for (let i = 0; i < 60 * 9; i++) advance(DT); }
  setPlaying(playing);
  $('demo-toggle').addEventListener('click', () => setPlaying(!playing));
  onThemeChange(t => { view.applyTheme(t); viewport.renderer.setClearColor(t.clear); draw(); });
  new IntersectionObserver(es => { onScreen = es.at(-1).isIntersecting; }).observe($('hero'));
  new ResizeObserver(() => { frameCamera(); draw(); }).observe($('stage'));
  draw();
  $('stage').classList.add('on');
  $('readout').hidden = false;
  requestAnimationFrame(now => { last = now; frame(now); });
}
