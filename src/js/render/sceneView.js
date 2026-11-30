/**
 * 3D view of one simulation run. Builds Three.js objects from the simulation
 * state, syncs them every frame, switches themes and display modes live, and
 * frees GPU resources when the run ends.
 */
import { WORLD_SIZE, TERRAIN_GRID } from '../core/constants.js';
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { agentState } from '../sim/agents.js';
import { colormapHex } from '../utils/colormap.js';
import { createHumanoids } from './humanoid.js';
import { createHeatmap } from './heatmap.js';
import { createLabel } from './labels.js';

/** Values mapped to the top of the colour scale when colouring agents. */
export const AGENT_SCALES = {
  density: { max: 2.5, unit: 'people/m²' },
  speed:   { max: 3.0, unit: 'm/s' },
};

export function createSceneView(sim, theme) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(theme.clear, theme.fogDensity);
  const { terrain } = sim.world;
  const refs = { buildings: [], edges: [], exits: [] };
  let currentTheme = theme;
  const display = { colorBy: 'state', floor: 'off', labels: true };

  // ── Lighting ─────────────────────────────────────────────────
  const hemi = new THREE.HemisphereLight(theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity);
  const sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity);
  sun.position.set(18, 40, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048; sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -40; sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40;
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 3;
  scene.add(hemi, sun);

  // ── Ground ───────────────────────────────────────────────────
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_GRID, TERRAIN_GRID);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrain.heightAt(pos.getX(i), pos.getZ(i)));
  terrainGeo.computeVertexNormals();
  const ground = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial());
  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(WORLD_SIZE, 30);
  grid.material.transparent = true;
  grid.position.y = 0.01;
  scene.add(grid);

  const heatmap = createHeatmap(terrainGeo, sim.floor);
  scene.add(heatmap.mesh);

  // ── Buildings ────────────────────────────────────────────────
  const labels = new THREE.Group();
  scene.add(labels);
  for (const b of sim.world.buildings) {
    const th = terrain.heightAt(b.x, b.z);
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial());
    mesh.position.set(b.x, th + b.h / 2, b.z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.presetColor = b.color || 0x3d2f6e;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.6 }));
    mesh.add(edges);
    scene.add(mesh);
    refs.buildings.push({ mesh, b, th });
    refs.edges.push(edges);
  }

  // ── Exits ────────────────────────────────────────────────────
  /** Flat ring/disc geometry draped over the terrain around (cx, cz). */
  function drapedRing(cx, cz, inner, outer, lift) {
    const g = new THREE.RingGeometry(inner, outer, 48, 6);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, terrain.heightAt(cx + p.getX(i), cz + p.getZ(i)) + lift);
    g.computeVertexNormals();
    return g;
  }

  for (const e of sim.world.exits) {
    const th = terrain.heightAt(e.x, e.z);
    const pad = new THREE.Mesh(
      drapedRing(e.x, e.z, 0.001, 2.5, 0.05),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    );
    pad.position.set(e.x, 0, e.z);
    pad.renderOrder = 2;
    const ring = new THREE.Mesh(
      drapedRing(e.x, e.z, 2.38, 2.55, 0.07),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.position.set(e.x, 0, e.z);
    ring.renderOrder = 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), new THREE.MeshLambertMaterial({ color: 0x8a929e }));
    post.position.set(e.x, th + 1.15, e.z);
    post.castShadow = true;
    scene.add(pad, ring, post);
    refs.exits.push({ e, th, pad, ring });
  }

  // ── Agents ───────────────────────────────────────────────────
  const people = createHumanoids(sim.agents.length, scene);

  // ── Hazard ───────────────────────────────────────────────────
  const hz = sim.hazard;
  const hzCfg = HAZARD_TYPES[hz.type] ?? HAZARD_TYPES.fire;
  const hazardMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.MeshBasicMaterial({ color: hzCfg.color, transparent: true, opacity: hzCfg.opacity * 0.7, depthWrite: false }),
  );
  hazardMesh.visible = false;
  hazardMesh.renderOrder = 4;
  const hazardGround = terrain.heightAt(hz.x, hz.z);
  hazardMesh.position.set(hz.x, hazardGround, hz.z);
  const hazardEdge = new THREE.Mesh(
    new THREE.RingGeometry(0.97, 1, 64),
    new THREE.MeshBasicMaterial({ color: hzCfg.color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
  );
  hazardEdge.rotation.x = -Math.PI / 2;
  hazardEdge.position.set(hz.x, hazardGround + 0.08, hz.z);
  hazardEdge.visible = false;
  scene.add(hazardMesh, hazardEdge);

  const particles = createParticles(hzCfg.particles, hz.type);
  particles.forEach(p => scene.add(p));

  applyTheme(theme);

  // ── Theme ────────────────────────────────────────────────────
  function applyTheme(t) {
    currentTheme = t;
    scene.fog.color.setHex(t.clear);
    scene.fog.density = t.fogDensity;
    hemi.color.setHex(t.hemi.sky); hemi.groundColor.setHex(t.hemi.ground); hemi.intensity = t.hemi.intensity;
    sun.color.setHex(t.sun.color); sun.intensity = t.sun.intensity;
    ground.material.color.setHex(t.terrain);
    grid.material.color.setHex(t.grid);
    grid.material.opacity = t.gridOpacity;
    const tint = new THREE.Color();
    refs.buildings.forEach(({ mesh }) => {
      mesh.material.color.setHex(t.building).lerp(tint.setHex(mesh.userData.presetColor), 0.08);
    });
    refs.edges.forEach(e => e.material.color.setHex(t.buildingEdge));
    refs.exits.forEach(x => {
      x.pad.material.color.setHex(t.exit);
      x.ring.material.color.setHex(t.exit);
    });
    rebuildLabels();
  }

  function rebuildLabels() {
    labels.children.slice().forEach(s => { s.material.map.dispose(); s.material.dispose(); labels.remove(s); });
    const t = currentTheme;
    refs.buildings.forEach(({ b, th }) => {
      if (!b.label) return;
      const s = createLabel(b.label, t.label, 0.85);
      s.position.set(b.x, th + b.h + 0.9, b.z);
      labels.add(s);
    });
    refs.exits.forEach(({ e, th }, i) => {
      const s = createLabel(`EXIT ${i + 1}`, { bg: t.exitSign, fg: '#ffffff', border: 'rgba(0,0,0,0.15)' }, 0.75);
      s.position.set(e.x, th + 2.6, e.z);
      labels.add(s);
    });
    labels.visible = display.labels;
  }

  // ── Per-frame sync ───────────────────────────────────────────
  function agentColor(a, st) {
    if (st === 'casualty' || display.colorBy === 'state') return currentTheme.agents[st];
    if (display.colorBy === 'density') return colormapHex(a.density / AGENT_SCALES.density.max);
    return colormapHex(Math.hypot(a.vx, a.vz) / AGENT_SCALES.speed.max);
  }

  let heatmapMax = 0;
  let heatmapClock = 0;

  /**
   * @param realTime  seconds since the run started (drives exit pulses)
   * @param fxTime    seconds of unpaused time (drives idle sway and particles)
   */
  function update(realTime, fxTime) {
    people.update(sim.agents, terrain.heightAt, agentColor, agentState, fxTime);

    // Heatmap texture refresh ~10×/s.
    if (display.floor !== 'off' && realTime - heatmapClock > 0.1) {
      heatmapClock = realTime;
      heatmapMax = heatmap.update(display.floor);
    } else if (display.floor === 'off' && heatmap.mesh.visible) {
      heatmap.update('off');
    }

    hazardMesh.visible = hazardEdge.visible = hz.active;
    particles.forEach(p => { p.visible = hz.active; });
    if (hz.active) {
      const r = Math.max(hz.radius, 0.01);
      hazardMesh.scale.set(r, r * 0.6, r);
      hazardEdge.scale.setScalar(r);
      particles.forEach((p, i) => {
        const t = fxTime * p.userData.speed + p.userData.offset;
        const pr = p.userData.r;
        p.position.set(
          hz.x + Math.sin(t) * pr,
          hazardGround + 0.5 + (Math.sin(t * 1.3 + i) * 0.5 + 0.5) * (hz.type === 'gas' ? 1.5 : 3),
          hz.z + Math.cos(t * 0.8) * pr,
        );
        p.material.opacity = 0.3 + 0.4 * Math.abs(Math.sin(t * 2));
      });
    }

    const pulse = Math.abs(Math.sin(realTime * 2));
    refs.exits.forEach(({ ring }) => { ring.material.opacity = 0.55 + 0.4 * pulse; });
  }

  /** Change display options: { colorBy, floor, labels }. */
  function setDisplay(opts) {
    Object.assign(display, opts);
    labels.visible = display.labels;
    heatmapClock = -1;
  }

  function dispose() {
    scene.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      const m = obj.material;
      if (Array.isArray(m)) m.forEach(x => x.dispose());
      else if (m) { if (m.map) m.map.dispose(); m.dispose(); }
    });
    heatmap.dispose();
    scene.clear();
  }

  return {
    scene, update, applyTheme, setDisplay, dispose,
    get heatmapMax() { return heatmapMax; },
  };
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
