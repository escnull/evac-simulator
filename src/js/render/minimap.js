/** Top-down 2D minimap drawn on the HUD canvas. */
import { state } from '../core/state.js';
import { WORLD_SIZE, MINIMAP_SIZE } from '../core/constants.js';
import { HAZARD_TYPES, DEFAULT_MINIMAP_RGB } from '../config/hazardTypes.js';
import { $ } from '../utils/dom.js';

let mmCtx = null;
const ctx = () => mmCtx || (mmCtx = $('minimap').getContext('2d'));

function worldToMM(x, z) {
  const s = MINIMAP_SIZE / WORLD_SIZE;
  return { mx: (x + WORLD_SIZE/2) * s, mz: (z + WORLD_SIZE/2) * s };
}

export function drawMinimap() {
  const c = ctx();
  const st = state;
  const scale = MINIMAP_SIZE / WORLD_SIZE;

  c.fillStyle = '#030810';
  c.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

  st.buildingDefs.forEach(b => {
    const {mx, mz} = worldToMM(b.x - b.w/2, b.z - b.d/2);
    c.fillStyle = '#5533aa';
    c.fillRect(mx, mz, b.w*scale, b.d*scale);
    c.strokeStyle = '#8855ff';
    c.lineWidth = 0.5;
    c.strokeRect(mx, mz, b.w*scale, b.d*scale);
  });

  st.exits.forEach(ex => {
    const {mx, mz} = worldToMM(ex.pos.x, ex.pos.z);
    c.beginPath();
    c.arc(mx, mz, 5, 0, Math.PI*2);
    c.fillStyle = 'rgba(0,255,136,0.3)';
    c.fill();
    c.beginPath();
    c.arc(mx, mz, 3, 0, Math.PI*2);
    c.fillStyle = '#00ff88';
    c.fill();
  });

  if (st.hazardActive) {
    const {mx, mz} = worldToMM(st.hazardPos.x, st.hazardPos.z);
    const rgb = HAZARD_TYPES[st.hazardType]?.minimapRGB ?? DEFAULT_MINIMAP_RGB;
    c.beginPath();
    c.arc(mx, mz, st.hazardRadius * scale, 0, Math.PI*2);
    c.fillStyle = `rgba(${rgb},0.25)`;
    c.fill();
    c.strokeStyle = `rgba(${rgb},0.8)`;
    c.lineWidth = 1.5;
    c.stroke();
  }

  st.agents.forEach(a => {
    if (a.evacuated) return;
    const {mx, mz} = worldToMM(a.pos.x, a.pos.z);
    c.beginPath();
    c.arc(mx, mz, 1.5, 0, Math.PI*2);
    if (a.casualty) c.fillStyle = '#ff2d2d';
    else if (a.inDanger) c.fillStyle = '#ff7b00';
    else if (a.moving) c.fillStyle = '#00c8ff';
    else c.fillStyle = '#8888cc';
    c.fill();
  });
}
