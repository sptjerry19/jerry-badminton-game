import './style.css';
import * as THREE from 'three';
import { config } from './game/GameConfig';
import { GameLoop } from './game/GameLoop';
import { InputManager } from './core/InputManager';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap removed in three r187 (falls back to PCF)
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ec8e6);
const camera = new THREE.PerspectiveCamera(config.camera.fov, 1, 0.1, 200);
camera.position.set(0, 2.6, 8);
camera.lookAt(0, 0.8, 0);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 20),
  new THREE.MeshStandardMaterial({ color: 0x3f8f5a }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(4, 10, 6);
sun.castShadow = true;
scene.add(sun);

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
  step: () => { input.state.sampleFrame(0, 0); },
  render: () => { renderer.render(scene, camera); },
});
loop.start();
