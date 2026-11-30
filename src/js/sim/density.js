/**
 * Crowd density measures.
 *
 *   - Local density per agent: people per m² within LOCAL_DENSITY_RADIUS
 *     (the agent itself included), used to colour agents and for results.
 *   - Floor fields on a 1 m grid: live occupancy (people per cell right now)
 *     and accumulated usage (person-seconds spent in each cell), used for the
 *     floor heatmap overlay.
 */
import { WORLD_SIZE } from '../core/constants.js';

/** Radius used for each agent's local density, in metres. */
export const LOCAL_DENSITY_RADIUS = 1.4;

const AREA = Math.PI * LOCAL_DENSITY_RADIUS * LOCAL_DENSITY_RADIUS;

/** Floor grid cell size in metres. */
export const FLOOR_CELL = 1;

export function createFloorFields() {
  const cols = Math.round(WORLD_SIZE / FLOOR_CELL);
  return {
    cols,
    cell: FLOOR_CELL,
    occupancy: new Float32Array(cols * cols),
    usage: new Float32Array(cols * cols),
  };
}

/** Convert a neighbour count (excluding self) to people per m². */
export function densityFromCount(neighbours) {
  return (neighbours + 1) / AREA;
}

/** Recompute live occupancy and add `dt` person-seconds of usage per active agent. */
export function updateFloorFields(fields, agents, dt) {
  const { cols, cell, occupancy, usage } = fields;
  const half = WORLD_SIZE / 2;
  occupancy.fill(0);
  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;
    const i = Math.min(cols - 1, Math.max(0, Math.floor((a.x + half) / cell)));
    const j = Math.min(cols - 1, Math.max(0, Math.floor((a.z + half) / cell)));
    occupancy[j * cols + i] += 1;
    if (a.moving) usage[j * cols + i] += dt;
  }
}
