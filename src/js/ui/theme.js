/**
 * Light / dark theme. The choice is saved in localStorage; with no saved
 * choice the system preference is used. index.html applies it before first
 * paint, this module handles toggling and notifies listeners (e.g. the 3D view).
 */
import { THEMES } from '../config/themes.js';
import { loadSetting, saveSetting } from '../utils/storage.js';

const KEY = 'evacsim-theme';
const listeners = new Set();

export function currentThemeName() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

export function currentTheme() {
  return THEMES[currentThemeName()];
}

export function setTheme(name) {
  document.documentElement.setAttribute('data-theme', name);
  saveSetting(KEY, name);
  updateToggleLabels();
  listeners.forEach(fn => fn(THEMES[name], name));
}

export function toggleTheme() {
  setTheme(currentThemeName() === 'dark' ? 'light' : 'dark');
}

/** Call `fn(theme, name)` whenever the theme changes. */
export function onThemeChange(fn) {
  listeners.add(fn);
}

export function initTheme() {
  const saved = loadSetting(KEY);
  if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
  updateToggleLabels();

  // Follow the system setting until the user picks a theme themselves.
  const mq = window.matchMedia?.('(prefers-color-scheme: light)');
  mq?.addEventListener?.('change', e => {
    if (!loadSetting(KEY)) {
      document.documentElement.setAttribute('data-theme', e.matches ? 'light' : 'dark');
      updateToggleLabels();
      listeners.forEach(fn => fn(currentTheme(), currentThemeName()));
    }
  });
}

function updateToggleLabels() {
  const next = currentThemeName() === 'dark' ? 'Light mode' : 'Dark mode';
  document.querySelectorAll('.theme-toggle-label').forEach(el => { el.textContent = next; });
  document.querySelectorAll('#theme-toggle-setup, #theme-toggle-hud')
    .forEach(el => el.setAttribute('aria-label', `Switch to ${next.toLowerCase()}`));
}
