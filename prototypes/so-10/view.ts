// PROTOTYPE - NOT FOR PRODUCTION
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ATHLETE_RIG_DEF } from '../../src/player/ChibiRig';
import { loadCharacter } from '../../src/player/CharacterLoader';

// Same lights as the game's fitting room (src/ui/FittingViewer.ts).
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(devicePixelRatio);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x35566f);
scene.add(new THREE.HemisphereLight(0xf5f2ee, 0x7896bd, 2.15));
const key = new THREE.DirectionalLight(0xffe1b7, 2.5); key.position.set(3, 4, 4); scene.add(key);
const fill = new THREE.DirectionalLight(0xb8dfff, 1.15); fill.position.set(-2, 2, -3); scene.add(fill);
const { root } = await loadCharacter(new URL('./so-10.glb', import.meta.url).href, ATHLETE_RIG_DEF);
root.rotation.y = Math.PI; scene.add(root);
const camera = new THREE.PerspectiveCamera(28, 1, .01, 50), orbit = new OrbitControls(camera, renderer.domElement);
const views: Record<string, number[]> = { face: [0, 1.25, 1.3, 1.2], quarter: [.75, 1.3, 1.05, 1.2], side: [1.3, 1.25, 0, 1.2], body: [.8, .95, 3.3, .66], back: [-.35, 1.1, -2, 1] };
const show = (v: string) => { const [x, y, z, t] = views[v]!; camera.position.set(x!, y!, z!); orbit.target.set(0, t!, 0); orbit.update(); };
document.querySelectorAll<HTMLButtonElement>('[data-v]').forEach(b => { b.onclick = () => show(b.dataset.v!); });
show('body');
renderer.setAnimationLoop(() => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.render(scene, camera); });
Object.assign(window, { preview: { show } });
