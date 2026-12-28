/**
 * The static world for one run: obstacles, rooms, active exits, terrain, the
 * navigation grid and per-exit route fields, plus spatial queries used by
 * agents and hazards. Works for both building interiors and outdoor sites.
 */
import { SCALES } from '../core/constants.js';
import { buildLayout, doorBox } from './floorplan.js';
import { createTerrain, createFlatTerrain } from './terrain.js';
import { createNavGrid, computeRouteField, fieldDistance, nearestOpenCell } from './navGrid.js';

/**
 * @param layout     a layout from config/layouts
 * @param exitCount  how many of the layout's exits are in use
 * @param closed     picks which of them turn out to be closed: (exits) => ids
 */
export function createWorld(layout, exitCount, closed = () => []) {
  const built = buildLayout(layout);
  const scale = SCALES[built.kind];
  const exits = built.exits
    .slice(0, Math.max(1, Math.min(exitCount, built.exits.length)))
    .map(e => ({ ...e, evacuated: 0, closed: false, foundClosedBy: 0 }));
  for (const id of closed(exits)) exits[id].closed = true;
  // Indoors, exits that are closed or not in use are shut doors, so nobody walks out through them.
  const shut = built.kind === 'interior'
    ? built.exits.filter(e => !exits[e.id] || exits[e.id].closed).map(doorBox)
    : [];
  const obstacles = [...built.obstacles, ...shut];
  const grid = createNavGrid(built.bounds, obstacles, {
    cell: scale.navCell, margin: scale.navMargin, edgeMargin: scale.edgeMargin,
  });
  const world = {
    kind: built.kind,
    layout,
    bounds: built.bounds,
    footprint: built.footprint,
    obstacles,
    rooms: built.rooms,
    allExits: built.exits,
    exits,
    scale,
    grid,
    terrain: built.kind === 'site' ? createTerrain() : createFlatTerrain(),
    fields: [],
  };
  rebuildRouteFields(world);
  return world;
}

/** Rebuild every exit's route field, optionally steering wide of the hazard. */
export function rebuildRouteFields(world, hazard = null) {
  world.fields = world.exits.map(ex => {
    // People who don't know an exit is closed still walk up to its door.
    const target = ex.closed && world.kind === 'interior' ? { x: ex.frontX, z: ex.frontZ } : ex;
    return computeRouteField(world.grid, target, target === ex ? world.scale.exitRadius : 0.5, hazard);
  });
}

/** True if (x, z) lies inside any obstacle expanded by `margin`. */
export function isBlockedAt(world, x, z, margin = 0) {
  for (const o of world.obstacles) {
    if (Math.abs(x - o.x) < o.w/2 + margin && Math.abs(z - o.z) < o.d/2 + margin) return true;
  }
  return false;
}

/** True if nothing tall (a wall, shelf or building) stands between two points. */
export function lineOfSight(world, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  for (const o of world.obstacles) {
    if (o.h < 1.5) continue;
    // Clip the segment against the box, one axis at a time.
    let t0 = 0, t1 = 1;
    for (const [p, d, c, half] of [[x1, dx, o.x, o.w / 2], [z1, dz, o.z, o.d / 2]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(p - c) > half) t0 = 2; continue; }
      const a = (c - half - p) / d, b = (c + half - p) / d;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 <= t1) return false;
  }
  return true;
}

/** True if (x, z) is near an active exit zone. */
export function isExitArea(world, x, z, range) {
  return world.exits.some(ex => Math.abs(x - ex.x) < range && Math.abs(z - ex.z) < range);
}

/** True if at least one exit can be reached on foot from (x, z). */
export function canReachExit(world, x, z) {
  return world.fields.some((f, i) => !world.exits[i].closed && Number.isFinite(fieldDistance(world.grid, f, x, z)));
}

/** True if (x, z) is inside the building footprint (interiors) — always true for sites. */
export function isIndoors(world, x, z) {
  const f = world.footprint;
  return !f || (x > f.minX && x < f.maxX && z > f.minZ && z < f.maxZ);
}

/** A random open, reachable point inside a random room (weighted by area × people). */
function randomRoomPoint(world, rng) {
  const rooms = world.rooms.filter(r => r.people > 0);
  const weights = rooms.map(r => (r.x2 - r.x1) * (r.z2 - r.z1) * r.people);
  const total = weights.reduce((a, b) => a + b, 0);
  const pad = world.scale.navMargin + 0.1;
  for (let attempt = 0; attempt < 400; attempt++) {
    let pick = rng() * total, k = 0;
    while (k < rooms.length - 1 && pick > weights[k]) pick -= weights[k++];
    const r = rooms[k];
    const x = r.x1 + pad + rng() * (r.x2 - r.x1 - 2 * pad);
    const z = r.z1 + pad + rng() * (r.z2 - r.z1 - 2 * pad);
    const c = world.grid.cellOf(x, z);
    if (!world.grid.blocked[c] && canReachExit(world, x, z)) return { x, z, room: r.name };
  }
  return null;
}

/** Spawn point for a person: inside a room (interiors) or open ground (sites). */
export function randomSpawn(world, rng) {
  if (world.kind === 'interior') {
    const p = randomRoomPoint(world, rng);
    if (p) return p;
  } else {
    const b = world.bounds, span = Math.min(b.width, b.depth) - 16;
    for (let i = 0; i < 400; i++) {
      const x = (rng() - 0.5) * span, z = (rng() - 0.5) * span;
      if (!isBlockedAt(world, x, z, 1.5) && !isExitArea(world, x, z, 5) && canReachExit(world, x, z)) return { x, z, room: null };
    }
  }
  // Fallback: any reachable open cell.
  const { grid } = world;
  for (let i = 0; i < 4000; i++) {
    const c = Math.floor(rng() * grid.blocked.length);
    if (grid.blocked[c]) continue;
    const p = grid.centerOf(c);
    if (isIndoors(world, p.x, p.z) && canReachExit(world, p.x, p.z)) return { ...p, room: null };
  }
  return { ...grid.centerOf(nearestOpenCell(grid, 0, 0)), room: null };
}

/** Where a hazard starts: inside a room (interiors) or open ground near the centre (sites). */
export function randomHazardOrigin(world, rng) {
  if (world.kind === 'interior') {
    const p = randomRoomPoint(world, rng);
    if (p) return p;
  }
  for (let i = 0; i < 50; i++) {
    const x = (rng() - 0.5) * 20, z = (rng() - 0.5) * 20;
    if (!isBlockedAt(world, x, z, 3)) return { x, z, room: null };
  }
  return { ...world.grid.centerOf(nearestOpenCell(world.grid, 2, 3)), room: null };
}

/** Push a point out of any obstacle it overlaps and keep it inside the world. Mutates `p`. */
export function resolveCollisions(world, p) {
  const r = world.scale.agentRadius;
  for (const o of world.obstacles) {
    const hw = o.w/2 + r, hd = o.d/2 + r;
    const dx = p.x - o.x, dz = p.z - o.z;
    const ox = hw - Math.abs(dx), oz = hd - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) p.x += Math.sign(dx || 1) * ox;
      else p.z += Math.sign(dz || 1) * oz;
    }
  }
  const b = world.bounds, m = world.scale.edgeMargin;
  p.x = Math.max(b.minX + m, Math.min(b.maxX - m, p.x));
  p.z = Math.max(b.minZ + m, Math.min(b.maxZ - m, p.z));
}
