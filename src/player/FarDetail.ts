/// <reference path="../vite-env.d.ts" />
import * as THREE from 'three';

/** A figure lower than this share of the picture is drawn with fewer triangles. */
const SMALL = .5;
const KEEP = .34, MIN_TRIANGLES = 700;
/** Loaded beside the game, by the browser alone: a match server draws nothing, and nobody waits for it. */
let simplifier: typeof import('three/examples/jsm/libs/meshopt_simplifier.module.js').MeshoptSimplifier | undefined;
if (typeof window !== 'undefined') void import('three/examples/jsm/libs/meshopt_simplifier.module.js').then(async ({ MeshoptSimplifier: m }) => { await m.ready; simplifier = m; }).catch(e => console.warn('Figures stay detailed', e));
const coarse = new WeakMap<THREE.BufferGeometry, THREE.BufferAttribute>();

/** The same vertices joined by fewer triangles; open edges stay, so that parts still meet. */
function thin(geometry: THREE.BufferGeometry, { simplify }: NonNullable<typeof simplifier>): THREE.BufferAttribute {
  let index = coarse.get(geometry);
  if (!index) {
    const at = geometry.getAttribute('position'), all = new Uint32Array(geometry.index!.array), places = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) places.set([at.getX(i), at.getY(i), at.getZ(i)], i * 3);
    const [few] = simplify(all, places, 3, Math.floor(all.length * KEEP / 3) * 3, .02, ['LockBorder']);
    index = new THREE.BufferAttribute(at.count < 65536 ? new Uint16Array(few) : few, 1);
    coarse.set(geometry, index);
  }
  return index;
}

/** Draw the parts of `figure`, `height` metres tall, with fewer triangles whenever it is small in the picture. */
export function thinWhenFar(figure: THREE.Object3D, height: number): void {
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  figure.traverse(part => {
    if (!(part instanceof THREE.Mesh) || !part.geometry.index || part.geometry.index.count < MIN_TRIANGLES * 3) return;
    let whole: THREE.BufferAttribute | null = null;
    part.onBeforeRender = (_, __, camera, geometry) => {
      if (!simplifier || !(camera instanceof THREE.PerspectiveCamera)) return;
      const far = from.setFromMatrixPosition(camera.matrixWorld).distanceTo(to.setFromMatrixPosition(figure.matrixWorld));
      if (height * camera.projectionMatrix.elements[5]! / (2 * far) > SMALL) return;
      whole = geometry.index; geometry.index = thin(geometry, simplifier);
    };
    part.onAfterRender = (_, __, ___, geometry) => { if (whole) { geometry.index = whole; whole = null; } };
  });
}
