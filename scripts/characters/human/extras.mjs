// Things worn on the head that the asset pack does not have, shaped from the head that wears them.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft, tint } from './racket.mjs';
const TAU = Math.PI * 2, circle = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU));
const wear = (name, parts, o) => { const m = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({ name, vertexColors: true, metalness: 0, ...o })); m.name = name; return m; };
const wire = (points, r, c, closed = false, n = 24) => tint(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), closed), n, r, 6, closed), c);
const topOf = crown => Math.max(...crown.map(p => p[1])), round = q => +q.toFixed(5);
/** Where a headband sits: its height and the half width, half depth and middle of the skull there. */
export function skull(crown) {
  const y = topOf(crown) - .043, near = crown.filter(p => Math.abs(p[1] - y) < .006), z = near.map(p => p[2]);
  return { y: round(y), x: round(Math.max(...near.map(p => Math.abs(p[0]))) + .0045), z: round((Math.max(...z) - Math.min(...z)) / 2 + .0045), cz: round((Math.max(...z) + Math.min(...z)) / 2) };
}
/** Lay the hair flat under a headband. src/wardrobe/AccessoryShapes.ts does the same for a bought one. */
export function press(hair, band) {
  for (const p of hair) { const off = Math.abs(p[1] - band.y) / .0125; if (off > 1.5) continue; const out = Math.hypot(p[0] / band.x, (p[2] - band.cz) / band.z), most = off < 1 ? .97 : .97 + (off - 1) * .5; if (out > most) { p[0] *= most / out; p[2] = band.cz + (p[2] - band.cz) * most / out; } }
}
export function headband(band, { paint, trim }) {
  const ring = (c, h, out) => loft([[-.5, -.6], [-.5, .3], [-.35, .9], [0, 1], [.35, .9], [.5, .3], [.5, -.6]].map(([dy, k]) => circle(56, a => [(band.x + out * k) * Math.sin(a), band.y + dy * h, band.cz + (band.z + out * k) * Math.cos(a)])), c);
  return wear('OwnHeadband', [ring(paint, .021, .0022), ring(trim, .004, .0030)], { roughness: .95 });
}
export function glasses(eyes) {
  const parts = [], e = 2 / 2.6, pow = q => Math.sign(q) * Math.abs(q) ** e;
  for (const c of eyes) {
    const s = Math.sign(c[0]), z = c[2] - .002;
    parts.push(wire(circle(28, a => [c[0] + .0125 * pow(Math.sin(a)), c[1] - .001 + .0098 * pow(Math.cos(a)), z - Math.max(0, s * Math.sin(a)) * .002]), .00075, 0x2a2622, true, 56));
    parts.push(wire([[c[0] + s * .0125, c[1] + .002, z - .002], [s * .0425, c[1] + .002, c[2] - .016], [s * .0445, c[1] + .001, c[2] - .045], [s * .043, c[1] - .008, c[2] - .056]], .0007, 0x2a2622));
  }
  const [l, r] = eyes, y = (l[1] + r[1]) / 2, z = (l[2] + r[2]) / 2 - .0085;
  parts.push(wire([[l[0] - .0122, y + .002, z + .0065], [0, y + .0042, z + .0082], [r[0] + .0122, y + .002, z + .0065]], .0007, 0x2a2622));
  return wear('Glasses', parts, { roughness: .3, metalness: .6 });
}
/** The olive cork helmet of the kit: a high crown, a sloping brim, a band and a chin strap. */
export function helmet(crown) {
  const s = skull(crown), y = s.y + .003, w = s.x + .003, d = s.z + .004;
  const turn = (rows, c) => loft(rows.map(([dy, k]) => circle(40, a => [w * k * Math.sin(a), y + dy, s.cz + d * k * Math.cos(a)])), c);
  const badge = new T.CylinderGeometry(.0062, .0062, .002, 20).rotateX(Math.PI / 2 - .12).translate(0, y + .022, s.cz + d * 1.03), chin = Math.min(...crown.filter(p => Math.abs(p[0]) < .01 && p[2] > s.cz).map(p => p[1]));
  // The strap lies on the cheeks, however full they are.
  const strap = m => [-.004, -.020, -.040, -.056].map((dy, i) => { const z = s.cz + [.012, .016, .020, .026][i], near = crown.filter(p => p[0] * m > 0 && Math.abs(p[1] - y - dy) < .005 && Math.abs(p[2] - z) < .006).map(p => Math.abs(p[0])); return [m * (Math.max(0, ...near.filter(x => x < w * 1.12)) + .0014 || w), y + dy, z]; });
  // A raised five-pointed star on the badge.
  const points = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, r = i % 2 ? .0019 : .0049; return new T.Vector2(r * Math.sin(a), r * Math.cos(a)); });
  const flat = new T.ExtrudeGeometry(new T.Shape(points), { depth: .0007, bevelEnabled: true, bevelSize: .0003, bevelThickness: .0005, bevelSegments: 1 }), star = flat.setIndex([...Array(flat.attributes.position.count).keys()]).rotateX(-.12).translate(0, y + .022 + .0001, s.cz + d * 1.03 + .0011);
  return wear('OwnHat', [turn([[-.004, 1], [.012, 1.03], [.028, .99], [.042, .85], [.052, .62], [.058, .32], [.059, .02]], 0x4c5a34), turn([[-.020, 1.60], [-.0185, 1.63], [-.017, 1.62], [-.006, 1.32], [.002, 1.04]], 0x4c5a34), turn([[.001, .99], [-.008, 1.30], [-.020, 1.60]].reverse(), 0x3a4528),
    turn([[.001, 1.045], [.003, 1.055], [.011, 1.05], [.012, 1.03]], 0x38421f), tint(badge, 0xc8202a), tint(star, 0xf2c230),
    wire([...strap(-1), [0, chin - .002, s.cz + .034], ...strap(1).reverse()], .0011, 0x2a2620, false, 56)], { roughness: .85, side: T.DoubleSide });
}
