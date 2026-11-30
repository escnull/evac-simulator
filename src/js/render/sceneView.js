/**
 * 3D view of one simulation run. Builds Three.js objects from the simulation
 * state, syncs them every frame, switches themes live, and frees GPU
 * resources when the run ends.
 */
import { WORLD_SIZE, TERRAIN_GRID } from '../core/constants.js';
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { agentState } from '../sim/agents.js';

const AGENT_Y = 0.4;

export function createSceneView(sim, theme) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(theme.clear, theme.fogDensity);
  const { terrain } = sim.world;
  const refs = { buildings: [], edges: [], discs: [], exits: [] };

  // ── Lighting ─────────────────────────────────────────────────
  const ambient = new THREE.AmbientLight(theme.ambient.color, theme.ambient.intensity);
  const sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity);
  sun.position.set(20, 40, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048; sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 200;
  sun.shadow.camera.left = -80; sun.shadow.camera.right = 80;
  sun.shadow.camera.top = 80; sun.shadow.camera.bottom = -80;
  scene.add(ambient, sun);

  // ── Terrain ──────────────────────────────────────────────────
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_GRID, TERRAIN_GRID);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrain.heightAt(pos.getX(i), pos.getZ(i)));
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ color: theme.terrain }));
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  const grid = new THREE.GridHelper(WORLD_SIZE, 30, theme.grid, theme.grid);
  grid.material.opacity = theme.gridOpacity;
  grid.material.transparent = true;
  scene.add(grid);

  // ── Buildings ────────────────────────────────────────────────
  for (const b of sim.world.buildings) {
    const th = terrain.heightAt(b.x, b.z);
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial());
    mesh.position.set(b.x, th + b.h / 2, b.z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.baseColor = b.color || 0x3d2f6e;
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ transparent: true, opacity: 0.4 }),
    );
    mesh.add(edges);
    scene.add(mesh);
    refs.buildings.push(mesh);
    refs.edges.push(edges);

    if (b.label) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.05, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7 }),
      );
      disc.position.set(b.x, th + b.h + 0.3, b.z);
      scene.add(disc);
      refs.discs.push(disc);
    }
  }

  // ── Exits ────────────────────────────────────────────────────
  for (const e of sim.world.exits) {
    const th = terrain.heightAt(e.x, e.z);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 0.2, 20),
      new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.7 }),
    );
    pad.position.set(e.x, th + 0.15, e.z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.5, 3.2, 24),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(e.x, th + 0.25, e.z);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2, 0.15), new THREE.MeshLambertMaterial());
    post.position.set(e.x, th + 1.1, e.z);
    scene.add(pad, ring, post);
    refs.exits.push({ pad, ring, post });
  }

  // ── Agents (one instanced mesh = one draw call) ──────────────
  const agents = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.3, 8, 8),
    new THREE.MeshLambertMaterial(),
    Math.max(1, sim.agents.length),
  );
  agents.castShadow = true;
  agents.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(agents);
  const tmp = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let agentColors = theme.agents;

  // ── Hazard ───────────────────────────────────────────────────
  const hz = sim.hazard;
  const hzCfg = HAZARD_TYPES[hz.type] ?? HAZARD_TYPES.fire;
  const hazardMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 20, 20),
    new THREE.MeshBasicMaterial({ color: hzCfg.color, transparent: true, opacity: hzCfg.opacity }),
  );
  hazardMesh.visible = false;
  hazardMesh.position.set(hz.x, terrain.heightAt(hz.x, hz.z) + 1, hz.z);
  scene.add(hazardMesh);

  const particles = createParticles(hzCfg.particles, hz.type);
  particles.forEach(p => scene.add(p));
  const hazardGround = terrain.heightAt(hz.x, hz.z);

  applyTheme(theme);

  function applyTheme(t) {
    scene.fog.color.setHex(t.clear);
    scene.fog.density = t.fogDensity;
    ambient.color.setHex(t.ambient.color); ambient.intensity = t.ambient.intensity;
    sun.color.setHex(t.sun.color); sun.intensity = t.sun.intensity;
    terrainMesh.material.color.setHex(t.terrain);
    grid.material.color.setHex(t.grid);
    grid.material.opacity = t.gridOpacity;
    const white = new THREE.Color(0xffffff);
    refs.buildings.forEach(m => m.material.color.setHex(m.userData.baseColor).lerp(white, t.buildingTint));
    refs.edges.forEach(e => e.material.color.setHex(t.buildingEdge));
    refs.discs.forEach(d => d.material.color.setHex(t.buildingEdge));
    refs.exits.forEach(({ pad, ring, post }) => {
      pad.material.color.setHex(t.exit);
      ring.material.color.setHex(t.exit);
      post.material.color.setHex(t.exitPost);
    });
    agentColors = t.agents;
  }

  /**
   * Sync the view with the simulation.
   * @param realTime  seconds since the run started (drives exit pulses)
   * @param fxTime    seconds of unpaused time (drives agent bobbing and particles)
   */
  function update(realTime, fxTime) {
    sim.agents.forEach((a, i) => {
      const st = agentState(a);
      if (st === 'evacuated') {
        tmp.scale.set(0, 0, 0);
      } else {
        const h = terrain.heightAt(a.x, a.z);
        if (st === 'casualty') {
          tmp.position.set(a.x, h + AGENT_Y, a.z);
          tmp.scale.set(0.6, 0.3, 0.6);
        } else {
          const bob = st === 'idle'
            ? Math.sin(fxTime * 1.5 + a.phase) * 0.03
            : Math.sin(fxTime * (st === 'danger' ? 14 : 8) + a.phase) * 0.08;
          tmp.position.set(a.x, h + AGENT_Y + bob, a.z);
          tmp.scale.set(1, 1, 1);
        }
        agents.setColorAt(i, tmpColor.setHex(agentColors[st]));
      }
      tmp.updateMatrix();
      agents.setMatrixAt(i, tmp.matrix);
    });
    agents.instanceMatrix.needsUpdate = true;
    if (agents.instanceColor) agents.instanceColor.needsUpdate = true;

    hazardMesh.visible = hz.active;
    particles.forEach(p => { p.visible = hz.active; });
    if (hz.active) {
      hazardMesh.scale.setScalar(Math.max(hz.radius, 0.01));
      particles.forEach((p, i) => {
        const t = fxTime * p.userData.speed + p.userData.offset;
        const r = p.userData.r;
        p.position.set(
          hz.x + Math.sin(t) * r,
          hazardGround + 0.5 + (Math.sin(t * 1.3 + i) * 0.5 + 0.5) * (hz.type === 'gas' ? 1.5 : 3),
          hz.z + Math.cos(t * 0.8) * r,
        );
        p.material.opacity = 0.3 + 0.4 * Math.abs(Math.sin(t * 2));
      });
    }

    const pulse = Math.abs(Math.sin(realTime * 2));
    refs.exits.forEach(({ ring }) => {
      ring.material.opacity = 0.2 + 0.3 * pulse;
      ring.scale.setScalar(0.9 + 0.15 * pulse);
    });
  }

  /** Free every geometry and material in the scene. */
  function dispose() {
    scene.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      const m = obj.material;
      if (Array.isArray(m)) m.forEach(x => x.dispose());
      else if (m) m.dispose();
    });
    scene.clear();
  }

  return { scene, update, applyTheme, dispose };
}

/** Embers (fire, explosion) or gas puffs that orbit the hazard. Purely visual. */
function createParticles(kind, type) {
  const list = [];
  if (kind === 'flame') {
    for (let i = 0; i < 36; i++) {
      const col = Math.random() > 0.5 ? (type === 'explosion' ? 0xffee00 : 0xff4400) : 0xff8800;
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.15 + Math.random() * 0.25, 6, 6),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7 }),
      );
      p.userData = { offset: Math.random() * Math.PI * 2, speed: 0.5 + Math.random() * 2, r: Math.random() * 2.0 };
      p.visible = false;
      list.push(p);
    }
  } else if (kind === 'cloud') {
    for (let i = 0; i < 20; i++) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.5 + Math.random() * 0.5, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xaaff44, transparent: true, opacity: 0.3 }),
      );
      p.userData = { offset: Math.random() * Math.PI * 2, speed: 0.2 + Math.random() * 0.5, r: Math.random() * 3 };
      p.visible = false;
      list.push(p);
    }
  }
  return list;
}
