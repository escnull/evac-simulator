/**
 * 2D plan drawing shared by the setup previews and the minimap: walls,
 * furniture, floors and exits for interiors; building blocks for sites.
 * The plan is scaled to fit the canvas without distortion.
 */

/** World → canvas transform that fits `bounds` inside a W×H canvas. */
export function fitTransform(bounds, W, H, pad = 4) {
  const s = Math.min((W - pad * 2) / bounds.width, (H - pad * 2) / bounds.depth);
  const ox = (W - bounds.width * s) / 2 - bounds.minX * s;
  const oz = (H - bounds.depth * s) / 2 - bounds.minZ * s;
  return { s, x: x => ox + x * s, y: z => oz + z * s };
}

/**
 * @param plan    { kind, bounds, footprint, obstacles, exits }
 * @param colors  { bg, floor, wall, furniture, fill, stroke, exit }
 * @param opts    { exitCount, exitRadius, t (transform), grid }
 */
export function drawPlan(ctx, W, H, plan, colors, opts = {}) {
  const t = opts.t ?? fitTransform(plan.bounds, W, H);
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, W, H);

  const rect = (o, fill, stroke) => {
    const x = t.x(o.x - o.w / 2), y = t.y(o.z - o.d / 2);
    const w = Math.max(1, o.w * t.s), h = Math.max(1, o.d * t.s);
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  };

  if (plan.kind === 'interior') {
    const f = plan.footprint;
    ctx.fillStyle = colors.floor;
    ctx.fillRect(t.x(f.minX), t.y(f.minZ), (f.maxX - f.minX) * t.s, (f.maxZ - f.minZ) * t.s);
    if (opts.grid) {
      ctx.strokeStyle = colors.stroke;
      ctx.globalAlpha = 0.15;
      for (let x = Math.ceil(f.minX); x <= f.maxX; x += 2) { ctx.beginPath(); ctx.moveTo(t.x(x), t.y(f.minZ)); ctx.lineTo(t.x(x), t.y(f.maxZ)); ctx.stroke(); }
      for (let z = Math.ceil(f.minZ); z <= f.maxZ; z += 2) { ctx.beginPath(); ctx.moveTo(t.x(f.minX), t.y(z)); ctx.lineTo(t.x(f.maxX), t.y(z)); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    for (const o of plan.obstacles) if (o.type !== 'wall') rect(o, colors.furniture);
    for (const o of plan.obstacles) if (o.type === 'wall') rect(o, colors.wall);
  } else {
    for (const o of plan.obstacles) rect(o, colors.fill, colors.stroke);
  }

  const n = opts.exitCount ?? plan.exits.length;
  const r = Math.max(2.5, (opts.exitRadius ?? 1.5) * t.s);
  plan.exits.slice(0, n).forEach(e => {
    ctx.beginPath();
    ctx.arc(t.x(e.x), t.y(e.z), r, 0, Math.PI * 2);
    ctx.fillStyle = e.closed ? colors.exitClosed : colors.exit;
    ctx.fill();
  });
  return t;
}
