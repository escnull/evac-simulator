/**
 * Turns a layout definition (an "evac-sim-layout/1" file, see
 * docs/LAYOUT_FORMAT.md) into simulation geometry.
 *
 * Output for both kinds:
 *   bounds     { minX, maxX, minZ, maxZ, width, depth }: the walkable world
 *   obstacles  [{ x, z, w, d, h, type, label? }]: axis-aligned boxes people
 *              can't enter (walls, furniture or whole buildings)
 *   rooms      [{ name, x1, z1, x2, z2, people }]: interiors only
 *   exits      [{ id, x, z, doorX, doorZ, frontX, frontZ, w, label, steps }]:
 *              (x, z) is the exit zone people walk to; (doorX, doorZ) is the
 *              opening in the wall; (frontX, frontZ) is just inside it
 */
import { WORLD_SIZE } from '../core/constants.js';

/** Wall thickness in metres. */
export const WALL_THICKNESS = 0.2;
/** Rendered wall height (kept below ceiling height so the plan stays readable). */
export const WALL_HEIGHT = 2.4;
/** Open ground left around a building so people can step outside. */
export const OUTSIDE_MARGIN = 5;
/** How far outside an exit door its exit zone sits. */
const EXIT_OFFSET = 1.6;
/** How far inside an exit door people stand when they reach it. */
const DOOR_FRONT = 0.7;

export function buildLayout(def) {
  return def.kind === 'interior' ? buildInterior(def) : buildSite(def);
}

// ── Outdoor sites ──────────────────────────────────────────────────────────

function buildSite(def) {
  const half = WORLD_SIZE / 2;
  return {
    kind: 'site',
    bounds: makeBounds(-half, half, -half, half),
    footprint: null,
    obstacles: def.buildings.map(b => ({ ...b, color: parseColor(b.color), type: 'building' })),
    rooms: [],
    exits: def.exits.map((e, id) => ({ id, x: e.x, z: e.z, doorX: e.x, doorZ: e.z, frontX: e.x, frontZ: e.z, w: 0, steps: !!e.steps, label: e.label ?? `Exit ${id + 1}` })),
  };
}

// ── Building interiors ─────────────────────────────────────────────────────

function buildInterior(def) {
  const hw = def.width / 2, hd = def.depth / 2;
  const t = WALL_THICKNESS;

  const outer = [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [-hw, hd, hw, hd], [-hw, -hd, -hw, hd]];
  const openings = [...def.doors, ...def.exits];
  const obstacles = [];

  for (const seg of [...outer, ...def.walls]) {
    // Extend by half a thickness at both ends so walls meet cleanly at corners,
    // then cut the door openings (so doors keep their full clear width).
    for (const piece of cutOpenings(extend(seg, t / 2), openings)) obstacles.push(wallBox(piece, t));
  }
  for (const f of def.furniture ?? []) obstacles.push({ ...f });

  const exits = def.exits.map((e, id) => {
    const [nx, nz] = outwardNormal(e, hw, hd);
    return {
      id,
      x: e.x + nx * EXIT_OFFSET, z: e.z + nz * EXIT_OFFSET,
      doorX: e.x, doorZ: e.z, w: e.w,
      frontX: e.x - nx * DOOR_FRONT, frontZ: e.z - nz * DOOR_FRONT,
      steps: !!e.steps,
      label: e.label ?? `Exit ${id + 1}`,
    };
  });

  const rooms = def.rooms.map(r => {
    const [x1, z1, x2, z2] = r.rect;
    return { name: r.name, x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2), people: r.people ?? 1 };
  });

  return {
    kind: 'interior',
    bounds: makeBounds(-hw - OUTSIDE_MARGIN, hw + OUTSIDE_MARGIN, -hd - OUTSIDE_MARGIN, hd + OUTSIDE_MARGIN),
    footprint: { minX: -hw, maxX: hw, minZ: -hd, maxZ: hd },
    obstacles,
    rooms,
    exits,
  };
}

/** "#rrggbb" (as stored in layout files) → 0xRRGGBB, or undefined. */
function parseColor(c) {
  if (typeof c === 'number') return c;
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) : undefined;
}

function makeBounds(minX, maxX, minZ, maxZ) {
  return { minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ };
}

/** Split an axis-aligned wall segment around any openings that lie on it. */
export function cutOpenings([x1, z1, x2, z2], openings) {
  const horizontal = Math.abs(z1 - z2) < 1e-6;
  const line = horizontal ? z1 : x1;
  let lo = horizontal ? Math.min(x1, x2) : Math.min(z1, z2);
  const hi = horizontal ? Math.max(x1, x2) : Math.max(z1, z2);

  const cuts = openings
    .filter(o => Math.abs((horizontal ? o.z : o.x) - line) < WALL_THICKNESS)
    .map(o => {
      const c = horizontal ? o.x : o.z;
      return [c - o.w / 2, c + o.w / 2];
    })
    .filter(([a, b]) => b > lo && a < hi)
    .sort((a, b) => a[0] - b[0]);

  const pieces = [];
  for (const [a, b] of cuts) {
    if (a > lo + 0.05) pieces.push([lo, a]);
    lo = Math.max(lo, b);
  }
  if (hi > lo + 0.05) pieces.push([lo, hi]);
  return pieces.map(([a, b]) => (horizontal ? [a, line, b, line] : [line, a, line, b]));
}

/** The shut door filling an exit's opening. */
export function doorBox(e) {
  const inEastWestWall = Math.abs(e.x - e.doorX) > Math.abs(e.z - e.doorZ);
  return {
    x: e.doorX, z: e.doorZ,
    w: inEastWestWall ? WALL_THICKNESS : e.w,
    d: inEastWestWall ? e.w : WALL_THICKNESS,
    h: WALL_HEIGHT * 0.9,
    type: 'door',
  };
}

function extend([x1, z1, x2, z2], e) {
  if (Math.abs(z1 - z2) < 1e-6) return [Math.min(x1, x2) - e, z1, Math.max(x1, x2) + e, z2];
  return [x1, Math.min(z1, z2) - e, x2, Math.max(z1, z2) + e];
}

function wallBox([x1, z1, x2, z2], t) {
  const horizontal = Math.abs(z1 - z2) < 1e-6;
  const len = horizontal ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
  return {
    x: (x1 + x2) / 2,
    z: (z1 + z2) / 2,
    w: horizontal ? len : t,
    d: horizontal ? t : len,
    h: WALL_HEIGHT,
    type: 'wall',
  };
}

/** Unit vector pointing out of the building from an exit door on the outer wall. */
function outwardNormal(e, hw, hd) {
  const dists = [[Math.abs(e.x - hw), 1, 0], [Math.abs(e.x + hw), -1, 0], [Math.abs(e.z - hd), 0, 1], [Math.abs(e.z + hd), 0, -1]];
  dists.sort((a, b) => a[0] - b[0]);
  return [dists[0][1], dists[0][2]];
}
