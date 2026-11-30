/** Event log in the sidebar (newest first). */
import { formatClock } from '../utils/format.js';
import { $ } from '../utils/dom.js';

const MAX_ENTRIES = 60;

/**
 * Add a timestamped entry to the event log.
 * @param {string} msg
 * @param {''|'warn'|'danger'|'good'} type  visual style
 * @param {number} time  simulated seconds shown as the timestamp
 */
export function log(msg, type = '', time = 0) {
  const el = $('event-log');
  const entry = document.createElement('div');
  entry.className = 'log-entry ' + type;
  const t = document.createElement('span');
  t.className = 'log-time';
  t.textContent = formatClock(time);
  const m = document.createElement('span');
  m.className = 'log-msg';
  m.textContent = msg;
  entry.append(t, m);
  el.insertBefore(entry, el.firstChild);
  while (el.children.length > MAX_ENTRIES) el.removeChild(el.lastChild);
}

export function clearLog() {
  $('event-log').innerHTML = '';
}
