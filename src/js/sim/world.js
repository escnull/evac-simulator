/** Spatial queries against the current layout (buildings and exits). */
import { state } from '../core/state.js';

/** True if (x, z) lies inside any building footprint expanded by `margin`. */
export function isBuildingAt(x, z, margin = 1.5) {
  for (const b of state.buildingDefs) {
    if (Math.abs(x - b.x) < b.w/2 + margin && Math.abs(z - b.z) < b.d/2 + margin) return true;
  }
  return false;
}

/** True if (x, z) is within 5 units (on each axis) of an active exit. */
export function isExitArea(x, z) {
  for (const ex of state.exits) {
    if (Math.abs(x - ex.pos.x) < 5 && Math.abs(z - ex.pos.z) < 5) return true;
  }
  return false;
}

/** Random open spawn point in the central 44×44 area, away from buildings and exits. */
export function randomSpawn() {
  let x, z;
  for (let i = 0; i < 200; i++) {
    x = (Math.random()-0.5) * 44;
    z = (Math.random()-0.5) * 44;
    if (!isBuildingAt(x, z) && !isExitArea(x, z)) return {x, z};
  }
  return {x: (Math.random()-0.5)*10, z: (Math.random()-0.5)*10};
}
