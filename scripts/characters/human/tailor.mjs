// Cuts loose sportswear from the close garments of the source: an even surface, a few broad folds where cloth really pulls, straight hems with thickness.
import { cross, unit } from './mesh.mjs';

const { abs, atan2, cos, exp, hypot, max, min } = Math;
export const ramp = (from, to, x) => { const t = min(1, max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const bell = (x, wide) => exp(-((x / wide) ** 2));

/** Split every triangle of a garment in four; places, picture corners and bone weights all take part. */
export function finer({ at, uv, faces, bind, ...rest }) {
  at = at.map(p => [...p]); uv = [...uv]; bind = [...bind]; const made = [new Map(), new Map()];
  const half = (kind, list, a, b, also) => { const key = min(a, b) + '_' + max(a, b); let i = made[kind].get(key); if (i === undefined) { i = list.length; const mid = l => l.push(l[a].map((x, k) => (x + l[b][k]) / 2)); mid(list); if (also) mid(also); made[kind].set(key, i); } return i; };
  const pair = (p, q) => [half(0, at, p[0], q[0], bind), uv[p[1]] && uv[q[1]] ? half(1, uv, p[1], q[1]) : p[1]];
  return { ...rest, at, uv, bind, faces: faces.flatMap(({ c: [a, b, c] }) => { const x = pair(a, b), y = pair(b, c), z = pair(c, a); return [[a, x, z], [x, b, y], [z, y, c], [x, y, z]].map(c => ({ c })); }) };
}
/** Even out the small bumps of a garment without pulling its open edges in or making it smaller. */
export function iron(piece, rounds) {
  const at = piece.at.map(p => [...p]), near = at.map(() => new Set()), uses = new Map(), edge = at.map(() => null);
  for (const { c } of piece.faces) c.forEach(([a], i) => { const b = c[(i + 1) % 3][0], key = min(a, b) + '_' + max(a, b); near[a].add(b); near[b].add(a); uses.set(key, (uses.get(key) ?? 0) + 1); });
  // An open edge is evened out along itself.
  for (const [key, n] of uses) if (n === 1) { const [a, b] = key.split('_').map(Number); (edge[a] ??= []).push(b); (edge[b] ??= []).push(a); }
  const pass = k => { const was = at.map(p => [...p]); near.forEach((all, i) => { const s = edge[i] ?? [...all]; if (!s.length) return; for (let a = 0; a < 3; a++) at[i][a] = was[i][a] + (s.reduce((t, j) => t + was[j][a], 0) / s.length - was[i][a]) * k; }); };
  for (let r = 0; r < rounds; r++) { pass(.55); pass(-.57); }
  return { ...piece, at };
}
/** Move the cloth out from the body by `out(p, i)` metres of the model. */
export function letOut(piece, out) {
  const n = piece.at.map(() => [0, 0, 0]);
  for (const { c } of piece.faces) { const [a, b, d] = c.map(x => piece.at[x[0]]), m = cross(b.map((x, k) => x - a[k]), d.map((x, k) => x - a[k])); for (const [i] of c) for (let k = 0; k < 3; k++) n[i][k] += m[k]; }
  return { ...piece, at: piece.at.map((p, i) => { const o = out(p, i), u = unit(n[i]); return p.map((x, k) => x + u[k] * o); }) };
}
/** Slack and folds of a shirt: soft waves round the hem, and lines that fan out below the armpits. `arm(i)` is how far a point belongs to a sleeve. */
export function shirtCut({ seed, arm, close = false }) {
  const s = k => ((seed * 2.399 + k * 1.7) % 6.283);
  return (p, i) => {
    const sleeve = arm(i), body = 1 - ramp(.05, .5, sleeve), round = atan2(p[0], p[2] + .004), low = ramp(.665, .50, p[1]);
    const waves = low * (.50 * cos(5 * round + s(1)) + .32 * cos(7 * round + s(2)) + .18 * cos(3 * round + s(3))) * (close ? .0016 : .0026);
    const x = .100 - abs(p[0]), y = .690 - p[1], far = hypot(x, y), fan = far > .004 ? bell(far - .050, .032) * ramp(-.01, .02, y) * cos(8.5 * atan2(x, y) + s(p[0] > 0 ? 4 : 5)) * .0013 : 0;
    const ease = (close ? .0022 : .0034) + (close ? .0014 : .0042) * low, pit = 1 - .85 * bell(hypot(abs(p[0]) - .098, p[1] - .690), .022);
    return (ease * body + .0036 * (1 - body)) * pit + body * (waves + fan);
  };
}
/** Folds of shorts: broad waves towards the hem of each leg and lines that leave the crotch. */
export function shortsCut({ seed, hem, waist }) {
  const s = k => ((seed * 1.93 + k * 2.1) % 6.283);
  return p => {
    const side = p[0] < 0 ? 1 : 0, low = ramp(waist, hem, p[1]), round = atan2(abs(p[0]) - .056, p[2]), far = hypot(abs(p[0]), p[1] - .425);
    return low * (.6 * cos(3 * round + s(1 + side)) + .4 * cos(5 * round + s(3 + side))) * .0020 + bell(far - .040, .026) * cos(7 * atan2(abs(p[0]), p[1] - .425) + s(5)) * .0011;
  };
}
/** Turn the open edges of a cut mesh in, so that cloth shows its thickness. `on(p)` picks the edges, `way(p)` gives the turned edge. */
export function turnedIn(m, on, way) {
  const once = new Map(), lip = { v: [], f: [] };
  for (const t of m.f) t.forEach((a, i) => { const b = t[(i + 1) % 3], key = min(a, b) + '_' + max(a, b); once.set(key, once.has(key) ? null : [a, b]); });
  for (const e of once.values()) if (e?.every(i => on(m.v[i]))) { const o = lip.v.length; for (const i of e) { const p = m.v[i], q = [...p]; q.splice(0, 3, ...way(p)); lip.v.push([...p], q); } lip.f.push([o + 2, o, o + 1], [o + 2, o + 1, o + 3]); }
  return lip;
}
/** The open edges of a garment, each as its points and pairs of neighbours. */
export function openings({ at, faces }) {
  const uses = new Map(), up = new Map(), find = i => { while (up.has(i) && up.get(i) !== i) i = up.get(i); return i; }, loops = new Map();
  for (const { c } of faces) c.forEach(([a], i) => { const b = c[(i + 1) % 3][0], key = min(a, b) + '_' + max(a, b); uses.set(key, (uses.get(key) ?? 0) + 1); });
  const pairs = [...uses].filter(([, n]) => n === 1).map(([k]) => k.split('_').map(Number));
  for (const [a, b] of pairs) { const x = find(a), y = find(b); up.set(x, x); up.set(y, y); up.set(x, y); }
  for (const e of pairs) { const r = find(e[0]); (loops.get(r) ?? loops.set(r, []).get(r)).push(e); }
  return [...loops.values()].map(pairs => { const pts = [...new Set(pairs.flat())].map(i => at[i]), mid = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length); return { pairs, mid }; });
}
/** Let the lower edge `loop` fall level at height `y`; the cloth below `from` stretches with it, so the pattern on it stays whole. */
export function level(piece, loop, y, from, body) {
  const turn = p => atan2(p[0], p[2]), rim = [...new Set(loop.pairs.flat())].map(i => [turn(piece.at[i]), piece.at[i][1]]).sort((a, b) => a[0] - b[0]), ids = new Set(loop.pairs.flat());
  const height = a => { let i = rim.findIndex(r => r[0] >= a); const n = rim.length, hi = rim[i < 0 ? 0 : i], lo = rim[i <= 0 ? n - 1 : i - 1], span = (hi[0] - lo[0] + 2 * Math.PI) % (2 * Math.PI) || 1; return lo[1] + (hi[1] - lo[1]) * ((a - lo[0] + 2 * Math.PI) % (2 * Math.PI)) / span; };
  return { ...piece, at: piece.at.map((p, i) => { if (ids.has(i)) return [p[0], y, p[2]]; if (p[1] >= from || !body(i)) return p; const h = height(turn(p)); return [p[0], max(y, from - (from - p[1]) / (from - h) * (from - y)), p[2]]; }) };
}
/** Lift cloth that would touch the garment below it, `gap` metres clear; `where(p)` limits the places looked at. */
export function over(piece, below, gap, where) {
  const n = new Map(); for (const { c } of below.faces) { const [a, b, d] = c.map(x => below.at[x[0]]), m = cross(b.map((x, k) => x - a[k]), d.map((x, k) => x - a[k])); for (const [i] of c) { const s = n.get(i) ?? n.set(i, [0, 0, 0]).get(i); for (let k = 0; k < 3; k++) s[k] += m[k]; } }
  const pts = [...n].map(([i, m]) => [below.at[i], unit(m)]);
  return { ...piece, at: piece.at.map((p, i) => {
    if (!where(p, i)) return p;
    const near = pts.map(([q, m]) => [hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), q, m]).sort((a, b) => a[0] - b[0]).slice(0, 4), sum = near.reduce((s, [d]) => s + 1 / (d + .001), 0);
    if (near[0][0] > .03) return p;
    // Only sideways, so that a level hem stays level.
    const m = [0, 1, 2].map(k => near.reduce((s, [d, , u]) => s + u[k] / (d + .001), 0) / sum), high = near.reduce((s, [d, q]) => s + ((p[0] - q[0]) * m[0] + (p[1] - q[1]) * m[1] + (p[2] - q[2]) * m[2]) / (d + .001), 0) / sum;
    const short = max(0, gap - high), l = hypot(m[0], m[2]) || 1; return [p[0] + m[0] / l * short, p[1], p[2] + m[2] / l * short];
  }) };
}
/** Below height `from` the cloth hangs straight down from its widest place, where the source garment is gathered in. */
export function fall(piece, from, body) {
  const N = 48, wide = new Array(N).fill(0), deep = piece.at.filter((p, i) => body(i) && p[1] > from - .012 && p[1] < from + .012), turn = p => (atan2(p[0], p[2]) / (2 * Math.PI) + 1) % 1 * N;
  for (let b = 0; b < N; b++) { let sum = 0, all = 0; for (const p of deep) { const d = abs((turn(p) - b + N * 1.5) % N - N / 2), w = exp(-d * d); sum += w * hypot(p[0], p[2]); all += w; } wide[b] = sum / all; }
  const span = p => { const t = turn(p), i = Math.floor(t) % N; return wide[i] + (wide[(i + 1) % N] - wide[i]) * (t - Math.floor(t)); };
  return { ...piece, at: piece.at.map((p, i) => { if (p[1] >= from || !body(i)) return p; const r = hypot(p[0], p[2]), k = 1 + (max(1, span(p) / r) - 1) * ramp(from, from - .02, p[1]); return [p[0] * k, p[1], p[2] * k]; }) };
}
/** Let the pull of the bones run evenly through the cloth at the places `where(i)`, so that no crease snaps over at the armpit. */
export function eased({ faces, bind }, rounds, where) {
  const near = bind.map(() => new Set()); for (const { c } of faces) for (const [a] of c) for (const [b] of c) if (a !== b) near[a].add(b);
  const ids = bind.map((_, i) => i).filter(i => near[i].size && where(i)); let now = [...bind];
  for (let r = 0; r < rounds; r++) { const next = [...now]; for (const i of ids) next[i] = now[i].map((w, b) => { let s = 0; for (const j of near[i]) s += now[j][b]; return w * .4 + s / near[i].size * .6; }); now = next; }
  return now;
}
/** `body(i)` tells the shirt's body from its sleeves, here and below. Between heights `low` and `high` a shirt becomes one even sheet round the body: the creases pressed into the source garment go. */
export function sheet(piece, low, high, body) {
  const N = 72, STEP = .004, rows = Math.ceil((high - low) / STEP) + 9, y0 = low - 4 * STEP, sum = new Float64Array(N * rows), all = new Float64Array(N * rows), turn = p => (atan2(p[0], p[2]) / (2 * Math.PI) + 1) % 1 * N;
  const used = new Set(piece.faces.flatMap(({ c }) => c.map(x => x[0]))), torso = i => used.has(i) && body(i);
  piece.at.forEach((p, i) => { if (!torso(i)) return; const t = turn(p), row = (p[1] - y0) / STEP, r = hypot(p[0], p[2]);
    for (let y = max(0, Math.ceil(row - 7)); y <= min(rows - 1, row + 7); y++) for (let b = -5; b <= 5; b++) { const c = Math.round(t) + b, w = exp(-(((c - t) / 2) ** 2) - ((y - row) / 3) ** 2), k = y * N + (c + N) % N; sum[k] += w * r; all[k] += w; } });
  const at = (b, y) => { const k = min(rows - 1, max(0, y)) * N + (b + N) % N; return sum[k] / (all[k] || 1); };
  const radius = (t, row) => { const b = Math.floor(t), y = Math.floor(row), u = t - b, v = row - y; return (at(b, y) * (1 - u) + at(b + 1, y) * u) * (1 - v) + (at(b, y + 1) * (1 - u) + at(b + 1, y + 1) * u) * v; };
  return { ...piece, at: piece.at.map((p, i) => { const k = torso(i) ? ramp(low - .012, low, p[1]) * ramp(high, high - .03, p[1]) : 0; if (!k) return p; const s = 1 + (radius(turn(p), (p[1] - y0) / STEP) / hypot(p[0], p[2]) - 1) * k; return [p[0] * s, p[1], p[2] * s]; }) };
}
/** Cut a garment along keep(p, i) = 0 and leave the side below zero off; places, picture corners and bone weights all take part. */
export function trimmedOff(piece, keep) {
  const at = [...piece.at], uv = [...piece.uv], bind = [...piece.bind], d = at.map(keep), mid = new Map(), corner = new Map(), faces = [];
  const mix = (list, a, b, k) => { list.push(list[a].map((x, i) => x + (list[b][i] - x) * k)); return list.length - 1; };
  const cross = (p, q) => {
    const [a, b] = p[0] < q[0] ? [p, q] : [q, p], k = d[a[0]] / (d[a[0]] - d[b[0]]), key = a[0] + '_' + b[0], pic = a[1] + '_' + b[1];
    if (!mid.has(key)) { mix(bind, a[0], b[0], k); mid.set(key, mix(at, a[0], b[0], k)); }
    if (!corner.has(pic)) corner.set(pic, uv[a[1]] && uv[b[1]] ? mix(uv, a[1], b[1], k) : a[1]);
    return [mid.get(key), corner.get(pic)];
  };
  for (const { c } of piece.faces) {
    const ring = []; c.forEach((p, i) => { const q = c[(i + 1) % 3]; if (d[p[0]] >= 0) ring.push(p); if (d[p[0]] >= 0 !== d[q[0]] >= 0) ring.push(cross(p, q)); });
    for (let i = 2; i < ring.length; i++) faces.push({ c: [ring[0], ring[i - 1], ring[i]] });
  }
  return { ...piece, at, uv, bind, faces };
}
/** Draw the edges of chosen openings smooth after a cut, with the cloth just beside them, and let `hold(row, near)` change the bone weights there; `near` is 1 on the edge and 0 two centimetres in. */
export function evenRim(piece, chosen, hold) {
  const at = piece.at.map(p => [...p]), bind = piece.bind.map(r => [...r]), near = at.map(() => new Set()), next = new Map();
  for (const { c } of piece.faces) for (const [a] of c) for (const [b] of c) if (a !== b) near[a].add(b);
  for (const { pairs } of openings(piece).filter(chosen)) for (const [a, b] of pairs) { (next.get(a) ?? next.set(a, new Set()).get(a)).add(b); (next.get(b) ?? next.set(b, new Set()).get(b)).add(a); }
  const rim = [...next.keys()], relax = (ids, of, k) => { const was = ids.map(i => { const s = [...of(i)]; return [at, bind].map(list => list[i].map((x, a) => x + (s.reduce((t, j) => t + list[j][a], 0) / s.length - x) * k)); }); ids.forEach((i, n) => { at[i] = was[n][0]; bind[i] = was[n][1]; }); };
  for (let r = 0; r < 60; r++) relax(rim, i => next.get(i), .5);
  const used = near.map((s, i) => s.size ? i : -1).filter(i => i >= 0 && !next.has(i)), far = new Map(used.map(i => [i, min(...rim.map(j => hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2])))])), close = used.filter(i => far.get(i) < .022);
  for (let r = 0; r < 12; r++) relax(close, i => near[i], .5);
  for (const i of [...rim, ...used.filter(i => far.get(i) < .05)]) bind[i] = hold(bind[i], 1 - ramp(0, .05, far.get(i) ?? 0));
  return { ...piece, at, bind };
}
/** How far a place lies inside the armhole of a sleeveless shirt: out to the end of the shoulder on top, under the armpit below. */
export const armhole = p => .0905 + .030 * max(0, (.722 - p[1]) / .036) ** 2 - .006 * bell(p[1] - .745, .022) - abs(p[0]);
/** Take a sports shirt in at the waist, for a body that is broad above and narrow below; the hem stays clear of the shorts. */
export const waisted = (piece, body, hem) => ({ ...piece, at: piece.at.map((p, i) => { if (!body(i)) return p; const k = 1 - .085 * ramp(.690, .585, p[1]) + .05 * ramp(.545, hem, p[1]); return [p[0] * k, p[1], p[2] * (1 - (1 - k) * .7)]; }) });
