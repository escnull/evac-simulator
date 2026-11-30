/**
 * Agents (building occupants): spawning and the per-step behaviour update.
 *
 * Each step, an active agent:
 *   1. checks hazard exposure and may become a casualty,
 *   2. waits until the evacuation order plus its own reaction delay,
 *   3. is evacuated on reaching any exit,
 *   4. picks the exit with the shortest (hazard-aware) walking route,
 *   5. steers along that route, plus separation from nearby agents and
 *      repulsion from the hazard, then resolves collisions with buildings.
 *
 * Agents are plain data (no rendering objects), so runs can execute headless.
 */
import {
  CASUALTY_RATE, EXIT_RADIUS, SEPARATION_DIST,
} from '../core/constants.js';
import { randomSpawn, resolveCollisions } from './world.js';
import { routeDirection, routeDistance } from './navGrid.js';
import { LOCAL_DENSITY_RADIUS, densityFromCount } from './density.js';

/** Agent states, used by the HUD, minimap and renderer. */
export const AGENT_STATE = { idle: 'idle', moving: 'moving', danger: 'danger', casualty: 'casualty', evacuated: 'evacuated' };

/** Create `count` agents at random reachable open positions. */
export function spawnAgents(world, rng, count, panic) {
  const agents = [];
  for (let id = 0; id < count; id++) {
    const sp = randomSpawn(world, rng);
    agents.push({
      id,
      x: sp.x, z: sp.z,
      vx: 0, vz: 0,
      speed: (1.5 + rng()*1.0) * (0.7 + panic * 0.12),
      reactionDelay: rng() * (6 - panic) * 0.5, // higher panic = faster reaction
      target: nearestExit(world, sp.x, sp.z),
      moving: false,
      inDanger: false,
      evacuated: false,
      casualty: false,
      exitId: null,
      evacuatedAt: null,
      density: 0,     // people per m² around this agent (see density.js)
      phase: rng() * Math.PI * 2, // visual animation offset (used by the renderer)
    });
  }
  return agents;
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
    const d = routeDistance(world.grid, f, x, z);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

/** Re-pick each active agent's exit (after route fields change). Switches only for a clear gain. */
export function retargetAgents(sim) {
  const { world } = sim;
  for (const a of sim.agents) {
    if (a.evacuated || a.casualty) continue;
    const cur = routeDistance(world.grid, world.fields[a.target], a.x, a.z);
    const next = nearestExit(world, a.x, a.z);
    const nd = routeDistance(world.grid, world.fields[next], a.x, a.z);
    if (!Number.isFinite(cur) || nd < cur - 2) a.target = next;
  }
}

/**
 * Advance every agent by `dt` simulated seconds.
 * Emits events into `sim.events` via `sim.emit`.
 */
export function stepAgents(sim, dt) {
  const { world, hazard, rng } = sim;
  const agents = sim.agents;
  const hash = buildSpatialHash(agents);
  const smoothing = 1 - Math.pow(1 - 0.18, dt * 60); // same feel as the original per-frame lerp
  const evacuationOrdered = sim.evacuationStartedAt !== null;

  // Local crowd density for every active agent.
  const r2 = LOCAL_DENSITY_RADIUS * LOCAL_DENSITY_RADIUS;
  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;
    let n = 0;
    forEachNeighbour(hash, a, o => { const dx = a.x - o.x, dz = a.z - o.z; if (dx*dx + dz*dz < r2) n++; });
    a.density = densityFromCount(n);
    if (a.density > sim.stats.peakDensity) sim.stats.peakDensity = a.density;
  }

  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;

    // 1. Hazard exposure
    a.inDanger = false;
    if (hazard.active && hazard.radius > 0) {
      const d = Math.hypot(a.x - hazard.x, a.z - hazard.z);
      if (d < hazard.radius) {
        a.inDanger = true;
        const depth = 1 - d / hazard.radius;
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

    // 2. Waiting for the evacuation order (agents already in danger react immediately)
    if (!a.moving) {
      const reacts = evacuationOrdered && sim.time >= sim.evacuationStartedAt + a.reactionDelay;
      if (reacts || (a.inDanger && sim.phase !== 'standby')) a.moving = true;
      else continue;
    }

    // 3. Arrival at any exit
    for (const ex of world.exits) {
      if (Math.hypot(a.x - ex.x, a.z - ex.z) < EXIT_RADIUS) {
        a.evacuated = true;
        a.moving = false;
        a.vx = a.vz = 0;
        a.inDanger = false;
        a.exitId = ex.id;
        a.evacuatedAt = sim.time;
        ex.evacuated++;
        sim.stats.evacuated++;
        if (sim.stats.evacuated % 10 === 0) {
          sim.emit(`${sim.stats.evacuated} agents evacuated (${Math.round(sim.stats.evacuated / agents.length * 100)}%)`, 'good');
        }
        break;
      }
    }
    if (a.evacuated) continue;

    // 4/5. Steering
    const ex = world.exits[a.target];
    const field = world.fields[a.target];
    let dir = routeDirection(world.grid, field, a.x, a.z);
    if (!dir || field[world.grid.cellOf(a.x, a.z)] === 0) {
      const dx = ex.x - a.x, dz = ex.z - a.z, len = Math.hypot(dx, dz) || 1;
      dir = { x: dx / len, z: dz / len };
    }
    let fx = dir.x, fz = dir.z;

    // Hazard repulsion (local; routing already steers wide of the hazard)
    if (hazard.active) {
      const hx = a.x - hazard.x, hz = a.z - hazard.z;
      const hd = Math.hypot(hx, hz);
      if (hd < hazard.radius * 1.5 && hd > 1e-6) {
        const k = 1.5 / (hd + 0.5);
        fx += hx / hd * k; fz += hz / hd * k;
      }
    }

    // Separation from nearby agents
    forEachNeighbour(hash, a, other => {
      const sx = a.x - other.x, sz = a.z - other.z;
      const d = Math.hypot(sx, sz);
      if (d < SEPARATION_DIST && d > 0) { fx += sx / d * 0.35 / d; fz += sz / d * 0.35 / d; }
    });

    const flen = Math.hypot(fx, fz) || 1;
    const speed = a.inDanger ? a.speed * 1.4 : a.speed;
    a.vx += (fx / flen * speed - a.vx) * smoothing;
    a.vz += (fz / flen * speed - a.vz) * smoothing;
    a.x += a.vx * dt;
    a.z += a.vz * dt;
    resolveCollisions(world, a);
  }
}

// ── Spatial hash for neighbour queries ───────────────────────────────────

function cellKey(x, z) {
  return (Math.floor(x / SEPARATION_DIST) + 1000) * 4096 + (Math.floor(z / SEPARATION_DIST) + 1000);
}

function buildSpatialHash(agents) {
  const map = new Map();
  for (const a of agents) {
    if (a.evacuated || a.casualty) continue;
    const k = cellKey(a.x, a.z);
    let list = map.get(k);
    if (!list) map.set(k, list = []);
    list.push(a);
  }
  return map;
}

function forEachNeighbour(map, a, fn) {
  const ci = Math.floor(a.x / SEPARATION_DIST) + 1000, cj = Math.floor(a.z / SEPARATION_DIST) + 1000;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const list = map.get((ci + di) * 4096 + (cj + dj));
      if (!list) continue;
      for (const o of list) if (o !== a) fn(o);
    }
  }
}
