/**
 * Headless tests for the simulation core. Run with `npm test` (Node 18+).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { PRESETS } from '../src/js/config/presets.js';
import { HAZARD_TYPES } from '../src/js/config/hazardTypes.js';
import { FIXED_DT, ALERT_DURATION } from '../src/js/core/constants.js';
import { createRng, parseSeed } from '../src/js/sim/random.js';
import { createTerrain, terrainHeightAt } from '../src/js/sim/terrain.js';
import { createSimulation, stepSimulation, triggerHazard, clearHazard, summarizeRun } from '../src/js/sim/simulation.js';

const base = { preset: PRESETS[0], hazardType: 'fire', agentCount: 60, panicLevel: 3, exitCount: 3, hazardDelay: 1, seed: 7 };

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

test('every layout fully evacuates (no stuck agents), with 1 and all exits', () => {
  for (const preset of PRESETS) {
    for (const exitCount of [1, preset.defaultExits.length]) {
      const sim = run({ ...base, preset, exitCount, agentCount: 120, hazardType: 'structural' });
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

test('agents never end a step inside a building', () => {
  const sim = createSimulation({ ...base, preset: PRESETS[4], agentCount: 150, hazardType: 'explosion' });
  while (!sim.complete && sim.time < 120) {
    stepSimulation(sim, FIXED_DT);
    for (const a of sim.agents) {
      if (a.evacuated || a.casualty) continue;
      for (const b of sim.world.buildings) {
        const inside = Math.abs(a.x - b.x) < b.w / 2 && Math.abs(a.z - b.z) < b.d / 2;
        assert.ok(!inside, `agent ${a.id} inside ${b.label} at t=${sim.time.toFixed(2)}`);
      }
    }
  }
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
  const occupancy = sim.floor.occupancy.reduce((n, v) => n + v, 0);
  assert.equal(occupancy, active.length);
  assert.ok(active.every(a => a.density > 0));
  assert.ok(sim.stats.peakDensity >= Math.max(...active.map(a => a.density)));
  while (!sim.complete && sim.time < 300) stepSimulation(sim, FIXED_DT);
  assert.ok(sim.floor.usage.reduce((n, v) => n + v, 0) > 0);
  assert.ok(summarizeRun(sim).outcome.peakLocalDensity > 0);
});
