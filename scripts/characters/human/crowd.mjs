// Seats the people of looks.mjs CROWD, thins them out and writes public/models/crowd.glb. Usage: node crowd.mjs; see README.md.
import * as T from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { REST } from './body.mjs';
import { character, save } from './build.mjs';
import { CROWD } from './looks.mjs';
import { BONES } from './mesh.mjs';

const V = p => new T.Vector3(...p), X = V([1, 0, 0]), about = (p, q) => new T.Matrix4().makeTranslation(...p).multiply(new T.Matrix4().makeRotationFromQuaternion(q)).multiply(new T.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
const turn = (x, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
/** Wrists as [out, up, forward] from the middle of the hips, in model metres; `lean` bends the back forward, `side` turns the head to the left. */
const POSES = { lap: { lean: .04, L: [.075, .075, .215], R: [.07, .078, .225] }, lean: { lean: .5, look: -.35, L: [.03, .16, .27], R: [.035, .15, .28] }, clap: { lean: .06, L: [.022, .25, .20], R: [.022, .25, .20] }, cheer: { lean: -.05, look: -.12, L: [.20, .55, .07], R: [.17, .57, .09] }, wave: { lean: 0, L: [.075, .075, .215], R: [.18, .52, .10] }, attend: { lean: .26, look: -.18, L: [.03, .12, .25], R: [.035, .11, .26] }, aside: { lean: .16, side: .5, L: [.07, .11, .27], R: [.07, .078, .225] } };
/** Matrix per bone that takes the standing rest pose to a seat at the origin, facing +Z. */
function seated({ lean, look = 0, side: aside = 0, ...hands }) {
  const hip = [0, REST.hip[1], 0], at = {}, waist = [0, .50, 0], drop = new T.Matrix4().makeTranslation(0, .062 - REST.hip[1], 0);
  at.hips = drop; at.torso = drop.clone().multiply(about(waist, turn(lean))); at.head = at.torso.clone().multiply(about([0, .82, 0], turn(look, aside)));
  for (const [side, m] of [['L', 1], ['R', -1]]) {
    const f = p => V([p[0] * m, p[1], p[2]]), q = p => [p[0] * m, p[1], p[2]];
    at['clav' + side] = at.torso; at['leg' + side] = drop.clone().multiply(about(q(REST.hip), turn(-Math.PI / 2 + .06, 0, 0).premultiply(turn(0, .12 * m, 0))));
    at['knee' + side] = at['leg' + side].clone().multiply(about(q(REST.knee), turn(Math.PI / 2 - .16))); at['ankle' + side] = at['knee' + side].clone().multiply(about(q(REST.ankle), turn(.06)));
    const S = f(REST.S), E = f(REST.E), W = f(REST.W), from = S.clone().applyMatrix4(at.torso), to = f(hands[side]).add(V([0, .062, 0])), a = E.distanceTo(S), b = W.distanceTo(E);
    const way = to.clone().sub(from), d = Math.min(way.length(), (a + b) * .985); way.normalize(); const along = (a * a - b * b + d * d) / (2 * d), pole = V([m * .8, -1, -.5]); pole.addScaledVector(way, -pole.dot(way)).normalize();
    const elbow = from.clone().addScaledVector(way, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along))), wrist = from.clone().addScaledVector(way, d);
    const aim = (p, r, u, v) => new T.Matrix4().makeTranslation(...u.toArray()).multiply(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(r.clone().sub(p).normalize(), v.clone().sub(u).normalize()))).multiply(new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    at['arm' + side] = aim(S, E, from, elbow); at['fore' + side] = at['twist' + side] = aim(E, W, elbow, wrist);
    // The hand goes on in the line of the forearm.
    at['hand' + side] = at['fore' + side].clone().multiply(about(W.toArray(), new T.Quaternion().setFromUnitVectors(f(REST.F), W.clone().sub(E).normalize()).slerp(new T.Quaternion(), .25)));
  }
  return BONES.map(b => at[b]);
}
const HEAD = BONES.indexOf('head'), SKINS = ['skin-asian-male', 'skin-caucasian-male', 'skin-asian-female'];
/** One seated mesh with colours and its place in the shared picture: src/court/Spectators.ts draws it. */
function posed(o, mats, hair) {
  const g = o.geometry.clone(), { position: p, normal: n, uv, color, skinIndex: id, skinWeight: w } = g.attributes, m = new T.Matrix4(), tint = o.material.color, slot = SKINS.indexOf(o.material.userData.maps.map), rgb = [], v = new T.Vector3(), rigid = o.name === 'Shoe' ? BONES.indexOf(p.getX(0) > 0 ? 'ankleL' : 'ankleR') : HEAD, scalp = o.name === 'RosterSkin' ? hair.geometry.attributes.position : null, jeans = o.name === 'Shorts' || o.name === 'Trousers';
  for (let i = 0; i < p.count; i++) {
    // Skin close under the hair takes its colour, so that thinned hair shows no bald spots.
    let covered = false; if (scalp && p.getY(i) > .86) for (let j = 0; j < scalp.count && !covered; j++) covered = Math.hypot(scalp.getX(j) - p.getX(i), scalp.getY(j) - p.getY(i), scalp.getZ(j) - p.getZ(i)) < .0065;
    m.elements.fill(0); for (let k = 0; k < 4; k++) { const q = id ? w.getComponent(i, k) : k ? 0 : 1, b = mats[id ? id.getComponent(i, k) : rigid]; if (q) for (let e = 0; e < 16; e++) m.elements[e] += b.elements[e] * q; }
    p.setXYZ(i, ...v.fromBufferAttribute(p, i).applyMatrix4(m)); n.setXYZ(i, ...v.fromBufferAttribute(n, i).transformDirection(m));
    const c = jeans ? [1, 1, 1] : [tint.r * (color?.getX(i) ?? 1), tint.g * (color?.getY(i) ?? 1), tint.b * (color?.getZ(i) ?? 1)]; const dye = covered && hair.material.color; rgb.push(...dye ? [dye.r * .8, dye.g * .8, dye.b * .8] : c);
    const s = jeans ? 3 : covered ? -1 : slot, u = s < 0 ? [.008, .008] : [uv.getX(i), uv.getY(i)]; uv.setXY(i, ((s < 0 ? 0 : s % 2) + u[0]) / 2, ((s < 0 ? 0 : s >> 1) + u[1]) / 2);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return g;
}
const thin = async (g, triangles) => { const have = g.index.count / 3; return have <= triangles ? g : new SimplifyModifier().modify(g, Math.round(g.attributes.position.count * (1 - triangles / have))); };
const KEEP = { RosterSkin: 420, RosterHair: 300, RosterFace: 40, SkinOpen: 90, SkinNeck: 40, Shoe: 50, Trousers: 50, Shorts: 60, Jersey: 170, Sleeve: 44, LongSleeve: 44 };
const scene = new T.Scene(), cloth = new T.MeshStandardMaterial({ name: 'Cloth', vertexColors: true }), rest = new T.MeshStandardMaterial({ name: 'Rest', vertexColors: true });
let all = 0;
for (const [i, look] of CROWD.entries()) {
  const body = character('fan' + i, { number: '', ...look, kit: { print: null, printEdge: null, accent: 0xb8bcc4, heel: 0x9aa0aa, upper: 0xe4e6ea } }), mats = seated(POSES[look.pose]), top = [], other = [], jobs = [];
  body.traverse(o => {
    if (!o.isMesh || /^(Shadow|SkinGrip|Lashes|HandleMesh|RacketFrameMesh|StringsMesh)$/.test(o.name) || o.name === 'Sock') return;
    jobs.push(thin(posed(o, mats, body.getObjectByName('RosterHair').isMesh ? body.getObjectByName('RosterHair') : null), KEEP[o.name] ?? 24).then(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); (o.material.name === 'Jacket' ? top : other).push(g); }));
  });
  await Promise.all(jobs);
  // Inflated clappers, one in each raised hand.
  if (look.pose === 'cheer') for (const [side, m] of [['L', 1], ['R', -1]]) {
    const stick = new T.CapsuleGeometry(.021, .20, 2, 7).translate(0, .06, 0).rotateZ(-.35 * m).translate(...V([REST.G[0] * m, REST.G[1], REST.G[2]]).applyMatrix4(mats[BONES.indexOf('hand' + side)]).toArray()), n = stick.attributes.position.count, c = new T.Color(0xf07818);
    stick.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n }, () => c.toArray()).flat(), 3)); stick.setAttribute('uv', new T.Float32BufferAttribute(new Array(n * 2).fill(.004), 2)); other.push(stick);
  }
  const g = new T.Group(); g.name = 'Fan' + i; g.userData = { official: !!look.official }; for (const [name, list, material] of [['Cloth', top, cloth], ['Rest', other, rest]]) { const m = new T.Mesh(mergeGeometries(list), material); m.name = name + i; all += m.geometry.index.count / 3; g.add(m); }
  scene.add(g);
}
console.log('crowd.glb', (await save(scene, 'crowd.glb')).length, all, 'triangles in', CROWD.length);
