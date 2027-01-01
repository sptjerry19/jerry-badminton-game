// Grows the players' hair: a thin scalp with a ragged hairline, and locks that follow the skull from their own roots.
import * as T from 'three';
import { BONES, cross, unit } from './mesh.mjs';

const { PI, abs, atan2, cos, exp, floor, hypot, max, min, sin, sign } = Math, HEAD = 8 + BONES.indexOf('head');
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mix = (a, b, k) => a + (b - a) * k;
const ramp = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The same head gets the same hair in every build. */
const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** The hairline: height over the brows, in model units, by the angle round the head (0 the face, 180 the nape). */
const LINE = [[0, .036], [22, .037], [38, .032], [50, .021], [60, .006], [67, -.012], [76, -.017], [83, -.004], [91, .007], [104, .004], [116, -.004], [128, -.020], [142, -.036], [180, -.042]];
/** Long hair also covers the skin behind the ears. */
const lineAt = (deg, soft) => { const i = max(1, LINE.findIndex(([d]) => d >= deg)), [a, p] = LINE[i - 1], [b, q] = LINE[i], y = mix(p, q, (deg - a) / (b - a)) - (soft ? .022 * ramp(90, 104, deg) * (1 - ramp(128, 150, deg)) : 0); return soft && deg > 50 && deg < 90 ? max(y, -.004) - .002 : y - (soft && deg <= 50 ? .003 : 0); };

/**
 * How each cut grows. `top` and `side` are lengths; `comb(p, own)` is the way the hair is laid at a place, `own` being
 * the lock's private random numbers; `lift` raises it off the head, `body` is the depth of the hair at the crown.
 */
const CUTS = {
  /** Cropped sides, the top pushed forward and up in rough pieces. */
  textured: { roots: 860, top: .030, side: .015, lift: .30, body: .0085, rough: .50, wide: .0078, comb: (p, o) => [p[0] * 6 + o[0] * .5, .1, .9 + o[1] * .4] },
  /** Parted on the left and swept over. */
  swept: { roots: 760, top: .037, side: .016, lift: .24, down: .22, body: .0095, rough: .28, wide: .0095, comb: (p, o) => p[0] > .017 ? [.8, -.6, -.35] : [-1, .06, .30 + o[1] * .25] },
  /** Short, brought forward into a broken fringe. */
  fringe: { roots: 760, top: .025, side: .016, lift: .17, body: .0065, rough: .34, wide: .0075, comb: (p, o) => [p[0] * 9 + o[0] * .35, -.05, 1] },
  /** Combed straight back over close sides. */
  slick: { roots: 720, top: .046, side: .013, lift: .10, body: .0075, rough: .12, wide: .0085, comb: (p, o) => [p[0] * 5 + o[0] * .12, .25, -1] },
  /** A few weeks past the barber: tufts every way. */
  messy: { roots: 700, top: .031, side: .019, lift: .30, body: .0085, rough: .85, wide: .0085, comb: (p, o) => [p[0] * 8 + o[0] * .9, 0, .65 + o[1] * .9] },
  /** Only what shows under a helmet. */
  under: { roots: 300, top: .012, side: .017, lift: .08, body: .003, rough: .3, wide: .0075, comb: p => [p[0] * 4, -1, -.4] },
  bob: { roots: 640, soft: true, top: .150, side: .100, lift: .05, body: .0095, rough: .10, wide: .0125, steps: 7, down: .5, tip: -.056 },
  tail: { roots: 330, soft: true, top: .170, side: .130, lift: .03, body: .0050, rough: .05, wide: .0100, steps: 6 },
};

