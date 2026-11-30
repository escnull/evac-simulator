/**
 * Agents (building occupants): spawning and the per-frame behaviour update.
 *
 * Each agent is a simple steering-based particle:
 *   - heads toward a target exit (initially the nearest one),
 *   - is pushed away from buildings, the hazard and nearby agents,
 *   - may become a casualty while inside the hazard radius,
 *   - is evacuated on reaching its exit.
 *
 * Note: agents currently own their Three.js mesh/material, so simulation and
 * rendering are still coupled here (as in the original single-file app).
 */
import { state } from '../core/state.js';
import { WORLD_SIZE, AGENT_COLORS } from '../core/constants.js';
import { getTerrainHeight } from './terrain.js';
import { randomSpawn } from './world.js';
import { log } from '../ui/log.js';

/** Create `count` agents at random open positions. */
export function spawnAgents(count, panic) {
  state.agents = [];
  state.agentGeo = new THREE.SphereGeometry(0.3, 8, 8);
  state.agentCount = count;

  for (let i = 0; i < count; i++) {
    const sp = randomSpawn();
    const mat = new THREE.MeshLambertMaterial({ color: AGENT_COLORS.idle });
    const mesh = new THREE.Mesh(state.agentGeo, mat);
    const th = getTerrainHeight(sp.x, sp.z);
    mesh.position.set(sp.x, th + 0.4, sp.z);
    mesh.castShadow = true;
    state.scene.add(mesh);

    let nearestExit = state.exits[0], nearestDist = Infinity;
    state.exits.forEach(ex => {
      const d = Math.hypot(sp.x - ex.pos.x, sp.z - ex.pos.z);
      if (d < nearestDist) { nearestDist = d; nearestExit = ex; }
    });

    state.agents.push({
      mesh, mat,
      pos: new THREE.Vector3(sp.x, th, sp.z),
      spawnPos: new THREE.Vector3(sp.x, th, sp.z),
      vel: new THREE.Vector3(),
      target: nearestExit,
      speed: (1.5 + Math.random()*1.0) * (0.7 + panic * 0.12),
      evacuated: false,
      casualty: false,
      inDanger: false,
      moving: false,
      wobble: Math.random()*Math.PI*2,
      panicMult: 0.8 + Math.random() * 0.4, // currently unused by the update step
      reactionDelay: Math.random() * (6 - panic) * 0.5, // currently unused by the update step
    });
  }
}

/**
 * Advance every agent by `dt` simulated seconds.
 * @returns {number} number of agents currently inside the hazard radius
 */
export function stepAgents(dt) {
  const s = state;
  let inDangerCount = 0;

  s.agents.forEach(a => {
    if (a.evacuated || a.casualty) return;

    // Casualty check
    if (s.hazardActive) {
      const d = a.pos.distanceTo(s.hazardPos);
      a.inDanger = d < s.hazardRadius;
      if (a.inDanger) {
        inDangerCount++;
        // Casualty probability (higher when deeper in zone, higher panic)
        const depthFactor = 1 - d / s.hazardRadius;
        const casChance = depthFactor * 0.004 * s.panicLevel * dt * s.simSpeed;
        if (Math.random() < casChance) {
          a.casualty = true;
          a.moving = false;
          a.mat.color.setHex(AGENT_COLORS.casualty);
          a.mesh.scale.set(0.6, 0.3, 0.6);
          s.casualtyCount++;
          if (s.casualtyCount > s.lastCasLogged) {
            log(`Casualty reported — ${s.casualtyCount} total`, 'danger');
            s.lastCasLogged = s.casualtyCount;
          }
          return;
        }
      }
    } else {
      a.inDanger = false;
    }

    if (!a.moving) {
      // Idle bob
      a.wobble += dt * 1.5;
      const th = getTerrainHeight(a.pos.x, a.pos.z);
      a.mesh.position.y = th + 0.4 + Math.sin(a.wobble) * 0.03;
      a.mat.color.setHex(AGENT_COLORS.idle);
      return;
    }

    // Check evacuation
    const distToExit = a.pos.distanceTo(a.target.pos);
    if (distToExit < 2.5) {
      a.evacuated = true;
      a.mesh.visible = false;
      s.evacuatedCount++;
      if (s.evacuatedCount > s.lastEvacLogged && s.evacuatedCount % 10 === 0) {
        log(`${s.evacuatedCount} agents evacuated (${Math.round(s.evacuatedCount/s.agentCount*100)}%)`, 'good');
        s.lastEvacLogged = s.evacuatedCount;
      }
      return;
    }

    // Update target if hazard nearby — pick exit farthest from hazard relative to agent
    if (s.hazardActive && a.pos.distanceTo(s.hazardPos) < s.hazardRadius * 2.5) {
      let bestExit = null, bestScore = -Infinity;
      s.exits.forEach(ex => {
        const dToExit = a.pos.distanceTo(ex.pos);
        const dHazToExit = s.hazardPos.distanceTo(ex.pos);
        const score = dHazToExit - dToExit * 0.25;
        if (score > bestScore) { bestScore = score; bestExit = ex; }
      });
      if (bestExit) a.target = bestExit;
    }

    // Steering
    const toTarget = new THREE.Vector3().subVectors(a.target.pos, a.pos).normalize();
    let avoid = new THREE.Vector3();

    // Building avoidance
    s.buildingDefs.forEach(b => {
      const dx = a.pos.x - b.x, dz = a.pos.z - b.z;
      const overlapX = (b.w/2 + 2.2) - Math.abs(dx);
      const overlapZ = (b.d/2 + 2.2) - Math.abs(dz);
      if (overlapX > 0 && overlapZ > 0) {
        if (Math.abs(dx) > Math.abs(dz)) { avoid.x += Math.sign(dx) * 2.5; }
        else { avoid.z += Math.sign(dz) * 2.5; }
      }
    });

    // Hazard repulsion
    if (s.hazardActive) {
      const awayFromHazard = new THREE.Vector3().subVectors(a.pos, s.hazardPos);
      const hDist = awayFromHazard.length();
      if (hDist < s.hazardRadius * 2.5) {
        awayFromHazard.normalize().multiplyScalar(5 / (hDist + 0.1));
        avoid.add(awayFromHazard);
      }
    }

    // Agent separation
    s.agents.forEach(other => {
      if (other === a || other.evacuated || other.casualty) return;
      const sep = new THREE.Vector3().subVectors(a.pos, other.pos);
      const d = sep.length();
      if (d < 1.4 && d > 0) { sep.normalize().multiplyScalar(0.35 / d); avoid.add(sep); }
    });

    const panicSpeed = a.inDanger ? a.speed * 1.4 : a.speed;
    const desired = toTarget.clone().add(avoid).normalize().multiplyScalar(panicSpeed * dt);
    a.vel.lerp(desired, 0.18);
    a.pos.add(a.vel);

    a.pos.x = Math.max(-WORLD_SIZE/2+1, Math.min(WORLD_SIZE/2-1, a.pos.x));
    a.pos.z = Math.max(-WORLD_SIZE/2+1, Math.min(WORLD_SIZE/2-1, a.pos.z));

    const th = getTerrainHeight(a.pos.x, a.pos.z);
    a.wobble += dt * (a.inDanger ? 14 : 8);
    const bobY = Math.sin(a.wobble) * 0.08;
    a.mesh.position.set(a.pos.x, th + 0.4 + bobY, a.pos.z);
    a.mat.color.setHex(a.inDanger ? AGENT_COLORS.danger : AGENT_COLORS.moving);
  });

  return inDangerCount;
}
