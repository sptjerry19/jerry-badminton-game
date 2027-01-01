// Reads the CC0 MakeHuman data (base mesh, targets, skeleton weights, clothes) without Blender.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DATA = process.env.MAKEHUMAN_DATA, PACK = process.env.MAKEHUMAN_ASSETS;
if (!DATA || !PACK) throw new Error('Set MAKEHUMAN_DATA (makehuman/data) and MAKEHUMAN_ASSETS (unpacked system asset pack); see README.md');
const text = file => readFileSync(file, 'utf8');

export function readObj(file) {
  const at = [], uv = [], faces = [], quads = []; let group = '';
  for (const line of text(file).split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') at.push(p.slice(1, 4).map(Number));
    else if (p[0] === 'vt') uv.push(p.slice(1, 3).map(Number));
    else if (p[0] === 'g') group = p[1];
    else if (p[0] === 'f') {
      const c = p.slice(1).map(x => x.split('/').map(n => n ? Number(n) - 1 : -1));
      quads.push({ group, c }); for (let i = 2; i < c.length; i++) faces.push({ group, c: [c[0], c[i - 1], c[i]] });
    }
  }
  return { at, uv, faces, quads };
}
const base = readObj(join(DATA, '3dobjs/base.obj'));
export const bodyFaces = base.faces.filter(f => f.group === 'body'), bodyUv = base.uv, bodyQuads = base.quads.filter(f => f.group === 'body').map(f => f.c);

/** Base mesh with {target: weight} applied; decimetres, Y up, facing +Z. */
export function shape(targets) {
  const at = base.at.map(p => [...p]);
  for (const [name, k] of Object.entries(targets)) for (const line of text(join(DATA, 'targets', name + '.target')).split('\n')) {
    if (!line || line[0] === '#') continue;
    const [i, x, y, z] = line.trim().split(/\s+/).map(Number), p = at[i];
    p[0] += x * k; p[1] += y * k; p[2] += z * k;
  }
  return at;
}
const rig = JSON.parse(text(join(DATA, 'rigs/default.mhskel')));
export const bones = rig.bones;
/** Head and tail of every bone on a shaped mesh. */
export function joints(at) {
  const mean = name => { const ids = rig.joints[name]; return [0, 1, 2].map(k => ids.reduce((s, i) => s + at[i][k], 0) / ids.length); };
  return Object.fromEntries(Object.entries(bones).map(([b, v]) => [b, { head: mean(v.head), tail: mean(v.tail) }]));
}
/** Per vertex: Map of bone name to weight. */
export const weights = (() => {
  const w = base.at.map(() => new Map());
  for (const [bone, list] of Object.entries(JSON.parse(text(join(DATA, 'rigs/default_weights.mhw'))).weights)) for (const [i, k] of list) w[i].set(bone, (w[i].get(bone) ?? 0) + k);
  return w;
})();

/** A piece of the asset pack fitted on a shaped body: positions, the body vertices each one follows, and the skin it hides. */
export function wear(kind, name, at) {
  const root = existsSync(join(PACK, kind)) ? PACK : join(PACK, readdirSync(PACK).find(d => existsSync(join(PACK, d, kind)))), dir = join(root, kind, name);
  const file = readdirSync(dir).find(f => /\.(mhclo|proxy)$/.test(f)), scale = {}, follow = [], hidden = new Set();
  let mode = '', obj = '';
  for (const line of text(join(dir, file)).split('\n')) {
    const p = line.trim().split(/\s+/);
    if (!p[0] || p[0][0] === '#') continue;
    if (/^[xyz]_scale$/.test(p[0])) { const k = 'xyz'.indexOf(p[0][0]); scale[k] = Math.abs(at[+p[1]][k] - at[+p[2]][k]) / +p[3]; }
    else if (p[0] === 'obj_file') obj = p[1];
    else if (p[0] === 'delete_verts') mode = 'delete';
    else if (/^[a-z]/i.test(p[0])) continue;
    else if (!mode) follow.push(p.length === 1 ? { ids: [+p[0], +p[0], +p[0]], k: [1, 0, 0], d: [0, 0, 0] } : { ids: p.slice(0, 3).map(Number), k: p.slice(3, 6).map(Number), d: p.slice(6, 9).map(Number) });
    else if (mode === 'delete') for (let i = 0; i < p.length; i++) { if (p[i + 1] === '-') { for (let v = +p[i]; v <= +p[i + 2]; v++) hidden.add(v); i += 2; } else hidden.add(+p[i]); }
  }
  const mesh = readObj(join(dir, obj));
  if (mesh.at.length !== follow.length) throw new Error(`${name}: ${mesh.at.length} vertices, ${follow.length} bindings`);
  return { ...mesh, hidden, follow, at: follow.map(({ ids, k, d }) => [0, 1, 2].map(a => ids.reduce((s, id, n) => s + at[id][a] * k[n], 0) + d[a] * (scale[a] ?? 1))) };
}
