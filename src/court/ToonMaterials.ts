import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

let gradient: THREE.DataTexture | null = null;
let outlineMat: THREE.MeshBasicMaterial | null = null;

/** Shared 3-step lighting ramp. */
export function toonGradient(): THREE.DataTexture {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

export function toonMaterial(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
}

export function isSharedToonResource(value: THREE.Material | THREE.Texture): boolean {
  return value === gradient || value === outlineMat;
}

const MAX_OFFSET = 2; // × thickness, caps spikes at very sharp edges

/**
 * Copy of `src` with each (position-merged) vertex moved so it sits `t` metres off every
 * adjacent face plane (least squares): smooth surfaces get a uniform shell, hard edges are mitred.
 */
function inflate(src: THREE.BufferGeometry, t: number): THREE.BufferGeometry {
  const g = src.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
  const merged = mergeVertices(g.index ? g.toNonIndexed() : g, 1e-5);
  const pos = merged.attributes.position as THREE.BufferAttribute;
  const index = merged.index!;
  const acc = Array.from({ length: pos.count }, () => ({ m: new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0), r: new THREE.Vector3(), n: 0 }));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    a.fromBufferAttribute(pos, ids[0]); b.fromBufferAttribute(pos, ids[1]); c.fromBufferAttribute(pos, ids[2]);
    fn.subVectors(c, b).cross(a.sub(b));
    if (fn.lengthSq() < 1e-16) continue;
    fn.normalize();
    for (const v of ids) {
      const e = acc[v].m.elements;
      e[0] += fn.x * fn.x; e[1] += fn.y * fn.x; e[2] += fn.z * fn.x;
      e[3] += fn.x * fn.y; e[4] += fn.y * fn.y; e[5] += fn.z * fn.y;
      e[6] += fn.x * fn.z; e[7] += fn.y * fn.z; e[8] += fn.z * fn.z;
      acc[v].r.addScaledVector(fn, t);
      acc[v].n++;
    }
  }
  const d = new THREE.Vector3();
  for (let v = 0; v < pos.count; v++) {
    const { m, r, n } = acc[v];
    if (!n) continue;
    const e = m.elements, eps = 0.02 * n;
    e[0] += eps; e[4] += eps; e[8] += eps;
    if (Math.abs(m.determinant()) < 1e-12) continue;
    d.copy(r).applyMatrix3(m.invert());
    if (d.length() > MAX_OFFSET * t) d.setLength(MAX_OFFSET * t);
    pos.setXYZ(v, pos.getX(v) + d.x, pos.getY(v) + d.y, pos.getZ(v) + d.z);
  }
  return merged;
}

/** Inverted-hull outline: back-faces of a copy inflated along smoothed normals, child of `mesh`. */
export function addOutline(mesh: THREE.Mesh, thickness: number): THREE.Mesh {
  outlineMat ??= new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
  const hull = new THREE.Mesh(inflate(mesh.geometry, thickness), outlineMat);
  hull.name = 'outline';
  mesh.add(hull);
  return hull;
}
