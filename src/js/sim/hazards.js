/**
 * Hazard lifecycle: placement, triggering, clearing, growth and particles.
 * Type-specific numbers live in config/hazardTypes.js.
 */
import { state } from '../core/state.js';
import { HAZARD_TYPES } from '../config/hazardTypes.js';
import { getTerrainHeight } from './terrain.js';
import { isBuildingAt } from './world.js';
import { log } from '../ui/log.js';
import { updatePhaseUI, setStatusBadge, showHazardInfo, hideHazardInfo, setHazardButtonArmed } from '../ui/hud.js';

/** Remove any previous hazard, place a new (inactive) one of `type`, and build its visuals. */
export function buildHazard(type) {
  const s = state;

  // Cleanup old
  if (s.hazardMesh) { s.scene.remove(s.hazardMesh); s.hazardMesh = null; }
  s.hazardParticles.forEach(p => s.scene.remove(p));
  s.hazardParticles = [];

  s.hazardType = type;
  s.hazardActive = false;
  s.hazardRadius = 0;

  // Place hazard near center but not on building
  let hx = 2, hz = 3;
  for (let i = 0; i < 50; i++) {
    hx = (Math.random()-0.5)*20; hz = (Math.random()-0.5)*20;
    if (!isBuildingAt(hx, hz, 3)) break;
  }
  s.hazardPos = new THREE.Vector3(hx, 0, hz);

  // Hazard parameters vary by type
  const cfg = HAZARD_TYPES[type];
  if (cfg) {
    s.hazardGrowthRate = cfg.growthRate;
    s.hazardTarget = cfg.targetRadius;
  }

  const hazardGeo = new THREE.SphereGeometry(1, 20, 20);
  s.hazardMat = new THREE.MeshBasicMaterial({ color: cfg && cfg.color, transparent: true, opacity: cfg && cfg.opacity });
  s.hazardMesh = new THREE.Mesh(hazardGeo, s.hazardMat);
  s.hazardMesh.visible = false;
  s.scene.add(s.hazardMesh);

  // Particles for fire/explosion
  if (type === 'fire' || type === 'explosion') {
    for (let i = 0; i < 36; i++) {
      const geo = new THREE.SphereGeometry(0.15 + Math.random()*0.25, 6, 6);
      const col = Math.random() > 0.5 ? (type==='explosion' ? 0xffee00 : 0xff4400) : 0xff8800;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7 });
      const p = new THREE.Mesh(geo, mat);
      p.userData = { offset: Math.random()*Math.PI*2, speed: 0.5+Math.random()*2, r: Math.random()*2.0 };
      p.visible = false;
      s.scene.add(p);
      s.hazardParticles.push(p);
    }
  }
  // Gas cloud puffs
  if (type === 'gas') {
    for (let i = 0; i < 20; i++) {
      const geo = new THREE.SphereGeometry(0.5 + Math.random()*0.5, 6, 6);
      const mat = new THREE.MeshBasicMaterial({ color: 0xaaff44, transparent: true, opacity: 0.3 });
      const p = new THREE.Mesh(geo, mat);
      p.userData = { offset: Math.random()*Math.PI*2, speed: 0.2+Math.random()*0.5, r: Math.random()*3 };
      p.visible = false;
      s.scene.add(p);
      s.hazardParticles.push(p);
    }
  }
}

/** Activate the hazard and, after a short alert period, start the evacuation. */
export function triggerHazard() {
  const s = state;
  if (s.hazardActive) return;
  s.hazardActive = true;
  s.hazardRadius = s.hazardType === 'explosion' ? 0.5 : 0.1;
  const th = getTerrainHeight(s.hazardPos.x, s.hazardPos.z);
  s.hazardMesh.position.set(s.hazardPos.x, th + 1, s.hazardPos.z);
  s.hazardMesh.visible = true;
  s.hazardParticles.forEach(p => p.visible = true);

  s.simPhase = 'alert';
  updatePhaseUI();

  const typeName = s.hazardType.toUpperCase();
  setStatusBadge('hazard', `⚠ ${typeName} ACTIVE`);
  showHazardInfo(`⚠ ${typeName} ACTIVE`);

  log(`⚠ ${typeName} TRIGGERED at (${s.hazardPos.x.toFixed(1)}, ${s.hazardPos.z.toFixed(1)})`, 'danger');
  log('Agents receiving evacuation signal…', 'warn');

  setHazardButtonArmed(true);

  // Agents start moving after a short alert period (wall-clock time)
  setTimeout(() => {
    s.simPhase = 'evacuating';
    updatePhaseUI();
    setStatusBadge('evacuating', '▶ EVACUATING');
    s.agents.forEach(a => { if (!a.evacuated && !a.casualty) a.moving = true; });
    log('Evacuation in progress', 'warn');
  }, 800);
}

/** Deactivate the hazard; agents keep evacuating toward their nearest exit. */
export function clearHazard() {
  const s = state;
  s.hazardActive = false;
  s.hazardRadius = 0;
  s.hazardMesh.visible = false;
  s.hazardParticles.forEach(p => p.visible = false);
  hideHazardInfo();
  setStatusBadge('evacuating', '▶ EVACUATING');
  log('Hazard cleared — evacuation continues', 'warn');

  setHazardButtonArmed(false);

  s.agents.forEach(a => {
    if (!a.evacuated && !a.casualty) {
      a.inDanger = false;
      let nearest = s.exits[0], nDist = Infinity;
      s.exits.forEach(ex => {
        const d = a.pos.distanceTo(ex.pos);
        if (d < nDist) { nDist = d; nearest = ex; }
      });
      a.target = nearest;
    }
  });
}

/** Grow the active hazard by `dt` simulated seconds. */
export function growHazard(dt) {
  const s = state;
  if (s.hazardActive && s.hazardRadius < s.hazardTarget) {
    s.hazardRadius = Math.min(s.hazardTarget, s.hazardRadius + dt * s.hazardGrowthRate);
    s.hazardMesh.scale.setScalar(s.hazardRadius);
  }
}

/** Animate particles orbiting the active hazard (driven by real time, not sim time). */
export function animateHazardParticles() {
  const s = state;
  if (!s.hazardActive) return;
  s.hazardParticles.forEach((p, i) => {
    const t = s.fireAnimT * p.userData.speed + p.userData.offset;
    const r = p.userData.r;
    const th = getTerrainHeight(s.hazardPos.x, s.hazardPos.z);
    p.position.set(
      s.hazardPos.x + Math.sin(t) * r,
      th + 0.5 + (Math.sin(t*1.3+i)*0.5+0.5) * (s.hazardType==='gas'?1.5:3),
      s.hazardPos.z + Math.cos(t*0.8) * r
    );
    p.material.opacity = 0.3 + 0.4 * Math.abs(Math.sin(t*2));
  });
}
