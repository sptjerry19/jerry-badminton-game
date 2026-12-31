// Packs the geometry of GLB files with EXT_meshopt_compression; src/core/GltfLoader.ts unpacks it. Usage: node scripts/compress-glb.mjs <file.glb…>
// The encoder comes with @types/three. Nodes, materials and userData are not touched.
import { MeshoptEncoder as M } from 'meshoptimizer/encoder';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

await M.ready;
const NAME = 'EXT_meshopt_compression', BYTES = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** Mantissa bits kept, for what only the eye reads: a normal moves by less than .1 degrees, a picture coordinate by 1/32000 of itself. Everything else stays exact. */
const ROUND = { NORMAL: [10, 'SharedVector'], TEXCOORD_0: [15, 'Separate'] };

/**
 * The same model with packed geometry. Vertices and triangles change their order, never their number or shape.
 * @example writeFileSync('kai.glb', compress(readFileSync('kai.glb')))
 */
export function compress(glb) {
  const file = Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength), end = 20 + file.readUInt32LE(12), json = JSON.parse(file.subarray(20, end)), bin = file.subarray(end + 8);
  if (json.extensionsUsed?.includes(NAME)) return glb;
  const views = new Map(), done = new Set();
  const read = i => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], size = BYTES[a.componentType] * WIDTH[a.type], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (done.has(i) || a.sparse || (v.byteStride ?? size) !== size) throw new Error('Accessor ' + i + ' is shared, sparse or interleaved');
    done.add(i); return { a, size, bytes: new Uint8Array(bin.subarray(at, at + a.count * size)) };
  };
  // One view for all data of a kind: their descriptions would otherwise weigh more than small parts.
  const put = (a, kind, size, bytes, target, mode, filter) => {
    const key = kind + size, view = views.get(key) ?? { size, target, mode, filter, parts: [], length: 0 }; views.set(key, view);
    a.bufferView = [...views.keys()].indexOf(key); a.byteOffset = view.length; view.parts.push(bytes); view.length += bytes.length;
  };
  for (const { indices, attributes, targets, mode = 4 } of json.meshes.flatMap(m => m.primitives)) {
    if (indices === undefined || targets || mode !== 4) throw new Error('Only indexed triangles without morph targets can be packed');
    const { a, size, bytes } = read(indices), index = Uint32Array.from(new (size === 2 ? Uint16Array : Uint32Array)(bytes.buffer)), [place, count] = M.reorderMesh(index, true, true);
    put(a, 'index', size, new Uint8Array((size === 2 ? Uint16Array.from(index) : index).buffer), 34963, 'TRIANGLES');
    for (const [kind, i] of Object.entries(attributes)) {
      const { a, size, bytes } = read(i), moved = new Uint8Array(count * size), [bits, share] = ROUND[kind] ?? [];
      place.forEach((to, from) => { if (to < count) moved.set(bytes.subarray(from * size, (from + 1) * size), to * size); });
      a.count = count; if (kind !== 'POSITION') { delete a.min; delete a.max; }
      put(a, kind, size, bits ? M.encodeFilterExp(new Float32Array(moved.buffer), count, size, bits, share) : moved, 34962, 'ATTRIBUTES', bits && 'EXPONENTIAL');
    }
  }
  if (done.size !== json.accessors.length || json.images) throw new Error('The file holds more than meshes');
  const out = []; let length = 0, whole = 0;
  json.bufferViews = [...views.values()].map(({ size, target, mode, filter, parts, length: byteLength }) => {
    const count = byteLength / size, packed = M.encodeGltfBuffer(Buffer.concat(parts), count, size, mode), byteOffset = length, start = whole;
    out.push(packed, new Uint8Array(-packed.length & 3)); length += packed.length + 3 & ~3; whole += byteLength + 3 & ~3;
    return { buffer: 1, byteOffset: start, byteLength, ...(mode === 'ATTRIBUTES' && { byteStride: size }), target, extensions: { [NAME]: { buffer: 0, byteOffset, byteLength: packed.length, byteStride: size, count, mode, filter } } };
  });
  json.buffers = [{ byteLength: length }, { byteLength: whole, extensions: { [NAME]: { fallback: true } } }];
  json.extensionsUsed = [...json.extensionsUsed ?? [], NAME]; json.extensionsRequired = [...json.extensionsRequired ?? [], NAME];
  let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]);
  const chunk = (type, data) => { const head = Buffer.alloc(8); head.writeUInt32LE(data.length, 0); head.write(type, 4, 'latin1'); return [head, data]; };
  const body = Buffer.concat([...chunk('JSON', text), ...chunk('BIN\0', Buffer.concat(out))]), head = Buffer.alloc(12); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8);
  return new Uint8Array(Buffer.concat([head, body]));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) for (const name of process.argv.slice(2)) {
  const before = readFileSync(name), after = compress(before); writeFileSync(name, after); console.log(name, before.length, '->', after.length);
}
