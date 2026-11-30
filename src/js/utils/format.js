/** Formatting helpers. */

const pad2 = n => String(n).padStart(2, '0');

/** Seconds → "MM:SS" (used by the HUD clock and event log). */
export function formatClock(seconds) {
  return `${pad2(Math.floor(seconds / 60))}:${pad2(Math.floor(seconds % 60))}`;
}

/** Seconds → "M:SS" (used on the completion screen). */
export function formatDuration(seconds) {
  return `${Math.floor(seconds / 60)}:${pad2(Math.floor(seconds % 60))}`;
}
