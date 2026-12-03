/**
 * Agents (occupants): spawning and the per-step behaviour update.
 *
 * Each step, an active agent:
 *   1. checks hazard exposure and may become a casualty,
 *   2. waits until the evacuation order plus its own reaction delay,
 *   3. is evacuated on reaching any open exit zone,
 *   4. follows the route field of its chosen exit (shortest hazard-aware path),
 *   5. adds separation from nearby people and a push away from the hazard,
 *      then resolves collisions with walls, furniture and buildings.
 *
 * Walking speed drops as the crowd gets denser (see crowdSpeedFactor). People
 * who stay jammed (e.g. pushing into a narrow doorway) start shuffling
 * sideways, which breaks up the "arch" that forms at bottlenecks. And
 * after everyone has moved, overlapping bodies are pushed apart, so people
 * can't pass through each other and doorways become real bottlenecks.
 *
 * Distances and sizes come from world.scale, so the same rules work for
 * building interiors (tight doorways, queues) and outdoor sites.
 * Agents are plain data (no rendering objects), so runs can execute headless.
 */
import { CASUALTY_RATE } from '../core/constants.js';
import { randomSpawn, resolveCollisions } from './world.js';
import { routeDirection, fieldDistance } from './navGrid.js';
import { hazardDistance } from './hazard.js';
import { densityFromCount } from './density.js';

/** Agent states, used by the HUD, minimap and renderer. */
export const AGENT_STATE = { idle: 'idle', moving: 'moving', danger: 'danger', casualty: 'casualty', evacuated: 'evacuated' };

/** Create `count` agents at random reachable positions (inside rooms, indoors). */
export function spawnAgents(world, rng, count, panic) {
  const agents = [];
  const speedFactor = world.scale.speedFactor;
  for (let id = 0; id < count; id++) {
    const sp = randomSpawn(world, rng);
    agents.push({
      id,
      x: sp.x, z: sp.z,
      vx: 0, vz: 0,
      startRoom: sp.room,
      speed: (1.5 + rng()*1.0) * (0.7 + panic * 0.12) * speedFactor,
      reactionDelay: rng() * (6 - panic) * 0.5, // higher panic = faster reaction
      target: nearestExit(world, sp.x, sp.z),
      moving: false,
      inDanger: false,
      evacuated: false,
      casualty: false,
      exitId: null,
      evacuatedAt: null,
      density: 0,     // people per m² around this agent (see density.js)
      stuck: 0,       // seconds spent barely moving while trying to evacuate
      phase: rng() * Math.PI * 2, // visual animation offset (used by the renderer)
    });
  }
  return agents;
}

/**
 * Walking-speed multiplier for a local crowd density D (people/m²), after the
 * SFPE engineering relation S = k(1 − 0.266·D): free walking below about
 * 0.54 p/m², slowing steadily in denser crowds, down to a shuffle.
 */
export function crowdSpeedFactor(density) {
  if (density <= 0.54) return 1;
  return Math.max(0.15, (1 - 0.266 * density) / (1 - 0.266 * 0.54));
}

/** Current display state of an agent. */
export function agentState(a) {
  if (a.evacuated) return AGENT_STATE.evacuated;
  if (a.casualty) return AGENT_STATE.casualty;
  if (a.inDanger) return AGENT_STATE.danger;
  return a.moving ? AGENT_STATE.moving : AGENT_STATE.idle;
}

