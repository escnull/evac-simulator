/**
 * Navigation grid and route fields.
 *
 * The world is divided into square cells. Cells inside a building footprint
 * (plus a clearance margin) or outside the world edge are blocked. For each
 * exit, a Dijkstra search from the exit gives every open cell its walking
 * distance to that exit: a "route field". An agent moves toward its
 * lowest-distance neighbour cell, so it follows the shortest path around
 * buildings and can't get trapped in dead ends.
 *
 * Route fields can include a hazard penalty, so paths bend away from an
 * active hazard instead of passing through it.
 */
import { WORLD_SIZE, WORLD_MARGIN, NAV_CELL, NAV_MARGIN, EXIT_RADIUS, HAZARD_ROUTE_PENALTY } from '../core/constants.js';

const SQRT2 = Math.SQRT2;
const NEIGHBOURS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

/**
 * Build the blocked/open grid for a set of building footprints.
 * @param {{x:number,z:number,w:number,d:number}[]} buildings
 */
export function createNavGrid(buildings) {
  const cols = Math.round(WORLD_SIZE / NAV_CELL);
  const half = WORLD_SIZE / 2;
  const blocked = new Uint8Array(cols * cols);
  const edge = half - WORLD_MARGIN;

  for (let j = 0; j < cols; j++) {
    for (let i = 0; i < cols; i++) {
      const x = -half + (i + 0.5) * NAV_CELL;
      const z = -half + (j + 0.5) * NAV_CELL;
      let b = Math.abs(x) > edge || Math.abs(z) > edge;
      for (let k = 0; !b && k < buildings.length; k++) {
        const bd = buildings[k];
        b = Math.abs(x - bd.x) < bd.w / 2 + NAV_MARGIN && Math.abs(z - bd.z) < bd.d / 2 + NAV_MARGIN;
      }
      blocked[j * cols + i] = b ? 1 : 0;
    }
  }

  // Precomputed cell-centre coordinates (avoid allocations in hot loops).
  const cx = new Float32Array(cols * cols), cz = new Float32Array(cols * cols);
  for (let c = 0; c < cols * cols; c++) {
    const i = c % cols, j = (c - i) / cols;
    cx[c] = -half + (i + 0.5) * NAV_CELL;
    cz[c] = -half + (j + 0.5) * NAV_CELL;
  }

  return {
    cols,
    blocked,
    cx, cz,
    /** Cell index containing world point (x, z), clamped to the grid. */
    cellOf(x, z) {
      const i = Math.min(cols - 1, Math.max(0, Math.floor((x + half) / NAV_CELL)));
      const j = Math.min(cols - 1, Math.max(0, Math.floor((z + half) / NAV_CELL)));
      return j * cols + i;
    },
    /** World coordinates of a cell's centre. */
    centerOf(cell) {
      const i = cell % cols, j = (cell - i) / cols;
      return { x: -half + (i + 0.5) * NAV_CELL, z: -half + (j + 0.5) * NAV_CELL };
    },
  };
}

/**
 * Compute a route field to one exit.
 * @param grid    from createNavGrid
 * @param exit    {x, z}
 * @param hazard  optional {x, z, radius}: cells within 1.3× radius cost extra
 * @returns {Float64Array} walking distance per cell (Infinity = unreachable)
 */
