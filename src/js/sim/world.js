/**
 * The static world for one run: buildings, active exits, terrain and the
 * navigation grid, plus spatial queries used by agents and hazards.
 */
import { WORLD_SIZE, WORLD_MARGIN, AGENT_RADIUS } from '../core/constants.js';
import { createTerrain } from './terrain.js';
import { createNavGrid, computeRouteField, routeDistance } from './navGrid.js';

/**
 * @param preset     a layout from config/presets.js
 * @param exitCount  how many of the preset's exits to activate
 */
export function createWorld(preset, exitCount) {
  const buildings = preset.buildings.map(b => ({ ...b }));
  const exits = preset.defaultExits
    .slice(0, Math.max(1, Math.min(exitCount, preset.defaultExits.length)))
    .map((e, id) => ({ id, x: e.x, z: e.z, evacuated: 0 }));
  const grid = createNavGrid(buildings);
  const world = { buildings, exits, grid, terrain: createTerrain(), fields: [] };
  world.fields = exits.map(ex => computeRouteField(grid, ex));
  return world;
}

/** Rebuild every exit's route field, optionally avoiding an active hazard. */
export function rebuildRouteFields(world, hazard = null) {
  world.fields = world.exits.map(ex => computeRouteField(world.grid, ex, hazard));
}

/** True if (x, z) lies inside any building footprint expanded by `margin`. */
export function isBuildingAt(world, x, z, margin = 1.5) {
  for (const b of world.buildings) {
    if (Math.abs(x - b.x) < b.w/2 + margin && Math.abs(z - b.z) < b.d/2 + margin) return true;
  }
  return false;
}

/** True if (x, z) is within 5 units (on each axis) of an active exit. */
export function isExitArea(world, x, z) {
  for (const ex of world.exits) {
    if (Math.abs(x - ex.x) < 5 && Math.abs(z - ex.z) < 5) return true;
  }
  return false;
}

/** True if at least one exit can be reached on foot from (x, z). */
export function canReachExit(world, x, z) {
  return world.fields.some(f => Number.isFinite(routeDistance(world.grid, f, x, z)));
}

/**
 * Random open spawn point in the central 44×44 area: away from buildings and
 * exits, and with a walkable route to an exit.
 */
export function randomSpawn(world, rng) {
  for (let i = 0; i < 400; i++) {
    const x = (rng()-0.5) * 44;
    const z = (rng()-0.5) * 44;
    if (!isBuildingAt(world, x, z) && !isExitArea(world, x, z) && canReachExit(world, x, z)) return {x, z};
  }
  // Fallback: any reachable open cell.
  const { grid } = world;
  for (let i = 0; i < 2000; i++) {
    const c = Math.floor(rng() * grid.blocked.length);
    if (grid.blocked[c]) continue;
    const p = grid.centerOf(c);
    if (canReachExit(world, p.x, p.z)) return p;
  }
  return { x: 0, z: 0 };
}

/** Push a point out of any building it overlaps and keep it inside the world. Mutates `p`. */
export function resolveCollisions(world, p) {
  for (const b of world.buildings) {
    const hw = b.w/2 + AGENT_RADIUS, hd = b.d/2 + AGENT_RADIUS;
    const dx = p.x - b.x, dz = p.z - b.z;
    const ox = hw - Math.abs(dx), oz = hd - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) p.x += Math.sign(dx || 1) * ox;
      else p.z += Math.sign(dz || 1) * oz;
    }
  }
  const edge = WORLD_SIZE/2 - WORLD_MARGIN;
  p.x = Math.max(-edge, Math.min(edge, p.x));
  p.z = Math.max(-edge, Math.min(edge, p.z));
}
