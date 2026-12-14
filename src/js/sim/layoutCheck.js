/**
 * Playability check for a valid layout: builds the world once and reports
 * problems the format check can't see, such as a room with no doorway or an
 * exit nobody can reach.
 */
import { createWorld, canReachExit } from './world.js';
import { fieldDistance } from './navGrid.js';

/**
 * @param layout  a layout that passed validateLayout()
 * @returns {{ warnings: string[], stats: { cells: number, openCells: number } }}
 */
export function checkLayoutPlayable(layout) {
  const warnings = [];
  const world = createWorld(layout, 99); // open every exit
  const { grid } = world;

  for (const r of world.rooms) {
    if (r.people <= 0) continue;
    let open = 0, reachable = 0;
    for (let x = r.x1 + 0.25; x < r.x2; x += 0.5) {
      for (let z = r.z1 + 0.25; z < r.z2; z += 0.5) {
        if (grid.blocked[grid.cellOf(x, z)]) continue;
        open++;
        if (canReachExit(world, x, z)) reachable++;
      }
    }
    if (!open) warnings.push(`"${r.name}" has no free floor space (it is filled by walls or furniture).`);
    else if (!reachable) warnings.push(`Nobody in "${r.name}" can reach an exit. Check that it has a door at least 0.9 m wide.`);
  }

  world.exits.forEach((e, i) => {
    const reachableFrom = world.fields[i];
    const anyRoom = world.rooms.some(r => Number.isFinite(fieldDistance(grid, reachableFrom, (r.x1 + r.x2) / 2, (r.z1 + r.z2) / 2)));
    if (world.rooms.length && !anyRoom) warnings.push(`${e.label} can't be reached from any room centre. Is the doorway blocked?`);
  });

  const openCells = grid.blocked.reduce((n, b) => n + (b ? 0 : 1), 0);
  return { warnings, stats: { cells: grid.blocked.length, openCells } };
}
