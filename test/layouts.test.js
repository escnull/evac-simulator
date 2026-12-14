/**
 * Tests for the layout file format: built-in files, validation messages,
 * playability checks and export round trips. Run with `npm test`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { LAYOUTS, loadLayouts } from '../src/js/config/layouts/index.js';
import { validateLayout, exportLayout, LAYOUT_FORMAT } from '../src/js/sim/layoutSchema.js';
import { checkLayoutPlayable } from '../src/js/sim/layoutCheck.js';
import { buildLayout } from '../src/js/sim/floorplan.js';
import { createSimulation, stepSimulation } from '../src/js/sim/simulation.js';
import { FIXED_DT } from '../src/js/core/constants.js';

const dataDir = new URL('../src/data/layouts/', import.meta.url);
const readJSON = async name => JSON.parse(await readFile(new URL(name, dataDir), 'utf8'));
await loadLayouts(readJSON);

/** A small valid interior: one room, one door, one exit. */
function tinyPlan() {
  return {
    format: LAYOUT_FORMAT, kind: 'interior', id: 'tiny', name: 'Tiny plan', units: 'm',
    width: 10, depth: 6,
    walls: [[0, -3, 0, 3]],
    doors: [{ x: 0, z: 0, w: 1 }],
    exits: [{ x: 5, z: 0, w: 1.2, label: 'East door' }],
    rooms: [{ name: 'West room', rect: [-5, -3, 0, 3] }, { name: 'East room', rect: [0, -3, 5, 3] }],
    furniture: [{ type: 'table', x: -2.5, z: 0, w: 1.2, d: 0.8, h: 0.75 }],
  };
}

const errorsOf = obj => validateLayout(obj).errors.join('\n');

test('every built-in layout file is valid and playable', async () => {
  const index = await readJSON('index.json');
  assert.equal(index.layouts.length, LAYOUTS.length);
  for (const l of LAYOUTS) {
    const v = validateLayout(exportLayout(l));
    assert.ok(v.valid, `${l.id}: ${v.errors.join('; ')}`);
    assert.deepEqual(v.warnings, [], `${l.id} warnings`);
    if (l.kind === 'interior') assert.deepEqual(checkLayoutPlayable(l).warnings, [], `${l.id} playability`);
  }
});

test('a hand-written plan validates, builds and evacuates', () => {
  const plan = tinyPlan();
  assert.ok(validateLayout(plan).valid, errorsOf(plan));
  assert.deepEqual(checkLayoutPlayable(plan).warnings, []);
  const sim = createSimulation({ preset: plan, hazardType: 'fire', agentCount: 15, panicLevel: 2, exitCount: 1, hazardDelay: 1, seed: 3 });
  while (!sim.complete && sim.time < 120) stepSimulation(sim, FIXED_DT);
  assert.ok(sim.complete, "everyone left within 2 minutes");
  assert.equal(sim.stats.evacuated + sim.stats.casualties, 15);
});

test('export → JSON text → import gives back the same layout', () => {
  for (const l of LAYOUTS) {
    const text = JSON.stringify(exportLayout({ ...l, source: 'built-in' }));
    assert.ok(!text.includes('"source"'), 'app-only fields are not exported');
    const back = JSON.parse(text);
    assert.ok(validateLayout(back).valid);
    assert.deepEqual(buildLayout(back).exits.length, buildLayout(l).exits.length);
  }
});

test('validation explains what is wrong', () => {
  assert.match(errorsOf(null), /JSON object/);
  assert.match(errorsOf({ ...tinyPlan(), format: 'other/2' }), /format: must be "evac-sim-layout\/1"/);
  assert.match(errorsOf({ ...tinyPlan(), id: 'Bad ID!' }), /^id:/m);
  assert.match(errorsOf({ ...tinyPlan(), width: 1000 }), /width: must be a number from 4 to 200/);
  assert.match(errorsOf({ ...tinyPlan(), walls: [[-4, -2, 3, 2]] }), /walls\[0\]: must be horizontal or vertical/);
  assert.match(errorsOf({ ...tinyPlan(), walls: [[0, -3, 0, 30]] }), /walls\[0\]: lies outside/);
  assert.match(errorsOf({ ...tinyPlan(), exits: [] }), /exits: needs at least 1 item/);
  assert.match(errorsOf({ ...tinyPlan(), exits: [{ x: 0, z: 0, w: 1 }] }), /exits\[0\]: .* must lie on the outer wall/);
  assert.match(errorsOf({ ...tinyPlan(), doors: [{ x: 0, z: 0, w: 0.2 }] }), /doors\[0\]\.w: must be from 0\.6/);
  assert.match(errorsOf({ ...tinyPlan(), rooms: [{ name: 'A', rect: [-5, -3, 0] }] }), /rooms\[0\]\.rect/);
  assert.match(errorsOf({ ...tinyPlan(), rooms: [{ name: 'A', rect: [-5, -3, 0, 3], people: 0 }] }), /at least one room needs people > 0/);
  assert.match(errorsOf({ ...tinyPlan(), furniture: [{ x: 0, z: 0, w: -1, d: 1, h: 1 }] }), /greater than 0/);
});

test('a door that is not on a wall is a warning, not an error', () => {
  const plan = { ...tinyPlan(), doors: [{ x: -2, z: 0, w: 1 }] };
  const v = validateLayout(plan);
  assert.ok(v.valid);
  assert.match(v.warnings.join('\n'), /doors\[0\].*not on any wall/);
});

test('playability check finds a sealed room', () => {
  const plan = { ...tinyPlan(), doors: [] };  // the wall now seals off the west room
  assert.ok(validateLayout(plan).valid);
  assert.match(checkLayoutPlayable(plan).warnings.join('\n'), /Nobody in "West room" can reach an exit/);
});

test('site files use "#rrggbb" colours and validate their bounds', () => {
  const site = LAYOUTS.find(l => l.kind === 'site');
  const built = buildLayout(site);
  const coloured = site.buildings.findIndex(b => b.color);
  if (coloured >= 0) assert.equal(built.obstacles[coloured].color, parseInt(site.buildings[coloured].color.slice(1), 16));
  assert.match(errorsOf({ ...site, buildings: [{ x: 100, z: 0, w: 4, d: 4, h: 4 }] }), /inside the 60 × 60 m site/);
  assert.match(errorsOf({ ...site, buildings: [{ x: 0, z: 0, w: 4, d: 4, h: 4, color: 'red' }] }), /colour like/);
});
