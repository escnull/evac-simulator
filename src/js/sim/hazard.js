/**
 * Hazard model: a danger zone that spreads from an origin through open space.
 *
 * The zone covers every point whose walking distance from the origin (around
 * walls, through doors) is less than the current radius. Indoors that means
 * smoke or fire reaches a room only through its doorway. The radius starts at
 * a type-specific size and grows at a type-specific rate up to a maximum
 * (config/hazardTypes.js).
 */
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { randomHazardOrigin } from './world.js';
import { distanceField, nearestOpenCell, fieldDistance } from './navGrid.js';

/** Place an inactive hazard of `type` at a random point (in a room, indoors). */
export function createHazard(type, world, rng) {
  const cfg = HAZARD_TYPES[type] ?? HAZARD_TYPES.fire;
  const origin = randomHazardOrigin(world, rng);
  const field = distanceField(world.grid, [nearestOpenCell(world.grid, origin.x, origin.z)]);
  return {
    type,
    x: origin.x, z: origin.z,
    room: origin.room,
    field,              // walking distance from the origin for every cell
    radius: 0,
    targetRadius: cfg.targetRadius,
    growthRate: cfg.growthRate,
    initialRadius: cfg.initialRadius,
    active: false,
    triggeredAt: null,
  };
}

/** Walking distance from the hazard origin to (x, z). */
export function hazardDistance(world, hazard, x, z) {
  return fieldDistance(world.grid, hazard.field, x, z);
}

export function activateHazard(hazard, time) {
  hazard.active = true;
  hazard.radius = hazard.initialRadius;
  hazard.triggeredAt = time;
}

export function deactivateHazard(hazard) {
  hazard.active = false;
  hazard.radius = 0;
}

/** Grow an active hazard by `dt` simulated seconds. */
export function growHazard(hazard, dt) {
  if (hazard.active && hazard.radius < hazard.targetRadius) {
    hazard.radius = Math.min(hazard.targetRadius, hazard.radius + dt * hazard.growthRate);
  }
}
