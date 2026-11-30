/**
 * Colour themes for everything drawn outside CSS: the 3D scene, minimap and
 * setup previews. CSS colours for each theme live in src/styles/base.css.
 */
export const THEMES = {
  light: {
    clear: 0xeef0f3,
    fogDensity: 0.006,
    terrain: 0xdfe3e8,
    grid: 0xb9c0c9,
    gridOpacity: 0.35,
    hemi: { sky: 0xffffff, ground: 0xc9cfd6, intensity: 0.75 },
    sun: { color: 0xffffff, intensity: 0.7 },
    building: 0xf7f8fa,
    buildingEdge: 0x9aa3ae,
    exit: 0x16a34a,
    exitSign: '#16a34a',
    label: { bg: 'rgba(255,255,255,0.92)', fg: '#1f2933', border: 'rgba(0,0,0,0.12)' },
    agents: { idle: 0x5b6472, moving: 0x2563eb, danger: 0xea7a0c, casualty: 0xdc2626 },
    minimap: {
      bg: '#f7f8fa', building: '#d5dae1', buildingStroke: '#9aa3ae',
      exitGlow: 'rgba(22,163,74,0.25)', exit: '#16a34a',
      agents: { idle: '#5b6472', moving: '#2563eb', danger: '#ea7a0c', casualty: '#dc2626' },
    },
    preview: { bg: '#f7f8fa', fill: '#dfe3e8', stroke: '#9aa3ae', exit: '#16a34a' },
  },
  dark: {
    clear: 0x14171c,
    fogDensity: 0.008,
    terrain: 0x2a2f37,
    grid: 0x3a414c,
    gridOpacity: 0.45,
    hemi: { sky: 0xc8d2e0, ground: 0x1a1d22, intensity: 0.55 },
    sun: { color: 0xffffff, intensity: 0.75 },
    building: 0x8a929e,
    buildingEdge: 0x5c6470,
    exit: 0x22c55e,
    exitSign: '#16a34a',
    label: { bg: 'rgba(23,26,33,0.92)', fg: '#e5e7eb', border: 'rgba(255,255,255,0.14)' },
    agents: { idle: 0xa3acb9, moving: 0x60a5fa, danger: 0xf59e0b, casualty: 0xef4444 },
    minimap: {
      bg: '#171a21', building: '#3b424d', buildingStroke: '#5c6470',
      exitGlow: 'rgba(34,197,94,0.25)', exit: '#22c55e',
      agents: { idle: '#a3acb9', moving: '#60a5fa', danger: '#f59e0b', casualty: '#ef4444' },
    },
    preview: { bg: '#171a21', fill: '#3b424d', stroke: '#6b7480', exit: '#22c55e' },
  },
};
