/** Blueprint-style 2D previews shown on the setup screen's preset cards. */
import { state } from '../core/state.js';
import { WORLD_SIZE } from '../core/constants.js';

/** Draw `preset`'s buildings and (currently selected number of) exits onto `canvas`. */
export function buildPreviewCanvas(preset, canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = '#030810';
  ctx.fillRect(0,0,W,H);

  function toC(x,z) {
    return { cx: (x + WORLD_SIZE/2) / WORLD_SIZE * W, cy: (z + WORLD_SIZE/2) / WORLD_SIZE * H };
  }

  // Buildings
  preset.buildings.forEach(b => {
    const {cx,cy} = toC(b.x - b.w/2, b.z - b.d/2);
    const bw = b.w/WORLD_SIZE*W, bh = b.d/WORLD_SIZE*H;
    ctx.fillStyle = 'rgba(80,60,160,0.5)';
    ctx.fillRect(cx,cy,bw,bh);
    ctx.strokeStyle = 'rgba(136,85,255,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx,cy,bw,bh);
  });

  // Exits
  const numExits = Math.min(state.configExits, preset.defaultExits.length);
  preset.defaultExits.slice(0, numExits).forEach(e => {
    const {cx,cy} = toC(e.x, e.z);
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI*2);
    ctx.fillStyle = '#00ff88';
    ctx.fill();
  });
}
