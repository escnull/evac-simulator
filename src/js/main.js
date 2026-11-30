/**
 * EVAC SIM entry point.
 *
 * Three.js (r128) is loaded from a CDN as a classic <script> in index.html and
 * is available to every module as the global `THREE`.
 */
import { initSetupScreen } from './ui/setup.js';
import { initControls } from './ui/controls.js';
import { launchSim } from './core/simulation.js';
import { handleResize } from './render/scene.js';

initSetupScreen(launchSim);
initControls();
window.addEventListener('resize', handleResize);
