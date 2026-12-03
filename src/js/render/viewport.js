/**
 * The WebGL viewport: one renderer and camera reused across runs, sized to
 * its container, with orbit / pan / zoom controls:
 *
 *   mouse  left-drag orbit · right-drag or Shift+drag pan · wheel zoom
 *   touch  one-finger orbit · two-finger pinch zoom and pan
 */

/** Camera views, sized to the current layout by setFraming(). */
const views = {
  default: { theta: 0.6, phi: 0.95, radius: 58, tx: 0, tz: 0 },
  top: { theta: 0, phi: 0.02, radius: 70, tx: 0, tz: 0 },
};
const panLimit = { x: 35, z: 35 };

export function createViewport(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const el = renderer.domElement;
  el.setAttribute('aria-label', '3D evacuation view. Drag to orbit, right-drag to pan, scroll or pinch to zoom.');
  el.style.touchAction = 'none';
  container.appendChild(el);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
  const orbit = { ...views.default };
  const target = new THREE.Vector3();

  // ── Pointer controls ─────────────────────────────────────────
  const pointers = new Map();
  let pinch = null;
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey });
    if (pointers.size === 2) pinch = pinchState();
  });
  el.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { ...prev, x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      if (prev.pan) pan(dx, dy); else rotate(dx, dy);
    } else if (pointers.size === 2 && pinch) {
      const now = pinchState();
      zoom((pinch.dist - now.dist) * 0.12);
      pan(now.cx - pinch.cx, now.cy - pinch.cy);
      pinch = now;
    }
  });
  const release = e => { pointers.delete(e.pointerId); pinch = pointers.size === 2 ? pinchState() : null; };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY * 0.04); }, { passive: false });

  function pinchState() {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }
  function rotate(dx, dy) {
    orbit.theta -= dx * 0.007;
    orbit.phi = Math.max(0.02, Math.min(1.45, orbit.phi - dy * 0.006));
  }
  function pan(dx, dy) {
    const k = orbit.radius * 0.0016;
    const c = Math.cos(orbit.theta), s = Math.sin(orbit.theta);
    orbit.tx += (-dx * c - dy * s) * k;
    orbit.tz += (dx * s - dy * c) * k;
    orbit.tx = Math.max(-panLimit.x, Math.min(panLimit.x, orbit.tx));
    orbit.tz = Math.max(-panLimit.z, Math.min(panLimit.z, orbit.tz));
  }
  function zoom(delta) {
    orbit.radius = Math.max(6, Math.min(120, orbit.radius + delta * (orbit.radius / 40)));
  }

  // ── Sizing ───────────────────────────────────────────────────
  function resize() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    el.style.width = '100%';
    el.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  return {
    renderer, camera,
    rotate, pan, zoom, resize,
    /** 'default' (3/4 perspective) or 'top' (plan view). */
    setView(name) { Object.assign(orbit, name === 'top' ? views.top : views.default); },
    /** Fit the views and pan limits to a layout's bounds, and reset to the default view. */
    setFraming(bounds, indoor) {
      // Narrow (portrait) screens need the camera further back to fit the width.
      const span = Math.max(bounds.width / Math.min(1, camera.aspect * 1.2), bounds.depth * Math.max(1, camera.aspect) * 0.75);
      views.default = { theta: 0.5, phi: indoor ? 0.8 : 0.95, radius: span * (indoor ? 0.95 : 0.97), tx: 0, tz: indoor ? 1.5 : 0 };
      views.top = { theta: 0, phi: 0.02, radius: Math.max(bounds.width / camera.aspect, bounds.depth) * 1.25, tx: 0, tz: 0 };
      panLimit.x = bounds.width / 2; panLimit.z = bounds.depth / 2;
      Object.assign(orbit, views.default);
    },
    render(scene) {
      const { theta, phi, radius, tx, tz } = orbit;
      target.set(tx, 1, tz);
      camera.position.set(
        tx + radius * Math.sin(theta) * Math.sin(phi),
        1 + radius * Math.cos(phi),
        tz + radius * Math.cos(theta) * Math.sin(phi),
      );
      camera.lookAt(target);
      renderer.render(scene, camera);
    },
  };
}
