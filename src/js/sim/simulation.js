/**
 * Simulation driver. Pure JavaScript with no rendering or DOM, so it runs in
 * the browser and headless (Node) alike.
 *
 *   const sim = createSimulation({ preset, hazardType, agentCount, panicLevel, exitCount, hazardDelay, seed });
 *   while (!sim.complete) stepSimulation(sim, FIXED_DT);
 *
 * Phases: 'standby' → 'alert' (hazard triggered) → 'evacuating' → 'done'.
 * All timing (auto-hazard delay, alert period, reaction delays) is in
 * simulated seconds, so pausing and speed changes affect it consistently.
 */
import { ALERT_DURATION, REPLAN_INTERVAL, TIMELINE_INTERVAL } from '../core/constants.js';
import { createRng } from './random.js';
import { createWorld, rebuildRouteFields } from './world.js';
import { createHazard, activateHazard, deactivateHazard, growHazard } from './hazard.js';
import { spawnAgents, stepAgents, retargetAgents, agentState, AGENT_STATE } from './agents.js';
import { subRng, canStillProgress, isAwaitingHelp, responseStats } from './behaviour.js';
import { BEHAVIOUR } from '../config/occupants.js';
import { createFloorFields, updateFloorFields } from './density.js';

/**
 * @param {object} config
 * @param {object} config.preset       layout from config/layouts
 * @param {string} config.hazardType   key of HAZARD_TYPES
 * @param {number} config.agentCount
 * @param {number} config.panicLevel   1–5
 * @param {number} config.exitCount    exits in use, capped by the preset's exits
 * @param {number} [config.closedExits]  how many of those turn out to be closed (at least one stays open)
 * @param {number} [config.mobilityPct]  % of people with a mobility impairment
 * @param {number} [config.unheardPct]   % who don't hear the alarm
 * @param {number} [config.scepticalPct] % who take it for a false alarm
 * @param {'quick'|'observed'} [config.responseModel]  delays of up to 2.5 s, or published response times for the building type
 * @param {number} config.hazardDelay  seconds before the hazard auto-triggers (0 = manual)
 * @param {number} config.seed         random seed
 */
export function createSimulation(config) {
  const rng = createRng(config.seed);
  const world = createWorld(config.preset, config.exitCount, exits => pickClosedExits(exits, config));
  const hazard = createHazard(config.hazardType, world, rng);
  const agents = spawnAgents(world, rng, config);

  const sim = {
    config: {
      mobilityPct: 0, unheardPct: 0, scepticalPct: 0, responseModel: 'quick',
      ...config, exitCount: world.exits.length, closedExits: world.exits.filter(e => e.closed).length,
    },
    rng, world, hazard, agents,
    time: 0,
    phase: 'standby',
    complete: false,
    alertEndsAt: null,
    evacuationStartedAt: null,
    alarmStartedAt: null,
    responseTimes: [],   // seconds from the alarm to each person starting to leave, sorted
    nextCueAt: 0,
    nextHelpAt: 0,
    nextTalkAt: 0,
    quietSince: null,    // since when nobody left inside has been able to leave
    hazardAutoAt: config.hazardDelay > 0 ? config.hazardDelay : null,
    nextReplanAt: null,
    lastReplanRadius: 0,
    stats: { waiting: agents.length, staying: 0, awaitingHelp: 0, moving: 0, evacuated: 0, inDanger: 0, casualties: 0, peakDensity: 0 },
    floor: createFloorFields(world.bounds, world.scale.floorCell),
    timeline: [],
    nextSampleAt: 0,
    events: [],
    emit(msg, type = '') { sim.events.push({ time: sim.time, msg, type }); },
  };

  const typeName = config.hazardType.toUpperCase();
  sim.emit(`Simulation loaded: ${config.preset.name} (seed ${config.seed})`);
  sim.emit(`${agents.length} people placed (panic level ${config.panicLevel})`);
  sim.emit(`${world.exits.length} exit zones active`, 'good');
  sim.emit(`Hazard type: ${typeName} — awaiting trigger`, 'warn');
  if (sim.hazardAutoAt !== null) sim.emit(`Auto-hazard in ${config.hazardDelay}s`, 'warn');
  countAgents(sim);
  sampleTimeline(sim);
  return sim;
}

