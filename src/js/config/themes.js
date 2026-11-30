/**
 * Colour themes for everything drawn outside CSS: the 3D scene, minimap and
 * setup previews. CSS colours for each theme live in src/styles/base.css.
 */
export const THEMES = {
  dark: {
    clear: 0x0a1520,
    fogDensity: 0.016,
    terrain: 0x2d4a35,
    grid: 0x1a3020,
    gridOpacity: 0.25,
    ambient: { color: 0x223344, intensity: 0.6 },
    sun: { color: 0xffeedd, intensity: 1.1 },
    buildingTint: 0,          // 0 = preset colours as-is, 1 = white
    buildingEdge: 0x8855ff,
    exit: 0x00ff88,
    exitPost: 0x00aa55,
    agents: { idle: 0x8888cc, moving: 0x00c8ff, danger: 0xff7b00, casualty: 0xff2d2d },
    minimap: {
      bg: '#030810', building: '#5533aa', buildingStroke: '#8855ff',
      exitGlow: 'rgba(0,255,136,0.3)', exit: '#00ff88',
      agents: { idle: '#8888cc', moving: '#00c8ff', danger: '#ff7b00', casualty: '#ff2d2d' },
    },
    preview: { bg: '#030810', fill: 'rgba(80,60,160,0.5)', stroke: 'rgba(136,85,255,0.6)', exit: '#00ff88' },
  },
  light: {
    clear: 0xdde7ee,
    fogDensity: 0.011,
    terrain: 0x7f9c83,
    grid: 0x5d7a62,
    gridOpacity: 0.18,
    ambient: { color: 0xdfe8f0, intensity: 0.6 },
    sun: { color: 0xffffff, intensity: 0.75 },
    buildingTint: 0.38,
    buildingEdge: 0x5a3fc0,
    exit: 0x00b862,
    exitPost: 0x00894a,
    agents: { idle: 0x6a6ab8, moving: 0x0088cc, danger: 0xe06a00, casualty: 0xd42020 },
    minimap: {
      bg: '#eef3f6', building: '#a597e0', buildingStroke: '#5a3fc0',
      exitGlow: 'rgba(0,184,98,0.3)', exit: '#00a356',
      agents: { idle: '#6a6ab8', moving: '#0088cc', danger: '#e06a00', casualty: '#d42020' },
    },
    preview: { bg: '#eef3f6', fill: 'rgba(120,100,210,0.35)', stroke: 'rgba(90,63,192,0.7)', exit: '#00a356' },
  },
};
