// Puts the outfit, racket and heads modelled by build.py on the athlete's body and writes the game models.
// Usage: node assemble.mjs <parts.glb> [output folder]. Joints, part names and the racket face stay as in the body file.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = process.argv[3] ? resolve(process.argv[3]) : join(root, 'public/models');
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); }
};
const load = async file => {
  const b = readFileSync(file);
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene;
};
/** Height of the neck joint, `athlete.neckY` in src/player/Athlete.ts. */
const NECK = .815;
const BODY = join(root, 'assets/reference-models/athlete-body.glb');
const made = await load(resolve(process.argv[2]));
made.updateMatrixWorld(true);

/** Positions, normals and, unless plain, RGB vertex colours of a modelled part. */
function piece(name, plain = false) {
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
const isWhite = ([r, g, b]) => b >= r && r / b > .85;

function mesh(node, geometry, material, name = '') {
  const m = new T.Mesh(geometry, material);
  m.name = name;
  node.add(m);
}
/**
 * Characters with a kit of their own: the colour of the shirt, then the base paints by area of src/wardrobe/GearPaint.ts,
 * the same as in their scripts. Null marks an area the kit does not have. `head` resizes the head about the neck and moves
 * it (metres); `stature` is read by src/player/Stature.ts.
 */
const OWN_KITS = {
  So10: { shirt: 0x17161d, paints: { print: 0x37323f, printEdge: 0xfffbf2, shorts: 0x17161d, side: 0xe0357f, sideEdge: 0xf4f2f8, accent: 0xe0357f, heel: 0x17161d, frame: 0xe0357f, frameInsert: 0x17161d } },
  So9: { shirt: 0xe23a63, paints: { print: null, printEdge: null, shorts: 0x2a1a22, side: 0x4a2436, sideEdge: 0x5a2a3a, accent: 0xe23a63, heel: 0x2a1a22, frame: 0xf4f2f8, frameInsert: 0xe23a63 } },
  PewPew: { shirt: 0x9c7552, paints: { print: null, printEdge: null, shorts: 0x2a2f3c, side: 0x9c7552, sideEdge: 0xf0dfc6, accent: 0x9c7552, heel: 0x2a2f3c, frame: 0xf0dfc6, frameInsert: 0x9c7552 } },
  Xemesis: { shirt: 0x6cc08a, paints: { print: null, printEdge: null, shorts: 0x2c6048, side: 0x6cc08a, sideEdge: 0x5b3d2e, upper: 0x5c7350, accent: 0x2a5a44, heel: 0x5b3d2e, frame: 0xd2232a, frameInsert: 0xf2c230 },
    head: { scale: 1.08, y: -.012 }, stature: { scale: .88, shoulderOut: .014, shoulderUp: .02 } },
};
/** Dress the shared body. The new racket frame is fitted to the exact box of the old one, from which the game finds the racket face. */
function dress(scene, name) {
  const own = OWN_KITS[name], part = label => piece((own ? name + '_' : '') + label);
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  const jacket = new T.MeshStandardMaterial({ name: 'Jacket', vertexColors: true, roughness: .75, color: own?.shirt ?? 0x1675e0 });
  const node = name => scene.getObjectByName(name);
  const body = name => node(name).children.find(m => m.isMesh && m.material.name !== 'Jacket');
  const swap = (name, geometries, extra) => {
    const n = node(name);
    for (const m of n.children.filter(c => c.isMesh)) n.remove(m);
    mesh(n, mergeGeometries(geometries), cloth);
    if (extra) mesh(n, extra, jacket);
  };
  swap('Torso', [keep(body('Torso'), (c, p) => isSkin(c) || !own && p.z < -70 && isWhite(c)), part('Torso_Cloth')], part('Torso_Jacket'));
  swap('ShortsHip', [part('ShortsHip_Cloth')]);
  for (const s of ['L', 'R']) {
    if (made.getObjectByName(`${name}_Forearm_${s}_Jacket`)) {  // long sleeves: nothing of the upper arm shows
      node('Arm_' + s).clear();
      mesh(node('Arm_' + s), part(`Arm_${s}_Jacket`), jacket);
      mesh(node('Forearm_' + s), part(`Forearm_${s}_Jacket`), jacket);
    } else swap('Arm_' + s, [keep(body('Arm_' + s), isSkin), part(`Arm_${s}_Cloth`)], part(`Arm_${s}_Jacket`));
    if (made.getObjectByName(`${name}_Shin_${s}_Cloth`)) {  // long trousers
      node('Leg_' + s).clear();
      mesh(node('Leg_' + s), part(`Leg_${s}_Cloth`), cloth);
      mesh(node('Shin_' + s), part(`Shin_${s}_Cloth`), cloth, 'Trousers');
    } else swap('Leg_' + s, [keep(body('Leg_' + s), isSkin), part(`Leg_${s}_Cloth`)]);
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
  if (!own) return;
  scene.userData.gearPaints = own.paints;
  if (own.stature) scene.userData.stature = own.stature;
  // Wristbands and sock stripes follow his kit instead of the blue one.
  const dark = new T.Color(own.paints.shorts);
  for (const c of ['Forearm_L', 'Forearm_R', 'Shin_L', 'Shin_R'].map(n => body(n).geometry.getAttribute('color')))
    for (let i = 0; i < c.count; i++) if (c.getZ(i) > c.getX(i) * 1.6) c.setXYZ(i, dark.r, dark.g, dark.b);
}
function head(scene, name) {
  const node = scene.getObjectByName('Head');
  node.clear();
  const skin = made.getObjectByName(name + '_Skin').material;
  const finish = (label, roughness) => new T.MeshStandardMaterial({ name: label, vertexColors: true, roughness });
  // The wardrobe fits headbands to the first mesh, which must be plain skin without vertex colours.
  mesh(node, piece(name + '_Skin', true), new T.MeshStandardMaterial({ name: 'RosterSkin', color: skin.color, roughness: skin.roughness }), 'RosterSkin');
  mesh(node, piece(name + '_Face'), finish('RosterFace', .38), 'RosterFace');
  const hair = finish('RosterHair', .52);
  mesh(node, piece(name + '_Hair'), hair, 'RosterHair');
  if (made.getObjectByName(name + '_Band')) mesh(node, piece(name + '_Band'), hair, 'OwnHeadband');
  if (made.getObjectByName(name + '_Hat')) mesh(node, piece(name + '_Hat'), hair, 'OwnHat');
  const fit = OWN_KITS[name]?.head;
  if (fit) { node.scale.setScalar(fit.scale); node.position.y += NECK * (1 - fit.scale) + fit.y; }
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = { revision: 2, source: 'heads, outfit and racket by scripts/characters (Blender) on the body of scripts/athlete.mjs',
  bodySourceSha256: sha(readFileSync(BODY)), variants: {} };
mkdirSync(join(out, 'roster'), { recursive: true });
for (const name of ['Kai', 'Mai', 'Jerry', 'Bona', 'So10', 'So9', 'PewPew', 'Xemesis']) {
  const id = name.toLowerCase(), file = id === 'kai' ? 'athlete.glb' : `roster/${id}.glb`;
  const base = await load(BODY), court = new T.Scene();
  court.name = 'Court_Roster_' + id;
  court.userData = { gameReady: true, rosterId: id, sourceRevision: 2 };
  for (const child of [...base.children]) court.add(child);
  dress(court, name);
  head(court, name);
  const bytes = new Uint8Array(await new GLTFExporter().parseAsync(court, { binary: true, onlyVisible: true }));
  writeFileSync(join(out, file), bytes);
  let triangles = 0, meshes = 0;
  court.traverse(o => { if (o.isMesh) { meshes++; triangles += o.geometry.index.count / 3; } });
  manifest.variants[id] = { file, bytes: bytes.length, sha256: sha(bytes), triangles };
  console.log(`${file}: ${bytes.length} bytes, ${triangles} triangles, ${meshes} meshes`);
}
writeFileSync(join(out, 'roster/source-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