/** Advance the simulation by `dt` simulated seconds. */
export function stepSimulation(sim, dt) {
  if (sim.complete) return;
  sim.time += dt;

  if (sim.hazardAutoAt !== null && sim.time >= sim.hazardAutoAt) {
    sim.hazardAutoAt = null;
    triggerHazard(sim);
  }

  if (sim.phase === 'alert' && sim.alertEndsAt !== null && sim.time >= sim.alertEndsAt) {
    sim.phase = 'evacuating';
    sim.alertEndsAt = null;
    sim.evacuationStartedAt = sim.time;
    sim.emit('Evacuation in progress', 'warn');
  }

  growHazard(sim.hazard, dt);
  maybeReplan(sim);
  stepAgents(sim, dt);
  updateFloorFields(sim.floor, sim.agents, dt);
  countAgents(sim);

  if (sim.time >= sim.nextSampleAt) sampleTimeline(sim);

  if (sim.phase === 'evacuating' && isOver(sim)) {
    const s = sim.stats, left = s.waiting + s.moving;
    sim.phase = 'done';
    sim.complete = true;
    sampleTimeline(sim);
    if (left) sim.emit(`Run over: ${s.evacuated}/${sim.agents.length} got out, ${left} still inside`, 'warn');
    else sim.emit(`✓ Evacuation complete — ${s.evacuated}/${sim.agents.length} survived`, 'good');
  }
}

/** Everyone is accounted for, or nobody left inside is going to leave on their own. */
function isOver(sim) {
  if (sim.stats.waiting + sim.stats.moving === 0) return true;
  if (canStillProgress(sim)) { sim.quietSince = null; return false; }
  sim.quietSince ??= sim.time;
  return sim.time - sim.quietSince >= (sim.stats.inDanger ? BEHAVIOUR.rescueWait : 1);
}

/** Choose which exits are closed, leaving at least one open. */
function pickClosedExits(exits, { closedExits = 0, seed }) {
  const rng = subRng(seed, 200000);
  const order = exits.map(e => [rng(), e.id]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return order.slice(0, Math.max(0, Math.min(closedExits, exits.length - 1)));
}

/** Activate the hazard. The evacuation order follows after ALERT_DURATION. */
export function triggerHazard(sim) {
  if (sim.hazard.active || sim.complete) return;
  sim.hazardAutoAt = null;
  activateHazard(sim.hazard, sim.time);
  if (sim.phase === 'standby') {
    sim.phase = 'alert';
    sim.alarmStartedAt = sim.time;
    sim.alertEndsAt = sim.time + ALERT_DURATION;
  }
  const h = sim.hazard;
  const where = h.room ? `in ${h.room}` : `at (${h.x.toFixed(1)}, ${h.z.toFixed(1)})`;
  sim.emit(`⚠ ${h.type.toUpperCase()} started ${where}`, 'danger');
  if (sim.phase === 'alert') sim.emit('Alarm raised — evacuation order in progress…', 'warn');
  replan(sim);
}

/** Deactivate the hazard; agents keep evacuating along normal routes. */
export function clearHazard(sim) {
  if (!sim.hazard.active) return;
  deactivateHazard(sim.hazard);
  for (const a of sim.agents) a.inDanger = false;
  sim.emit('Hazard cleared — evacuation continues', 'warn');
  replan(sim);
}

/** Pull and clear pending log events. */
export function drainEvents(sim) {
  const ev = sim.events;
  sim.events = [];
  return ev;
}

/** Everything needed to describe and reproduce a run, plus its outcome. */
export function summarizeRun(sim) {
  const { config, stats, hazard, world } = sim;
  const total = sim.agents.length;
  return {
    format: 'evac-sim-run/1',
    generatedAt: new Date().toISOString(),
    config: {
      layoutKind: sim.world.kind,
      presetId: config.preset.id,
      presetName: config.preset.name,
      hazardType: config.hazardType,
      agentCount: total,
      panicLevel: config.panicLevel,
      exitCount: world.exits.length,
      closedExits: config.closedExits,
      mobilityPct: config.mobilityPct,
      unheardPct: config.unheardPct,
      scepticalPct: config.scepticalPct,
      responseModel: config.responseModel,
      hazardDelay: config.hazardDelay,
      seed: config.seed,
    },
    outcome: {
      complete: sim.complete,
      simulatedTime: round(sim.time),
      hazardOrigin: { x: round(hazard.x), z: round(hazard.z), room: hazard.room },
      hazardTriggeredAt: hazard.triggeredAt === null ? null : round(hazard.triggeredAt),
      evacuationStartedAt: sim.evacuationStartedAt === null ? null : round(sim.evacuationStartedAt),
      evacuated: stats.evacuated,
      casualties: stats.casualties,
      remaining: stats.waiting + stats.moving,
      remainingIgnoredAlarm: stats.staying,
      remainingAwaitingHelp: stats.awaitingHelp,
      survivalRate: round((total - stats.casualties) / total, 4),
      peakLocalDensity: round(stats.peakDensity),
    },
    exits: world.exits.map(e => ({ id: e.id, label: e.label, x: e.x, z: e.z, evacuated: e.evacuated, closed: e.closed, foundClosedBy: e.foundClosedBy })),
    people: summarizePeople(sim),
    responseTime: roundAll(responseStats(sim)),
    timeline: sim.timeline,
  };
}

// ── internals ─────────────────────────────────────────────────────────────

/** Outcome per mobility group and per reaction to the alarm. */
function summarizePeople(sim) {
  const group = key => {
    const out = {};
    for (const a of sim.agents) {
      const g = out[a[key]] ??= { count: 0, evacuated: 0, casualties: 0, lastOutAt: null };
      g.count++;
      if (a.casualty) g.casualties++;
      if (a.evacuated) { g.evacuated++; g.lastOutAt = round(Math.max(g.lastOutAt ?? 0, a.evacuatedAt)); }
    }
    return out;
  };
  return { byMobility: group('mobility'), byAlarm: group('awareness') };
}

function roundAll(o) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === null ? null : round(v)]));
}

