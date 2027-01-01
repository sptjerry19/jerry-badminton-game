/// <reference path="../vite-env.d.ts" />
import * as THREE from 'three';

/**
 * Levels of detail of a figure: LOD0 is the file as it is; LOD1 and LOD2 keep fewer triangles between the same
 * vertices, so skin weights, bones and grips stay what they are. `below` is the height of the figure as a share of the
 * picture under which a level is used, `keep` the share of triangles, `error` how far the surface may move (share of its size).
 */
export const LEVELS = [
  { below: Infinity, keep: 1, error: 0 },
  { below: .5, keep: .34, error: .02 },
  { below: .24, keep: .15, error: .05 },
] as const;
/** A level holds on a little past its border, or a figure that stands on it would flicker. */
const HOLD = .06, MIN_TRIANGLES = 700;

/** The level for a figure that fills `share` of the picture's height, when it is drawn at level `now`. */
export function levelFor(share: number, now = 0): number {
  let level = 0; for (let i = 1; i < LEVELS.length; i++) if (share <= LEVELS[i]!.below) level = i;
  if (level < now && share <= LEVELS[now]!.below * (1 + HOLD)) return now;
  return level;
}

type Simplifier = Pick<typeof import('three/examples/jsm/libs/meshopt_simplifier.module.js').MeshoptSimplifier, 'simplify'>;
/** Loaded beside the game, by the browser alone: a match server draws nothing, and nobody waits for it. Without it figures stay at LOD0. */
let simplifier: Simplifier | undefined;
if (typeof window !== 'undefined') void import('three/examples/jsm/libs/meshopt_simplifier.module.js').then(async ({ MeshoptSimplifier: m }) => { await m.ready; simplifier = m; }).catch(e => console.warn('Figures stay detailed', e));
const coarse = new WeakMap<THREE.BufferGeometry, (THREE.BufferAttribute | undefined)[]>();

/** The same vertices joined by fewer triangles. Open edges stay, so that parts still meet; only the last level, far away, may move them. */
export function thin(geometry: THREE.BufferGeometry, level: number, { simplify }: Simplifier): THREE.BufferAttribute {
  let levels = coarse.get(geometry); if (!levels) coarse.set(geometry, levels = []);
  let index = levels[level];
  if (!index) {
    const at = geometry.getAttribute('position'), all = new Uint32Array(geometry.index!.array), places = new Float32Array(at.count * 3), { keep, error } = LEVELS[level]!;
    for (let i = 0; i < at.count; i++) places.set([at.getX(i), at.getY(i), at.getZ(i)], i * 3);
    const [few] = simplify(all, places, 3, Math.floor(all.length * keep / 3) * 3, error, level === LEVELS.length - 1 ? [] : ['LockBorder']);
    index = new THREE.BufferAttribute(at.count < 65536 ? new Uint16Array(few) : few, 1);
    levels[level] = index;
  }
  return index;
}

/** Draw the parts of `figure`, `height` metres tall, with fewer triangles the smaller it is in the picture. */
export function thinWhenFar(figure: THREE.Object3D, height: number): void {
  const from = new THREE.Vector3(), to = new THREE.Vector3(); let now = 0;
  figure.traverse(part => {
    if (!(part instanceof THREE.Mesh) || !part.geometry.index || part.geometry.index.count < MIN_TRIANGLES * 3) return;
    let whole: THREE.BufferAttribute | null = null;
    part.onBeforeRender = (_, __, camera, geometry) => {
      if (!simplifier || !(camera instanceof THREE.PerspectiveCamera)) return;
      const far = from.setFromMatrixPosition(camera.matrixWorld).distanceTo(to.setFromMatrixPosition(figure.matrixWorld));
      now = levelFor(height * camera.projectionMatrix.elements[5]! / (2 * far), now); if (!now) return;
      whole = geometry.index; geometry.index = thin(geometry, now, simplifier);
    };
    part.onAfterRender = (_, __, ___, geometry) => { if (whole) { geometry.index = whole; whole = null; } };
  });
}
