/**
 * Layout file format "evac-sim-layout/1": validation and playability checks.
 *
 * Any tool can produce a floor plan for EVAC SIM by writing this JSON format
 * (the import button, a future CAD converter, a Python script...). This
 * module checks a parsed file before it reaches the simulation and explains
 * every problem in plain words. The full format is documented in
 * docs/LAYOUT_FORMAT.md and as a JSON Schema in docs/layout.schema.json.
 *
 * Pure JavaScript: runs in the browser and in Node.
 */
import { WORLD_SIZE } from '../core/constants.js';
import { RESPONSE_TIMES } from '../config/occupants.js';

export const LAYOUT_FORMAT = 'evac-sim-layout/1';

const LIMITS = {
  minSize: 4, maxSize: 200,          // interior footprint, metres
  minOpening: 0.6, maxOpening: 12,   // door / exit clear width, metres
  maxItems: 2000,                    // per list
  onWall: 0.15,                      // how close an opening must be to its wall line
};

/**
 * Validate a parsed layout object.
 * @returns {{ valid: boolean, errors: string[], warnings: string[] }}
 */
export function validateLayout(data) {
  const errors = [];
  const warnings = [];
  const err = (path, msg) => errors.push(path ? `${path}: ${msg}` : msg);
  const warn = (path, msg) => warnings.push(path ? `${path}: ${msg}` : msg);

  if (!isObject(data)) return { valid: false, errors: ['The file must contain a JSON object ({ ... }).'], warnings };

  if (data.format !== LAYOUT_FORMAT) err('format', `must be "${LAYOUT_FORMAT}"${data.format ? ` (got "${data.format}")` : ''}`);
  if (data.kind !== 'interior' && data.kind !== 'site') err('kind', 'must be "interior" or "site"');
  if (typeof data.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(data.id)) err('id', 'must be lowercase letters, digits and dashes (e.g. "my-office")');
  if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 80) err('name', 'must be a non-empty string up to 80 characters');
  if (data.desc !== undefined && (typeof data.desc !== 'string' || data.desc.length > 300)) err('desc', 'must be a string up to 300 characters');
  if (data.tags !== undefined && (!Array.isArray(data.tags) || data.tags.some(t => typeof t !== 'string'))) err('tags', 'must be a list of strings');
  if (data.units !== undefined && data.units !== 'm') err('units', 'only "m" (metres) is supported');

  if (data.occupancy !== undefined && !Object.hasOwn(RESPONSE_TIMES, data.occupancy)) err('occupancy', `must be one of ${Object.keys(RESPONSE_TIMES).join(', ')}`);

  if (data.kind === 'interior') validateInterior(data, err, warn);
  if (data.kind === 'site') validateSite(data, err, warn);

  return { valid: errors.length === 0, errors, warnings };
}

function validateInterior(d, err, warn) {
  if (!isNum(d.width) || d.width < LIMITS.minSize || d.width > LIMITS.maxSize) err('width', `must be a number from ${LIMITS.minSize} to ${LIMITS.maxSize} (metres)`);
  if (!isNum(d.depth) || d.depth < LIMITS.minSize || d.depth > LIMITS.maxSize) err('depth', `must be a number from ${LIMITS.minSize} to ${LIMITS.maxSize} (metres)`);
  if (!isNum(d.width) || !isNum(d.depth)) return;
  const hw = d.width / 2, hd = d.depth / 2;
  const inside = (x, z, tol = 0.01) => Math.abs(x) <= hw + tol && Math.abs(z) <= hd + tol;

  // Walls: axis-aligned segments inside the footprint.
  const walls = list(d, 'walls', err, { required: false });
  walls.forEach((w, i) => {
    const p = `walls[${i}]`;
    if (!Array.isArray(w) || w.length !== 4 || !w.every(isNum)) return err(p, 'must be [x1, z1, x2, z2] (four numbers)');
    const [x1, z1, x2, z2] = w;
    if (x1 !== x2 && z1 !== z2) err(p, 'must be horizontal or vertical (x1 = x2 or z1 = z2); diagonal walls are not supported yet');
    else if (Math.hypot(x2 - x1, z2 - z1) < 0.05) err(p, 'is too short (under 5 cm)');
    if (!inside(x1, z1) || !inside(x2, z2)) err(p, `lies outside the ${d.width} × ${d.depth} m footprint (x from ${-hw} to ${hw}, z from ${-hd} to ${hd})`);
  });

  // Doors: openings that should sit on a wall.
  const allWalls = [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [-hw, hd, hw, hd], [-hw, -hd, -hw, hd], ...walls.filter(w => Array.isArray(w) && w.length === 4 && w.every(isNum))];
  list(d, 'doors', err, { required: false }).forEach((o, i) => {
    const p = `doors[${i}]`;
    if (!opening(o, p, err)) return;
    if (!allWalls.some(w => onSegment(o, w))) warn(p, `at (${o.x}, ${o.z}) is not on any wall, so it has no effect`);
  });

  // Exits: openings in the outer wall.
  const exits = list(d, 'exits', err, { required: true, min: 1 });
  exits.forEach((o, i) => {
    const p = `exits[${i}]`;
    if (!opening(o, p, err)) return;
    const onOuter = Math.abs(Math.abs(o.x) - hw) < LIMITS.onWall || Math.abs(Math.abs(o.z) - hd) < LIMITS.onWall;
    if (!onOuter) err(p, `at (${o.x}, ${o.z}) must lie on the outer wall (x = ±${hw} or z = ±${hd})`);
    else if (!inside(o.x, o.z, LIMITS.onWall)) err(p, 'lies outside the footprint');
    if (o.label !== undefined && typeof o.label !== 'string') err(`${p}.label`, 'must be a string');
    checkSteps(o, p, err);
  });

  // Rooms: named rectangles where people start.
  const rooms = list(d, 'rooms', err, { required: true, min: 1 });
  rooms.forEach((r, i) => {
    const p = `rooms[${i}]`;
    if (!isObject(r)) return err(p, 'must be an object { name, rect }');
    if (typeof r.name !== 'string' || !r.name.trim()) err(`${p}.name`, 'must be a non-empty string');
    if (!Array.isArray(r.rect) || r.rect.length !== 4 || !r.rect.every(isNum)) return err(`${p}.rect`, 'must be [x1, z1, x2, z2] (four numbers)');
    const [x1, z1, x2, z2] = r.rect;
    if (Math.abs(x2 - x1) < 0.5 || Math.abs(z2 - z1) < 0.5) err(`${p}.rect`, 'is too small (under 0.5 m on a side)');
    if (!inside(x1, z1) || !inside(x2, z2)) err(`${p}.rect`, 'lies outside the footprint');
    if (r.people !== undefined && (!isNum(r.people) || r.people < 0)) err(`${p}.people`, 'must be a number ≥ 0 (relative occupancy)');
  });
  if (rooms.length && rooms.every(r => isObject(r) && r.people === 0)) err('rooms', 'at least one room needs people > 0, or nobody can be placed');

  // Furniture: boxes people walk around.
  list(d, 'furniture', err, { required: false }).forEach((f, i) => {
    const p = `furniture[${i}]`;
    if (!isObject(f)) return err(p, 'must be an object { type, x, z, w, d, h }');
    for (const k of ['x', 'z', 'w', 'd', 'h']) if (!isNum(f[k])) err(`${p}.${k}`, 'must be a number');
    if (isNum(f.w) && isNum(f.d) && (f.w <= 0 || f.d <= 0 || f.h <= 0)) err(p, 'w, d and h must be greater than 0');
    if (f.type !== undefined && typeof f.type !== 'string') err(`${p}.type`, 'must be a string');
    if (isNum(f.x) && isNum(f.z) && !inside(f.x, f.z)) warn(p, 'sits outside the building footprint');
  });
}

