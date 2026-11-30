/**
 * Hazard type parameters.
 *
 * Every hazard is modelled as a circular danger zone centred on a random open
 * point near the middle of the site. It starts at `initialRadius` and grows at
 * `growthRate` (world units per simulated second) until it reaches
 * `targetRadius`. The types differ in these numbers and in their visuals.
 *
 *   color / opacity  – Three.js hazard sphere material
 *   minimapRGB       – "r,g,b" used for the minimap hazard circle
 *   particles        – particle effect to show (null = none)
 */
export const HAZARD_TYPES = {
  fire:       { label: 'Fire',       color: 0xff2d2d, opacity: 0.35, initialRadius: 0.1, growthRate: 0.9, targetRadius: 10, minimapRGB: '255,45,45',  particles: 'flame' },
  gas:        { label: 'Gas Leak',   color: 0xaaff44, opacity: 0.25, initialRadius: 0.1, growthRate: 1.4, targetRadius: 14, minimapRGB: '140,200,40', particles: 'cloud' },
  flood:      { label: 'Flood',      color: 0x2299ff, opacity: 0.45, initialRadius: 0.1, growthRate: 0.6, targetRadius: 12, minimapRGB: '34,153,255', particles: null },
  structural: { label: 'Structural', color: 0xff8800, opacity: 0.40, initialRadius: 0.1, growthRate: 0.3, targetRadius: 8,  minimapRGB: '255,136,0',  particles: null },
  explosion:  { label: 'Explosion',  color: 0xffff00, opacity: 0.50, initialRadius: 0.5, growthRate: 5.0, targetRadius: 16, minimapRGB: '230,200,0',  particles: 'flame' },
};

/** Minimap colour used if an unknown hazard type is ever encountered. */
export const DEFAULT_MINIMAP_RGB = '255,45,45';
