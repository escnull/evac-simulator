/**
 * 3D view of one simulation run. Builds Three.js objects from the simulation
 * state, syncs them every frame, switches themes and display modes live, and
 * frees GPU resources when the run ends.
 *
 * Interiors: floor, outside ground, walls, furniture, room labels, exit doors.
 * Sites: terrain, building blocks with labels, exit zones.
 * Both: walking figures, density heatmap, hazard zone overlay and particles.
 */
import { TERRAIN_GRID } from '../core/constants.js';
import { HAZARD_TYPES, DEFAULT_MINIMAP_RGB } from '../config/hazardTypes.js';
import { MOBILITY } from '../config/occupants.js';
import { agentState } from '../sim/agents.js';
import { colormapHex } from '../utils/colormap.js';
import { createHumanoids } from './humanoid.js';
import { createHeatmap, DENSITY_SCALE_MAX } from './heatmap.js';
import { createHazardOverlay } from './hazardOverlay.js';
import { createLabel } from './labels.js';

/** Values mapped to the top of the colour scale when colouring people. */
export const AGENT_SCALES = {
  density: { max: DENSITY_SCALE_MAX, unit: 'people/m²' },
  speed:   { max: 2.0, unit: 'm/s' },
};

export function createSceneView(sim, theme) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(theme.clear, theme.fogDensity);
  const world = sim.world;
  const { terrain, bounds } = world;
  const indoor = world.kind === 'interior';
  const refs = { obstacles: [], edges: [], exits: [], floors: [], grids: [] };
  let currentTheme = theme;
  const display = { colorBy: 'state', floor: 'off', labels: true };

  // ── Lighting ─────────────────────────────────────────────────
  const span = Math.max(bounds.width, bounds.depth);
  const hemi = new THREE.HemisphereLight(theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity);
  const sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity);
  sun.position.set(span * 0.3, span * 0.7, span * 0.4);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048; sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = span * 2;
  sun.shadow.camera.left = -span * 0.7; sun.shadow.camera.right = span * 0.7;
  sun.shadow.camera.top = span * 0.7; sun.shadow.camera.bottom = -span * 0.7;
  sun.shadow.bias = -0.0005;
  scene.add(hemi, sun);

  // ── Ground ───────────────────────────────────────────────────
  let groundGeo;
  if (indoor) {
    groundGeo = new THREE.PlaneGeometry(bounds.width, bounds.depth, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    groundGeo.translate((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2);
    const outside = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial());
    outside.receiveShadow = true;
    outside.userData.themeKey = 'outside';
    scene.add(outside);
    refs.floors.push(outside);

    const f = world.footprint;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(f.maxX - f.minX, f.maxZ - f.minZ), new THREE.MeshLambertMaterial());
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((f.minX + f.maxX) / 2, 0.01, (f.minZ + f.maxZ) / 2);
    floor.receiveShadow = true;
    floor.userData.themeKey = 'floor';
    scene.add(floor);
    refs.floors.push(floor);
    const g = floorGrid(f, 1);
    g.position.y = 0.015;
    scene.add(g);
    refs.grids.push(g);
  } else {
    groundGeo = new THREE.PlaneGeometry(bounds.width, bounds.depth, TERRAIN_GRID, TERRAIN_GRID);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, terrain.heightAt(pos.getX(i), pos.getZ(i)));
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial());
    ground.receiveShadow = true;
    ground.userData.themeKey = 'terrain';
    scene.add(ground);
    refs.floors.push(ground);
    const grid = new THREE.GridHelper(bounds.width, 30);
    grid.material.transparent = true;
    grid.position.y = 0.01;
    scene.add(grid);
    refs.grids.push(grid);
  }

  const heatmap = createHeatmap(groundGeo, sim.floor, world.kind);
  scene.add(heatmap.mesh);

  const hz = sim.hazard;
  const hzCfg = HAZARD_TYPES[hz.type] ?? HAZARD_TYPES.fire;
  const hazardOverlay = createHazardOverlay(groundGeo, world.grid, hz, hzCfg.minimapRGB ?? DEFAULT_MINIMAP_RGB);
  scene.add(hazardOverlay.mesh);

  // ── Obstacles: walls, furniture, buildings ───────────────────
  for (const o of world.obstacles) {
    const th = terrain.heightAt(o.x, o.z);
    const geo = new THREE.BoxGeometry(o.w, o.h, o.d);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial());
    mesh.position.set(o.x, th + o.h / 2, o.z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.obstacle = o;
    scene.add(mesh);
    refs.obstacles.push(mesh);
    if (o.type === 'wall' || o.type === 'building' || o.h >= 1.5) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ transparent: true, opacity: o.type === 'wall' ? 0.45 : 0.6 }));
      edges.userData.type = o.type;
      mesh.add(edges);
      refs.edges.push(edges);
    }
  }

  // ── Exits ────────────────────────────────────────────────────
  function drapedRing(cx, cz, inner, outer, lift) {
    const g = new THREE.RingGeometry(inner, outer, 48, 6);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, terrain.heightAt(cx + p.getX(i), cz + p.getZ(i)) + lift);
    g.computeVertexNormals();
    return g;
  }
  const exitR = world.scale.exitRadius;
  for (const e of world.exits) {
    const pad = new THREE.Mesh(drapedRing(e.x, e.z, 0.001, exitR, 0.04), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    pad.position.set(e.x, 0, e.z);
    pad.renderOrder = 2;
    const ring = new THREE.Mesh(drapedRing(e.x, e.z, exitR * 0.94, exitR, 0.06), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.position.set(e.x, 0, e.z);
    ring.renderOrder = 2;
    scene.add(pad, ring);
    let threshold = null;
    if (indoor) {
      // Green strip across the exit doorway.
      const across = Math.abs(e.doorX - e.x) > Math.abs(e.doorZ - e.z); // door in an east/west wall
      threshold = new THREE.Mesh(new THREE.PlaneGeometry(across ? 0.5 : e.w, across ? e.w : 0.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }));
      threshold.rotation.x = -Math.PI / 2;
      threshold.position.set(e.doorX, 0.03, e.doorZ);
      threshold.renderOrder = 2;
      scene.add(threshold);
    } else {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), new THREE.MeshLambertMaterial({ color: 0x8a929e }));
      post.position.set(e.x, terrain.heightAt(e.x, e.z) + 1.15, e.z);
      post.castShadow = true;
      scene.add(post);
    }
    refs.exits.push({ e, pad, ring, threshold });
  }

  // ── People ───────────────────────────────────────────────────
  const people = createHumanoids(sim.agents, scene);

  // ── Hazard particles (fire / explosion embers, gas puffs) ────
  const particles = createParticles(hzCfg.particles, hz.type, indoor ? 0.6 : 1);
  particles.forEach(p => scene.add(p));
  const hazardGround = terrain.heightAt(hz.x, hz.z);
  const hazardLight = new THREE.PointLight(hzCfg.color, 0, indoor ? 9 : 16, 2);
  hazardLight.position.set(hz.x, hazardGround + 1.2, hz.z);
  scene.add(hazardLight);

  // ── Labels ───────────────────────────────────────────────────
  const labels = new THREE.Group();
  scene.add(labels);

  applyTheme(theme);

  // ── Theme ────────────────────────────────────────────────────
  function applyTheme(t) {
    currentTheme = t;
    scene.fog.color.setHex(t.clear);
    scene.fog.density = indoor ? t.fogDensity * 0.6 : t.fogDensity;
    hemi.color.setHex(t.hemi.sky); hemi.groundColor.setHex(t.hemi.ground); hemi.intensity = t.hemi.intensity;
    sun.color.setHex(t.sun.color); sun.intensity = t.sun.intensity;
    refs.floors.forEach(m => m.material.color.setHex(t[m.userData.themeKey]));
    refs.grids.forEach(g => {
      g.material.color.setHex(indoor ? t.floorGrid : t.grid);
      g.material.opacity = indoor ? 0.55 : t.gridOpacity;
    });
    const tint = new THREE.Color();
    refs.obstacles.forEach(m => {
      const o = m.userData.obstacle;
      if (o.type === 'wall') m.material.color.setHex(t.wall);
      else if (o.type === 'door') m.material.color.setHex(t.door);
      else if (o.type === 'building') m.material.color.setHex(t.building).lerp(tint.setHex(o.color || 0x3d2f6e), 0.08);
      else m.material.color.setHex(t.furniture[o.type] ?? t.furniture.default);
    });
    refs.edges.forEach(e => e.material.color.setHex(e.userData.type === 'wall' ? t.wallEdge : t.buildingEdge));
    refs.exits.forEach(x => {
      const c = x.e.closed ? t.exitClosed : t.exit;
      x.pad.material.color.setHex(c);
      x.ring.material.color.setHex(c);
      if (x.threshold) x.threshold.material.color.setHex(c);
    });
    rebuildLabels();
  }

  function rebuildLabels() {
    labels.children.slice().forEach(s => { s.material.map.dispose(); s.material.dispose(); labels.remove(s); });
    const t = currentTheme;
    if (indoor) {
      for (const r of world.rooms) {
        if ((r.x2 - r.x1) * (r.z2 - r.z1) < 6) continue;
        const s = createLabel(r.name, { bg: t.label.bg, fg: t.label.fg, border: t.label.border }, 0.6);
        s.position.set((r.x1 + r.x2) / 2, 3.1, (r.z1 + r.z2) / 2);
        labels.add(s);
      }
    } else {
      for (const o of world.obstacles) {
        if (!o.label) continue;
        const s = createLabel(o.label, t.label, 0.85);
        s.position.set(o.x, terrain.heightAt(o.x, o.z) + o.h + 0.9, o.z);
        labels.add(s);
      }
    }
    world.exits.forEach((e, i) => {
      const s = createLabel(indoor ? `EXIT ${i + 1} · ${e.label}${e.closed ? ' · CLOSED' : ''}` : `EXIT ${i + 1}${e.closed ? ' · CLOSED' : ''}`, { bg: e.closed ? t.exitClosedSign : t.exitSign, fg: '#ffffff', border: 'rgba(0,0,0,0.15)' }, indoor ? 0.6 : 0.75);
      const x = indoor ? e.doorX : e.x, z = indoor ? e.doorZ : e.z;
      s.position.set(x, terrain.heightAt(x, z) + (indoor ? 2.9 : 2.6), z);
      labels.add(s);
    });
    labels.visible = display.labels;
  }

  // ── Per-frame sync ───────────────────────────────────────────
  const stateOf = a => agentState(a, sim);
  function agentColor(a, st) {
    if (st === 'casualty' || display.colorBy === 'state') return currentTheme.agents[st];
    if (display.colorBy === 'mobility') return currentTheme.mobility[mobilityGroup(a.mobility)];
    if (display.colorBy === 'density') return colormapHex(a.density / AGENT_SCALES.density.max[world.kind]);
    return colormapHex(Math.hypot(a.vx, a.vz) / AGENT_SCALES.speed.max);
  }

  let heatmapMax = 0;
  let heatmapClock = 0;

  /**
   * @param realTime  seconds since the run started (drives exit pulses)
   * @param fxTime    seconds of unpaused time (drives idle sway and particles)
   */
  function update(realTime, fxTime) {
    people.update(sim.agents, terrain.heightAt, agentColor, stateOf, fxTime);

    if (display.floor !== 'off' && realTime - heatmapClock > 0.1) {
      heatmapClock = realTime;
      heatmapMax = heatmap.update(display.floor);
    } else if (display.floor === 'off' && heatmap.mesh.visible) {
      heatmap.update('off');
    }

    hazardOverlay.update();
    particles.forEach(p => { p.visible = hz.active; });
    hazardLight.intensity = hz.active ? 1.2 + 0.4 * Math.sin(fxTime * 9) * (hz.type === 'fire' ? 1 : 0.2) : 0;
    if (hz.active) {
      particles.forEach((p, i) => {
        const t = fxTime * p.userData.speed + p.userData.offset;
        const pr = p.userData.r;
        p.position.set(
          hz.x + Math.sin(t) * pr,
          hazardGround + 0.3 + (Math.sin(t * 1.3 + i) * 0.5 + 0.5) * p.userData.lift,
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
    hazardOverlay.dispose();
    scene.clear();
  }

  return {
    scene, update, applyTheme, setDisplay, dispose,
    hazardCanvas: hazardOverlay.canvas,
    get heatmapMax() { return heatmapMax; },
  };
}

function mobilityGroup(m) {
  if (m === 'none' || m === 'assisted') return m;
  return MOBILITY[m].aid === 'chair' ? 'chair' : 'walking';
}

/** 1 m floor grid lines over a building footprint. */
function floorGrid(f, step) {
  const pts = [];
  for (let x = Math.ceil(f.minX / step) * step; x <= f.maxX; x += step) pts.push(x, 0, f.minZ, x, 0, f.maxZ);
  for (let z = Math.ceil(f.minZ / step) * step; z <= f.maxZ; z += step) pts.push(f.minX, 0, z, f.maxX, 0, z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ transparent: true }));
}

/** Embers (fire, explosion) or gas puffs around the hazard origin. Purely visual. */
function createParticles(kind, type, scale) {
  const list = [];
  if (kind === 'flame') {
    for (let i = 0; i < 36; i++) {
      const col = Math.random() > 0.5 ? (type === 'explosion' ? 0xffee00 : 0xff4400) : 0xff8800;
      const p = new THREE.Mesh(
        new THREE.SphereGeometry((0.15 + Math.random() * 0.25) * scale, 6, 6),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7 }),
      );
      p.userData = { offset: Math.random() * Math.PI * 2, speed: 0.5 + Math.random() * 2, r: Math.random() * 2.0 * scale, lift: 3 * scale };
      p.visible = false;
      list.push(p);
    }
  } else if (kind === 'cloud') {
    for (let i = 0; i < 20; i++) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry((0.5 + Math.random() * 0.5) * scale, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xaaff44, transparent: true, opacity: 0.3 }),
      );
      p.userData = { offset: Math.random() * Math.PI * 2, speed: 0.2 + Math.random() * 0.5, r: Math.random() * 3 * scale, lift: 1.5 * scale };
      p.visible = false;
      list.push(p);
    }
  }
  return list;
}
