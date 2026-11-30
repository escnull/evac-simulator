/**
 * EVAC SIM entry point.
 *
 * Three.js (r128) is loaded from a CDN as a classic <script> in index.html and
 * is available to the rendering modules as the global `THREE`.
 */
import { renderIcons } from './ui/icons.js';
import { initTheme } from './ui/theme.js';
import { initSetupScreen } from './ui/setup.js';
import { initControls } from './ui/controls.js';
import { launch, actions, initApp } from './core/app.js';

renderIcons();
initTheme();
initSetupScreen(() => launch());
initControls(actions);
initApp();
