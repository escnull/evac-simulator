/**
 * Hazard zone drawn as a floor overlay. Every navigation cell whose walking
 * distance from the hazard origin is within the current radius is tinted with
 * the hazard colour: strongest at the origin, fading toward the edge. Because
 * the distance is measured around walls, the zone visibly flows through
 * doorways and along corridors.
 */
export function createHazardOverlay(groundGeo, grid, hazard, rgb) {
  const { cols, rows } = grid;
  const canvas = document.createElement('canvas');
  canvas.width = cols; canvas.height = rows;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(cols, rows);
  const [r, g, b] = rgb.split(',').map(Number);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;

  const mesh = new THREE.Mesh(groundGeo.clone(), new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }));
  mesh.position.y = 0.05;
  mesh.renderOrder = 2;
  mesh.visible = false;

  let lastRadius = -1;

  function update() {
    mesh.visible = hazard.active;
    if (!hazard.active || Math.abs(hazard.radius - lastRadius) < 0.05) return;
    lastRadius = hazard.radius;
    const px = image.data, field = hazard.field, R = hazard.radius;
    for (let c = 0; c < field.length; c++) {
      const o = c * 4, d = field[c];
      if (!(d < R)) { px[o + 3] = 0; continue; }
      const depth = 1 - d / R;
      px[o] = r; px[o + 1] = g; px[o + 2] = b;
      px[o + 3] = Math.round(70 + 120 * depth);
    }
    ctx.putImageData(image, 0, 0);
    tex.needsUpdate = true;
  }

  function reset() { lastRadius = -1; }

  return { mesh, canvas, update, reset, dispose: () => tex.dispose() };
}
