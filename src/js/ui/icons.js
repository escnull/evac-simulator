/** Inline SVG icons (16×16, stroke = currentColor). */
const svg = body => `<svg class="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  play: svg('<path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"/>'),
  pause: svg('<path d="M5.5 3.5v9M10.5 3.5v9" stroke-width="2.2"/>'),
  replay: svg('<path d="M3 8a5 5 0 1 0 1.6-3.7"/><path d="M3 2.5v3h3"/>'),
  minus: svg('<path d="M3.5 8h9"/>'),
  plus: svg('<path d="M8 3.5v9M3.5 8h9"/>'),
  hazard: svg('<path d="M8 2.2 14.5 13.5h-13z"/><path d="M8 6.5v3.2M8 11.6v.1"/>'),
  clear: svg('<path d="M4 4l8 8M12 4l-8 8"/>'),
  soundOn: svg('<path d="M2.5 6v4h2.5l3.5 3V3L5 6z"/><path d="M10.8 6a2.8 2.8 0 0 1 0 4M12.6 4.2a5.4 5.4 0 0 1 0 7.6"/>'),
  soundOff: svg('<path d="M2.5 6v4h2.5l3.5 3V3L5 6z"/><path d="M11 6.2l3.2 3.6M14.2 6.2 11 9.8"/>'),
  view3d: svg('<path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5z"/><path d="M2.5 5 8 8.2 13.5 5M8 8.2v6"/>'),
  top: svg('<rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M2.5 8h11M8 2.5v11"/>'),
  download: svg('<path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10"/>'),
  upload: svg('<path d="M8 10.5v-8M4.5 6 8 2.5 11.5 6M3 13.5h10"/>'),
  theme: svg('<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11a5.5 5.5 0 0 0 0-11z" fill="currentColor"/>'),
  menu: svg('<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>'),
  settings: svg('<circle cx="8" cy="8" r="2"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1"/>'),
  run: svg('<path d="M5 3.5v9l7-4.5z" fill="currentColor" stroke="none"/>'),
};

/** Fill every [data-icon] element with its icon (keeps any text after it). */
export function renderIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    const name = el.getAttribute('data-icon');
    if (!ICONS[name] || el.querySelector('svg.icon')) return;
    el.insertAdjacentHTML('afterbegin', ICONS[name]);
  });
}
