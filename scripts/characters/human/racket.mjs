// A racket of real size on court: 69 cm long, face 21 by 26 cm. Its face keeps the centre (0, .365, 0), where the game meets the shuttle.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const TAU = Math.PI * 2;
export function tint(g, c) { const k = new T.Color(c), n = g.attributes.position.count; g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat(), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(n * 2).fill(0), 2)); return g; }
/** Skin over closed sections, each a list of points. */
export function loft(sections, paint) {
  const idx = [], n = sections[0].length;
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  const g = new T.BufferGeometry().setIndex(idx); g.setAttribute('position', new T.Float32BufferAttribute(sections.flat(2), 3)); g.computeVertexNormals(); return tint(g, paint);
}
/** Isometric head: squarer than an ellipse. */
const outline = (a, w, h) => { const e = 2 / 2.35, c = Math.cos(a), s = Math.sin(a); return [w * Math.sign(s) * Math.abs(s) ** e, h * Math.sign(c) * Math.abs(c) ** e]; };
/** Half length of a string that crosses the head at `at` from the middle. */
const chord = (at, w, h, axis) => { let lo = 0, hi = Math.PI / 2; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; (axis ? outline(m, w, h)[1] > at : outline(m, w, h)[0] < at) ? lo = m : hi = m; } return outline(lo, w, h)[axis ? 0 : 1]; };
export function racket(paints) {
  const CY = .365, W = .0704, H = .0885, BUTT = -.034, N = 72, group = new T.Group();
  group.name = 'Racket'; group.position.set(-.157, .48, .03); group.quaternion.set(0, 0, .15643446504023087, .9876883405951378); group.scale.setScalar(.8);
  // Box-aero section, 11 mm deep and 7 mm wide on court; the inner side has the string groove.
  const section = [[0, .0040], [-.0026, .0034], [-.0046, .0012], [-.0042, 0], [-.0046, -.0012], [-.0026, -.0034], [0, -.0040], [.0004, 0]];
  const arc = (from, to, paint) => loft(Array.from({ length: to - from + 1 }, (_, i) => {
    const a = (from + i) / N * TAU, [x, y] = outline(a, W, H), [x0, y0] = outline(a - .01, W, H), [x1, y1] = outline(a + .01, W, H), l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
    return section.map(([r, z]) => [x + nx * r, CY + y + ny * r, z]); }), paint);
  const frame = mergeGeometries([[-8, 8, 'frame'], [8, 14, 'frameInsert'], [14, 30, 'frame'], [30, 42, 'frameInsert'], [42, 58, 'frame'], [58, 64, 'frameInsert']].map(([a, b, p]) => arc(a, b, paints[p])));
  const round = (y, r, k = 10, zk = 1) => Array.from({ length: k }, (_, i) => [r * Math.sin(i / k * TAU), y, r * zk * Math.cos(i / k * TAU)]);
  // Overgrip: a towel band wound along an eight-sided handle, its laps showing as shallow ridges.
  const lap = y => Array.from({ length: 16 }, (_, j) => {
    const a = j / 16 * TAU, turn = (((y - BUTT) / .0155 - a / TAU) % 1 + 1) % 1, flat = 1 / Math.max(...Array.from({ length: 8 }, (_, q) => Math.cos(a - q * TAU / 8)));
    const r = (.0108 + .0007 * Math.min(1, turn * 5)) * Math.min(1.06, flat) * (y < BUTT + .016 ? 1 + (BUTT + .016 - y) * 12 : 1); return [r * Math.sin(a) * .94, y, r * Math.cos(a) * 1.05]; });
  const handle = [loft([round(.0985, .0036), round(.112, .0027), round(.260, .0026), round(.266, .0042, 10, .8), round(CY - H + .0006, .0054, 10, .7)], paints.frame), loft([round(.058, .0092), round(.066, .0112), round(.072, .0108), round(.092, .0052), round(.0985, .0036)], paints.frameInsert),
    loft(Array.from({ length: 61 }, (_, i) => lap(BUTT + .0055 + i / 60 * (.0605 - BUTT))), 0x23262c), loft([round(BUTT, .0001, 16), round(BUTT, .0112, 16), round(BUTT + .0050, .0126, 16), round(BUTT + .0125, .0098, 16)], paints.frameInsert)];
  // Strings run over and under each other.
  const ribbon = (a, b, w, over) => {
    const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), n = [-d[1] / l * w / 2, d[0] / l * w / 2], at = [], idx = [];
    for (let i = 0; i <= 10; i++) { const x = a[0] + d[0] * i / 10, y = a[1] + d[1] * i / 10, z = over * (i % 2 ? .0004 : -.0004), o = i * 2; at.push(x - n[0], y - n[1], z, x + n[0], y + n[1], z); if (i) idx.push(o - 2, o - 1, o, o - 1, o + 1, o); }
    const g = new T.BufferGeometry().setIndex(idx); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.computeVertexNormals(); return tint(g, 0xf4f6f8); };
  const strings = [];
  for (let i = 0; i < 22; i++) { const x = (i - 10.5) * .0058, y = chord(Math.abs(x), W - .003, H - .003, 0); strings.push(ribbon([x, CY - y], [x, CY + y], .00085, 1)); }
  for (let i = 0; i < 23; i++) { const y = (i - 11) * .00695, x = chord(Math.abs(y), W - .003, H - .003, 1); strings.push(ribbon([-x, CY + y], [x, CY + y], .00085, -1)); }
  const node = (name, g, m) => { const n = new T.Group(); n.name = name; const o = new T.Mesh(g, m); o.name = name + 'Mesh'; n.add(o); group.add(n); };
  node('Handle', mergeGeometries(handle), new T.MeshStandardMaterial({ name: 'Grip', vertexColors: true, roughness: .62, metalness: 0 }));
  node('RacketFrame', frame, new T.MeshStandardMaterial({ name: 'Frame', vertexColors: true, roughness: .26, metalness: .25 }));
  node('Strings', mergeGeometries(strings), new T.MeshStandardMaterial({ name: 'Strings', vertexColors: true, roughness: .4, metalness: 0, side: T.DoubleSide }));
  return group;
}
