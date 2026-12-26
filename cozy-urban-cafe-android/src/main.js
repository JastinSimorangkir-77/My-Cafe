import * as THREE from 'three';
import { TouchCameraRig } from './controls/TouchCameraRig.js';
import { TouchControls } from './controls/touchControls.js';
import { CafeGameplay } from './game/cafeGameplay.js';
import { UiOverlay } from './ui/uiOverlay.js';
import { buildIntersectionCafeScene } from './world/IntersectionCafeScene.js';
import { TrafficCycle } from './world/trafficCycle.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 120);
const cameraRig = new TouchCameraRig(camera);

const trafficCycle = new TrafficCycle();
const world = buildIntersectionCafeScene(scene, trafficCycle);

const ui = new UiOverlay();
const gameplay = new CafeGameplay(ui);

const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);

function raycastFrom(ndc) {
  raycaster.setFromCamera(ndc, camera);
  raycaster.far = 5.5;
  const hits = raycaster.intersectObjects(world.interactables, false);
  if (hits.length > 0 && hits[0].object.userData.interactId) {
    gameplay.interactWith(hits[0].object.userData.interactId);
    return true;
  }
  return false;
}

const touchControls = new TouchControls(
  canvas,
  document.getElementById('joy-base'),
  document.getElementById('joy-thumb'),
  document.getElementById('btn-interact'),
  {
    onLookDelta: (dx, dy) => cameraRig.addLookDelta(dx, dy),
    onInteract: () => {
      if (!raycastFrom(centerNdc)) {
        ui.toast('Arahkan titik tengah ke Rak Gelas, Mesin, atau Meja.');
      }
    },
    onTapWorld: (clientX, clientY) => {
      const ndc = new THREE.Vector2(
        (clientX / window.innerWidth) * 2 - 1,
        -(clientY / window.innerHeight) * 2 + 1
      );
      raycastFrom(ndc);
    },
  }
);

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);
resize();

// Pause saat aplikasi di background
let paused = false;
document.addEventListener('visibilitychange', () => {
  paused = document.hidden;
  if (!paused) clock.getDelta();
});

const clock = new THREE.Clock();
let rafId = 0;

function animate() {
  rafId = requestAnimationFrame(animate);
  if (paused) return;

  // Clamp delta max 0.05s agar konsisten di 60Hz & 120Hz
  const dt = Math.min(clock.getDelta(), 0.05);
  trafficCycle.update(dt);
  world.update(dt);
  cameraRig.update(dt, touchControls.moveX, touchControls.moveZ);
  renderer.render(scene, camera);
}

animate();

// Cleanup aman jika halaman ditutup/di-unmount
window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(rafId);
  window.removeEventListener('resize', resize);
  touchControls.dispose();
  world.dispose();
  ui.dispose();
  renderer.dispose();
});
