// Last step of the modelled players: shares the pull of the plain bones with helper bones, so that joints keep their volume.
// The helpers exist only in the picture. src/player/HumanBody.ts poses them out of the plain bones, in the same order.
import { Uint8BufferAttribute, Float32BufferAttribute, Vector3 } from 'three';
import { BONES, FINGERS, FINGER_AT } from './mesh.mjs';

/** Halfway bones: they stand in the joint of two others and take half of its turn. */
const HALVES = [['spine', 'hips', 'torso'], ['neck', 'torso', 'head'], ...['L', 'R'].flatMap(s => [['groin' + s, 'hips', 'leg' + s], ['elbow' + s, 'hum' + s, 'fore' + s], ['shank' + s, 'leg' + s, 'knee' + s]])];
export const HELPERS = ['spine', 'neck', 'humL', 'humR', 'groinL', 'groinR', 'elbowL', 'elbowR', 'shankL', 'shankR', 'toeL', 'toeR'];
const ALL = [...BONES, ...HELPERS, ...['L', 'R'].flatMap(s => FINGERS.map(f => f + s))], id = name => ALL.indexOf(name), ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
if (ALL.indexOf(FINGERS[0] + 'L') !== FINGER_AT.L || ALL.indexOf(FINGERS[0] + 'R') !== FINGER_AT.R) throw new Error('The finger bones moved');
/** The shoe bends over the ball of the foot, metres in front of the ankle. */
const BALL = [.046, .078];

export function refine(scene, rest) {
  const p = new Vector3(), arm = ['L', 'R'].map((side, i) => { const m = i ? -1 : 1, S = new Vector3(rest.S[0] * m, rest.S[1], rest.S[2]), way = new Vector3(rest.E[0] * m, rest.E[1], rest.E[2]).sub(S), long = way.length(); return { side, S, way: way.normalize(), long }; });
  scene.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry, { position, skinIndex, skinWeight } = g.attributes, shoe = o.name === 'Shoe' && /^Shoe_([LR])/.exec(o.parent.name)?.[1];
    if (!skinIndex && !shoe) return;
    const ids = [], ks = [];
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i); const row = new Float64Array(ALL.length);
      if (skinIndex) for (let k = 0; k < 4; k++) row[skinIndex.getComponent(i, k)] += skinWeight.getComponent(i, k); else row[id('ankle' + shoe)] = 1;
      // The upper arm rolls little at the shoulder and all the way at the elbow.
      for (const { side, S, way, long } of arm) { const from = id('arm' + side), w = row[from]; if (!w) continue; const q = w * ramp(.02, .92, p.clone().sub(S).dot(way) / long); row[from] -= q; row[id('hum' + side)] += q; }
      for (const [half, a, b] of HALVES) { const A = id(a), B = id(b), q = Math.min(row[A], row[B]); if (!q) continue; row[A] -= q; row[B] -= q; row[id(half)] += 2 * q; }
      if (p.y < rest.ankle[1] + .03) for (const side of ['L', 'R']) { const from = id('ankle' + side), q = row[from] * ramp(...BALL, p.z - rest.ankle[2]); row[from] -= q; row[id('toe' + side)] += q; }
      const top = [...row.keys()].sort((a, b) => row[b] - row[a]).slice(0, 4), sum = top.reduce((s, b) => s + row[b], 0);
      for (const b of top) { const w = row[b] / sum; ids.push(w ? b : 0); ks.push(w); }
    }
    g.setAttribute('skinIndex', new Uint8BufferAttribute(ids, 4));
    if (skinWeight && !(skinWeight.array instanceof Float32Array)) { const top = skinWeight.array instanceof Uint8Array ? 255 : 65535, whole = new skinWeight.array.constructor(ks.length); for (let i = 0; i < ks.length; i += 4) { let left = top; for (let k = 3; k > 0; k--) { whole[i + k] = Math.round(ks[i + k] * top); left -= whole[i + k]; } whole[i] = left; } const a = skinWeight.clone(); a.array = whole; a.count = position.count; g.setAttribute('skinWeight', a); }
    else g.setAttribute('skinWeight', new Float32BufferAttribute(ks, 4));
  });
}
