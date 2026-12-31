// PROTOTYPE - NOT FOR PRODUCTION
// Puts the head modelled by build_head.py on the shipped Jerry body and writes jerry.glb here.
// The body, racket and part names are read from the live model and stay as they are.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { readFileSync, writeFileSync } from 'node:fs';

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); }
};
const load = async url => {
  const b = readFileSync(new URL(url, import.meta.url));
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene;
};
const body = await load('../../public/models/roster/jerry.glb'), made = await load('head.glb');
const court = new T.Scene();
court.name = body.name;
court.userData = { ...body.userData, sourceRevision: 2 };
for (const child of [...body.children]) court.add(child);
const head = court.getObjectByName('Head');
head.clear();
made.updateMatrixWorld(true);
// The wardrobe fits headbands to the first mesh, which must be plain skin without vertex colours.
for (const name of ['RosterSkin', 'RosterFace', 'RosterHair']) {
  const src = made.getObjectByName(name), g = src.geometry.clone().applyMatrix4(src.matrixWorld);
  const out = new T.BufferGeometry().setIndex(g.index);
  out.setAttribute('position', g.getAttribute('position'));
  out.setAttribute('normal', g.getAttribute('normal'));
  const c = g.getAttribute('color') ?? g.getAttribute('color_1');
  if (name !== 'RosterSkin') {
    if (!c) throw new Error(name + ' lost its vertex colours');
    const rgb = new Float32Array(c.count * 3);
    for (let i = 0; i < c.count; i++) rgb.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
    out.setAttribute('color', new T.BufferAttribute(rgb, 3));
  }
  const m = new T.MeshStandardMaterial({ name, roughness: src.material.roughness, vertexColors: name !== 'RosterSkin' });
  if (name === 'RosterSkin') m.color.copy(src.material.color);
  const mesh = new T.Mesh(out, m);
  mesh.name = name;
  head.add(mesh);
}
const glb = new Uint8Array(await new GLTFExporter().parseAsync(court, { binary: true, onlyVisible: true }));
writeFileSync(new URL('jerry.glb', import.meta.url), glb);
let tris = 0, calls = 0;
court.traverse(o => { if (o.isMesh) { calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
console.log(`jerry.glb ${glb.length} bytes, ${tris} triangles, ${calls} meshes`);
