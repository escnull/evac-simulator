/**
 * What makes people different: mobility, whether they respond to the alarm,
 * what they know about closed exits, and helping others out.
 *
 * Traits are drawn from a generator per person that is separate from the
 * run's main one. Changing a setting therefore never moves anyone's starting
 * point, so two runs with the same seed can be compared person by person.
 */
import { MOBILITY, EVAC_CHAIR, RESPONSE_TIMES, DEFAULT_OCCUPANCY, MAX_RESPONSE_TIME, BEHAVIOUR as B } from '../config/occupants.js';
import { createRng } from './random.js';
import { distanceField, fieldDistance, nearestOpenCell } from './navGrid.js';
import { hazardDistance } from './hazard.js';
import { lineOfSight, resolveCollisions } from './world.js';

const AIDED = Object.keys(MOBILITY).filter(k => MOBILITY[k].share);
const SHARE_TOTAL = AIDED.reduce((n, k) => n + MOBILITY[k].share, 0);

/** An independent generator for item `i` of a run. */
export function subRng(seed, i) {
  return createRng((Math.imul(seed + 1, 0x9E3779B1) ^ Math.imul(i + 1, 0x85EBCA6B)) >>> 0);
}

/** A gamma-distributed number (Marsaglia and Tsang, 2000). */
export function sampleGamma(rng, shape, scale) {
  if (shape < 1) return sampleGamma(rng, shape + 1, scale) * Math.pow(1 - rng(), 1 / shape);
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    const v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(1 - rng()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v * scale;
  }
}

/** A value from [min, lower quartile, upper quartile, max] for u in [0, 1). */
export function fromQuartiles([min, q1, q3, max], u) {
  if (u < 0.25) return min + (q1 - min) * u * 4;
  if (u < 0.75) return q1 + (q3 - q1) * (u - 0.25) * 2;
  return q3 + (max - q3) * (u - 0.75) * 4;
}

function pickMobility(u) {
  let left = u * SHARE_TOTAL;
  for (const k of AIDED) { left -= MOBILITY[k].share; if (left < 0) return k; }
  return AIDED[AIDED.length - 1];
}

function responseDelay(rng, profile) {
  for (;;) {
    const t = sampleGamma(rng, profile.shape, profile.scale);
    if (t <= MAX_RESPONSE_TIME) return t; // redraw rather than clamp, so nobody piles up at the cap
  }
}

/** Give a newly placed person their traits. Settings left out of `config` have no effect. */
export function assignTraits(a, config, roomIds) {
  const rng = subRng(config.seed, a.id);
  const [uMobility, uKind, uSpeed, uHeard, uBelieve, uSign, uFollow] = Array.from({ length: 7 }, rng);

  a.mobility = uMobility * 100 < (config.mobilityPct ?? 0) ? pickMobility(uKind) : 'none';
  const m = MOBILITY[a.mobility];
  if (m.speed) a.speed = fromQuartiles(m.speed, uSpeed);
  a.stepFree = !!m.stepFree;
  a.needsHelp = !!m.needsHelp;

  // 'aware': responds to the alarm. 'unheard' and 'sceptical' stay put until something convinces them.
  a.awareness = 'aware';
  if (uHeard * 100 < (config.unheardPct ?? 0)) a.awareness = 'unheard';
  else if (uBelieve * 100 < (config.scepticalPct ?? 0)) a.awareness = 'sceptical';

  if (config.responseModel === 'observed') {
    const p = RESPONSE_TIMES[config.preset.occupancy] ?? RESPONSE_TIMES[DEFAULT_OCCUPANCY];
    const shared = p.byRoom && roomIds.has(a.startRoom);
    a.reactionDelay = responseDelay(shared ? subRng(config.seed, 100000 + roomIds.get(a.startRoom)) : rng, p);
  }

  a.noticesSigns = uSign < B.signNoticeRate;
  a.followDelay = B.followDelay[0] + uFollow * (B.followDelay[1] - B.followDelay[0]);
  a.convincedAt = null;    // when an unaware or sceptical person decided to go
  a.respondedAt = null;    // when they started to leave
  a.responseCause = null;  // 'alarm', 'others' or 'hazard'
  a.knownClosed = new Set();
  a.helperId = null;       // who is coming to help, or helping
  a.helping = null;        // who this person is helping
  a.helpReadyAt = null;    // when the evacuation chair is ready to move
  a.escorted = false;      // on the move with a helper
}