/** Exit index with the shortest route from (x, z) under the current fields. */
export function nearestExit(world, x, z) {
  let best = 0, bestD = Infinity;
  world.fields.forEach((f, i) => {
    const d = fieldDistance(world.grid, f, x, z);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

/** Re-pick each active agent's exit (after route fields change). Switches only for a clear gain. */
export function retargetAgents(sim) {
  const { world } = sim;
  for (const a of sim.agents) {
    if (a.evacuated || a.casualty) continue;
    const cur = fieldDistance(world.grid, world.fields[a.target], a.x, a.z);
    const next = nearestExit(world, a.x, a.z);
    const nd = fieldDistance(world.grid, world.fields[next], a.x, a.z);
    if (!Number.isFinite(cur) || nd < cur - 2) a.target = next;
  }
}

/**
 * Advance every agent by `dt` simulated seconds.
 * Emits events into `sim.events` via `sim.emit`.
 */
export function stepAgents(sim, dt) {
  const { world, hazard, rng } = sim;
  const { scale, grid } = world;
  const agents = sim.agents;
  const hashCell = Math.max(scale.separation, scale.densityRadius);
  const hash = buildSpatialHash(agents, hashCell);
  const smoothing = 1 - Math.pow(1 - 0.18, dt * 60); // same feel as the original per-frame lerp
  const evacuationOrdered = sim.evacuationStartedAt !== null;

  // Local crowd density for every active agent.
  const r2 = scale.densityRadius * scale.densityRadius;
  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;
    let n = 0;
    forEachNeighbour(hash, hashCell, a, o => { const dx = a.x - o.x, dz = a.z - o.z; if (dx*dx + dz*dz < r2) n++; });
    a.density = densityFromCount(n, scale.densityRadius);
    if (a.density > sim.stats.peakDensity) sim.stats.peakDensity = a.density;
  }

  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;

    // 1. Hazard exposure (walking distance from the hazard origin)
    a.inDanger = false;
    let hd = Infinity;
    if (hazard.active && hazard.radius > 0) {
      hd = hazardDistance(world, hazard, a.x, a.z);
      if (hd < hazard.radius) {
        a.inDanger = true;
        const depth = 1 - hd / hazard.radius;
        if (rng() < depth * CASUALTY_RATE * sim.config.panicLevel * dt) {
          a.casualty = true;
          a.inDanger = false;
          a.moving = false;
          a.vx = a.vz = 0;
          sim.stats.casualties++;
          sim.emit(`Casualty reported — ${sim.stats.casualties} total`, 'danger');
          continue;
        }
      }
    }

    // 2. Waiting for the evacuation order (people already in danger react immediately)
    if (!a.moving) {
      const reacts = evacuationOrdered && sim.time >= sim.evacuationStartedAt + a.reactionDelay;
      if (reacts || (a.inDanger && sim.phase !== 'standby')) a.moving = true;
      else continue;
    }

    // 3. Arrival at any open exit zone
    for (const ex of world.exits) {
      if (Math.hypot(a.x - ex.x, a.z - ex.z) < scale.exitRadius) {
        a.evacuated = true;
        a.moving = false;
        a.inDanger = false;
        a.vx = a.vz = 0;
        a.exitId = ex.id;
        a.evacuatedAt = sim.time;
        ex.evacuated++;
        sim.stats.evacuated++;
        if (sim.stats.evacuated % 10 === 0) {
          sim.emit(`${sim.stats.evacuated} people evacuated (${Math.round(sim.stats.evacuated / agents.length * 100)}%)`, 'good');
        }
        break;
      }
    }
    if (a.evacuated) continue;

    // 4. Follow the route to the chosen exit
    const ex = world.exits[a.target];
    const field = world.fields[a.target];
    let dir = routeDirection(grid, field, a.x, a.z);
    if (!dir || field[grid.cellOf(a.x, a.z)] === 0) {
      const dx = ex.x - a.x, dz = ex.z - a.z, len = Math.hypot(dx, dz) || 1;
      dir = { x: dx / len, z: dz / len };
    }
    let fx = dir.x, fz = dir.z;

    // 5a. Push away from the hazard, along the way it spreads (not through walls)
    if (hazard.active && hd < hazard.radius * 1.5) {
      const toward = routeDirection(grid, hazard.field, a.x, a.z);
      if (toward) {
        const k = 1.5 / (hd + 0.5);
        fx -= toward.x * k; fz -= toward.z * k;
      }
    }

    // 5b. Separation from nearby people
    const sep = scale.separation, sepK = scale.separationK;
    forEachNeighbour(hash, hashCell, a, other => {
      const sx = a.x - other.x, sz = a.z - other.z;
      const d = Math.hypot(sx, sz);
      if (d < sep && d > 0) { fx += sx / d * sepK / d; fz += sz / d * sepK / d; }
    });

    // 5c. Jammed for a while? Shuffle sideways (seeded, so runs stay reproducible).
    if (a.stuck > 1) {
      const side = (rng() - 0.5) * 2 * Math.min(1.5, a.stuck);
      fx += -dir.z * side; fz += dir.x * side;
    }

    const flen = Math.hypot(fx, fz) || 1;
    const speed = (a.inDanger ? a.speed * 1.4 : a.speed) * crowdSpeedFactor(a.density);
    a.vx += (fx / flen * speed - a.vx) * smoothing;
    a.vz += (fz / flen * speed - a.vz) * smoothing;
    a.px = a.x; a.pz = a.z;
    a.x += a.vx * dt;
    a.z += a.vz * dt;
    resolveCollisions(world, a);
  }

  separateBodies(sim, hash, hashCell);

  // Track real progress (after collisions): little movement for a while = jammed.
  for (const a of agents) {
    if (!a.moving || a.evacuated || a.casualty || a.px === undefined) continue;
    const moved = Math.hypot(a.x - a.px, a.z - a.pz) / dt;
    a.stuck = moved < 0.25 ? a.stuck + dt : Math.max(0, a.stuck - 2 * dt);
  }
}

/** Push apart any two people whose bodies overlap (one relaxation pass). */
function separateBodies(sim, hash, hashCell) {
  const { world } = sim;
  const minD = world.scale.agentRadius * 1.8;
  for (const a of sim.agents) {
    if (a.evacuated || a.casualty) continue;
    forEachNeighbour(hash, hashCell, a, o => {
      if (o.id <= a.id) return; // each pair once
      const dx = o.x - a.x, dz = o.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= minD) return;
      const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
      const push = (minD - d) * 0.35; // slightly soft: bodies compress a little in a crush
      a.x -= nx * push; a.z -= nz * push;
      o.x += nx * push; o.z += nz * push;
    });
  }
  for (const a of sim.agents) if (!a.evacuated && !a.casualty) resolveCollisions(world, a);
}

// ── Spatial hash for neighbour queries ───────────────────────────────────

function cellKey(i, j) {
  return (i + 2000) * 8192 + (j + 2000);
}

function buildSpatialHash(agents, size) {
  const map = new Map();
  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;
    const k = cellKey(Math.floor(a.x / size), Math.floor(a.z / size));
    let list = map.get(k);
    if (!list) map.set(k, list = []);
    list.push(a);
  }
  return map;
}

function forEachNeighbour(map, size, a, fn) {
  const ci = Math.floor(a.x / size), cj = Math.floor(a.z / size);
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const list = map.get(cellKey(ci + di, cj + dj));
      if (!list) continue;
      for (const o of list) if (o !== a) fn(o);
    }
  }
}
