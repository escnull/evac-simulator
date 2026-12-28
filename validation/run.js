/**
 * Reruns every comparison and rewrites src/data/validation/results.json, which
 * the landing page reads. Run it after any change to the simulator:
 *
 *   npm run validate            20 seeds per case (a few minutes)
 *   npm run validate -- 5       quicker, 5 seeds per case
 */
import { readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { compareCase, doorFlow, PANIC_LEVEL, JAM_SECONDS } from './compare.js';

const dir = new URL('../src/data/validation/', import.meta.url);
const data = JSON.parse(await readFile(new URL('cases.json', dir), 'utf8'));
const DOOR_WIDTHS = [0.8, 0.9, 1.0, 1.1, 1.2, 1.4, 1.6, 1.8, 2.1, 2.4];

function work(job, seeds) {
  const opts = { seeds, oldBodyRadius: data.bodyWidth.oldRadius, walkingSpeed: data.walkingSpeed };
  if (job.width) return { w: job.width, before: doorFlow(job.width, { ...opts, step: 'before' }), today: doorFlow(job.width, { ...opts, step: 'today' }) };
  const c = data.cases.find(x => x.id === job.id);
  const result = compareCase(c, opts);
  // Door positions are assumed, so see how much the answer moves when the doors do.
  result.doorsMoved = compareCase(c, { ...opts, placement: 'corner', only: ['today'] }).steps.today;
  return result;
}

if (!isMainThread) {
  parentPort.on('message', job => parentPort.postMessage(work(job, workerData.seeds)));
} else {
  const seeds = Array.from({ length: Number(process.argv[2]) || 20 }, (_, i) => i + 1);
  const jobs = [...data.cases.map(c => ({ id: c.id })), ...DOOR_WIDTHS.map(width => ({ width }))];
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { seeds }, argv: process.argv.slice(2) });
    let current;
    const give = () => {
      if (next >= jobs.length) { worker.terminate(); resolve(); return; }
      current = next++;
      worker.postMessage(jobs[current]);
    };
    worker.on('message', r => { results[current] = r; log(jobs[current], r); give(); });
    worker.on('error', reject);
    give();
  })));

  await writeFile(new URL('results.json', dir), JSON.stringify({
    format: 'evac-sim-validation-results/1',
    generatedAt: new Date().toISOString().slice(0, 10),
    seeds: seeds.length, panicLevel: PANIC_LEVEL, jamSeconds: JAM_SECONDS,
    cases: results.filter(r => r.id), doorFlow: results.filter(r => r.w),
  }, null, 2) + '\n');
}

function log(job, r) {
  if (job.width) { console.log(`door ${job.width} m`, 'before', r.before.flow, `${r.before.finished}/${r.before.runs}`, 'today', r.today.flow, `${r.today.finished}/${r.today.runs}`); return; }
  const real = data.cases.find(c => c.id === job.id).seconds;
  const show = s => `${s.mean ?? '-'}s ${s.finished}/${s.runs}`;
  console.log(job.id.padEnd(8), `real ${real}s |`, Object.entries(r.steps).map(([k, s]) => `${k} ${show(s)}`).join(' | '), '| doors moved', show(r.doorsMoved), '| exits', r.steps.today.exits.join('/'));
}
