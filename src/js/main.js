/**
 * EVAC SIM entry point.
 *
 * Three.js (r128) is loaded from a CDN as a classic <script> in index.html and
 * is available to the rendering modules as the global `THREE`.
 */
import { initTheme } from './ui/theme.js';
import { initSetupScreen } from './ui/setup.js';
import { initControls } from './ui/controls.js';
import { launch, actions } from './core/app.js';

initTheme();
initSetupScreen(() => launch());
initControls(actions);
