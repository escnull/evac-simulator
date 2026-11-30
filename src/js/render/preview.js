/** Blueprint-style 2D previews shown on the setup screen's preset cards. */
import { WORLD_SIZE } from '../core/constants.js';

/** Draw `preset`'s buildings and its first `exitCount` exits onto `canvas`. */
export function drawPreview(canvas, preset, exitCount, theme) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const t = theme.preview;
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);

  const toX = x => (x + WORLD_SIZE/2) / WORLD_SIZE * W;
  const toY = z => (z + WORLD_SIZE/2) / WORLD_SIZE * H;

  // Faint 5 m grid, like a site plan.
  ctx.strokeStyle = t.stroke;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 1;
  for (let v = -WORLD_SIZE/2; v <= WORLD_SIZE/2; v += 5) {
    ctx.beginPath(); ctx.moveTo(toX(v) + 0.5, 0); ctx.lineTo(toX(v) + 0.5, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, toY(v) + 0.5); ctx.lineTo(W, toY(v) + 0.5); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const b of preset.buildings) {
    const x = toX(b.x - b.w/2), y = toY(b.z - b.d/2);
    const bw = b.w / WORLD_SIZE * W, bh = b.d / WORLD_SIZE * H;
    ctx.fillStyle = t.fill;
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = t.stroke;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, bw, bh);
  }

  const n = Math.min(exitCount, preset.defaultExits.length);
  for (const e of preset.defaultExits.slice(0, n)) {
    ctx.beginPath();
    ctx.arc(toX(e.x), toY(e.z), 5, 0, Math.PI*2);
    ctx.fillStyle = t.exit;
    ctx.fill();
  }
}
