/** Text labels in the 3D scene (building names, exit signs) as camera-facing sprites. */

/**
 * @param text
 * @param style  { bg, fg, border }
 * @param height label height in world units
 */
export function createLabel(text, style, height = 0.9) {
  const scale = 4; // texture pixels per CSS pixel, for crisp text
  const font = `600 ${13 * scale}px Inter, "Segoe UI", system-ui, sans-serif`;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  const padX = 8 * scale, padY = 5 * scale;
  const w = Math.ceil(ctx.measureText(text).width) + padX * 2;
  const h = 13 * scale + padY * 2;
  c.width = w; c.height = h;

  ctx.font = font;
  const r = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.quadraticCurveTo(w, 0, w, r);
  ctx.lineTo(w, h - r); ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(r, h); ctx.quadraticCurveTo(0, h, 0, h - r);
  ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.fillStyle = style.bg; ctx.fill();
  ctx.lineWidth = scale; ctx.strokeStyle = style.border; ctx.stroke();
  ctx.fillStyle = style.fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, padX, h / 2 + scale);

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(height * w / h, height, 1);
  sprite.renderOrder = 3;
  return sprite;
}