function countAgents(sim) {
  const s = sim.stats;
  s.waiting = s.staying = s.awaitingHelp = s.moving = s.inDanger = 0;
  for (const a of sim.agents) {
    const st = agentState(a, sim);
    if (isAwaitingHelp(a) && !a.evacuated && !a.casualty) s.awaitingHelp++;
    if (st === AGENT_STATE.staying) s.staying++;
    if (st === AGENT_STATE.idle || st === AGENT_STATE.staying || st === AGENT_STATE.help) s.waiting++;
    else if (st === AGENT_STATE.moving) s.moving++;
    else if (st === AGENT_STATE.danger) { s.inDanger++; if (a.moving) s.moving++; else s.waiting++; }
  }
}

function sampleTimeline(sim) {
  const s = sim.stats;
  sim.timeline.push({
    t: round(sim.time),
    waiting: s.waiting, staying: s.staying, awaitingHelp: s.awaitingHelp, moving: s.moving, evacuated: s.evacuated,
    inDanger: s.inDanger, casualties: s.casualties,
    meanDensity: round(meanDensity(sim)),
    hazardRadius: round(sim.hazard.radius),
  });
  sim.nextSampleAt = sim.time + TIMELINE_INTERVAL;
}

/** Rebuild routes now, accounting for the hazard if it's active. */
function replan(sim) {
  const h = sim.hazard;
  rebuildRouteFields(sim.world, h.active ? { field: h.field, radius: h.radius } : null);
  retargetAgents(sim);
  sim.lastReplanRadius = h.active ? h.radius : 0;
  sim.nextReplanAt = h.active ? sim.time + REPLAN_INTERVAL : null;
}

/** While the hazard grows, refresh routes periodically. */
function maybeReplan(sim) {
  const h = sim.hazard;
  if (!h.active || sim.nextReplanAt === null || sim.time < sim.nextReplanAt) return;
  if (h.radius - sim.lastReplanRadius > 0.5) replan(sim);
  else sim.nextReplanAt = h.radius >= h.targetRadius ? null : sim.time + REPLAN_INTERVAL;
}

/** Mean local density (people/m²) over agents still on site. */
function meanDensity(sim) {
  let sum = 0, n = 0;
  for (const a of sim.agents) if (!a.evacuated && !a.casualty) { sum += a.density; n++; }
  return n ? sum / n : 0;
}

function round(v, dp = 2) {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
}

