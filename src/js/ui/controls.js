/**
 * Simulator control bar and keyboard shortcuts.
 *
 *   Space  pause / play        H  trigger / clear hazard
 *   + / −  speed up / down     R  replay (same seed)
 *   T      switch theme        Esc back to setup
 */
import { $ } from '../utils/dom.js';

/**
 * @param actions  { togglePlay, toggleHazard, faster, slower, replay, newRun, setup, exportRun, toggleTheme, isActive }
 */
export function initControls(actions) {
  // Space on a focused control-bar button would also "click" it on keyup; stop that.
  document.querySelectorAll('#controls button, .complete-actions button').forEach(btn => {
    btn.addEventListener('keyup', e => { if (e.key === ' ') e.preventDefault(); });
  });

  $('btn-play').addEventListener('click', actions.togglePlay);
  $('btn-hazard').addEventListener('click', actions.toggleHazard);
  $('btn-faster').addEventListener('click', actions.faster);
  $('btn-slower').addEventListener('click', actions.slower);
  $('btn-reset').addEventListener('click', actions.replay);
  $('btn-replay').addEventListener('click', actions.replay);
  $('btn-again').addEventListener('click', actions.newRun);
  $('btn-setup').addEventListener('click', actions.setup);
  $('btn-export').addEventListener('click', actions.exportRun);
  $('theme-toggle-hud').addEventListener('click', actions.toggleTheme);
  $('theme-toggle-setup').addEventListener('click', actions.toggleTheme);

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (!actions.isActive()) {
      if (e.key === 't' || e.key === 'T') actions.toggleTheme();
      return;
    }
    switch (e.key) {
      // Space always pauses/plays (like a video player); Enter still activates the focused button.
      case ' ': e.preventDefault(); actions.togglePlay(); break;
      case 'h': case 'H': actions.toggleHazard(); break;
      case '+': case '=': actions.faster(); break;
      case '-': case '_': actions.slower(); break;
      case 'r': case 'R': actions.replay(); break;
      case 't': case 'T': actions.toggleTheme(); break;
      case 'Escape': actions.setup(); break;
    }
  });
}
