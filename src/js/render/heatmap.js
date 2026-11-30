/**
 * Floor heatmap overlay: live crowd density or accumulated usage, drawn as a
 * smoothed colour texture on a copy of the terrain surface.
 */
import { colormapRGB } from '../utils/colormap.js';

/** People per m² mapped to the top of the colour scale in density mode. */
export const DENSITY_SCALE_MAX = 2;

export function createHeatmap(terrainGeo, floor) {
  const { cols } = floor;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cols;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(cols, cols);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;

  const geo = terrainGeo.clone();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  mesh.position.y = 0.03;
  mesh.renderOrder = 1;
  mesh.visible = false;

  const a = new Float32Array(cols * cols), b = new Float32Array(cols * cols);
  let lastMax = 0;

  /** Separable box blur (two passes ≈ Gaussian). */
  function blur(src, dst, tmp) {
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < cols; j++) for (let i = 0; i < cols; i++) {
        let s = 0, n = 0;
        for (let k = -1; k <= 1; k++) { const x = i + k; if (x >= 0 && x < cols) { s += src[j * cols + x]; n++; } }
        tmp[j * cols + i] = s / n;
      }
      for (let j = 0; j < cols; j++) for (let i = 0; i < cols; i++) {
        let s = 0, n = 0;
        for (let k = -1; k <= 1; k++) { const y = j + k; if (y >= 0 && y < cols) { s += tmp[y * cols + i]; n++; } }
        dst[j * cols + i] = s / n;
      }
      src = dst;
    }
  }

  /**
   * @param mode 'off' | 'density' | 'usage'
   * @returns the value at the top of the scale (for the legend)
   */
  function update(mode) {
    mesh.visible = mode !== 'off';
    if (!mesh.visible) return 0;
    const src = mode === 'density' ? floor.occupancy : floor.usage;
    blur(src, a, b);
    let max;
    if (mode === 'density') {
      // Blurring spreads each person over ~9 cells, so scale back to people/m² peaks.
      for (let k = 0; k < a.length; k++) a[k] *= 2.2;
      max = DENSITY_SCALE_MAX;
    } else {
      max = 0;
      for (let k = 0; k < a.length; k++) if (a[k] > max) max = a[k];
      max = Math.max(max, 1);
    }
    lastMax = max;
    const px = image.data;
    for (let k = 0; k < a.length; k++) {
      const t = a[k] / max;
      const o = k * 4;
      if (t < 0.02) { px[o + 3] = 0; continue; }
      const [r, g, bl] = colormapRGB(mode === 'usage' ? Math.pow(t, 0.6) : t);
      px[o] = r; px[o + 1] = g; px[o + 2] = bl;
      px[o + 3] = Math.round(Math.min(1, t * 6) * 200);
    }
    ctx.putImageData(image, 0, 0);
    tex.needsUpdate = true;
    return lastMax;
  }

  function dispose() { tex.dispose(); }

  return { mesh, update, dispose };
}
