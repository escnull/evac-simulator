/** World, simulation and rendering constants shared across modules. */

/** Side length of the square world used by outdoor sites, in metres (centred on the origin). */
export const WORLD_SIZE = 60;

/**
 * Scale settings per layout kind. Interiors use a finer navigation grid and
 * smaller personal space so people fit through ~1 m doorways and queue at them.
 *
 *   navCell        navigation grid cell size (m)
 *   navMargin      clearance kept from walls/obstacles when routing (m)
 *   agentRadius    body radius used for collisions with walls and people (m); indoors it is
 *                  half the measured shoulder width of 0.40 m (see src/data/validation/cases.json)
 *   exitRadius     reaching this close to an exit zone counts as evacuated (m)
 *   separation     people closer than this push apart (m)
 *   separationK    strength of that push
 *   densityRadius  radius used for each person's local density (m)
 *   floorCell      heatmap / floor-statistics cell size (m)
 *   edgeMargin     how far inside the world edge people are kept (m)
 *   speedFactor    multiplier on walking speed
 */
export const SCALES = {
  site: {
    navCell: 0.5, navMargin: 0.6, agentRadius: 0.35, exitRadius: 2.5,
    separation: 1.4, separationK: 0.35, densityRadius: 1.4, floorCell: 1,
    edgeMargin: 1, speedFactor: 1,
  },
  interior: {
    navCell: 0.25, navMargin: 0.3, agentRadius: 0.2, exitRadius: 1.3,
    separation: 0.75, separationK: 0.2, densityRadius: 1.0, floorCell: 0.5,
    edgeMargin: 0.5, speedFactor: 0.75,
  },
};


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






/**
 * Casualty rate per simulated second, per panic level, at the hazard centre
 * (falls off linearly to 0 at the edge). The original app applied the speed
 * multiplier twice, so its effective rate ranged from 0.004 (1×) to 0.144
 * (6×); this fixed value sits in that range and no longer depends on speed.
 */
export const CASUALTY_RATE = 0.03;

/** Simulated seconds between rebuilding hazard-aware route fields while a hazard grows. */
export const REPLAN_INTERVAL = 1.0;

/** Extra cost factor for routing through (or near) the hazard zone. */
export const HAZARD_ROUTE_PENALTY = 8;

/** Simulated seconds between timeline samples (used for results export). */
export const TIMELINE_INTERVAL = 1.0;

/** Minimap canvas size in pixels (must match the <canvas id="minimap"> size). */
export const MINIMAP_SIZE = 160;

/** Simulation speed controls. */
export const SPEED_MIN = 0.5;
export const SPEED_MAX = 6;
export const SPEED_STEP = 0.5;
