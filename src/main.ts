import './style.css';
import * as THREE from 'three';
import { config } from './game/GameConfig';
import { GameLoop } from './game/GameLoop';
import { InputManager } from './core/InputManager';
import { buildEnvironment } from './court/Environment';
import { GameEvents } from './game/GameEvents';
import { ShuttleController } from './shuttle/ShuttleController';
import { ShuttleView } from './shuttle/ShuttleView';
import { installDevHooks } from './game/DevHooks';
import { loadCharacter } from './player/CharacterLoader';
import { KAI_RIG_DEF } from './player/ChibiRig';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap removed in three r187 (falls back to PCF)
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec8e6);
const camera = new THREE.PerspectiveCamera(config.camera.fov, 1, 0.1, 200);
camera.position.set(0, 1.6, 9.5);
camera.lookAt(0, 1.2, 0);

buildEnvironment(scene);

const events = new GameEvents();
const shuttle = new ShuttleController(events);
const shuttleView = new ShuttleView(shuttle);
scene.add(shuttleView.root);
const runtime = { forceRun: false };
installDevHooks({ shuttle, events, runtime, camera });

// Temporary placement (Task 6 moves characters into Game): Kai near, Mai far.
for (const [url, z, yaw] of [['/models/kai.glb', 4, 0], ['/models/mai.glb', -4, Math.PI]] as const) {
  const t0 = performance.now();
  loadCharacter(url, KAI_RIG_DEF).then(({ root }) => {
    root.position.set(0, 0, z);
    root.rotation.y = yaw;
    scene.add(root);
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    let tris = 0, meshes = 0;
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { meshes++; tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; } });
    console.log(`[character] ${url} meshes=${meshes} tris=${tris} height=${size.y.toFixed(3)} m, load ${(performance.now() - t0).toFixed(0)} ms`);
  }).catch((err) => console.error(`[character] failed to load ${url}`, err));
}

if (import.meta.env.DEV) (window as unknown as { __renderer: THREE.WebGLRenderer }).__renderer = renderer;

const input = new InputManager(canvas);
const overlay = document.getElementById('start-overlay') as HTMLElement;
overlay.addEventListener('click', () => input.requestPointerLock());
input.onPointerLockChange((locked) => overlay.classList.toggle('hidden', locked));

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const loop = new GameLoop({
  fixedDt: () => config.physics.fixedDt,
  maxFrameDt: () => config.physics.maxFrameDt,
  step: (dt) => { input.state.sampleFrame(0, 0); shuttle.step(dt, []); events.flush(); },
  render: (alpha) => { shuttleView.sync(alpha); renderer.render(scene, camera); },
});
loop.start();
