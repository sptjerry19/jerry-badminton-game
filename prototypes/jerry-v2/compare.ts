// PROTOTYPE - NOT FOR PRODUCTION
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ATHLETE_RIG_DEF } from '../../src/player/ChibiRig';
import { loadCharacter } from '../../src/player/CharacterLoader';
import { WardrobeLook } from '../../src/wardrobe/WardrobeLook';

// Same lights as the game's fitting room (src/ui/FittingViewer.ts).
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(devicePixelRatio); renderer.setScissorTest(true);
document.body.prepend(renderer.domElement);
const urls = [new URL('../../public/models/roster/jerry.glb', import.meta.url).href, new URL('./jerry.glb', import.meta.url).href];
const sides = await Promise.all(urls.map(async url => {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x142d42);
  scene.add(new THREE.HemisphereLight(0xf5f2ee, 0x7896bd, 2.15));
  const key = new THREE.DirectionalLight(0xffe1b7, 2.5); key.position.set(3, 4, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xb8dfff, 1.15); fill.position.set(-2, 2, -3); scene.add(fill);
  const { root } = await loadCharacter(url, ATHLETE_RIG_DEF);
  root.rotation.y = Math.PI; scene.add(root);
  return { scene, look: new WardrobeLook(root) };
}));
const camera = new THREE.PerspectiveCamera(28, 1, .01, 50);
const orbit = new OrbitControls(camera, renderer.domElement);
const views: Record<string, number[]> = { face: [0, 1.27, 1.25, 1.25], quarter: [.75, 1.32, 1.0, 1.25], side: [1.25, 1.27, 0, 1.25],
  body: [.9, .95, 3.2, .72], back: [.35, 1.5, -1.25, 1.24], top: [.3, 2.1, .8, 1.28] };
const show = (v: string) => { const [x, y, z, t] = views[v]; camera.position.set(x, y, z); orbit.target.set(0, t, 0); orbit.update(); };
let band = false;
const wear = (on: boolean) => { band = on; for (const s of sides) s.look.apply(on ? { headband: 'headband-a' } as never : {} as never); };
document.querySelectorAll<HTMLButtonElement>('[data-v]').forEach(b => b.onclick = () => show(b.dataset.v!));
document.getElementById('band')!.onclick = () => wear(!band);
const draw = () => {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h); camera.aspect = w / 2 / h; camera.updateProjectionMatrix();
  sides.forEach((s, i) => { renderer.setViewport(i * w / 2, 0, w / 2, h); renderer.setScissor(i * w / 2, 0, w / 2, h); renderer.render(s.scene, camera); });
};
show('face'); renderer.setAnimationLoop(draw);
Object.assign(window, { preview: { show, wear, ready: sides.every(s => s.look.ready) } });
