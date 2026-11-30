/**
 * Low-poly human figures for agents, drawn with GPU instancing.
 *
 * A figure is five instanced meshes: body (torso, pelvis, neck and head)
 * plus left/right legs and arms. Limbs pivot at the hip and shoulder so they
 * can swing in a walk cycle. Figures are ~1.7 m tall (1 world unit = 1 m),
 * face their direction of travel, and lie down when they become casualties.
 */

const HIP_Y = 0.86, HIP_X = 0.095;
const SHOULDER_Y = 1.42, SHOULDER_X = 0.215;
const LEG_SWING = 0.55, ARM_SWING = 0.45;
const STRIDE = 3.1; // walk-cycle radians per metre travelled

/** Merge several (already positioned) geometries into one non-indexed geometry. */
function merge(geos) {
  const parts = geos.map(g => (g.index ? g.toNonIndexed() : g));
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  let off = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, off * 3);
    nor.set(g.attributes.normal.array, off * 3);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geos.forEach(g => g.dispose());
  return out;
}

function bodyGeometry() {
  const torso = new THREE.CylinderGeometry(0.17, 0.135, 0.58, 10);
  torso.translate(0, HIP_Y + 0.31, 0);
  torso.scale(1, 1, 0.62);
  const shoulders = new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  shoulders.scale(1.25, 0.35, 0.62);
  shoulders.translate(0, HIP_Y + 0.6, 0);
  const pelvis = new THREE.CylinderGeometry(0.14, 0.13, 0.14, 10);
  pelvis.scale(1, 1, 0.7);
  pelvis.translate(0, HIP_Y + 0.02, 0);
  const neck = new THREE.CylinderGeometry(0.045, 0.05, 0.08, 6);
  neck.translate(0, 1.52, 0);
  const head = new THREE.SphereGeometry(0.105, 12, 10);
  head.scale(0.92, 1.08, 1);
  head.translate(0, 1.64, 0);
  return merge([torso, shoulders, pelvis, neck, head]);
}

/** Limb hanging down from a pivot at the origin. */
function limbGeometry(length, rTop, rBottom) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, length, 7);
  g.translate(0, -length / 2, 0);
  const end = new THREE.SphereGeometry(rBottom * 1.15, 7, 5);
  end.translate(0, -length, 0);
  return merge([g, end]);
}

export function createHumanoids(count, scene) {
  const n = Math.max(1, count);
  const material = new THREE.MeshLambertMaterial();
  const parts = {
    body: bodyGeometry(),
    legL: limbGeometry(HIP_Y - 0.04, 0.07, 0.05),
    legR: null,
    armL: limbGeometry(0.62, 0.048, 0.038),
    armR: null,
  };
  parts.legR = parts.legL; // shared geometry
  parts.armR = parts.armL;

  const meshes = {};
  for (const [key, geo] of Object.entries(parts)) {
    const m = new THREE.InstancedMesh(geo, material, n);
    m.castShadow = true;
    m.receiveShadow = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    scene.add(m);
    meshes[key] = m;
  }

  // Per-agent animation state (render-only; never fed back into the simulation).
  const heading = new Float32Array(n);
  const walk = new Float32Array(n);
  const lastX = new Float32Array(n).fill(NaN);
  const lastZ = new Float32Array(n);

  const base = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  function limb(mesh, i, px, py, angle) {
    tmp.makeRotationX(angle);
    tmp.setPosition(px, py, 0);
    out.multiplyMatrices(base, tmp);
    mesh.setMatrixAt(i, out);
  }

  /**
   * @param agents     sim.agents
   * @param heightAt   terrain height lookup
   * @param colorOf    (agent, state) => 0xRRGGBB
   * @param stateOf    agent => state string
   * @param fxTime     unpaused seconds (idle sway)
   */
  function update(agents, heightAt, colorOf, stateOf, fxTime) {
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const st = stateOf(a);
      if (st === 'evacuated') {
        for (const m of Object.values(meshes)) m.setMatrixAt(i, zero);
        lastX[i] = NaN;
        continue;
      }

      // Walk phase advances with distance travelled; heading follows velocity.
      if (Number.isNaN(lastX[i])) { lastX[i] = a.x; lastZ[i] = a.z; heading[i] = a.phase; }
      const moved = Math.hypot(a.x - lastX[i], a.z - lastZ[i]);
      lastX[i] = a.x; lastZ[i] = a.z;
      walk[i] += moved * STRIDE;
      const speed = Math.hypot(a.vx, a.vz);
      if (speed > 0.05) {
        const target = Math.atan2(a.vx, a.vz);
        let d = target - heading[i];
        d = Math.atan2(Math.sin(d), Math.cos(d));
        heading[i] += d * 0.25;
      }

      const h = heightAt(a.x, a.z);
      q.setFromAxisAngle(yAxis, heading[i]);
      if (st === 'casualty') {
        // Lying on the ground.
        base.compose(pos.set(a.x, h + 0.16, a.z), q, one);
        base.multiply(tmp.makeRotationX(-Math.PI / 2));
        meshes.body.setMatrixAt(i, base);
        limb(meshes.legL, i, -HIP_X, HIP_Y, 0.15);
        limb(meshes.legR, i, HIP_X, HIP_Y, -0.1);
        limb(meshes.armL, i, -SHOULDER_X, SHOULDER_Y, 0.4);
        limb(meshes.armR, i, SHOULDER_X, SHOULDER_Y, -0.3);
      } else {
        base.compose(pos.set(a.x, h, a.z), q, one);
        meshes.body.setMatrixAt(i, base);
        const amp = Math.min(1, speed / 1.2);
        const s = Math.sin(walk[i]) * amp;
        const sway = st === 'idle' ? Math.sin(fxTime * 1.3 + a.phase) * 0.04 : 0;
        limb(meshes.legL, i, -HIP_X, HIP_Y, s * LEG_SWING);
        limb(meshes.legR, i, HIP_X, HIP_Y, -s * LEG_SWING);
        limb(meshes.armL, i, -SHOULDER_X, SHOULDER_Y, -s * ARM_SWING + sway);
        limb(meshes.armR, i, SHOULDER_X, SHOULDER_Y, s * ARM_SWING - sway);
      }

      color.setHex(colorOf(a, st));
      for (const m of Object.values(meshes)) m.setColorAt(i, color);
    }
    for (const m of Object.values(meshes)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  return { meshes, update };
}
