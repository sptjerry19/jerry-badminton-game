// PROTOTYPE - NOT FOR PRODUCTION. Puts the parts from build.py on the shared body; adapted from scripts/characters/assemble.mjs.
// Usage: node assemble.mjs <parts.glb>
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); }
};
const load = async file => {
  const b = readFileSync(file);
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene;
};
const BODY = join(root, 'assets/reference-models/athlete-body.glb');
const made = await load(resolve(process.argv[2]));
made.updateMatrixWorld(true);

/** Positions, normals and, unless plain, RGB vertex colours of a modelled part. */
function part(name, plain = false) {
  const src = made.getObjectByName(name);
  if (!src?.isMesh) throw new Error('Missing part ' + name);
  const g = src.geometry.clone().applyMatrix4(src.matrixWorld), clean = new T.BufferGeometry().setIndex(g.index);
  for (const key of ['position', 'normal']) clean.setAttribute(key, g.getAttribute(key));
  if (plain) return clean;
  const c = g.getAttribute('color') ?? g.getAttribute('color_1');
  if (!c) throw new Error(name + ' lost its vertex colours');
  clean.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: c.count }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i)]).flat(), 3));
  return clean;
}
/** Triangles of a body mesh whose three corners pass the test. */
function keep(mesh, test) {
  const { index, attributes } = mesh.geometry, at = attributes.position, c = attributes.color, used = new Map(), faces = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map(k => index.getX(i + k));
    if (corners.every(v => test([c.getX(v), c.getY(v), c.getZ(v)], new T.Vector3().fromBufferAttribute(at, v).multiplyScalar(1000))))
      faces.push(...corners.map(v => used.get(v) ?? (used.set(v, used.size), used.get(v))));
  }
  const g = new T.BufferGeometry().setIndex(faces);
  for (const key of ['position', 'normal', 'color'])
    g.setAttribute(key, new T.Float32BufferAttribute([...used.keys()].flatMap(v => [attributes[key].getX(v), attributes[key].getY(v), attributes[key].getZ(v)]), 3));
  return g;
}
const isSkin = ([r, g, b]) => Math.abs(g / r - .486) < .02 && Math.abs(b / r - .223) < .02;

function mesh(node, geometry, material, name = '') {
  const m = new T.Mesh(geometry, material);
  m.name = name;
  node.add(m);
}
/** Dress the shared body. The new racket frame is fitted to the exact box of the old one, from which the game finds the racket face. */
function dress(scene) {
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  const jacket = new T.MeshStandardMaterial({ name: 'Jacket', vertexColors: true, roughness: .75, color: 0x17161d });
  const node = name => scene.getObjectByName(name);
  const body = name => node(name).children.find(m => m.isMesh && m.material.name !== 'Jacket');
  const swap = (name, geometries, extra) => {
    const n = node(name);
    for (const m of n.children.filter(c => c.isMesh)) n.remove(m);
    mesh(n, mergeGeometries(geometries), cloth);
    if (extra) mesh(n, extra, jacket);
  };
  swap('Torso', [keep(body('Torso'), isSkin), part('Torso_Cloth')], part('Torso_Jacket'));
  swap('ShortsHip', [part('ShortsHip_Cloth')]);
  for (const s of ['L', 'R']) {
    swap('Arm_' + s, [keep(body('Arm_' + s), isSkin), part(`Arm_${s}_Cloth`)], part(`Arm_${s}_Jacket`));
    swap('Leg_' + s, [keep(body('Leg_' + s), isSkin), part(`Leg_${s}_Cloth`)]);
    swap('Shoe_' + s, [part(`Shoe_${s}_Cloth`)]);
  }
  const old = body('RacketFrame').geometry, frame = part('RacketFrame_Cloth');
  old.computeBoundingBox(); frame.computeBoundingBox();
  const at = frame.getAttribute('position');
  for (const [axis, k] of [['x', 0], ['y', 1], ['z', 2]]) {
    const a = frame.boundingBox, b = old.boundingBox, scale = (b.max[axis] - b.min[axis]) / (a.max[axis] - a.min[axis]);
    for (let i = 0; i < at.count; i++) at.setComponent(i, k, b.min[axis] + (at.getComponent(i, k) - a.min[axis]) * scale);
  }
  swap('RacketFrame', [frame]);
  swap('Handle', [part('Handle_Cloth')]);
}
function head(scene, name) {
  const node = scene.getObjectByName('Head');
  node.clear();
  const skin = made.getObjectByName(name + '_Skin').material;
  const finish = (label, roughness) => new T.MeshStandardMaterial({ name: label, vertexColors: true, roughness });
  // The wardrobe fits headbands to the first mesh, which must be plain skin without vertex colours.
  mesh(node, part(name + '_Skin', true), new T.MeshStandardMaterial({ name: 'RosterSkin', color: skin.color, roughness: skin.roughness }), 'RosterSkin');
  mesh(node, part(name + '_Face'), finish('RosterFace', .38), 'RosterFace');
  const hair = finish('RosterHair', .52);
  mesh(node, part(name + '_Hair'), hair, 'RosterHair');
  if (made.getObjectByName(name + '_Band')) mesh(node, part(name + '_Band'), hair, 'OwnHeadband');
}

const base = await load(BODY), court = new T.Scene();
court.name = 'Court_So10';
court.userData = { gameReady: true, rosterId: 'so-10' };
for (const child of [...base.children]) court.add(child);
dress(court);
// Wristbands and sock stripes in the jersey's black instead of blue.
const black = new T.Color(0x17161d);
for (const name of ['Forearm_L', 'Forearm_R', 'Shin_L', 'Shin_R']) for (const m of court.getObjectByName(name).children.filter(c => c.isMesh)) {
  const c = m.geometry.getAttribute('color');
  for (let i = 0; i < c.count; i++) if (c.getZ(i) > c.getX(i) * 1.6) c.setXYZ(i, black.r, black.g, black.b);
}
head(court, 'So10');
const bytes = new Uint8Array(await new GLTFExporter().parseAsync(court, { binary: true, onlyVisible: true }));
writeFileSync(join(root, 'prototypes/so-10/so-10.glb'), bytes);
let triangles = 0;
court.traverse(o => { if (o.isMesh) triangles += o.geometry.index.count / 3; });
console.log(`so-10.glb: ${bytes.length} bytes, ${triangles} triangles`);
