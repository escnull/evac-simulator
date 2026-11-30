/**
 * The WebGL viewport: one renderer and camera reused across runs, with orbit
 * controls for mouse (drag / wheel) and touch (one-finger drag / pinch).
 */

export function createViewport(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label', '3D evacuation view. Drag to orbit, scroll or pinch to zoom.');
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
  const orbit = { theta: 0, phi: Math.PI / 4, radius: 55 };

  // ── Pointer controls ─────────────────────────────────────────
  const pointers = new Map();
  let pinchDist = 0;
  const el = renderer.domElement;

  el.addEventListener('pointerdown', e => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinchDist = currentPinch();
  });
  el.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (pointers.size === 1) {
      rotate(e.clientX - prev.x, e.clientY - prev.y);
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const d = currentPinch();
      if (pinchDist > 0) zoom((pinchDist - d) * 0.15);
      pinchDist = d;
    }
  });
  const release = e => { pointers.delete(e.pointerId); pinchDist = pointers.size === 2 ? currentPinch() : 0; };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY * 0.05); }, { passive: false });

  function currentPinch() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function rotate(dx, dy) {
    orbit.theta -= dx * 0.008;
    orbit.phi = Math.max(0.15, Math.min(Math.PI / 2.2, orbit.phi + dy * 0.006));
  }
  function zoom(delta) {
    orbit.radius = Math.max(18, Math.min(100, orbit.radius + delta));
  }

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  return {
    renderer, camera,
    rotate, zoom,
    /** Place the camera from the orbit angles and draw `scene`. */
    render(scene) {
      const { theta, phi, radius } = orbit;
      camera.position.set(
        radius * Math.sin(theta) * Math.sin(phi),
        radius * Math.cos(phi),
        radius * Math.cos(theta) * Math.sin(phi),
      );
      camera.lookAt(0, 2, 0);
      renderer.render(scene, camera);
    },
  };
}
