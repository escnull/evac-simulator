/** Overhead plan view drawn on the HUD canvas: layout, hazard zone and people. */
import { agentState } from '../sim/agents.js';
import { drawPlan, fitTransform } from './planDrawing.js';

let base = null; // cached static plan (redrawn when the run or theme changes)

export function drawMinimap(canvas, sim, theme, hazardCanvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const world = sim.world;
  const t = fitTransform(world.bounds, W, H, 3);
  const c = theme.minimap;

  if (!base || base.sim !== sim || base.theme !== theme) {
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    drawPlan(off.getContext('2d'), W, H, world, {
      bg: c.bg, floor: c.floor, wall: c.wall, furniture: c.furniture, fill: c.building, stroke: c.buildingStroke, exit: c.exit, exitClosed: c.exitClosed,
    }, { t, exitRadius: world.scale.exitRadius });
    base = { sim, theme, canvas: off };
  }
  ctx.drawImage(base.canvas, 0, 0);

  // Hazard zone (the same texture the 3D view draws on the floor)
  if (sim.hazard.active && hazardCanvas) {
    const b = world.bounds;
    ctx.globalAlpha = 0.85;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(hazardCanvas, t.x(b.minX), t.y(b.minZ), b.width * t.s, b.depth * t.s);
    ctx.globalAlpha = 1;
  }

  const r = Math.max(1.2, Math.min(2, world.scale.agentRadius * t.s * 1.4));
  for (const a of sim.agents) {
    const st = agentState(a, sim);
    if (st === 'evacuated') continue;
    ctx.beginPath();
    ctx.arc(t.x(a.x), t.y(a.z), r, 0, Math.PI * 2);
    ctx.fillStyle = c.agents[st];
    ctx.fill();
  }
}
