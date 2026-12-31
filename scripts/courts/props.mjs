// Rebuild public/models/props/*.glb and their pictures from CC0 models of polyhaven.com.
// PLAYWRIGHT_CORE=<playwright-core/index.mjs> node scripts/courts/props.mjs <folder holding <id>/<id>.gltf at 1k> <folder for pictures> [name,...]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier as M } from 'three/addons/libs/meshopt_simplifier.module.js';
import { compress } from '../compress-glb.mjs';

globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then(x => { this.result = x; this.onloadend?.(); }); } };
const [src, pictures, only] = process.argv.slice(2), want = n => !only || only.split(',').includes(n);
await M.ready; await mkdir(pictures, { recursive: true });

/** Meshes of a downloaded model: node name, material name and geometry in the model's space. */
async function meshes(id) {
  const dir = path.join(src, id), g = JSON.parse(await readFile(path.join(dir, id + '.gltf'), 'utf8')), bin = await readFile(path.join(dir, g.buffers[0].uri)), found = [];
  const read = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], K = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (v.byteStride && v.byteStride !== n * K.BYTES_PER_ELEMENT) throw new Error(id + ': interleaved');
    return new T.BufferAttribute(new K(bin.buffer.slice(at, at + a.count * n * K.BYTES_PER_ELEMENT)), n); };
  for (const node of g.nodes) { if (node.mesh === undefined) continue;
    const m = new T.Matrix4().compose(new T.Vector3(...node.translation ?? [0, 0, 0]), new T.Quaternion(...node.rotation ?? [0, 0, 0, 1]), new T.Vector3(...node.scale ?? [1, 1, 1]));
    for (const p of g.meshes[node.mesh].primitives) { const b = new T.BufferGeometry(); b.setAttribute('position', read(p.attributes.POSITION)); b.setAttribute('normal', read(p.attributes.NORMAL)); b.setAttribute('uv', read(p.attributes.TEXCOORD_0)); b.setIndex(read(p.indices)); found.push({ node: node.name, material: g.materials[p.material].name, geometry: b.applyMatrix4(m) }); } }
  return found;
}
/** Fewer triangles with the outline kept; normals and picture coordinates count as part of the shape. */
function simplify(g, triangles, error = .05, loose = false) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv.array, count = p.length / 3, extra = new Float32Array(count * 5), index = new Uint32Array(g.index.array);
  for (let i = 0; i < count; i++) { extra.set(n.subarray(i * 3, i * 3 + 3), i * 5); extra.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
  let [out] = M.simplifyWithAttributes(index, p, 3, extra, 5, [.3, .3, .3, .5, .5], null, triangles * 3, error, ['Prune']);
  if (loose && out.length > triangles * 3.6) [out] = M.simplifySloppy(index, p, 3, null, triangles * 3, 1);
  const used = new Map(), P = [], N = [], U = [], I = [];
  for (const v of out) { if (!used.has(v)) { used.set(v, P.length / 3); P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); U.push(uv[v * 2], uv[v * 2 + 1]); } I.push(used.get(v)); }
  return shape(P, N, U, I);
}
function shape(P, N, U, I, C) { const g = new T.BufferGeometry().setIndex(I); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); if (C) g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return g; }
async function save(name, parts) {
  const scene = new T.Scene(); let triangles = 0;
  for (const [part, g] of Object.entries(parts)) { const m = new T.Mesh(g); m.name = part; scene.add(m); triangles += g.index.count / 3; console.log(name, part, g.index.count / 3); }
  const bytes = compress(new Uint8Array(await new GLTFExporter().parseAsync(scene, { binary: true })));
  await writeFile(`public/models/props/${name}.glb`, bytes); console.log(name + '.glb', (bytes.length / 1024).toFixed(0) + ' KB', triangles);
}

if (want('tree')) {
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
  const server = http.createServer(async (q, a) => { const url = decodeURIComponent(q.url), file = url.startsWith('/three/') ? 'node_modules' + url : url.startsWith('/src/') ? path.join(src, url.slice(5)) : 'scripts/courts' + url;
    try { if (url.includes('..')) throw 0; const body = await readFile(file); a.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream'); a.end(body); } catch { a.statusCode = 404; a.end(); } }).listen(5213, '127.0.0.1');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl'] });
  try {
    const page = await b.newPage(); page.on('console', m => console.log('page:', m.text())); page.on('pageerror', e => console.log('page error:', e.message));
    await page.goto('http://127.0.0.1:5213/tree-bake.html'); await page.waitForFunction(() => window.ready, null, { timeout: 30000 });
    const id = 'tree_small_02', r = await page.evaluate(u => window.bake(u, { clusters: 190, tiles: 3, tile: 340, grow: 1.75, cards: 3 }), `/src/${id}/${id}.gltf`);
    for (const k of ['colour', 'alpha']) await writeFile(path.join(pictures, `leaves-${k}.png`), Buffer.from(r[k].split(',')[1], 'base64'));
    const all = await meshes(id), part = n => all.find(m => m.material.endsWith(n)).geometry;
    await save('tree', { bark: mergeGeometries([simplify(part('trunk'), 900), simplify(part('branches'), 1500, .2, true)]), leaves: shape(r.P, r.N, r.U, r.I, r.C) });
  } finally { await b.close(); server.close(); }
}
if (want('lamp')) { const all = await meshes('street_lamp_01'), g = i => all[i].geometry; await save('lamp', { body: simplify(g(0), 2200), glass: simplify(g(1), 120), bulb: simplify(g(2), 40) }); }
if (want('bench')) {
  const all = await meshes('modular_street_seating'), pick = (names, part) => mergeGeometries(all.filter(m => names.includes(m.node) && m.material.endsWith(part)).map(m => m.geometry));
  const steel = ['legs_double', 'legs_single', 'suspended_support_01'], arms = ['crossbar', 'back_support_r', 'back_support_l', 'arm_rest_01', 'arm_rest_02'];
  const move = g => g.translate(1.16, 0, 0);
  await save('bench', { timber: move(simplify(pick(['seat', 'seat_back'], 'timber'), 584)), steel: move(mergeGeometries([simplify(pick(steel, 'supports'), 1300), simplify(pick(arms, 'armrests'), 700)])) });
}
if (want('aircon')) { const all = await meshes('exterior_aircon_unit'); await save('aircon', { body: simplify(all[0].geometry.translate(.5, .32, 0), 1300), grille: all[1].geometry.translate(.5, .32, 0) }); }
if (want('planter')) await save('planter', { body: simplify((await meshes('planter_box_01'))[0].geometry, 500) });
