/**
 * Builds the 3D meshes for a preset's buildings and exits, and animates the
 * exit markers.
 */
import { state } from '../core/state.js';
import { getTerrainHeight } from '../sim/terrain.js';

/** Add building and exit meshes for `preset`, using its first `numExits` exits. */
export function buildLayout(preset, numExits) {
  const s = state;
  s.buildingDefs = preset.buildings;
  s.buildings = [];

  s.buildingDefs.forEach(b => {
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mat = new THREE.MeshLambertMaterial({ color: b.color || 0x3d2f6e });
    const mesh = new THREE.Mesh(geo, mat);
    const th = getTerrainHeight(b.x, b.z);
    mesh.position.set(b.x, th + b.h/2, b.z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    s.scene.add(mesh);
    const edges = new THREE.EdgesGeometry(geo);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x8855ff, transparent: true, opacity: 0.4 });
    mesh.add(new THREE.LineSegments(edges, lineMat));

    // Small disc marker on the roof of labelled buildings
    if (b.label) {
      const discGeo = new THREE.CylinderGeometry(0.3,0.3,0.05,8);
      const discMat = new THREE.MeshBasicMaterial({ color: 0x8855ff, transparent: true, opacity: 0.7 });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.set(b.x, th + b.h + 0.3, b.z);
      s.scene.add(disc);
    }
    s.buildings.push({ mesh, ...b, th });
  });

  s.exits = [];
  const exitPositions = preset.defaultExits.slice(0, numExits);
  exitPositions.forEach(e => {
    const geo = new THREE.CylinderGeometry(2.5, 2.5, 0.2, 20);
    const mat = new THREE.MeshLambertMaterial({ color: 0x00ff88, transparent: true, opacity: 0.7 });
    const mesh = new THREE.Mesh(geo, mat);
    const th = getTerrainHeight(e.x, e.z);
    mesh.position.set(e.x, th + 0.15, e.z);
    s.scene.add(mesh);

    const rGeo = new THREE.RingGeometry(2.5, 3.2, 24);
    const rMat = new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(rGeo, rMat);
    ring.rotation.x = -Math.PI/2;
    ring.position.set(e.x, th + 0.25, e.z);
    s.scene.add(ring);

    // EXIT sign post
    const postGeo = new THREE.BoxGeometry(0.15, 2, 0.15);
    const postMat = new THREE.MeshLambertMaterial({ color: 0x00aa55 });
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(e.x, th + 1.1, e.z);
    s.scene.add(post);

    s.exits.push({ pos: new THREE.Vector3(e.x, th, e.z), mesh, ring });
  });
}

/** Pulse the exit rings (driven by real time). */
export function animateExits() {
  const t = state.exitPulseT;
  state.exits.forEach(ex => {
    ex.ring.material.opacity = 0.2 + 0.3 * Math.abs(Math.sin(t * 2));
    ex.ring.scale.setScalar(0.9 + 0.15 * Math.abs(Math.sin(t * 2)));
  });
}
