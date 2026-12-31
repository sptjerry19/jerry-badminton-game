import { afterEach, expect, it, vi } from 'vitest';
import { BufferAttribute, type BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, Scene, SphereGeometry } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
// @ts-expect-error Plain Node module of the build scripts.
import { compress } from '../scripts/compress-glb.mjs';
import { GLTFLoader } from '../src/core/GltfLoader';

afterEach(() => vi.unstubAllGlobals());

/** Corners of every triangle, whatever their order in the file: place, bones, weights and colour to the last bit. */
const triangles = (g: BufferGeometry) => Array.from({ length: g.index!.count / 3 }, (_, t) => {
  const corners = [0, 1, 2].map(k => ['position', 'skinIndex', 'skinWeight', 'color'].map(name => {
    const a = g.getAttribute(name), i = g.index!.getX(t * 3 + k);
    return Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize)).join();
  }).join('|'));
  return [0, 1, 2].map(k => [...corners.slice(k), ...corners.slice(0, k)].join('#')).sort()[0]!;
}).sort();

it('packs a model without moving a node, a corner or a weight', async () => {
  vi.stubGlobal('FileReader', class {
    result?: ArrayBuffer; onloadend?: () => void;
    readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); }
  });
  const scene = new Scene(), joint = new Group(), shape = new SphereGeometry(.365, 24, 16), count = shape.getAttribute('position').count;
  const bytes = (row: (i: number) => number[]) => new Uint8Array(Array.from({ length: count }, (_, i) => row(i)).flat());
  shape.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => new Color().setHSL(i / count, .7, .4).toArray()).flat()), 3));
  shape.setAttribute('skinIndex', new BufferAttribute(bytes(i => [i % 19, 3, 0, 0]), 4));
  shape.setAttribute('skinWeight', new BufferAttribute(bytes(i => [255 - i % 100, i % 100, 0, 0]), 4, true));
  joint.name = 'Racket'; joint.position.set(.1, 1 / 3, -Math.SQRT2); joint.rotation.set(.3, -1.1, 2.2); joint.userData = { official: true };
  scene.userData = { gameReady: true };
  joint.add(Object.assign(new Mesh(shape, new MeshStandardMaterial({ vertexColors: true })), { name: 'Face' })); scene.add(joint);
  const plain = new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true }) as ArrayBuffer), packed: Uint8Array<ArrayBuffer> = compress(plain);
  expect(packed.length).toBeLessThan(plain.length * .6);
  expect(compress(packed)).toBe(packed);

  const [before, after] = (await Promise.all([plain, packed].map(b => new GLTFLoader().parseAsync(b.buffer, '')))).map(g => g.scene);
  expect(after!.userData).toEqual(before!.userData);
  const [was, is] = [before!, after!].map(s => s.getObjectByName('Racket')!);
  expect(is!.matrix.elements).toEqual(was!.matrix.elements);
  expect(is!.userData).toEqual({ name: 'Racket', official: true });
  const [old, now] = [before!, after!].map(s => (s.getObjectByName('Face') as Mesh).geometry);
  expect(triangles(now!)).toEqual(triangles(old!));
  const n = now!.getAttribute('normal'), p = now!.getAttribute('position');
  // On a ball the normal is the place itself, so the rounding shows directly.
  for (let i = 0; i < n.count; i++) for (const axis of ['getX', 'getY', 'getZ'] as const) expect(Math.abs(n[axis](i) - p[axis](i) / .365)).toBeLessThan(.0015);
});