/** Can this person leave by exit `ex`, as far as they know? */
export function exitUsable(a, ex) {
  return !a.knownClosed.has(ex.id) && !(a.stepFree && ex.steps && !a.escorted);
}

/** True for people who ignore or missed the alarm and haven't been convinced yet. */
export function isStaying(sim, a) {
  return sim.alarmStartedAt !== null && a.awareness !== 'aware' && a.convincedAt === null && a.respondedAt === null;
}

/** True for people who want to leave but can't without help. */
export function isAwaitingHelp(a) {
  return a.needsHelp && !a.escorted && a.respondedAt !== null;
}

/** Record that someone has started to leave. */
export function markResponded(sim, a, cause) {
  if (a.respondedAt !== null || sim.alarmStartedAt === null) return;
  a.respondedAt = sim.time;
  a.responseCause = cause;
  // Keep the list sorted, so medians and percentiles are lookups.
  const t = sim.time - sim.alarmStartedAt, list = sim.responseTimes;
  let i = list.length;
  while (i > 0 && list[i - 1] > t) i--;
  list.splice(i, 0, t);
}

/** Has this person's time to leave come? Returns the cause, or null. */
export function responseDue(sim, a) {
  if (a.inDanger && sim.phase !== 'standby') return 'hazard';
  if (sim.evacuationStartedAt === null) return null;
  if (a.awareness === 'aware') return sim.time >= sim.evacuationStartedAt + a.reactionDelay ? 'alarm' : null;
  return a.convincedAt !== null && sim.time >= a.convincedAt + a.followDelay ? a.convincedBy : null;
}

/** Let people who missed or doubt the alarm look around for a reason to leave. */
export function updateCues(sim) {
  if (sim.evacuationStartedAt === null || sim.time < sim.nextCueAt) return;
  sim.nextCueAt = sim.time + B.cueInterval;
  const { world, hazard } = sim;
  let leaving = null;
  for (const a of sim.agents) {
    if (a.evacuated || a.casualty || !isStaying(sim, a)) continue;
    if (hazard.active && hazardDistance(world, hazard, a.x, a.z) < hazard.radius + B.hazardSight) {
      a.convincedAt = sim.time; a.convincedBy = 'hazard';
      continue;
    }
    leaving ??= sim.agents.filter(o => o.moving && !o.evacuated && !o.casualty);
    let seen = 0;
    for (const o of leaving) {
      if (Math.hypot(o.x - a.x, o.z - a.z) > B.cueRadius || !lineOfSight(world, a.x, a.z, o.x, o.z)) continue;
      if (++seen >= B.cueCount[a.awareness]) { a.convincedAt = sim.time; a.convincedBy = 'others'; break; }
    }
  }
}

/**
 * Closed exits: nobody knows about them in advance. Some people read the sign
 * from a few metres away; the rest find out at the door, after queuing by it, or
 * from someone who is turning back (see spreadWord).
 * @returns true if this person just learned that an exit is closed
 */
export function noticeClosedExits(sim, a) {
  const { world } = sim;
  let learned = false;
  for (const ex of world.exits) {
    if (!ex.closed || a.knownClosed.has(ex.id)) continue;
    const d = Math.hypot(a.x - ex.frontX, a.z - ex.frontZ);
    if (d > B.signDistance[world.kind]) continue;
    const atDoor = d < B.doorDistance[world.kind];
    if (!atDoor && !a.noticesSigns && a.stuck < B.queueNotice) continue;
    if (!lineOfSight(world, a.x, a.z, ex.frontX, ex.frontZ)) continue;
    a.knownClosed.add(ex.id);
    learned = true;
    ex.foundClosedBy++;
    if (ex.foundClosedBy === 1) sim.emit(`${ex.label} found closed, people are turning back`, 'warn');
  }
  return learned;
}

/**
 * People turning back tell those they meet who are still heading for the closed
 * exit. Without this, the two groups block each other in doorways for minutes.
 */
