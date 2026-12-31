// Writes public/models/shuttle.glb: a feather shuttlecock to the measures of the BWF laws. Usage: node scripts/props/shuttle.mjs
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { writeFileSync } from 'node:fs';
import { compress } from '../compress-glb.mjs';

globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); } };
// Metres: sixteen feathers 64 mm long whose tips lie on a circle 66 mm wide, in a cork 26 mm wide.
const FEATHERS = 16, LONG = .064, TIP = .033, ROOT = .0098, CORK = .013, TAU = Math.PI * 2;
const paint = (g, colour) => { const c = new T.Color(), p = g.attributes.position, rgb = []; for (let i = 0; i < p.count; i++) { c.set(typeof colour === 'function' ? colour(i) : colour); rgb.push(c.r, c.g, c.b); } g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3)); g.deleteAttribute('uv'); return g; };
const surface = (rows, colour) => { const n = rows[0].length, index = []; for (let i = 1; i < rows.length; i++) for (let j = 1; j < n; j++) { const a = (i - 1) * n + j - 1, b = a + 1, c = a + n, d = c + 1; index.push(a, b, c, b, d, c); } const g = new T.BufferGeometry().setIndex(index); g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3)); g.computeVertexNormals(); return paint(g, colour); };
/** Middle of a shaft: straight out of the cork, curving inward a little at the tip. */
const shaft = t => [ROOT + (TIP - ROOT) * (t - .06 * t * t) / .94, LONG * t];
const feathers = [];
for (let i = 0; i < FEATHERS; i++) {
  const place = new T.Matrix4().makeRotationY(i / FEATHERS * TAU), quill = [], vane = [], ACROSS = [-1, -.6, -.2, 0, .2, .6, 1];
  for (let k = 0; k <= 6; k++) { const t = k / 6, [r, y] = shaft(t), w = .00095 * (1 - .62 * t); quill.push(Array.from({ length: 5 }, (_, j) => [w * Math.cos(j / 4 * TAU), y, r + w * Math.sin(j / 4 * TAU)])); }
  for (let k = 0; k <= 12; k++) {
    const t = .42 + .58 * k / 12, u = k / 12, half = .0088 * Math.min(1, .30 + u * 1.7) * (u > .72 ? Math.sqrt(Math.max(.02, 1 - ((u - .72) / .285) ** 2)) : 1);
    // Every vane is turned a little about its shaft, so each lies over the next one.
    vane.push(ACROSS.map(q => { const [r, y] = shaft(t), x = q * half; return [x, y - .0022 * Math.abs(q) * (1 - u) + (k === 12 ? -.0012 * q * q : 0), r + x * .30 - .0011 * q * q + .0003]; }));
  }
  feathers.push(surface(quill, 0xefe6d2).applyMatrix4(place), surface(vane, n => { const across = n % 7, row = Math.floor(n / 7); return new T.Color(0xf4f1e8).multiplyScalar((across === 3 ? .84 : (row + across) % 2 ? .93 : 1) * (1 - .05 * across) * (.80 + .20 * Math.min(1, row / 7))); }).applyMatrix4(place));
}
// Two rounds of thread tie the shafts together.
for (const t of [.17, .33]) { const [r, y] = shaft(t); feathers.push(paint(new T.TorusGeometry(r + .0003, .00055, 5, 48).rotateX(Math.PI / 2).translate(0, y, 0), 0xf4f0e4)); }
const cork = new T.LatheGeometry([[0, -.0245], [.0045, -.0236], [.0085, -.0208], [.0114, -.0165], [.0127, -.0115], [CORK, -.006], [CORK, .0004], [.0123, .0014], [.0088, .0017], [0, .0017]].map(p => new T.Vector2(...p)), 28);
const scene = new T.Scene(), add = (name, g, o) => { const m = new T.Mesh(g, new T.MeshStandardMaterial({ name, vertexColors: true, metalness: 0, ...o })); m.name = name; scene.add(m); };
add('Cork', mergeGeometries([paint(cork, 0xece4d2), paint(new T.CylinderGeometry(CORK + .00025, CORK + .00025, .0032, 28, 1, true).translate(0, -.0012, 0), 0x1f7a4c)]), { roughness: .48 });
add('Feathers', mergeGeometries(feathers), { roughness: .82, side: T.DoubleSide });
const bytes = compress(new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true })));
writeFileSync(new URL('../../public/models/shuttle.glb', import.meta.url), bytes);
let triangles = 0; scene.traverse(o => { if (o.isMesh) triangles += o.geometry.index.count / 3; }); console.log('shuttle.glb', bytes.length, triangles);
