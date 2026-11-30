/**
 * Shared mutable simulation state.
 *
 * The original single-file app kept all of this in top-level `let` variables.
 * It now lives on one object so that every module reads and writes the same
 * values. Field names mirror the original variable names.
 */
import { PRESETS } from '../config/presets.js';

export const state = {
  // ── Setup-screen selections ─────────────────────────────────
  selectedPreset: PRESETS[0],
  selectedHazard: 'fire',
  configAgents: 60,
  configPanic: 3,
  configExits: 3,
  configDelay: 0,

  // ── Parameters of the current run (copied from setup on launch) ──
  agentCount: 60,
  panicLevel: 3,
  exitCount: 3,
  hazardType: 'fire',
  autoHazardDelay: 0,
  autoHazardTimer: null,

  // ── Three.js objects ────────────────────────────────────────
  renderer: null,
  scene: null,
  camera: null,
  terrain: null,
  terrainGeo: null,
  /** Terrain vertex samples: [{x, z, h}] */
  heightMap: [],

  // ── World ───────────────────────────────────────────────────
  /** Building definitions from the selected preset (used for collision). */
  buildingDefs: [],
  /** Building meshes plus their definitions. */
  buildings: [],
  /** Active exits: [{pos: Vector3, mesh, ring}] */
  exits: [],
  agents: [],
  agentGeo: null,

  // ── Hazard ──────────────────────────────────────────────────
  hazardMesh: null,
  hazardMat: null,
  /** Fire/explosion embers or gas puffs orbiting the hazard. */
  hazardParticles: [],
  hazardActive: false,
  hazardPos: null,
  hazardRadius: 0,
  hazardTarget: 10,
  hazardGrowthRate: 1.0,

  // ── Clock and status ────────────────────────────────────────
  simRunning: true,
  simSpeed: 1,
  simTime: 0,
  /** 'standby' → 'alert' → 'evacuating' → 'done' */
  simPhase: 'standby',
  simComplete: false,
  animRunning: false,
  lastTime: performance.now(),
  fireAnimT: 0,
  exitPulseT: 0,

  // ── Counters ────────────────────────────────────────────────
  evacuatedCount: 0,
  casualtyCount: 0,
  lastEvacLogged: 0,
  lastCasLogged: 0,

  // ── Orbit camera ────────────────────────────────────────────
  camTheta: 0,
  camPhi: Math.PI / 4,
  camRadius: 55,
  isDragging: false,
  lastMouse: {},
};