/** Distance from the middle of the head to its surface, by direction. */
function skullField(surface, C) {
  const g = new T.BufferGeometry().setIndex(surface.f.flat()); g.setAttribute('position', new T.Float32BufferAttribute(surface.v.flatMap(p => p.slice(0, 3)), 3));
  const probe = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })), ray = new T.Raycaster(), A = 60, B = 30, grid = [];
  for (let b = 0; b <= B; b++) for (let a = 0; a < A; a++) {
    const el = b / B * PI, az = a / A * 2 * PI - PI, d = new T.Vector3(sin(el) * sin(az), cos(el), sin(el) * cos(az)); ray.set(new T.Vector3(...C), d);
    const hits = ray.intersectObject(probe); grid.push(hits.length ? hits.at(-1).distance : .05);
  }
  const at = (a, b) => grid[min(B, max(0, b)) * A + (a % A + A) % A];
  const r = d => { const el = Math.acos(min(1, max(-1, d[1]))) / PI * B, az = (atan2(d[0], d[2]) + PI) / (2 * PI) * A, a = floor(az), b = floor(el); return mix(mix(at(a, b), at(a + 1, b), az - a), mix(at(a, b + 1), at(a + 1, b + 1), az - a), el - b); };
  /** Height of a point over the skin. */
  const over = p => { const q = add(p, C, -1), l = hypot(...q); return l - r(q.map(x => x / l)); };
  const up = p => { const e = .004; return unit([0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return over(a) - over(b); })); };
  return { over, up };
}
const halve = (m, times) => {
  for (; times > 0; times--) {
    const v = [...m.v], f = [], mid = new Map(), half = (a, b) => { const key = min(a, b) + '_' + max(a, b); let i = mid.get(key); if (i === undefined) { i = v.length; const p = v[a].map((x, k) => (x + v[b][k]) / 2); p.splice(3, 3, ...unit(p.slice(3, 6))); v.push(p); mid.set(key, i); } return i; };
    for (const [a, b, c] of m.f) { const x = half(a, b), y = half(b, c), z = half(c, a); f.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]); }
    m = { v, f };
  }
  return m;
};

/**
 * Hair for one head. `surface` is the skin of head and neck, `brow` the height of the brows. Gives the drawn mesh, whose
 * colour channel darkens the roots, and a plain `shell` of the same outline that casts the shadow.
 */
