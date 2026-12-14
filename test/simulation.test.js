/**
 * Headless tests for the simulation core. Run with `npm test` (Node 18+).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { readFile } from 'node:fs/promises';
import { LAYOUTS, INTERIOR_LAYOUTS, SITE_LAYOUTS, findLayout, loadLayouts } from '../src/js/config/layouts/index.js';
import { buildLayout, cutOpenings } from '../src/js/sim/floorplan.js';
import { hazardDistance } from '../src/js/sim/hazard.js';
import { crowdSpeedFactor } from '../src/js/sim/agents.js';
import { HAZARD_TYPES } from '../src/js/config/hazardTypes.js';
import { FIXED_DT, ALERT_DURATION } from '../src/js/core/constants.js';
import { createRng, parseSeed } from '../src/js/sim/random.js';
import { createTerrain, terrainHeightAt } from '../src/js/sim/terrain.js';
import { createSimulation, stepSimulation, triggerHazard, clearHazard, summarizeRun } from '../src/js/sim/simulation.js';

// Load the built-in layouts from src/data/layouts/ (the browser fetches the same files).
const dataDir = new URL('../src/data/layouts/', import.meta.url);
await loadLayouts(async name => JSON.parse(await readFile(new URL(name, dataDir), 'utf8')));

const base = { preset: INTERIOR_LAYOUTS[0], hazardType: 'fire', agentCount: 60, panicLevel: 3, exitCount: 3, hazardDelay: 1, seed: 7 };

function run(config, maxTime = 300) {
  const sim = createSimulation(config);
  while (!sim.complete && sim.time < maxTime) stepSimulation(sim, FIXED_DT);
  return sim;
}

test('seeded RNG is deterministic and in [0, 1)', () => {
  const a = createRng(123), b = createRng(123), c = createRng(124);
  const xs = Array.from({ length: 1000 }, a);
  assert.deepEqual(xs, Array.from({ length: 1000 }, b));
  assert.notDeepEqual(xs.slice(0, 10), Array.from({ length: 10 }, c));
  assert.ok(xs.every(x => x >= 0 && x < 1));
});

test('parseSeed accepts integers only', () => {
  assert.equal(parseSeed('42'), 42);
  assert.equal(parseSeed(' 0 '), 0);
  assert.equal(parseSeed('abc'), null);
  assert.equal(parseSeed('1.5'), null);
  assert.equal(parseSeed('-3'), null);
});

test('terrain lookup matches the height function at grid points', () => {
  const t = createTerrain();
  for (const [x, z] of [[0, 0], [-30, -30], [30, 30], [15, -7.5], [-22.5, 12]]) {
    assert.ok(Math.abs(t.heightAt(x, z) - terrainHeightAt(x, z)) < 1e-4, `at ${x},${z}`);
  }
});

test('same seed and settings reproduce the same run', () => {
  const a = run(base), b = run(base);
  assert.equal(a.time, b.time);
  assert.deepEqual(a.stats, b.stats);
  assert.deepEqual(a.agents.map(x => [x.x, x.z]), b.agents.map(x => [x.x, x.z]));
});

test('different seeds give different spawns', () => {
  const a = createSimulation(base), b = createSimulation({ ...base, seed: 8 });
  assert.notDeepEqual(a.agents.map(x => [x.x, x.z]), b.agents.map(x => [x.x, x.z]));
});

test('every layout fully evacuates (no stuck people), with 1 and all exits', () => {
  for (const preset of LAYOUTS) {
    for (const exitCount of [1, 9]) {
      const sim = run({ ...base, preset, exitCount, agentCount: 120, hazardType: 'structural' }, 400);
      assert.ok(sim.complete, `${preset.id} with ${exitCount} exit(s) did not complete`);
      assert.equal(sim.stats.evacuated + sim.stats.casualties, 120);
    }
  }
});

test('every hazard type completes and accounts for all agents', () => {
  for (const hazardType of Object.keys(HAZARD_TYPES)) {
    const sim = run({ ...base, hazardType, agentCount: 100 });
    assert.ok(sim.complete, hazardType);
    assert.equal(sim.stats.evacuated + sim.stats.casualties, 100);
    assert.ok(sim.hazard.radius <= HAZARD_TYPES[hazardType].targetRadius);
  }
});

test('auto-hazard and alert phase run on simulated time', () => {
  const sim = createSimulation({ ...base, hazardDelay: 5 });
  while (sim.time < 4.9) stepSimulation(sim, FIXED_DT);
  assert.equal(sim.phase, 'standby');
  while (sim.time < 5.05) stepSimulation(sim, FIXED_DT);
  assert.equal(sim.phase, 'alert');
  assert.ok(sim.hazard.active);
  while (sim.time < 5 + ALERT_DURATION + 0.05) stepSimulation(sim, FIXED_DT);
  assert.equal(sim.phase, 'evacuating');
});

test('nothing happens without a hazard', () => {
  const sim = createSimulation({ ...base, hazardDelay: 0 });
  for (let i = 0; i < 600; i++) stepSimulation(sim, FIXED_DT);
  assert.equal(sim.phase, 'standby');
  assert.equal(sim.stats.waiting, base.agentCount);
});

test('clearing the hazard still lets everyone evacuate', () => {
  const sim = createSimulation({ ...base, hazardDelay: 0 });
  triggerHazard(sim);
  for (let i = 0; i < 120; i++) stepSimulation(sim, FIXED_DT);
  clearHazard(sim);
  assert.equal(sim.hazard.active, false);
  while (!sim.complete && sim.time < 300) stepSimulation(sim, FIXED_DT);
  assert.ok(sim.complete);
  assert.equal(sim.stats.inDanger, 0);
});

test('people never end a step inside a wall, furniture or building', () => {
  for (const preset of [findLayout('school-wing'), findLayout('event-hall'), SITE_LAYOUTS[4]]) {
    const sim = createSimulation({ ...base, preset, agentCount: 150, hazardType: 'explosion' });
    while (!sim.complete && sim.time < 120) {
      stepSimulation(sim, FIXED_DT);
      for (const a of sim.agents) {
        if (a.evacuated || a.casualty) continue;
        for (const o of sim.world.obstacles) {
          const inside = Math.abs(a.x - o.x) < o.w / 2 - 0.02 && Math.abs(a.z - o.z) < o.d / 2 - 0.02;
          assert.ok(!inside, `${preset.id}: person ${a.id} inside a ${o.type} at t=${sim.time.toFixed(2)}`);
        }
      }
    }
  }
});

test('door openings are cut out of walls at full width', () => {
  const pieces = cutOpenings([-10, 0, 10, 0], [{ x: 0, z: 0, w: 2 }, { x: 5, z: 3, w: 1 }]);
  assert.deepEqual(pieces, [[-10, 0, -1, 0], [1, 0, 10, 0]]);
  const vertical = cutOpenings([4, -5, 4, 5], [{ x: 4, z: -5, w: 2 }]);
  assert.deepEqual(vertical, [[4, -4, 4, 5]]);
});

test('every interior layout builds: exits outside the footprint, all rooms reachable', () => {
  for (const layout of INTERIOR_LAYOUTS) {
    const built = buildLayout(layout);
    for (const e of built.exits) {
      const f = built.footprint;
      assert.ok(e.x < f.minX || e.x > f.maxX || e.z < f.minZ || e.z > f.maxZ, `${layout.id}: ${e.label} zone not outside`);
    }
    const sim = createSimulation({ ...base, preset: layout, exitCount: 9, agentCount: 200 });
    const rooms = new Set(sim.agents.map(a => a.startRoom));
    for (const r of layout.rooms.filter(r => (r.people ?? 1) >= 1)) {
      assert.ok(rooms.has(r.name), `${layout.id}: nobody placed in ${r.name}`);
    }
  }
});

test('indoor hazards spread through doorways, not through walls', () => {
  const sim = createSimulation({ ...base, preset: findLayout('hospital-ward') });
  const h = sim.hazard;
  // Two points 0.6 m apart on either side of a solid wall are far apart on foot.
  const grid = sim.world.grid;
  const wall = sim.world.obstacles.find(o => o.type === 'wall' && o.w < o.d && o.d > 4 && Math.abs(o.x - h.x) < 6);
  if (wall) {
    const a = hazardDistance(sim.world, h, wall.x - 0.4, wall.z);
    const b = hazardDistance(sim.world, h, wall.x + 0.4, wall.z);
    assert.ok(Math.abs(a - b) > 1.5, `distance across a wall should differ (got ${a.toFixed(1)} vs ${b.toFixed(1)})`);
  }
  assert.ok(Number.isFinite(hazardDistance(sim.world, h, h.x, h.z)));
  assert.ok(grid.blocked.some(v => v === 1));
});

test('crowd speed slows with density', () => {
  assert.equal(crowdSpeedFactor(0.3), 1);
  assert.ok(crowdSpeedFactor(2) < 0.7);
  assert.ok(crowdSpeedFactor(4) >= 0.15);
  assert.ok(crowdSpeedFactor(3) < crowdSpeedFactor(2));
});

test('a narrow single exit limits flow to a realistic rate', () => {
  // 200 people, one 2.4 m main entrance: about 1–1.5 people per metre per second.
  const sim = run({ ...base, exitCount: 1, agentCount: 200, hazardType: 'structural', hazardDelay: 1 }, 400);
  assert.ok(sim.complete);
  const duration = sim.time - sim.evacuationStartedAt;
  const flow = sim.stats.evacuated / duration / 2.4;
  assert.ok(flow > 0.5 && flow < 2.0, `flow ${flow.toFixed(2)} p/m/s`);
});

test('run summary is complete and consistent', () => {
  const sim = run(base);
  const s = summarizeRun(sim);
  assert.equal(s.config.seed, base.seed);
  assert.equal(s.outcome.evacuated + s.outcome.casualties, base.agentCount);
  assert.equal(s.exits.reduce((n, e) => n + e.evacuated, 0), s.outcome.evacuated);
  assert.ok(s.timeline.length > 2);
  assert.doesNotThrow(() => JSON.stringify(s));
});

test('density measures are consistent', () => {
  const sim = createSimulation({ ...base, agentCount: 120 });
  for (let i = 0; i < 300; i++) stepSimulation(sim, FIXED_DT);
  const active = sim.agents.filter(a => !a.evacuated && !a.casualty);
  const cellArea = sim.floor.cell * sim.floor.cell;
  const people = sim.floor.occupancy.reduce((n, v) => n + v, 0) * cellArea;
  assert.ok(Math.abs(people - active.length) < 1e-3);
  assert.ok(active.every(a => a.density > 0));
  assert.ok(sim.stats.peakDensity >= Math.max(...active.map(a => a.density)));
  while (!sim.complete && sim.time < 300) stepSimulation(sim, FIXED_DT);
  assert.ok(sim.floor.usage.reduce((n, v) => n + v, 0) > 0);
  assert.ok(summarizeRun(sim).outcome.peakLocalDensity > 0);
});
