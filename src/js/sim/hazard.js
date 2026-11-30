/**
 * Hazard model: a circular danger zone that grows from a point until it
 * reaches a type-specific maximum radius. Type parameters live in
 * config/hazardTypes.js.
 */
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { isBuildingAt } from './world.js';

/** Place an inactive hazard of `type` at a random open point near the centre. */
export function createHazard(type, world, rng) {
  const cfg = HAZARD_TYPES[type] ?? HAZARD_TYPES.fire;
  let x = 2, z = 3;
  for (let i = 0; i < 50; i++) {
    const hx = (rng()-0.5)*20, hz = (rng()-0.5)*20;
    if (!isBuildingAt(world, hx, hz, 3)) { x = hx; z = hz; break; }
  }
  return {
    type,
    x, z,
    radius: 0,
    targetRadius: cfg.targetRadius,
    growthRate: cfg.growthRate,
    initialRadius: cfg.initialRadius,
    active: false,
    triggeredAt: null,
  };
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
