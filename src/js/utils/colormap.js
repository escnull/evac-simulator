/**
 * Sequential colour scale used for density, speed and usage:
 * blue (low) → cyan → yellow → orange → red (high).
 */
const STOPS = [
  [0.00, [44, 92, 197]],
  [0.30, [86, 170, 230]],
  [0.55, [245, 226, 92]],
  [0.78, [242, 150, 52]],
  [1.00, [208, 40, 30]],
];

/** Colour for t in [0, 1] as [r, g, b] in 0–255. */
export function colormapRGB(t) {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 1; i < STOPS.length; i++) {
    if (x <= STOPS[i][0]) {
      const [t0, c0] = STOPS[i - 1], [t1, c1] = STOPS[i];
      const k = (x - t0) / (t1 - t0);
      return [0, 1, 2].map(j => Math.round(c0[j] + (c1[j] - c0[j]) * k));
    }
  }
  return STOPS[STOPS.length - 1][1].slice();
}

/** Colour for t in [0, 1] as a 0xRRGGBB number. */
export function colormapHex(t) {
  const [r, g, b] = colormapRGB(t);
  return (r << 16) | (g << 8) | b;
}

/** CSS linear-gradient matching the scale (for legends). */
export function colormapCSS(direction = 'to right') {
  return `linear-gradient(${direction}, ${STOPS.map(([t, c]) => `rgb(${c.join(',')}) ${t * 100}%`).join(', ')})`;
}
