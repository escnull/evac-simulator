/**
 * Terrain height model.
 *
 * Heights come from a sum of sines (deterministic, not random). The site
 * itself is flat; the ground rolls gently only toward the world edges.
 * Terrain is visual only: agents move on a flat 2D plane. They are sampled once onto a grid that
 * matches the rendered terrain mesh, and looked up with bilinear
 * interpolation, an O(1) lookup that follows the mesh surface.
 */
import { WORLD_SIZE, TERRAIN_GRID } from '../core/constants.js';

/** Layered sine "noise" used to shape the ground. */
export function smoothNoise(x, z, scale, amp) {
  return Math.sin(x*scale)*Math.cos(z*scale)*amp
       + Math.sin(x*scale*2.1+1.3)*Math.sin(z*scale*1.7+0.7)*amp*0.5
       + Math.cos(x*scale*3.7+2.1)*Math.sin(z*scale*3.2+1.1)*amp*0.25;
}

/** Peak height of the gentle ground undulation, in metres. */
export const TERRAIN_AMPLITUDE = 0.6;

/** Exact terrain height at (x, z): flat across the site, gently rolling toward the edges. */
export function terrainHeightAt(x, z) {
  const distCenter = Math.sqrt(x*x + z*z);
  const flatFactor = Math.min(1, Math.max(0, (distCenter - 12) / 16));
  return smoothNoise(x, z, 0.1, TERRAIN_AMPLITUDE) * flatFactor;
}

/**
 * Sample the terrain onto a (TERRAIN_GRID+1)² grid.
 * @returns {{size:number, step:number, heights:Float32Array, heightAt:(x:number,z:number)=>number}}
 */
export function createTerrain() {
  const n = TERRAIN_GRID + 1;
  const step = WORLD_SIZE / TERRAIN_GRID;
  const half = WORLD_SIZE / 2;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      heights[j * n + i] = terrainHeightAt(-half + i * step, -half + j * step);
    }
  }

  function heightAt(x, z) {
    const fx = Math.min(TERRAIN_GRID - 1e-6, Math.max(0, (x + half) / step));
    const fz = Math.min(TERRAIN_GRID - 1e-6, Math.max(0, (z + half) / step));
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const h00 = heights[j * n + i], h10 = heights[j * n + i + 1];
    const h01 = heights[(j + 1) * n + i], h11 = heights[(j + 1) * n + i + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  return { size: n, step, heights, heightAt };
}

/** Level ground at height 0 (used for building interiors). */
export function createFlatTerrain() {
  return { size: 0, step: 0, heights: null, heightAt: () => 0, flat: true };
}
