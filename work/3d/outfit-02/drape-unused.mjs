// Lets a garment hang on the body, so that its folds are in the shape and not only in the picture on it.
import { cross, unit } from './mesh.mjs';

/** Split every triangle of a garment in four; places, picture corners and bone weights all take part. */
export function finer({ at, uv, faces, bind, ...rest }) {
  at = at.map(p => [...p]); uv = [...uv]; bind = [...bind]; const made = [new Map(), new Map()];
  const half = (kind, list, a, b, also) => { const key = Math.min(a, b) + '_' + Math.max(a, b); let i = made[kind].get(key); if (i === undefined) { i = list.length; const mid = l => l.push(l[a].map((x, k) => (x + l[b][k]) / 2)); mid(list); if (also) mid(also); made[kind].set(key, i); } return i; };
  const pair = (p, q) => [half(0, at, p[0], q[0], bind), uv[p[1]] && uv[q[1]] ? half(1, uv, p[1], q[1]) : p[1]];
  return { ...rest, at, uv, bind, faces: faces.flatMap(({ c: [a, b, c] }) => { const x = pair(a, b), y = pair(b, c), z = pair(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]].map(c => ({ c })); }) };
}
/** What the cloth lies on: points of a surface with the way out, found by place. */
export function ground(...surfaces) {
  const S = .012, cells = new Map(), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512, pts = [];
  for (const { at, faces } of surfaces) {
    const n = at.map(() => [0, 0, 0]), used = new Set();
    for (const { c } of faces) { const [a, b, d] = c.map(x => at[x[0]]), m = cross(b.map((x, k) => x - a[k]), d.map((x, k) => x - a[k])); for (const [i] of c) { used.add(i); for (let k = 0; k < 3; k++) n[i][k] += m[k]; } }
    for (const i of used) pts.push([...at[i], ...unit(n[i])]);
    // Middles of the faces too: the body is coarse where it is flat.
    for (const { c } of faces) { const q = [0, 1, 2, 3, 4, 5].map(k => c.reduce((s, [i]) => s + (k < 3 ? at[i][k] : unit(n[i])[k - 3]), 0) / 3); pts.push([...q.slice(0, 3), ...unit(q.slice(3))]); }
  }
  pts.forEach((p, i) => { const k = key(...p.slice(0, 3).map(x => Math.floor(x / S))); (cells.get(k) ?? cells.set(k, []).get(k)).push(i); });
  return (x, y, z) => {
    const a = Math.floor(x / S), b = Math.floor(y / S), c = Math.floor(z / S); let best = null, far = S * S * 2.2;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const id of cells.get(key(a + i, b + j, c + k)) ?? []) { const p = pts[id], d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2; if (d < far) { far = d; best = p; } }
    return best;
  };
}
/**
 * Hang the garment: `loose` is the extra cloth round the body and `drop` along it, as shares; `held(p)` are the places
 * sewn tight, such as the collar. Always gives the same folds, for the seed is fixed.
 */
export function drape(piece, under, { loose, drop, held, thick = .0032, rounds = 260, bend = .10, weight = 2.6e-5 }) {
  const { at, faces } = piece, used = [...new Set(faces.flatMap(({ c }) => c.map(x => x[0])))], N = at.length, P = new Float64Array(N * 3), Q = new Float64Array(N * 3), free = new Float64Array(N);
  let seed = 5; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
  for (const i of used) { for (let k = 0; k < 3; k++) P[i * 3 + k] = Q[i * 3 + k] = at[i][k]; free[i] = held(at[i]) ? 0 : 1; if (free[i]) for (let k = 0; k < 3; k++) P[i * 3 + k] += roll() * .0008; }
  // Next to a seam there is no extra cloth; it comes in over the next few centimetres.
  const sewn = used.filter(i => !free[i]).map(i => at[i]), ease = new Float64Array(N).fill(1); for (const i of used) ease[i] = Math.min(1, sewn.reduce((s, q) => Math.min(s, Math.hypot(q[0] - at[i][0], q[1] - at[i][1], q[2] - at[i][2])), 9) / .035);
  const edges = new Map(); for (const { c } of faces) for (let i = 0; i < 3; i++) { const a = c[i][0], b = c[(i + 1) % 3][0], o = c[(i + 2) % 3][0], k = a < b ? a * N + b : b * N + a; (edges.get(k) ?? edges.set(k, [Math.min(a, b), Math.max(a, b)]).get(k)).push(o); }
  const long = (a, b) => Math.hypot(at[a][0] - at[b][0], at[a][1] - at[b][1], at[a][2] - at[b][2]), links = [], folds = [];
  for (const [a, b, o, q] of edges.values()) { const l = long(a, b); if (l < 1e-7) continue; const v = Math.abs(at[a][1] - at[b][1]) / l, tight = Math.min(ease[a], ease[b]); links.push([a, b, l, tight * (loose * Math.sqrt(1 - v * v) + drop * v)]); if (q !== undefined && q !== o) folds.push([o, q, long(o, q), tight * loose * .5]); }
  const solve = (list, k, grow) => { for (const [a, b, l, more] of list) { const w = free[a] + free[b]; if (!w) continue; const x = P[b * 3] - P[a * 3], y = P[b * 3 + 1] - P[a * 3 + 1], z = P[b * 3 + 2] - P[a * 3 + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-9, s = (d - l * (1 + more * grow)) / d / w * k; const i = s * free[a], j = s * free[b]; P[a * 3] += x * i; P[a * 3 + 1] += y * i; P[a * 3 + 2] += z * i; P[b * 3] -= x * j; P[b * 3 + 1] -= y * j; P[b * 3 + 2] -= z * j; } };
  for (let r = 0; r < rounds; r++) {
    const grow = Math.min(1, r / (rounds * .35));
    for (const i of used) if (free[i]) for (let k = 0; k < 3; k++) { const o = i * 3 + k, was = P[o]; P[o] += (P[o] - Q[o]) * .94 - (k === 1 ? weight : 0); Q[o] = was; }
    for (let k = 0; k < 6; k++) { solve(links, .9, grow); if (k % 2) solve(folds, bend, grow); }
    for (const i of used) { if (!free[i]) continue; const o = i * 3, b = under(P[o], P[o + 1], P[o + 2]); if (!b) continue; const d = (P[o] - b[0]) * b[3] + (P[o + 1] - b[1]) * b[4] + (P[o + 2] - b[2]) * b[5];
      if (d < thick) for (let k = 0; k < 3; k++) { P[o + k] += b[3 + k] * (thick - d); Q[o + k] += (P[o + k] - Q[o + k]) * .7; } }
  }
  const out = at.map(p => [...p]); for (const i of used) out[i] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  return { ...piece, at: out };
}
