import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { addOutline } from '../src/court/ToonMaterials';

function bbox(mesh: THREE.Mesh): THREE.Box3 {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone();
}

describe('addOutline', () => {
  it('grows an off-centre elongated box by ~thickness on every side, centre unchanged', () => {
    const geo = new THREE.BoxGeometry(0.3, 0.1, 0.1).translate(0, 0.62, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
    const t = 0.012;
    const hull = addOutline(mesh, t);
    expect(hull.parent).toBe(mesh);
    const a = bbox(mesh), b = bbox(hull);
    const grow = (x: number, y: number) => Math.abs(x - y);
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(grow(a.min[axis], b.min[axis])).toBeGreaterThan(t * 0.8);
      expect(grow(a.min[axis], b.min[axis])).toBeLessThan(t * 1.2);
      expect(grow(a.max[axis], b.max[axis])).toBeGreaterThan(t * 0.8);
      expect(grow(a.max[axis], b.max[axis])).toBeLessThan(t * 1.2);
    }
    const ca = a.getCenter(new THREE.Vector3()), cb = b.getCenter(new THREE.Vector3());
    expect(ca.distanceTo(cb)).toBeLessThan(1e-6);
    expect(hull.scale.x).toBe(1);
  });
  it('leaves the original geometry untouched and shares one hull material', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const before = Array.from(geo.attributes.position.array);
    const m1 = new THREE.Mesh(geo), m2 = new THREE.Mesh(new THREE.SphereGeometry(0.2));
    const h1 = addOutline(m1, 0.01), h2 = addOutline(m2, 0.01);
    expect(Array.from(geo.attributes.position.array)).toEqual(before);
    expect(h1.geometry).not.toBe(geo);
    expect(h1.material).toBe(h2.material);
  });
});
