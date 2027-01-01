// Small mesh kit: a vertex is a flat array [position 3, normal 3, uv 2, bone weights…], a mesh is {v, f}.
import { Matrix4, Vector3 } from 'three';
export const BONES = ['hips', 'torso', 'head', 'clavL', 'clavR', 'armL', 'armR', 'foreL', 'foreR', 'twistL', 'twistR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'];
/** Finger joints of one hand from the thumb to the little finger, root first. A row of weights holds their shares after those of BONES, as parts of what the hand has. */
export const FINGERS = [1, 2, 3, 4, 5].flatMap(f => [1, 2, 3].map(j => `finger${f}-${j}`));
/** Where the finger bones of the left and the right hand begin among all bones: after BONES and the helpers of rig.mjs. */
export const FINGER_AT = { L: 31, R: 46 };
const W = 8, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };

/** Build from positions with smooth normals across UV seams. `bind[i]` is a dense weight row. */
export function build(at, uv, faces, bind) {
  const n = at.map(() => [0, 0, 0]);
  for (const { c } of faces) { const [a, b, d] = c.map(x => at[x[0]]), m = cross(sub(b, a), sub(d, a)); for (const [i] of c) for (let k = 0; k < 3; k++) n[i][k] += m[k]; }
  const v = [], seen = new Map(), f = faces.map(({ c }) => c.map(([i, t]) => {
    const key = i + '/' + t; let id = seen.get(key);
    if (id === undefined) { seen.set(key, id = v.length); v.push([...at[i], ...unit(n[i]), ...(uv[t] ?? [0, 0]), ...bind[i]]); }
    return id;
  }));
  return { v, f };
}
export const filter = (m, test) => compact({ v: m.v, f: m.f.filter(t => test(t.map(i => m.v[i]))) });
export function compact(m) { const ids = new Map(); const f = m.f.map(t => t.map(i => ids.get(i) ?? (ids.set(i, ids.size), ids.get(i)))); return { v: [...ids.keys()].map(i => m.v[i]), f }; }
export const join = (...ms) => { const out = { v: [], f: [] }; for (const m of ms) { const o = out.v.length; for (const x of m.v) out.v.push(x); for (const t of m.f) out.f.push(t.map(i => i + o)); } return out; };
/** Split triangles along level(position) = 0, so paint edges are crisp lines and not steps of the mesh. */
export function cut(m, level) {
  const v = [...m.v], f = [], d = v.map(p => level(p[0], p[1], p[2], p)), mid = new Map();
  const at = (a, b) => { const key = a < b ? a + '_' + b : b + '_' + a; let id = mid.get(key); if (id === undefined) { const k = d[a] / (d[a] - d[b]); id = v.length; const p = v[a].map((x, i) => x + (v[b][i] - x) * k); p.splice(3, 3, ...unit(p.slice(3, 6))); v.push(p); mid.set(key, id); } return id; };
  for (const t of m.f) {
    const up = t.filter(i => d[i] > 1e-7), down = t.filter(i => d[i] < -1e-7);
    if (!up.length || !down.length) { f.push(t); continue; }
    const s = up.length === 1 ? up[0] : down.length === 1 ? down[0] : t.find(i => Math.abs(d[i]) <= 1e-7);
    let [a, b, c] = t; while (a !== s) [a, b, c] = [b, c, a];
    if (Math.abs(d[a]) <= 1e-7) { const e = at(b, c); f.push([a, b, e], [a, e, c]); }
    else { const e = Math.abs(d[b]) <= 1e-7 ? b : at(a, b), g = Math.abs(d[c]) <= 1e-7 ? c : at(a, c); f.push([a, e, g]); if (e !== b) f.push([e, b, g]); if (g !== c) f.push([b, c, g]); }
  }
  return { v, f };
}
export const centre = c => [0, 1, 2].map(k => (c[0][k] + c[1][k] + c[2][k]) / 3);
export const dominant = c => { let best = 0, id = 0; for (let k = W; k < W + BONES.length; k++) { const s = c[0][k] + c[1][k] + c[2][k]; if (s > best) { best = s; id = k - W; } } return BONES[id]; };
/** Connected pieces of a mesh given by face vertex ids. */
export function islands(faces, count) {
  const up = Array.from({ length: count }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (const { c } of faces) for (const x of c) up[find(x[0])] = find(c[0][0]);
  return find;
}
export function smooth(at, faces, rounds, k = .5, fixed = () => false) {
  const near = at.map(() => new Set());
  for (const { c } of faces) for (const a of c) for (const b of c) if (a !== b) near[a[0]].add(b[0]);
  for (let r = 0; r < rounds; r++) { const was = at.map(p => [...p]); near.forEach((s, i) => { if (!s.size || fixed(was[i])) return; for (let a = 0; a < 3; a++) { let m = 0; for (const j of s) m += was[j][a]; at[i][a] = was[i][a] + (m / s.size - was[i][a]) * k; } }); }
  return at;
}
/** Rotation, stretch along the bone and girth that carry one bone onto another. */
export function carry(from, to, newFrom, newTo, girth) {
  const a = new Vector3(...to).sub(new Vector3(...from)), b = new Vector3(...newTo).sub(new Vector3(...newFrom)), along = b.length() / a.length();
  const x = a.normalize(), y = Math.abs(x.y) < .9 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1); y.addScaledVector(x, -y.dot(x)).normalize();
  const basis = new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)), d = b.normalize();
  const turn = new Matrix4().makeRotationAxis(new Vector3().crossVectors(x, d).normalize(), Math.acos(Math.min(1, Math.max(-1, x.dot(d)))));
  if (x.distanceTo(d) < 1e-6) turn.identity();
  return new Matrix4().makeTranslation(...newFrom).multiply(turn).multiply(basis).multiply(new Matrix4().makeScale(along, girth, girth)).multiply(basis.clone().transpose()).multiply(new Matrix4().makeTranslation(...from.map(q => -q)));
}
