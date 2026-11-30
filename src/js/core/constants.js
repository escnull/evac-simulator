/** World and rendering constants shared across modules. */

/** Side length of the square world, in world units (centred on the origin). */
export const WORLD_SIZE = 60;

/** Terrain plane subdivisions per side. */
export const TERRAIN_GRID = 80;

/** Minimap canvas size in pixels (must match the <canvas id="minimap"> size). */
export const MINIMAP_SIZE = 160;

/** Agent colours by state (also used by the HUD legend). */
export const AGENT_COLORS = {
  idle:     0x8888cc,
  moving:   0x00c8ff,
  danger:   0xff7b00,
  casualty: 0xff2d2d,
};
