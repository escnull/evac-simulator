/** World, simulation and rendering constants shared across modules. */

/** Side length of the square world, in world units (centred on the origin). */
export const WORLD_SIZE = 60;

/** Agents are kept this far inside the world edge. */
export const WORLD_MARGIN = 1;

/** Terrain plane subdivisions per side (the height grid has TERRAIN_GRID + 1 samples per side). */
export const TERRAIN_GRID = 80;

/** Fixed simulation step, in simulated seconds. Results do not depend on frame rate. */
export const FIXED_DT = 1 / 60;

/** Upper bound on simulation steps per rendered frame (protects slow devices). */
export const MAX_STEPS_PER_FRAME = 40;

/** Longest real frame time fed into the simulation, in seconds. */
export const MAX_FRAME_TIME = 0.1;

/** Simulated seconds between a hazard being triggered and the evacuation order. */
export const ALERT_DURATION = 0.8;

/** Navigation grid cell size in world units. */
export const NAV_CELL = 0.5;

/** Clearance kept between building walls and the navigable area. */
export const NAV_MARGIN = 0.6;

/** Agent collision radius against buildings. */
export const AGENT_RADIUS = 0.35;

/** Agents within this distance of an exit centre are evacuated. */
export const EXIT_RADIUS = 2.5;

/** Agents within this distance of each other push apart. */
export const SEPARATION_DIST = 1.4;

/**
 * Casualty rate per simulated second, per panic level, at the hazard centre
 * (falls off linearly to 0 at the edge). The original app applied the speed
 * multiplier twice, so its effective rate ranged from 0.004 (1×) to 0.144
 * (6×); this fixed value sits in that range and no longer depends on speed.
 */
export const CASUALTY_RATE = 0.03;

/** Simulated seconds between rebuilding hazard-aware route fields while a hazard grows. */
export const REPLAN_INTERVAL = 1.0;

/** Extra cost factor for routing through (or near) an active hazard. */
export const HAZARD_ROUTE_PENALTY = 8;

/** Simulated seconds between timeline samples (used for results export). */
export const TIMELINE_INTERVAL = 1.0;

/** Minimap canvas size in pixels (must match the <canvas id="minimap"> size). */
export const MINIMAP_SIZE = 160;

/** Simulation speed controls. */
export const SPEED_MIN = 0.5;
export const SPEED_MAX = 6;
export const SPEED_STEP = 0.5;
