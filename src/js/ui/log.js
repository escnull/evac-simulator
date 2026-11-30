/** On-screen event log (bottom right of the HUD). */
import { state } from '../core/state.js';
import { formatClock } from '../utils/format.js';
import { $ } from '../utils/dom.js';

const MAX_ENTRIES = 14;

/**
 * Add a timestamped entry to the event log.
 * @param {string} msg
 * @param {''|'warn'|'danger'|'good'} type  visual style
 */
export function log(msg, type = '') {
  const el = $('event-log');
  const entry = document.createElement('div');
  entry.className = 'log-entry ' + type;
  entry.textContent = `[${formatClock(state.simTime)}] ${msg}`;
  el.insertBefore(entry, el.firstChild);
  while (el.children.length > MAX_ENTRIES) el.removeChild(el.lastChild);
}

export function clearLog() {
  $('event-log').innerHTML = '';
}