function validateSite(d, err) {
  const half = WORLD_SIZE / 2;
  const inWorld = (x, z) => Math.abs(x) <= half && Math.abs(z) <= half;
  list(d, 'buildings', err, { required: true }).forEach((b, i) => {
    const p = `buildings[${i}]`;
    if (!isObject(b)) return err(p, 'must be an object { x, z, w, d, h }');
    for (const k of ['x', 'z', 'w', 'd', 'h']) if (!isNum(b[k])) err(`${p}.${k}`, 'must be a number');
    if (isNum(b.x) && isNum(b.z) && !inWorld(b.x, b.z)) err(p, `must be inside the ${WORLD_SIZE} × ${WORLD_SIZE} m site`);
    if (b.color !== undefined && !(typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color))) err(`${p}.color`, 'must be a colour like "#3d2f6e"');
  });
  list(d, 'exits', err, { required: true, min: 1 }).forEach((e, i) => {
    const p = `exits[${i}]`;
    if (!isObject(e) || !isNum(e.x) || !isNum(e.z)) return err(p, 'must be an object { x, z }');
    checkSteps(e, p, err);
    if (!inWorld(e.x, e.z)) err(p, `must be inside the ${WORLD_SIZE} × ${WORLD_SIZE} m site`);
  });
}

// ── helpers ───────────────────────────────────────────────────────────────

function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }

function list(d, key, err, { required, min = 0 }) {
  const v = d[key];
  if (v === undefined) { if (required) err(key, 'is required'); return []; }
  if (!Array.isArray(v)) { err(key, 'must be a list'); return []; }
  if (v.length < min) err(key, `needs at least ${min} item${min === 1 ? '' : 's'}`);
  if (v.length > LIMITS.maxItems) { err(key, `has more than ${LIMITS.maxItems} items`); return []; }
  return v;
}

function opening(o, p, err) {
  if (!isObject(o) || !isNum(o.x) || !isNum(o.z) || !isNum(o.w)) { err(p, 'must be an object { x, z, w } with numbers'); return false; }
  if (o.w < LIMITS.minOpening || o.w > LIMITS.maxOpening) { err(`${p}.w`, `must be from ${LIMITS.minOpening} to ${LIMITS.maxOpening} m`); return false; }
  return true;
}

function checkSteps(e, p, err) {
  if (e.steps !== undefined && typeof e.steps !== 'boolean') err(`${p}.steps`, 'must be true or false');
}

function onSegment(o, [x1, z1, x2, z2]) {
  if (z1 === z2) return Math.abs(o.z - z1) < LIMITS.onWall && o.x >= Math.min(x1, x2) - 0.01 && o.x <= Math.max(x1, x2) + 0.01;
  return Math.abs(o.x - x1) < LIMITS.onWall && o.z >= Math.min(z1, z2) - 0.01 && o.z <= Math.max(z1, z2) + 0.01;
}

/** A copy of a layout suitable for saving or sharing (no app-only fields). */
export function exportLayout(layout) {
  const { source, ...clean } = layout;
  return clean;
}