export function computeRouteField(grid, exit, hazard = null) {
  const { cols, blocked, cx, cz } = grid;
  // Float64 so stored distances compare exactly with the priorities in the heap.
  const dist = new Float64Array(cols * cols).fill(Infinity);
  const heap = new MinHeap();

  // Seed: every open cell within the exit zone has distance 0.
  const r = Math.ceil(EXIT_RADIUS / NAV_CELL);
  const ec = grid.cellOf(exit.x, exit.z);
  const ei = ec % cols, ej = (ec - ei) / cols;
  for (let dj = -r; dj <= r; dj++) {
    for (let di = -r; di <= r; di++) {
      const i = ei + di, j = ej + dj;
      if (i < 0 || j < 0 || i >= cols || j >= cols) continue;
      const c = j * cols + i;
      if (blocked[c] || Math.hypot(cx[c] - exit.x, cz[c] - exit.z) > EXIT_RADIUS) continue;
      dist[c] = 0;
      heap.push(c, 0);
    }
  }

  const hazardR = hazard ? hazard.radius * 1.3 + 1 : 0;

  while (heap.size) {
    const d = heap.peekPriority();
    const c = heap.pop();
    if (d > dist[c]) continue;
    const i = c % cols, j = (c - i) / cols;
    for (let k = 0; k < 8; k++) {
      const di = NEIGHBOURS[k][0], dj = NEIGHBOURS[k][1], cost = NEIGHBOURS[k][2];
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= cols) continue;
      const n = nj * cols + ni;
      if (blocked[n]) continue;
      // No corner cutting: diagonal moves need both orthogonal cells open.
      if (di && dj && (blocked[j * cols + ni] || blocked[nj * cols + i])) continue;
      let step = cost * NAV_CELL;
      if (hazard) {
        const hd = Math.hypot(cx[n] - hazard.x, cz[n] - hazard.z);
        if (hd < hazardR) step *= 1 + HAZARD_ROUTE_PENALTY * (1 - hd / hazardR);
      }
      const nd = d + step;
      if (nd < dist[n]) { dist[n] = nd; heap.push(n, nd); }
    }
  }
  return dist;
}

/**
 * Direction to move from (x, z) to follow `field` downhill.
 * @returns {{x:number,z:number}|null} unit vector, or null if no route exists
 */
export function routeDirection(grid, field, x, z) {
  const { cols, blocked } = grid;
  const c = grid.cellOf(x, z);
  const i = c % cols, j = (c - i) / cols;
  let best = -1, bestD = blocked[c] ? Infinity : field[c];
  for (const [di, dj] of NEIGHBOURS) {
    const ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= cols || nj >= cols) continue;
    const n = nj * cols + ni;
    if (field[n] < bestD) { bestD = field[n]; best = n; }
  }
  if (best < 0) {
    // Already in the lowest cell (or no neighbour is reachable): head for its centre.
    if (!Number.isFinite(field[c])) return null;
    best = c;
  }
  const p = grid.centerOf(best);
  const dx = p.x - x, dz = p.z - z;
  const len = Math.hypot(dx, dz);
  return len > 1e-6 ? { x: dx / len, z: dz / len } : null;
}

/** Smallest route distance from (x, z) in `field` (its own cell or a neighbour). */
export function routeDistance(grid, field, x, z) {
  const { cols } = grid;
  const c = grid.cellOf(x, z);
  let best = field[c];
  const i = c % cols, j = (c - i) / cols;
  for (const [di, dj, cost] of NEIGHBOURS) {
    const ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= cols || nj >= cols) continue;
    best = Math.min(best, field[nj * cols + ni] + cost * NAV_CELL);
  }
  return best;
}

/** Minimal binary min-heap of items with numeric priorities. */
class MinHeap {
  constructor() { this.items = []; this.prios = []; }
  get size() { return this.items.length; }
  peekPriority() { return this.prios[0]; }
  push(item, prio) {
    const it = this.items, pr = this.prios;
    let k = it.length;
    it.push(item); pr.push(prio);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (pr[p] <= prio) break;
      it[k] = it[p]; pr[k] = pr[p]; k = p;
    }
    it[k] = item; pr[k] = prio;
  }
  pop() {
    const it = this.items, pr = this.prios;
    const top = it[0];
    const lastI = it.pop(), lastP = pr.pop();
    const n = it.length;
    if (n) {
      let k = 0;
      for (;;) {
        let ch = 2 * k + 1;
        if (ch >= n) break;
        if (ch + 1 < n && pr[ch + 1] < pr[ch]) ch++;
        if (pr[ch] >= lastP) break;
        it[k] = it[ch]; pr[k] = pr[ch]; k = ch;
      }
      it[k] = lastI; pr[k] = lastP;
    }
    return top;
  }
}
