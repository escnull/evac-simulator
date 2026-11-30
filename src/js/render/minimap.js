/** Top-down 2D minimap drawn on the HUD canvas. */
import { WORLD_SIZE, MINIMAP_SIZE } from '../core/constants.js';
import { HAZARD_TYPES, DEFAULT_MINIMAP_RGB } from '../config/hazardTypes.js';
import { agentState } from '../sim/agents.js';

const SCALE = MINIMAP_SIZE / WORLD_SIZE;
const toMM = v => (v + WORLD_SIZE / 2) * SCALE;

export function drawMinimap(canvas, sim, theme) {
  const c = canvas.getContext('2d');
  const t = theme.minimap;

  c.fillStyle = t.bg;
  c.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

  for (const b of sim.world.buildings) {
    const x = toMM(b.x - b.w/2), z = toMM(b.z - b.d/2);
    c.fillStyle = t.building;
    c.fillRect(x, z, b.w * SCALE, b.d * SCALE);
    c.strokeStyle = t.buildingStroke;
    c.lineWidth = 0.5;
    c.strokeRect(x, z, b.w * SCALE, b.d * SCALE);
  }

  for (const ex of sim.world.exits) {
    c.beginPath(); c.arc(toMM(ex.x), toMM(ex.z), 5, 0, Math.PI*2);
    c.fillStyle = t.exitGlow; c.fill();
    c.beginPath(); c.arc(toMM(ex.x), toMM(ex.z), 3, 0, Math.PI*2);
    c.fillStyle = t.exit; c.fill();
  }

  const hz = sim.hazard;
  if (hz.active) {
    const rgb = HAZARD_TYPES[hz.type]?.minimapRGB ?? DEFAULT_MINIMAP_RGB;
    c.beginPath();
    c.arc(toMM(hz.x), toMM(hz.z), hz.radius * SCALE, 0, Math.PI*2);
    c.fillStyle = `rgba(${rgb},0.25)`; c.fill();
    c.strokeStyle = `rgba(${rgb},0.8)`; c.lineWidth = 1.5; c.stroke();
  }

  for (const a of sim.agents) {
    const st = agentState(a);
    if (st === 'evacuated') continue;
    c.beginPath();
    c.arc(toMM(a.x), toMM(a.z), 1.5, 0, Math.PI*2);
    c.fillStyle = t.agents[st];
    c.fill();
  }
}