export function grow(surface, name, { brow, band = null, helmet = null, seed = 1 }) {
  const cut = CUTS[name], roll = dice(seed * 7919), any = () => roll() * 2 - 1, weights = BONES.map((_, i) => i + 8 === HEAD ? 1 : 0), shade = [];
  const skull = surface.v.filter(p => abs(p[1] - brow - .012) < .012), zs = skull.map(p => p[2]), back = min(...zs), C = [0, brow + .004, (back + max(...zs)) / 2], field = skullField(surface, C), temple = max(...surface.v.filter(p => p[1] > brow + .009 && p[1] < brow + .018).map(p => abs(p[0]))) + .0012;
  /** Ears stand out past the temples and stay bare. */
  const isEar = p => p[1] < brow + .009 && abs(p[0]) > temple && p[2] < C[2] + .012;
  const angle = p => abs(atan2(p[0], p[2] - C[2])) * 180 / PI, depth = p => isEar(p) ? -.02 : p[1] - brow - lineAt(angle(p), cut.soft) - .0016 * sin(p[0] * 900 + p[2] * 500) * (angle(p) < 60 ? 1 : .5);
  const v = [], f = [], put = (p, n, u, w, dark) => { v.push([...p, ...n, u, 1 - w, ...weights]); shade.push(dark); return v.length - 1; };

  // Scalp.
  const near = halve({ v: surface.v, f: surface.f.filter(t => t.some(i => depth(surface.v[i]) > -.004)) }, 2), capped = near.f.filter(t => t.some(i => depth(near.v[i]) > -.003)), ids = new Map();
  const cap = (i, seam) => { const key = i + '/' + seam; let id = ids.get(key); if (id === undefined) { const p = near.v[i], d = depth(p), a = atan2(p[0], p[2] - C[2]); id = put(add(p, p.slice(3, 6), .0009 + .0011 * ramp(0, .010, d)), p.slice(3, 6), (a / (2 * PI) + (seam && a < 0 ? 1 : 0)) * 7, .752 + .23 * min(1, max(0, (d + .003) / .026)), mix(.90, mix(.72, .50, ramp(brow + .022, brow + .045, p[1])), ramp(.003, .018, d))); ids.set(key, id); } return id; };
  for (const t of capped) { const a = t.map(i => atan2(near.v[i][0], near.v[i][2] - C[2])); f.push(t.map(i => cap(i, max(...a) - min(...a) > PI))); }
  const shell = { v: v.map(p => { const q = [...p], h = .6 * cut.body * ramp(.008, .035, p[1] - brow); for (let k = 0; k < 3; k++) q[k] += p[3 + k] * h; return q; }), f: f.map(t => [...t]) };

  // Roots spread evenly over the scalp, the crown a little closer.
  const patches = near.f.filter(t => t.every(i => depth(near.v[i]) > .0012)).map(t => t.map(i => near.v[i])), area = [], roots = []; let sum = 0;
  for (const [a, b, c] of patches) { sum += hypot(...cross(add(b, a, -1), add(c, a, -1))); area.push(sum); }
  const sample = () => { const s = roll() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (area[m] < s) lo = m + 1; else hi = m; } let a = roll(), b = roll(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const [p, q, r] = patches[lo]; return p.slice(0, 6).map((x, k) => x + (q[k] - x) * a + (r[k] - x) * b); };
  while (roots.length < cut.roots) { let best = null, far = -1; for (let i = 0; i < 6; i++) { const p = sample(), d = roots.reduce((s, q) => min(s, hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])), 9); if (d > far) { far = d; best = p; } } if (helmet !== null && best[1] > helmet) best[1] = helmet, best.push(1); roots.push(best); }

  const tie = [0, brow + .010, back - .006];
  /** Lay one lock along a line of points. `n(p)` is the way out of the head. */
  const lay = (line, wide, lock, tilt, dark, out = p => field.up(p), rim = [1, .8]) => {
    const last = line.length - 1; let prev = null;
    line.forEach((p, i) => {
      const t = i / last, d = unit(add(line[min(last, i + 1)], line[max(0, i - 1)], -1)), n0 = out(p), n = unit(add(n0, d, -dot(n0, d))), s0 = cross(n, d), s = unit(add(s0, n, tilt * (1 - .4 * t))), w = wide * mix(rim[0], rim[1], t) / 2, light = unit(add(add(n0, n, .5), s, 0));
      const k = mix(dark, 1, ramp(0, .75, t)), a = put(add(p, s, -w), unit(add(light, s, -.35)), (lock + .06) / 8, .004 + .742 * t, k), b = put(add(p, s, w), unit(add(light, s, .35)), (lock + .94) / 8, .004 + .742 * t, k);
      if (prev) f.push([prev[0], b, prev[1]], [prev[0], a, b]); prev = [a, b];
    });
  };
  const even = (path, steps) => { const at = [0]; for (let i = 1; i < path.length; i++) at.push(at[i - 1] + hypot(...add(path[i], path[i - 1], -1))); return Array.from({ length: steps + 1 }, (_, s) => { const want = at.at(-1) * s / steps; let i = 1; while (i < at.length - 1 && at[i] < want) i++; const k = (want - at[i - 1]) / (at[i] - at[i - 1] || 1); return path[i - 1].map((x, a) => mix(x, path[i][a], k)); }); };

  roots.forEach((root, number) => {
    const own = [any(), any(), any(), any()], start = root.slice(0, 3), deg = angle(start), high = ramp(brow + .020, brow + .040, start[1]), layer = roll(), d0 = depth(start);
    let long = mix(cut.side, cut.top, high) * (1 + .22 * own[2]), way = cut.comb;
    // Short at the hairline round the ears and the neck, so that the sides fade out.
    if (!cut.soft) long *= mix(.55, 1, ramp(0, .016, d0));
    const fringe = name === 'bob' && start[2] > C[2] + .022 && start[1] > brow + .031 && abs(start[0]) < .034;
    if (name === 'bob') way = fringe ? p => [p[0] * 9 + own[0] * .12, -.45, 1] : p => { const h = ramp(brow - .012, brow + .030, p[1]); return [sign(start[0] || 1) * min(1, abs(start[0]) / .02) * mix(-.16, .55, h), -.9, start[2] > C[2] ? -.34 * h : .10 - .22 * h]; };
    if (name === 'tail') way = p => add(tie, p, -1);
    // Below the crown every short cut falls down and back.
    const comb = p => { const c = unit(way(p, own)); if (cut.soft) return c; const s = unit([sign(p[0]) * .1 + own[0] * .25, -1, -.45 + own[1] * .3]), h = ramp(brow + .016, brow + .036, p[1]); return c.map((x, k) => mix(s[k], x, h)); };
    const lift = cut.lift * mix(.35, 1, high) * (1 + .5 * own[3]), full = cut.body * mix(.30, 1, high) * mix(.25, 1, layer), stop = p => name === 'bob' ? (fringe ? p[1] < brow + .006 + own[1] * .002 : p[1] < brow + cut.tip + own[1] * .005 + (deg > 120 ? .004 : 0)) : name === 'tail' ? hypot(...add(p, tie, -1)) < .010 : band && start[1] > band.y ? p[1] < band.y + .0115 : !cut.soft && deg < 60 && p[1] < brow + .012;
    let p = add(start, root.slice(3, 6), .0008); const path = [p], micro = long / 18;
    for (let i = 1; i <= 18; i++) {
      const t = i / 18, up = field.up(p), c = comb(p), free = name === 'bob' && p[1] < brow - .008, flat = free ? c : unit(add(c, up, -dot(c, up))), bend = [own[1], own[2] * .4, own[0]].map(x => x * cut.rough), h = lift * (1 - .75 * t);
      let d = unit(add(add(flat, bend, .6), up, h * 1.6)); if (cut.down) d = unit(add(d, [0, -1, 0], cut.down * t * 2));
      p = add(p, d, micro); const need = .0012 + full * min(1, t * 2.4) * (name === 'tail' ? 1 - .5 * t : 1), have = field.over(p);
      if (have < need && !(free && p[1] < brow - .040)) p = add(p, field.up(p), need - have);
      path.push(p); if (stop(p)) break;
    }
    if (path.length < 4 || path.some(p => p[1] < brow + .002 && p[2] > C[2] + .036 && abs(p[0]) < .043)) return;
    const wisp = number % 9 === 0; lay(even(path, cut.steps ?? 4), cut.wide * (wisp ? 1.1 : 1) * (1 + .25 * own[0]) * mix(cut.soft ? 1 : .66, 1, high), wisp ? 6 + number % 2 : floor(roll() * 6), own[1] * .45, mix(mix(.80, .54, high), mix(.92, .78, high), layer));
  });

  if (name === 'tail') {
    // The gathered hair behind the band, falling clear of the back.
    for (let i = 0; i < 110; i++) {
      const a = roll() * 2 * PI, r = Math.sqrt(roll()), ring = [cos(a) * r, sin(a) * r], long = .165 * (1 + .14 * any()), path = [];
      for (let s = 0; s <= 16; s++) {
        const t = s / 16, belly = .0052 + .0125 * sin(PI * min(1, t * 1.15) ** .75) * (1 - .35 * t), arc = min(1, t / .22);
        path.push([ring[0] * belly * 1.05 + .004 * sin(t * 5 + 1) * t, tie[1] + .010 * sin(arc * PI * .62) + ring[1] * belly * (1 - .8 * arc) - max(0, t - .12) * long, tie[2] - .001 - .020 * sin(arc * PI / 2) + .006 * t - ring[1] * belly * arc]);
      }
      lay(even(path, 6), .0125 * (1 + .25 * any()), floor(roll() * 6), any() * .3, mix(.55, .95, r), () => unit([ring[0], .15, -.3 - ring[1]]));
    }
    // A band of the hair's own colour holds it.
    const ring = 14; for (let i = 0; i <= ring; i++) for (const [k, z] of [[.0072, .001], [.0098, -.0025], [.0072, -.006]]) { const a = i / ring * 2 * PI, n = [cos(a), sin(a), 0]; put([n[0] * k, tie[1] + .004 + n[1] * k, tie[2] + z], n, i / ring * .3, .97, .28); }
    const o = v.length - (ring + 1) * 3; for (let i = 0; i < ring; i++) for (const k of [0, 1]) { const a = o + i * 3 + k; f.push([a, a + 1, a + 4], [a, a + 4, a + 3]); }
    const s = shell.v.length, rows = [[0, .006], [.035, .015], [.09, .014], [.15, .006]]; rows.forEach(([d, r], i) => { for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * PI, n = [cos(a), 0, sin(a)]; shell.v.push([n[0] * r, tie[1] - d, tie[2] - .018 + n[2] * r, ...n, 0, 0, ...weights]); if (i) { const q = s + i * 6 + k, w = s + i * 6 + (k + 1) % 6; shell.f.push([q, q - 6, w - 6], [q, w - 6, w]); } } });
  }
  return { v, f, shade, shell, depth, tie };
}