export function spreadWord(sim) {
  const { world } = sim;
  if (sim.time < sim.nextTalkAt || !world.exits.some(e => e.foundClosedBy)) return [];
  sim.nextTalkAt = sim.time + B.cueInterval;
  const inside = sim.agents.filter(a => !a.evacuated && !a.casualty);
  const knowers = inside.filter(a => a.knownClosed.size);
  const told = [];
  for (const a of inside) {
    const ex = a.moving && a.target >= 0 ? world.exits[a.target] : null;
    if (!ex?.closed) continue;
    const k = knowers.find(o => o !== a && o.knownClosed.has(ex.id)
      && Math.hypot(o.x - a.x, o.z - a.z) < B.tellDistance && lineOfSight(world, a.x, a.z, o.x, o.z));
    if (k) told.push([a, ex.id]);
  }
  // Applied together, so news travels one person per round.
  for (const [a, id] of told) { a.knownClosed.add(id); world.exits[id].foundClosedBy++; }
  return told.map(([a]) => a);
}

// ── Helping people who can't leave on their own ───────────────────────────

/** Send the nearest able person to each person waiting for help. */
export function assignHelpers(sim) {
  if (sim.time < sim.nextHelpAt) return;
  sim.nextHelpAt = sim.time + 1;
  const { world } = sim;
  for (const p of sim.agents) {
    // Helpers don't walk into the hazard zone.
    if (p.evacuated || p.casualty || !isAwaitingHelp(p) || p.helperId !== null || p.inDanger) continue;
    p.helpField ??= distanceField(world.grid, [nearestOpenCell(world.grid, p.x, p.z)]);
    let best = null, bestD = B.helpRange;
    for (const h of sim.agents) {
      if (!h.moving || h.evacuated || h.casualty || h.inDanger || h.mobility !== 'none' || h.helping !== null || h.needsHelp) continue;
      const d = fieldDistance(world.grid, p.helpField, h.x, h.z);
      if (d < bestD) { bestD = d; best = h; }
    }
    if (!best) continue;
    p.helperId = best.id;
    best.helping = p.id;
    sim.emit(`Someone is going back to help person ${p.id + 1}`, 'warn');
  }
}

/** Undo a helping pair, e.g. when one of them is hurt or the way is unsafe. */
export function releaseHelp(sim, a) {
  const other = a.helping ?? a.helperId;
  if (other === null) return;
  for (const p of [a, sim.agents[other]]) {
    if (p.helperId !== null) { p.helpReadyAt = null; p.escorted = false; p.moving = false; p.vx = p.vz = 0; p.helpField = null; }
    p.helperId = p.helping = null;
  }
}

/** The helper has arrived: prepare the chair, then set off together. */
export function updateHelpArrival(sim, helper) {
  const p = sim.agents[helper.helping];
  if (p.escorted) return;
  if (p.inDanger && p.helpReadyAt === null) return releaseHelp(sim, helper);
  if (p.helpReadyAt === null) {
    if (Math.hypot(helper.x - p.x, helper.z - p.z) < 1) p.helpReadyAt = sim.time + EVAC_CHAIR.prepTime;
  } else if (sim.time >= p.helpReadyAt) {
    p.escorted = true;
    p.moving = true;
    p.escortSpeed = Math.min(helper.speed, EVAC_CHAIR.maxSpeed);
    for (const id of helper.knownClosed) p.knownClosed.add(id);
    return true; // the pair needs an exit
  }
}

/** Helpers walk directly behind the person they are bringing out. */
export function placeHelpers(sim) {
  for (const h of sim.agents) {
    if (h.helping === null || h.evacuated || h.casualty) continue;
    const p = sim.agents[h.helping];
    if (!p.escorted) continue;
    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 0.05) { h.x = p.x - p.vx / speed * 0.55; h.z = p.z - p.vz / speed * 0.55; }
    h.vx = p.vx; h.vz = p.vz;
    h.stuck = 0;
    resolveCollisions(sim.world, h);
  }
}

/**
 * True while someone may still leave: people are moving or will respond, or
 * the hazard is spreading and may yet move someone.
 */
export function canStillProgress(sim) {
  const h = sim.hazard;
  if (h.active && h.radius < h.targetRadius) return true;
  return sim.agents.some(a => {
    if (a.evacuated || a.casualty || isStaying(sim, a)) return false;
    return a.moving ? a.target >= 0 : a.respondedAt === null;
  });
}

/** Average, median and 90th percentile response time so far, in seconds after the alarm. */
export function responseStats(sim) {
  const t = sim.responseTimes, n = t.length;
  if (!n) return { count: 0, mean: null, median: null, p90: null };
  const at = q => t[Math.min(n - 1, Math.floor(q * n))];
  return { count: n, mean: t.reduce((a, b) => a + b, 0) / n, median: at(0.5), p90: at(0.9) };
}
