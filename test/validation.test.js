/**
 * Tests for the comparison with real evacuations (validation/).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { caseLayout, compareCase, headCount, runDrill, STEPS } from '../validation/compare.js';

const read = async name => JSON.parse(await readFile(new URL(`../src/data/validation/${name}`, import.meta.url), 'utf8'));
const data = await read('cases.json');
const results = await read('results.json');
const byId = id => data.cases.find(c => c.id === id);
const opts = { bodyRadius: data.bodyWidth.radius, walkingSpeed: data.walkingSpeed };

test('every case names a source and builds a valid room', () => {
  for (const c of data.cases) {
    assert.ok(data.sources[c.source]?.url, c.id);
    assert.ok(c.seconds > 0 && headCount(c) > 0, c.id);
    for (const placement of ['centre', 'corner']) assert.equal(caseLayout(c, placement).exits.length, c.exits.length);
  }
});

test('results.json covers every case and step', () => {
  assert.deepEqual(results.cases.map(r => r.id), data.cases.map(c => c.id));
  for (const r of results.cases) {
    assert.deepEqual(Object.keys(r.steps), STEPS);
    assert.equal(r.people, headCount(byId(r.id)), `${r.id}: rerun npm run validate`);
  }
});

test('a drill has no casualties and everyone is accounted for', () => {
  const r = runDrill(byId('c3'), { step: 'body', seed: 1, ...opts });
  assert.ok(r.finished);
  assert.equal(r.exits.reduce((a, b) => a + b, 0), 61);
});

test('each replaced assumption really reaches the simulator', () => {
  const c = byId('c3');
  const run = step => runDrill(c, { step, seed: 1, ...opts });
  assert.deepEqual(run('exits').exits, c.exits.map(e => e.used));
  assert.ok(run('exits').times[0] < c.delay.seconds);
  assert.ok(run('delay').times[0] > c.delay.seconds, 'nobody leaves before the recorded delay');
  assert.ok(run('speed').seconds > run('delay').seconds, 'slower walking takes longer');
});

test('steps that change nothing for a case are copied, not rerun', () => {
  const r = compareCase(byId('e15'), { seeds: [1], ...opts });
  assert.ok(r.steps.exits.same && r.steps.delay.same);
  assert.equal(r.steps.delay.mean, r.steps.body.mean);
});
