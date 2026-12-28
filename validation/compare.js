/**
 * Compares the simulator with published evacuation measurements.
 *
 * Each case in src/data/validation/cases.json is a real evacuation of one room
 * with known size, exits, head count and clearance time. The room is rebuilt
 * as a layout and run headless with the simulator's own code. The run is a
 * drill: the alarm goes off, but there is no spreading hazard.
 *
 * To see where the time difference comes from, the simulator's assumptions are
 * replaced by the real ones, one at a time:
 *
 *   before    the simulator with its old body width, 0.50 m, kept for reference
 *   today     the simulator exactly as it is (0.40 m, changed because of this comparison)
 *   exits     + people use the exits in the numbers recorded on the day
 *   delay     + people wait as long as they really did before moving
 *   speed     + people walk at a measured adult walking speed
 *
 * Whatever is left after the last step is not explained by these things.
 */
import { createSimulation, stepSimulation, triggerHazard, clearHazard } from '../src/js/sim/simulation.js';
import { fieldDistance } from '../src/js/sim/navGrid.js';
import { createRng } from '../src/js/sim/random.js';
import { validateLayout } from '../src/js/sim/layoutSchema.js';
import { FIXED_DT, SCALES } from '../src/js/core/constants.js';

export const STEPS = ['before', 'today', 'exits', 'delay', 'speed'];
export const PANIC_LEVEL = 3; // the setup screen's default
const MAX_TIME = 900;
/** With everyone trying to leave, this long without anybody getting out counts as a jam. */
export const JAM_SECONDS = 60;

/**
 * Put a door on the centre of a navigation cell. A door narrower than about
 * 0.85 m can otherwise fall between cells and be impassable to the simulator.
 */
function snap(v, half) {
  const cell = SCALES.interior.navCell;
  const min = -half - 5;
  return min + (Math.floor((v - min) / cell) + 0.5) * cell;
}

/** Where each named exit goes. Published papers give sizes, not positions, so these are assumptions. */
function doorPosition(at, W, D, placement) {
  const hw = W / 2, hd = D / 2;
  const corner = placement === 'corner';
  const nearCorner = -hw + 1.5;
  const aside = corner ? hw - 1 : hw / 2; // paired doors: near the corners, or a quarter of the way in
  const x = { front: corner ? nearCorner : 0, rear: corner ? nearCorner : 0,
    'front-left': -aside, 'front-right': aside, 'rear-left': -aside, 'rear-right': aside }[at];
  if (at === 'side') return { x: hw, z: snap(corner ? -hd + 1.5 : -hd / 2, hd) };
  if (at === 'middle') return { x: hw, z: snap(0, hd) };
  return { x: snap(x, hw), z: at.startsWith('front') ? -hd : hd };
}

export function caseLayout(c, placement = 'centre') {
  const [W, D] = c.size;
  const layout = {
    format: 'evac-sim-layout/1', kind: 'interior', id: `drill-${c.id}`, name: c.name,
    width: W, depth: D, walls: [], doors: [],
    exits: c.exits.map(e => ({ ...doorPosition(e.at, W, D, placement), w: e.w, label: e.at })),
    rooms: [{ name: 'Room', rect: [-W / 2, -D / 2, W / 2, D / 2] }],
    furniture: [],
  };
  const check = validateLayout(layout);
  if (!check.valid) throw new Error(`${c.id}: ${check.errors.join('; ')}`);
  return layout;
}

export function headCount(c) {
  return c.exits.reduce((n, e) => n + e.used, 0);
}

/** Send exactly the recorded number of people to each exit, picking those with the least extra walk. */
function assignExits(sim, c) {
  const { grid, fields } = sim.world;
  const left = c.exits.map(e => e.used);
  const people = sim.agents.map(a => {
    const d = fields.map(f => fieldDistance(grid, f, a.x, a.z));
    return { a, d };
  });
  const pairs = people.flatMap(p => p.d.map((d, i) => ({ p, i, cost: d - Math.min(...p.d.filter((_, k) => k !== i), Infinity) })));
  pairs.sort((x, y) => (Number.isFinite(x.cost) ? x.cost : 0) - (Number.isFinite(y.cost) ? y.cost : 0));
  const done = new Set();
  for (const { p, i } of pairs) {
    if (done.has(p) || !left[i]) continue;
    p.a.target = i; left[i]--; done.add(p);
  }
}

