/** localStorage wrappers that never throw (private mode, blocked storage, etc.). */

export function loadSetting(key, fallback = null) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

export function saveSetting(key, value) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}
