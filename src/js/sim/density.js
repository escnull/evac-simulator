/**
 * Crowd density measures.
 *
 *   - Local density per agent: people per m² within the world's density
 *     radius (the agent itself included), used to colour agents and for results.
 *   - Floor grids over the world bounds: live occupancy (people per cell right
 *     now) and accumulated usage (person-seconds of movement in each cell),
 *     used for the floor heatmap overlay.
 */

export function createFloorFields(bounds, cell) {
  const cols = Math.ceil(bounds.width / cell);
  const rows = Math.ceil(bounds.depth / cell);
  return {
    cols, rows, cell,
    minX: bounds.minX, minZ: bounds.minZ,
    occupancy: new Float32Array(cols * rows),
    usage: new Float32Array(cols * rows),
  };
}

/** Convert a neighbour count (excluding self) within `radius` to people per m². */
export function densityFromCount(neighbours, radius) {
  return (neighbours + 1) / (Math.PI * radius * radius);
}

/** Recompute live occupancy and add `dt` person-seconds of usage per moving agent. */
export function updateFloorFields(fields, agents, dt) {
  const { cols, rows, cell, minX, minZ, occupancy, usage } = fields;
  occupancy.fill(0);
  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;
    const i = Math.min(cols - 1, Math.max(0, Math.floor((a.x - minX) / cell)));
    const j = Math.min(rows - 1, Math.max(0, Math.floor((a.z - minZ) / cell)));
    occupancy[j * cols + i] += 1 / (cell * cell); // people per m²
    if (a.moving) usage[j * cols + i] += dt;
  }
}
