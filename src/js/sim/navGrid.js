/**
 * Navigation grid and distance fields.
 *
 * The world is divided into square cells. Cells inside an obstacle (wall,
 * furniture or building, plus a clearance margin) or near the world edge are
 * blocked. A Dijkstra search over the open cells gives every cell its walking
 * distance to a target:
 *
 *   - route fields: distance to each exit. People step toward the
 *     lowest-distance neighbour cell, so they follow the shortest path around
 *     walls and through doors and can't get trapped in dead ends.
 *   - the hazard field: distance from the hazard's origin. The hazard covers
 *     cells closer than its radius, so it spreads through doors and corridors
 *     rather than through walls.
 */
import { HAZARD_ROUTE_PENALTY } from '../core/constants.js';

const SQRT2 = Math.SQRT2;
const NEIGHBOURS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

/**
 * @param bounds     { minX, maxX, minZ, maxZ, width, depth }
 * @param obstacles  [{ x, z, w, d }]
 * @param opts       { cell, margin, edgeMargin }
 */
export function createNavGrid(bounds, obstacles, { cell, margin, edgeMargin }) {
  const cols = Math.ceil(bounds.width / cell);
  const rows = Math.ceil(bounds.depth / cell);
  const n = cols * rows;
  const blocked = new Uint8Array(n);
  const cx = new Float32Array(n), cz = new Float32Array(n);

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const c = j * cols + i;
      const x = bounds.minX + (i + 0.5) * cell;
      const z = bounds.minZ + (j + 0.5) * cell;
      cx[c] = x; cz[c] = z;
      let b = x < bounds.minX + edgeMargin || x > bounds.maxX - edgeMargin
           || z < bounds.minZ + edgeMargin || z > bounds.maxZ - edgeMargin;
      for (let k = 0; !b && k < obstacles.length; k++) {
        const o = obstacles[k];
        b = Math.abs(x - o.x) < o.w / 2 + margin && Math.abs(z - o.z) < o.d / 2 + margin;
      }
      blocked[c] = b ? 1 : 0;
    }
  }

  return {
    cols, rows, cell, blocked, cx, cz,
    /** Cell index containing world point (x, z), clamped to the grid. */
    cellOf(x, z) {
      const i = Math.min(cols - 1, Math.max(0, Math.floor((x - bounds.minX) / cell)));
      const j = Math.min(rows - 1, Math.max(0, Math.floor((z - bounds.minZ) / cell)));
      return j * cols + i;
    },
    centerOf(c) {
      return { x: cx[c], z: cz[c] };
    },
  };
}

/**
 * Dijkstra from a set of seed cells over open cells.
 * @param costFactor optional (cell) => multiplier ≥ 1 for stepping into a cell
 * @returns Float64Array of distances (Infinity = unreachable)
 */
export function distanceField(grid, seeds, costFactor = null) {
  const { cols, rows, blocked, cell } = grid;
  // Float64 so stored distances compare exactly with the priorities in the heap.
  const dist = new Float64Array(cols * rows).fill(Infinity);
  const heap = new MinHeap();
  for (const c of seeds) {
    if (blocked[c] || dist[c] === 0) continue;
    dist[c] = 0;
    heap.push(c, 0);
  }
  while (heap.size) {
    const d = heap.peekPriority();
    const c = heap.pop();
    if (d > dist[c]) continue;
    const i = c % cols, j = (c - i) / cols;
    for (let k = 0; k < 8; k++) {
      const di = NEIGHBOURS[k][0], dj = NEIGHBOURS[k][1];
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      const nb = nj * cols + ni;
      if (blocked[nb]) continue;
      // No corner cutting: diagonal moves need both orthogonal cells open.
      if (di && dj && (blocked[j * cols + ni] || blocked[nj * cols + i])) continue;
      let step = NEIGHBOURS[k][2] * cell;
      if (costFactor) step *= costFactor(nb);
      const nd = d + step;
      if (nd < dist[nb]) { dist[nb] = nd; heap.push(nb, nd); }
    }
  }
  return dist;
}

/** Open cells whose centres lie within `radius` of (x, z). */
export function cellsWithin(grid, x, z, radius) {
  const { cols, rows, cell, blocked, cx, cz } = grid;
  const c0 = grid.cellOf(x, z);
  const i0 = c0 % cols, j0 = (c0 - i0) / cols;
  const r = Math.ceil(radius / cell) + 1;
  const out = [];
  for (let j = Math.max(0, j0 - r); j <= Math.min(rows - 1, j0 + r); j++) {
    for (let i = Math.max(0, i0 - r); i <= Math.min(cols - 1, i0 + r); i++) {
      const c = j * cols + i;
      if (!blocked[c] && Math.hypot(cx[c] - x, cz[c] - z) <= radius) out.push(c);
    }
  }
  return out;
}

/**
 * Route field to one exit zone, optionally steering wide of the hazard.
 * @param hazard  { field, radius } or null
 */
export function computeRouteField(grid, exit, exitRadius, hazard = null) {
  let seeds = cellsWithin(grid, exit.x, exit.z, exitRadius);
  if (!seeds.length) seeds = [nearestOpenCell(grid, exit.x, exit.z)];
  let cost = null;
  if (hazard && hazard.radius > 0) {
    const reach = hazard.radius * 1.3 + 1;
    cost = c => {
      const hd = hazard.field[c];
      return hd < reach ? 1 + HAZARD_ROUTE_PENALTY * (1 - hd / reach) : 1;
    };
  }
  return distanceField(grid, seeds, cost);
}

/** Nearest open cell to (x, z), searching outward ring by ring. */
export function nearestOpenCell(grid, x, z) {
  const { cols, rows, blocked } = grid;
  const c0 = grid.cellOf(x, z);
  if (!blocked[c0]) return c0;
  const i0 = c0 % cols, j0 = (c0 - i0) / cols;
  for (let r = 1; r < Math.max(cols, rows); r++) {
    let best = -1, bestD = Infinity;
    for (let j = j0 - r; j <= j0 + r; j++) {
      for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
        const c = j * cols + i;
        if (blocked[c]) continue;
        const d = Math.hypot(grid.cx[c] - x, grid.cz[c] - z);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    if (best >= 0) return best;
  }
  return c0;
}

/**
 * Direction to move from (x, z) to follow `field` downhill.
 * @returns {{x:number,z:number}|null} unit vector, or null if no route exists
 */
export function routeDirection(grid, field, x, z) {
  const { cols, rows, blocked } = grid;
  const c = grid.cellOf(x, z);
  const i = c % cols, j = (c - i) / cols;
  let best = -1, bestD = blocked[c] ? Infinity : field[c];
  for (const [di, dj] of NEIGHBOURS) {
    const ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
    const n = nj * cols + ni;
    if (field[n] < bestD) { bestD = field[n]; best = n; }
  }
  if (best < 0) {
    if (!Number.isFinite(field[c])) return null;
    best = c;
  }
  const dx = grid.cx[best] - x, dz = grid.cz[best] - z;
  const len = Math.hypot(dx, dz);
  return len > 1e-6 ? { x: dx / len, z: dz / len } : null;
}

/** Smallest field distance from (x, z): its own cell, or a neighbour plus the step. */
export function fieldDistance(grid, field, x, z) {
  const { cols, rows, cell } = grid;
  const c = grid.cellOf(x, z);
  let best = field[c];
  const i = c % cols, j = (c - i) / cols;
  for (const [di, dj, cost] of NEIGHBOURS) {
    const ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
    best = Math.min(best, field[nj * cols + ni] + cost * cell);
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
