// Carries a shaped MakeHuman body, and all that is worn on it, onto the joints of src/player/Athlete.ts.
import { Matrix4, Vector3 } from 'three';
import { weights } from './mh.mjs';
import { BONES, carry, unit } from './mesh.mjs';
const V = (...a) => new Vector3(...a), add = (a, b, k) => a.map((x, i) => x + b[i] * k), flip = p => [-p[0], p[1], p[2]];
/**
 * Visible rest pose in model metres. Grip G, knee and the joints below are the game's own. The arms are longer than the
 * game's short ones, so at rest the elbow E already bends; src/player/HumanBody.ts solves the arm the same way.
 */
export const REST = (() => {
  const S = [.103, .762, 0], G = [.157, .48, .03], F = unit([.02, -1, .12]), W = add(G, [.0185, .0515, -.0055], 1), len = .138;
  const way = W.map((q, i) => q - S[i]), d = Math.hypot(...way), w = unit(way), out = Math.sqrt(len * len - d * d / 4);
  let bend = [.35, 0, -1]; const along = bend.reduce((s, q, i) => s + q * w[i], 0); bend = unit(add(bend, w, -along));
  return { S, E: S.map((q, i) => q + way[i] / 2 + bend[i] * out), W, G, F, A: unit([-.05, .18, 1]), hip: [.052, .468, 0], knee: [.058, .24, .006], ankle: [.062, .045, -.004] };
})();
/** Share of a MakeHuman bone in the game's bones. */
function share(bone) {
  const side = bone.endsWith('.L') ? 'L' : bone.endsWith('.R') ? 'R' : '', n = bone.replace(/\.[LR]$/, '');
  if (/^(root|pelvis)/.test(n)) return { hips: 1 };
  if (n === 'spine05') return { hips: .55, torso: .45 };
  if (n === 'spine04') return { hips: .15, torso: .85 };
  if (/^(spine|breast)/.test(n)) return { torso: 1 };
  if (n === 'neck01') return { torso: .75, head: .25 };
  if (n === 'neck02') return { torso: .4, head: .6 };
  if (n === 'neck03') return { torso: .1, head: .9 };
  if (/^(clavicle|shoulder)/.test(n)) return { ['clav' + side]: 1 };
  if (n === 'upperarm01') return { ['arm' + side]: .8, ['clav' + side]: .2 };
  if (n === 'upperarm02') return { ['arm' + side]: 1 };
  if (n === 'lowerarm01') return { ['fore' + side]: 1 };
  if (n === 'lowerarm02') return { ['twist' + side]: 1 };
  if (/^(wrist|metacarpal|finger)/.test(n)) return { ['hand' + side]: 1 };
  if (/^upperleg/.test(n)) return { ['leg' + side]: 1 };
  if (/^lowerleg/.test(n)) return { ['knee' + side]: 1 };
  if (/^(foot|toe)/.test(n)) return { ['ankle' + side]: 1 };
  return { head: 1 };
}
export function dense(map) {
  const row = new Array(BONES.length).fill(0); let sum = 0;
  for (const [b, k] of map) for (const [g, q] of Object.entries(share(b))) { row[BONES.indexOf(g)] += k * q; sum += k * q; }
  return sum ? row.map(x => x / sum) : row.map((_, i) => i === BONES.indexOf('head') ? 1 : 0);
}
/** Matrix per MakeHuman bone that carries the shaped body onto the rest pose; `grip` names the hand that holds the racket. */
export function fit(j, top, low, grip) {
  const s = .975 / (top - low), hipY = j['upperleg01.L'].head[1], sy = (REST.S[1] - REST.hip[1]) / (j['upperarm01.L'].head[1] - hipY);
  const about = (p, k, to) => new Matrix4().makeTranslation(...to).multiply(new Matrix4().makeScale(k, k, k)).multiply(new Matrix4().makeTranslation(...p.map(q => -q)));
  const trunk = new Matrix4().makeTranslation(0, REST.hip[1] - hipY * sy, -j['upperleg01.L'].head[2] * s).multiply(new Matrix4().makeScale(s, sy, s));
  const n = j.neck01.head, head = about(n, s * 1.05, V(...n).applyMatrix4(trunk).toArray()), at = {}, chain = new Map();
  for (const side of ['L', 'R']) {
    const m = side === 'L' ? p => p : flip, J = b => j[b + '.' + side].head, E = m(REST.E), knee = m(REST.knee), ankle = m(REST.ankle);
    at['arm' + side] = carry(J('upperarm01'), J('lowerarm01'), m(REST.S), E, s); at['fore' + side] = at['twist' + side] = carry(J('lowerarm01'), J('wrist'), E, m(REST.W), s);
    at['leg' + side] = carry(J('upperleg01'), J('lowerleg01'), m(REST.hip), knee, s); at['knee' + side] = carry(J('lowerleg01'), J('foot'), knee, ankle, s); at['ankle' + side] = about(J('foot'), s, ankle);
    const w = V(...J('wrist')), knuckles = [2, 3, 4, 5].map(f => V(...J(`finger${f}-1`))), mean = knuckles.reduce((a, b) => a.add(b), V()).multiplyScalar(.25);
    const f = mean.clone().sub(w).normalize(), across = knuckles[0].clone().sub(knuckles[3]); across.addScaledVector(f, -across.dot(f)).normalize();
    const palm = V().crossVectors(f, across), sign = palm.y > 0 ? -1 : 1; palm.multiplyScalar(sign);
    const F = V(...m(REST.F)), A = V(...m(REST.A)); A.addScaledVector(F, -A.dot(F)).normalize();
    const turn = new Matrix4().makeBasis(F, A, V().crossVectors(F, A).multiplyScalar(sign)).multiply(new Matrix4().makeBasis(f, across, palm).transpose());
    // Where the handle runs through the fist, in MakeHuman space; it lands on the game's grip point.
    const hold = mean.clone().addScaledVector(palm, .31).addScaledVector(f, -.03);
    const hand = at['hand' + side] = new Matrix4().makeTranslation(...m(REST.G)).multiply(turn).multiply(new Matrix4().makeScale(s, s, s)).multiply(new Matrix4().makeTranslation(...hold.clone().negate().toArray()));
    const axis = V().crossVectors(f, palm).normalize(), closed = grip === side;
    const bend = (p, a, round) => new Matrix4().makeTranslation(...p).multiply(new Matrix4().makeRotationAxis(round, a)).multiply(new Matrix4().makeTranslation(...p.map(q => -q)));
    // Each joint of a fist closes until its bone lies on the handle: half a grip and half a finger away from the axis.
    const REACH = .0158 / s, clear = p => { const q = p.sub(hold); return q.addScaledVector(across, -q.dot(across)).length(); };
    const close = (M, bone, about, most) => {
      const from = J(bone), to = j[bone + '.' + side].tail, rest = M.clone().premultiply(hand.clone().invert());
      for (let a = most; a > 0; a -= .03) { const T = rest.clone().multiply(bend(from, a, about)); if ([.25, .5, .75, 1].every(k => clear(V(...from).lerp(V(...to), k).applyMatrix4(T)) >= REACH)) return a; }
      return 0;
    };
    for (const finger of [2, 3, 4, 5]) {
      let M = hand;
      [.28 + (finger - 2) * .07, .42, .22].forEach((loose, i) => { const bone = `finger${finger}-${i + 1}`; M = M.clone().multiply(bend(J(bone), closed ? close(M, bone, axis, 1.75) : loose, axis)); chain.set(bone + '.' + side, M); });
    }
    // The thumb folds across the palm towards the middle finger.
    const first = V(...J('finger1-1')), tip = V(...j['finger1-3.' + side].tail).sub(first), goal = closed ? hold.clone().addScaledVector(palm, .27).addScaledVector(across, .22).addScaledVector(f, .06).sub(first) : tip.clone().addScaledVector(palm, .12);
    const round = V().crossVectors(tip, goal).normalize(), full = tip.angleTo(goal); let M = hand;
    [.45, .4, .35].forEach((q, i) => { const bone = `finger1-${i + 1}`; M = M.clone().multiply(bend(J(bone), full * q, round)); chain.set(bone + '.' + side, M); });
  }
  return bone => {
    if (chain.has(bone)) return chain.get(bone);
    const [[g]] = Object.entries(share(bone)).sort((a, b) => b[1] - a[1]);
    return g === 'head' || bone.startsWith('neck') ? head : at[g] ?? trunk;
  };
}
export function move(p, map, M) {
  const v = V(), q = V(...p); let sum = 0;
  for (const [b, k] of map) { v.addScaledVector(q.clone().applyMatrix4(M(b)), k); sum += k; }
  return (sum ? v.divideScalar(sum) : q.applyMatrix4(M('head'))).toArray();
}
/** Bone weights of a worn piece: those of the skin it follows. */
export const followed = w => w.follow.map(({ ids, k }) => { const m = new Map(); ids.forEach((id, i) => { for (const [b, q] of weights[id]) m.set(b, Math.max(0, (m.get(b) ?? 0) + q * k[i])); }); return m; });
