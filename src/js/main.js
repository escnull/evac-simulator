/**
 * EVAC SIM entry point.
 *
 * Three.js (r128) is loaded from a CDN as a classic <script> in simulator.html and
 * is available to the rendering modules as the global `THREE`.
 *
 * Start-up order: load the built-in layouts (JSON), restore imported floor
 * plans, then build the interface.
 */
import { renderIcons } from './ui/icons.js';
import { initTheme } from './ui/theme.js';
import { initSetupScreen, showStartupError } from './ui/setup.js';
import { initControls } from './ui/controls.js';
import { restoreImportedLayouts } from './ui/importedLayouts.js';
import { loadLayouts } from './config/layouts/index.js';
import { launch, actions, initApp } from './core/app.js';

renderIcons();
initTheme();

try {
  await loadLayouts();
  restoreImportedLayouts();
  initSetupScreen(() => launch());
  initControls(actions);
  initApp();
} catch (e) {
  console.error(e);
  showStartupError(e.message);
}
