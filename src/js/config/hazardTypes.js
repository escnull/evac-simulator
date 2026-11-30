/**
 * Hazard type parameters.
 *
 * Every hazard is currently modelled the same way: a sphere centred on a
 * random open point near the middle of the site that grows at `growthRate`
 * (world units per simulated second) until it reaches `targetRadius`.
 * The types differ only in these numbers and in their visuals.
 *
 *   color / opacity  – Three.js hazard sphere material
 *   minimapRGB       – "r,g,b" used for the minimap hazard circle
 *   particles        – which particle effect to spawn (null = none)
 */
export const HAZARD_TYPES = {
  fire:       { color: 0xff2d2d, opacity: 0.35, growthRate: 0.9, targetRadius: 10, minimapRGB: '255,45,45',  particles: 'flame' },
  gas:        { color: 0xaaff44, opacity: 0.25, growthRate: 1.4, targetRadius: 14, minimapRGB: '170,255,68', particles: 'cloud' },
  flood:      { color: 0x2299ff, opacity: 0.45, growthRate: 0.6, targetRadius: 12, minimapRGB: '34,153,255', particles: null },
  structural: { color: 0xff8800, opacity: 0.40, growthRate: 0.3, targetRadius: 8,  minimapRGB: '255,136,0',  particles: null },
  explosion:  { color: 0xffff00, opacity: 0.50, growthRate: 5.0, targetRadius: 16, minimapRGB: '255,255,0',  particles: 'flame' },
};

/** Minimap colour used if an unknown hazard type is ever encountered. */
export const DEFAULT_MINIMAP_RGB = '255,45,45';