/** One drill. Returns seconds from the alarm until the last person is out. */
export function runDrill(c, { step = 'today', seed = 1, oldBodyRadius, walkingSpeed, placement } = {}) {
  const level = STEPS.indexOf(step);
  const sim = createSimulation({
    preset: caseLayout(c, placement), hazardType: 'fire', agentCount: headCount(c),
    panicLevel: PANIC_LEVEL, exitCount: c.exits.length, hazardDelay: 0, seed,
  });
  triggerHazard(sim);
  clearHazard(sim); // the alarm stays on, the hazard is gone: a drill

  const extra = createRng(seed + 1e6); // separate stream, so starting positions don't change between steps
  if (step === 'before') sim.world.scale = { ...sim.world.scale, agentRadius: oldBodyRadius };
  if (level >= 2 && c.exits.length > 1) assignExits(sim, c);
  if (level >= 3 && c.delay) {
    const order = sim.alertEndsAt - sim.time;
    for (const a of sim.agents) a.reactionDelay = Math.max(0, c.delay.seconds - order);
  }
  if (level >= 4) {
    for (const a of sim.agents) a.speed = walkingSpeed.scale * (-Math.log(1 - extra())) ** (1 / walkingSpeed.shape);
  }

  // Run until everyone is out, or the doorway has been jammed for a minute.
  let out = 0, lastExit = 0;
  while (!sim.complete && sim.time < MAX_TIME) {
    stepSimulation(sim, FIXED_DT);
    if (sim.stats.evacuated > out || sim.stats.waiting > 0) { out = sim.stats.evacuated; lastExit = sim.time; }
    if (sim.time - lastExit > JAM_SECONDS) break;
  }
  const times = sim.agents.filter(a => a.evacuated).map(a => a.evacuatedAt).sort((x, y) => x - y);
  return {
    finished: sim.complete,
    seconds: sim.complete ? times.at(-1) : null, // from the alarm to the last person out
    left: sim.agents.length - times.length,
    exits: sim.world.exits.map(e => e.evacuated),
    times,
  };
}

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const r1 = v => Math.round(v * 10) / 10;

/** Times cover the runs that finished; `finished` says how many of `runs` that was. */
function summarize(runs) {
  const t = runs.filter(r => r.finished).map(r => r.seconds);
  const jams = runs.filter(r => !r.finished);
  return {
    runs: runs.length, finished: t.length,
    mean: t.length ? r1(mean(t)) : null, min: t.length ? r1(Math.min(...t)) : null, max: t.length ? r1(Math.max(...t)) : null,
    leftBehind: jams.length ? r1(mean(jams.map(r => r.left))) : 0,
  };
}

/** Does this step change anything for this case? (One exit: nothing to split. No recorded delay: nothing to add.) */
function applies(step, c) {
  if (step === 'exits') return c.exits.length > 1;
  if (step === 'delay') return Boolean(c.delay);
  return true;
}

export function compareCase(c, { seeds, oldBodyRadius, walkingSpeed, placement, only = STEPS }) {
  const steps = {};
  let previous = null;
  for (const step of only) {
    if (previous && !applies(step, c)) { steps[step] = { ...steps[previous], same: true }; continue; }
    const runs = seeds.map(seed => runDrill(c, { step, seed, oldBodyRadius, walkingSpeed, placement }));
    steps[step] = summarize(runs);
    if (step === 'today') steps[step].exits = c.exits.map((_, i) => r1(mean(runs.map(r => r.exits[i]))));
    previous = step;
  }
  return { id: c.id, people: headCount(c), steps };
}

/**
 * Door flow, measured the way the lab did it: (N - 1) people over the time
 * between the first and last person, per metre of door width. Null if any run jams.
 */
export function doorFlow(width, { step, people = 60, ...opts }) {
  const side = Math.sqrt(people / 3.3); // the lab's starting density, 3.3 people per m2
  const room = Math.round((side + 0.8) * 10) / 10; // people start at least 0.4 m from a wall
  const c = { id: `flow-${String(width).replace('.', '-')}`, name: 'Door flow', size: [room, room], exits: [{ at: 'front', w: width, used: people }] };
  const runs = opts.seeds.map(seed => runDrill(c, { ...opts, step, seed }));
  const done = runs.filter(r => r.finished);
  const flow = done.length < runs.length ? null
    : Math.round(mean(done.map(r => (people - 1) / (r.times.at(-1) - r.times[0]) / width)) * 100) / 100;
  return { flow, finished: done.length, runs: runs.length };
}
