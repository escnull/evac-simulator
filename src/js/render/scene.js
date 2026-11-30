/**
 * Three.js scene setup: renderer, camera, orbit controls, lighting and terrain.
 */
import { state } from '../core/state.js';
import { WORLD_SIZE, TERRAIN_GRID } from '../core/constants.js';
import { terrainHeightAt } from '../sim/terrain.js';
import { $ } from '../utils/dom.js';

/** (Re)create the renderer, scene, camera, lights and terrain. */
export function initScene() {
  const s = state;
  if (s.renderer) {
    s.renderer.dispose();
    $('canvas-container').innerHTML = '';
  }

  const W = window.innerWidth, H = window.innerHeight;
  s.renderer = new THREE.WebGLRenderer({ antialias: true });
  s.renderer.setSize(W, H);
  s.renderer.shadowMap.enabled = true;
  s.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  s.renderer.setClearColor(0x0a1520);
  $('canvas-container').appendChild(s.renderer.domElement);

  s.scene = new THREE.Scene();
  s.scene.fog = new THREE.FogExp2(0x0a1520, 0.016);

  s.camera = new THREE.PerspectiveCamera(55, W/H, 0.1, 500);
  s.camera.position.set(0, 30, 40);
  s.camera.lookAt(0, 0, 0);

  attachOrbitControls(s.renderer.domElement);
  addLighting(s.scene);
  buildTerrain(s.scene);
}

/** Drag to orbit, scroll to zoom. */
function attachOrbitControls(el) {
  const s = state;
  el.addEventListener('mousedown', e => { s.isDragging = true; s.lastMouse = {x:e.clientX,y:e.clientY}; });
  el.addEventListener('mouseup', () => s.isDragging = false);
  el.addEventListener('mousemove', e => {
    if (!s.isDragging) return;
    const dx = e.clientX - s.lastMouse.x, dy = e.clientY - s.lastMouse.y;
    s.camTheta -= dx * 0.008;
    s.camPhi = Math.max(0.15, Math.min(Math.PI/2.2, s.camPhi + dy * 0.006));
    s.lastMouse = {x:e.clientX,y:e.clientY};
  });
  el.addEventListener('wheel', e => {
    s.camRadius = Math.max(18, Math.min(100, s.camRadius + e.deltaY * 0.05));
  });
}

function addLighting(scene) {
  scene.add(new THREE.AmbientLight(0x223344, 0.6));
  const sun = new THREE.DirectionalLight(0xffeedd, 1.1);
  sun.position.set(20, 40, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048; sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 200;
  sun.shadow.camera.left = -80; sun.shadow.camera.right = 80;
  sun.shadow.camera.top = 80; sun.shadow.camera.bottom = -80;
  scene.add(sun);
}

/** Build the terrain mesh and record its vertex heights in state.heightMap. */
function buildTerrain(scene) {
  const s = state;
  s.terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_GRID, TERRAIN_GRID);
  s.terrainGeo.rotateX(-Math.PI/2);
  const pos = s.terrainGeo.attributes.position;
  s.heightMap = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeightAt(x, z);
    pos.setY(i, h);
    s.heightMap.push({x, z, h});
  }
  s.terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshLambertMaterial({ color: 0x2d4a35 });
  s.terrain = new THREE.Mesh(s.terrainGeo, terrainMat);
  s.terrain.receiveShadow = true;
  scene.add(s.terrain);

  const gridHelper = new THREE.GridHelper(WORLD_SIZE, 30, 0x1a3020, 0x1a3020);
  gridHelper.material.opacity = 0.25;
  gridHelper.material.transparent = true;
  scene.add(gridHelper);
}

/** Position the orbit camera from its spherical coordinates. */
export function updateCamera() {
  const s = state;
  const cx = s.camRadius * Math.sin(s.camTheta) * Math.sin(s.camPhi);
  const cy = s.camRadius * Math.cos(s.camPhi);
  const cz = s.camRadius * Math.cos(s.camTheta) * Math.sin(s.camPhi);
  s.camera.position.set(cx, cy, cz);
  s.camera.lookAt(0, 2, 0);
}

export function renderFrame() {
  state.renderer.render(state.scene, state.camera);
}

/** Keep the renderer and camera in sync with the window size. */
export function handleResize() {
  const s = state;
  if (!s.renderer) return;
  s.renderer.setSize(window.innerWidth, window.innerHeight);
  s.camera.aspect = window.innerWidth / window.innerHeight;
  s.camera.updateProjectionMatrix();
}
