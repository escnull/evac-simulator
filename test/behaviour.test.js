/**
 * Headless tests for how people differ: mobility, response to the alarm,
 * closed exits and response times. Run with `npm test` (Node 18+).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { readFile } from 'node:fs/promises';
import { INTERIOR_LAYOUTS, SITE_LAYOUTS, LAYOUTS, findLayout, loadLayouts } from '../src/js/config/layouts/index.js';
import { MOBILITY, RESPONSE_TIMES, EVAC_CHAIR, BEHAVIOUR, meanResponseTime } from '../src/js/config/occupants.js';
import { sampleGamma, fromQuartiles, subRng, responseStats } from '../src/js/sim/behaviour.js';
import { validateLayout } from '../src/js/sim/layoutSchema.js';
import { lineOfSight } from '../src/js/sim/world.js';
import { FIXED_DT } from '../src/js/core/constants.js';
import { createSimulation, stepSimulation, summarizeRun } from '../src/js/sim/simulation.js';

const dataDir = new URL('../src/data/layouts/', import.meta.url);
await loadLayouts(async name => JSON.parse(await readFile(new URL(name, dataDir), 'utf8')));

const office = findLayout('office-floor');
const base = { preset: office, hazardType: 'structural', agentCount: 60, panicLevel: 3, exitCount: 9, hazardDelay: 1, seed: 7 };

function run(config, onStep = () => {}, maxTime = 1200) {
  const sim = createSimulation(config);
  while (!sim.complete && sim.time < maxTime) { stepSimulation(sim, FIXED_DT); onStep(sim); }
  assert.ok(sim.complete, `${config.preset.id} did not finish`);
  return sim;
}

const everything = { mobilityPct: 20, unheardPct: 10, scepticalPct: 15, closedExits: 2, responseModel: 'observed' };

test('settings only change what they name: starting points stay the same', () => {
  const plain = createSimulation(base), full = createSimulation({ ...base, ...everything, closedExits: 0 });
  assert.deepEqual(plain.agents.map(a => [a.x, a.z]), full.agents.map(a => [a.x, a.z]));
  assert.ok(plain.agents.every(a => a.mobility === 'none' && a.awareness === 'aware'));
  // Raising a percentage adds people; nobody already in the group leaves it.
  const more = createSimulation({ ...base, mobilityPct: 40 });
  for (const a of full.agents) if (a.mobility !== 'none') assert.equal(more.agents[a.id].mobility, a.mobility);
});

test('runs with every setting on are reproducible and account for everyone', () => {
  const a = run({ ...base, ...everything }), b = run({ ...base, ...everything });
  assert.deepEqual(summarizeRun(a).outcome, summarizeRun(b).outcome);
  assert.deepEqual(a.agents.map(x => [x.x, x.z]), b.agents.map(x => [x.x, x.z]));
  const o = summarizeRun(a).outcome;
  assert.equal(o.evacuated + o.casualties + o.remaining, base.agentCount);
  assert.equal(o.remaining, o.remainingIgnoredAlarm + o.remainingAwaitingHelp);
});

test('every layout finishes with every setting on', () => {
  for (const preset of LAYOUTS) run({ ...base, ...everything, preset, responseModel: 'quick' });
});

test('impaired walking speeds follow the published quartiles', () => {
  const rng = subRng(1, 1);
  for (const [key, m] of Object.entries(MOBILITY)) {
    if (!m.speed || m.needsHelp) continue;
    const v = Array.from({ length: 4000 }, () => fromQuartiles(m.speed, rng())).sort((a, b) => a - b);
    assert.ok(v[0] >= m.speed[0] && v[3999] <= m.speed[3], key);
    assert.ok(Math.abs(v[1000] - m.speed[1]) < 0.05 && Math.abs(v[3000] - m.speed[2]) < 0.05, key);
  }
});

test('wheelchair users never leave by stepped exits on their own', () => {
  let left = 0;
  for (const seed of [1, 2, 3]) {
    const sim = run({ ...base, seed, mobilityPct: 100 });
    for (const a of sim.agents) {
      if (!a.evacuated || !a.stepFree || a.escorted) continue;
      left++;
      assert.ok(!sim.world.exits[a.exitId].steps);
    }
  }
  assert.ok(left > 5);
});

test('people who need help leave only with a helper, after the chair is ready', () => {
  let helped = 0;
  for (const seed of [1, 2, 3, 4]) {
    const sim = run({ ...base, seed, mobilityPct: 30 });
    for (const a of sim.agents) {
      if (a.mobility !== 'assisted' || !a.evacuated) continue;
      helped++;
      const helper = sim.agents[a.helperId];
      assert.ok(a.escorted && helper.evacuated);
      assert.equal(helper.exitId, a.exitId);
      assert.ok(a.evacuatedAt - a.respondedAt > EVAC_CHAIR.prepTime);
    }
  }
  assert.ok(helped > 0);
});

test('with nobody able to help, people who need it are left inside and the run still ends', () => {
  const sim = createSimulation({ ...base, agentCount: 20 });
  for (const a of sim.agents) { a.needsHelp = true; a.mobility = 'assisted'; }
  while (!sim.complete && sim.time < 300) stepSimulation(sim, FIXED_DT);
  assert.ok(sim.complete);
  assert.equal(sim.stats.evacuated, 0);
  assert.equal(sim.stats.awaitingHelp, 20 - sim.stats.casualties);
});

test('people who miss or doubt the alarm wait for a reason to leave', () => {
  // Nobody hears it: with no one leaving, only the hazard moves anyone.
  const none = run({ ...base, unheardPct: 100 });
  assert.ok(none.stats.staying > 0);
  assert.equal(none.agents.filter(a => a.responseCause === 'alarm').length, 0);
  assert.ok(none.agents.some(a => a.responseCause === 'hazard'));
  // Some doubt it: they follow others, later than the people who believed it.
  const some = run({ ...base, agentCount: 120, scepticalPct: 30 });
  const followed = some.agents.filter(a => a.responseCause === 'others');
  assert.ok(followed.length > 0 && followed.every(a => a.awareness === 'sceptical'));
});

test('closed exits are discovered on the spot and never used', () => {
  for (const preset of [...INTERIOR_LAYOUTS, SITE_LAYOUTS[0]]) {
    const range = BEHAVIOUR.signDistance[preset.kind];
    const known = new Map();
    const sim = run({ ...base, preset, closedExits: 2 }, s => {
      for (const a of s.agents) for (const id of a.knownClosed) {
        const k = `${a.id}/${id}`;
        if (known.has(k)) continue;
        const ex = s.world.exits[id];
        // Near the exit, or told by someone close by who already knew.
        const told = s.agents.some(o => o !== a && known.has(`${o.id}/${id}`) && Math.hypot(o.x - a.x, o.z - a.z) < BEHAVIOUR.tellDistance + 0.5);
        assert.ok(Math.hypot(a.x - ex.frontX, a.z - ex.frontZ) < range + 0.5 || told, `${preset.id}: person ${a.id} knew too early`);
        known.set(k, s.time);
      }
    });
    const closed = sim.world.exits.filter(e => e.closed);
    assert.equal(closed.length, Math.min(2, sim.world.exits.length - 1));
    assert.ok(closed.every(e => e.evacuated === 0));
    assert.ok(known.size > 0, `${preset.id}: nobody found a closed exit`);
  }
});

test('at least one exit always stays open', () => {
  const sim = createSimulation({ ...base, exitCount: 2, closedExits: 9 });
  assert.equal(sim.world.exits.filter(e => !e.closed).length, 1);
});

test('exits that are not in use are shut: nobody walks out through them', () => {
  const f = createSimulation({ ...base, preset: findLayout('school-wing') }).world.footprint;
  run({ ...base, preset: findLayout('school-wing'), exitCount: 1, agentCount: 100 }, sim => {
    for (const a of sim.agents) {
      if (!a.evacuated) assert.ok(a.x < f.maxX && a.z > f.minZ && a.z < f.maxZ, `person ${a.id} got out through a shut exit`);
    }
  });
});

test('line of sight is blocked by walls but not by low furniture', () => {
  const { world } = createSimulation(base);
  assert.equal(lineOfSight(world, -8, 3, -12, 3), false); // across the wall at x = -10
  const desk = world.obstacles.find(o => o.type === 'desk');
  assert.equal(lineOfSight(world, desk.x, desk.z - desk.d, desk.x, desk.z + desk.d), true);
});

test('response times match the published averages', () => {
  for (const [key, r] of Object.entries(RESPONSE_TIMES)) {
    const rng = subRng(5, 5), n = 20000;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += sampleGamma(rng, r.shape, r.scale);
    assert.ok(Math.abs(sum / n / meanResponseTime(key) - 1) < 0.04, key);
  }
});

test('observed response times slow the evacuation and are reported', () => {
  const quick = run(base), real = run({ ...base, responseModel: 'observed' });
  assert.ok(responseStats(quick).mean < 4);
  assert.ok(responseStats(real).mean > 60);
  assert.ok(real.time > quick.time + 60);
  const r = summarizeRun(real).responseTime;
  assert.equal(r.count, base.agentCount);
  assert.ok(r.median <= r.p90);
  // A school class leaves together.
  const school = createSimulation({ ...base, preset: findLayout('school-wing'), responseModel: 'observed' });
  const room = school.agents.filter(a => a.startRoom === school.agents[0].startRoom);
  assert.equal(new Set(room.map(a => a.reactionDelay)).size, 1);
});

test('layout files accept building type and steps, and reject bad values', () => {
  assert.ok(validateLayout(office).valid);
  assert.match(validateLayout({ ...office, occupancy: 'castle' }).errors.join(), /occupancy/);
  assert.match(validateLayout({ ...office, exits: [{ ...office.exits[0], steps: 'yes' }] }).errors.join(), /steps/);
});
