/**
 * Terrain height model.
 *
 * Heights come from a sum of sines (not random), flattened toward the centre
 * of the site. The sampled vertices are stored in `state.heightMap` by the
 * renderer when it builds the terrain mesh (see render/scene.js).
 */
import { state } from '../core/state.js';

/** Layered sine "noise" used to shape the ground. */
export function smoothNoise(x, z, scale, amp) {
  return Math.sin(x*scale)*Math.cos(z*scale)*amp
       + Math.sin(x*scale*2.1+1.3)*Math.sin(z*scale*1.7+0.7)*amp*0.5
       + Math.cos(x*scale*3.7+2.1)*Math.sin(z*scale*3.2+1.1)*amp*0.25;
}

/** Terrain height for a vertex at (x, z): flat near the centre, rolling further out. */
export function terrainHeightAt(x, z) {
  const distCenter = Math.sqrt(x*x + z*z);
  const flatFactor = Math.min(1, distCenter / 14);
  return smoothNoise(x, z, 0.1, 2.0) * flatFactor;
}

/** Height of the nearest sampled terrain vertex to world point (wx, wz). */
export function getTerrainHeight(wx, wz) {
  let closest = 0, dist = Infinity;
  for (const p of state.heightMap) {
    const d = (p.x - wx)**2 + (p.z - wz)**2;
    if (d < dist) { dist = d; closest = p.h; }
  }
  return closest;
}
