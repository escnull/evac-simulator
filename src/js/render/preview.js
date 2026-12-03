/** Plan previews shown on the setup screen's layout cards. */
import { buildLayout } from '../sim/floorplan.js';
import { SCALES } from '../core/constants.js';
import { drawPlan } from './planDrawing.js';

const cache = new Map();

/** Draw `layout` with its first `exitCount` exits onto `canvas`. */
export function drawPreview(canvas, layout, exitCount, theme) {
  let plan = cache.get(layout.id);
  if (!plan) cache.set(layout.id, plan = buildLayout(layout));
  const c = theme.preview;
  drawPlan(canvas.getContext('2d'), canvas.width, canvas.height, plan, {
    bg: c.bg, floor: c.floor, wall: c.wall, furniture: c.furniture, fill: c.fill, stroke: c.stroke, exit: c.exit,
  }, { exitCount, exitRadius: SCALES[plan.kind].exitRadius, grid: true });
}
