/**
 * Playback bar, app bar, results dialog and keyboard shortcuts.
 *
 *   Space  pause / play        H  trigger / clear hazard
 *   + / −  speed up / down     R  replay (same seed)
 *   V      perspective / top   T  switch theme
 *   M      alarm sound on / off
 *   Esc    close results, then back to setup
 */
import { $ } from '../utils/dom.js';

/**
 * @param actions  { togglePlay, toggleHazard, toggleSound, faster, slower, replay, newRun, setup,
 *                   exportRun, toggleTheme, setView, closeResults, resultsOpen, isActive }
 */
export function initControls(actions) {
  $('btn-play').addEventListener('click', actions.togglePlay);
  $('btn-hazard').addEventListener('click', actions.toggleHazard);
  $('btn-sound').addEventListener('click', actions.toggleSound);
  $('btn-faster').addEventListener('click', actions.faster);
  $('btn-slower').addEventListener('click', actions.slower);
  $('btn-reset').addEventListener('click', actions.replay);
  $('btn-replay').addEventListener('click', actions.replay);
  $('btn-again').addEventListener('click', actions.newRun);
  $('btn-setup').addEventListener('click', actions.setup);
  $('btn-export').addEventListener('click', actions.exportRun);
  $('btn-close-modal').addEventListener('click', actions.closeResults);
  $('btn-view-3d').addEventListener('click', () => actions.setView('default'));
  $('btn-view-top').addEventListener('click', () => actions.setView('top'));
  $('theme-toggle').addEventListener('click', actions.toggleTheme);

  // Sidebar drawer on small screens
  const app = $('app'), toggle = $('btn-sidebar');
  toggle.addEventListener('click', () => {
    const open = app.classList.toggle('sidebar-open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  $('viewport').addEventListener('pointerdown', () => {
    if (app.classList.contains('sidebar-open')) { app.classList.remove('sidebar-open'); toggle.setAttribute('aria-expanded', 'false'); }
  });

  // Space on a focused button would also "click" it on keyup; stop that.
  document.querySelectorAll('.playbar button, .modal button, .appbar button').forEach(btn => {
    btn.addEventListener('keyup', e => { if (e.key === ' ') e.preventDefault(); });
  });

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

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
      case 'm': case 'M': actions.toggleSound(); break;
      case 'v': case 'V': actions.setView('toggle'); break;
      case 'Escape':
        if (actions.resultsOpen()) actions.closeResults();
        else actions.setup();
        break;
    }
  });
}
