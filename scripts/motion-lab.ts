/** Plays fixed scripts on the game's own controllers, films them from fixed cameras and measures feet, racket and joints. Served by `vite`; not part of the game. */
import * as THREE from 'three';
import { GameEvents } from '../src/game/GameEvents';
import { emptyIntent, type PlayerIntent, type ShotType } from '../src/game/types';
import { loadCharacterTemplate } from '../src/player/CharacterLoader';
import { PlayerController } from '../src/player/PlayerController';
import { motionStyles } from '../src/player/MotionStyle';
import { ShuttleController } from '../src/shuttle/ShuttleController';
import { createSimulationFigure, type SimulationFigure } from '../src/simulation/SimulationFigure';
import { poseSimulationFigure } from '../src/simulation/AdvanceFigure';
/// <reference types="vite/client" />
import { loadIbl } from '../src/court/Ibl';
import type { StrokeView } from '../src/shots/SwingSystem';

type V3 = [number, number, number];
interface Stroke { t: number; shot: ShotType; hand?: 'fore' | 'back'; contact: V3; soft?: boolean; charge?: number }
interface Script { seconds: number; move?: [number, number, Partial<PlayerIntent>][]; strokes?: Stroke[]; hits?: number[]; end?: [number, 'near' | 'far'] }
const go = (x: number, y: number, sprint = false): Partial<PlayerIntent> => ({ moveX: x, moveY: y, sprint });
const jump: Partial<PlayerIntent> = { jumpPressed: true };
/** `hits`: the opponent strikes, so the player splits. Contacts are in the player's frame: right +x, forward -z. */
export const SCRIPTS: Record<string, Script> = {
  ready: { seconds: 3 }, split: { seconds: 1.6, hits: [.4] },
  forward: { seconds: 1.8, move: [[.3, 1.1, go(0, 1)]] }, back: { seconds: 1.8, move: [[.3, 1.1, go(0, -1)]] },
  right: { seconds: 1.8, move: [[.3, 1.1, go(1, 0)]] }, left: { seconds: 1.8, move: [[.3, 1.1, go(-1, 0)]] },
  'forward-right': { seconds: 1.8, move: [[.3, 1.1, go(1, 1)]] }, 'forward-left': { seconds: 1.8, move: [[.3, 1.1, go(-1, 1)]] },
  'back-right': { seconds: 1.8, move: [[.3, 1.1, go(1, -1)]] }, 'back-left': { seconds: 1.8, move: [[.3, 1.1, go(-1, -1)]] },
  sprint: { seconds: 1.8, move: [[.3, 1.1, go(0, 1, true)]] }, 'side-to-side': { seconds: 2.6, move: [[.2, .8, go(1, 0)], [.8, 1.6, go(-1, 0)], [1.6, 2, go(1, 0)]] },
  'net-lunge': { seconds: 2.2, hits: [.15], move: [[.35, .85, go(.6, 1)], [1.15, 1.75, go(-.6, -1)]], strokes: [{ t: .86, shot: 'netShot', contact: [.5, 1.1, -.8], soft: true }] },
  'net-lunge-back': { seconds: 2.2, hits: [.15], move: [[.35, .85, go(-.6, 1)], [1.15, 1.75, go(.6, -1)]], strokes: [{ t: .86, shot: 'netShot', hand: 'back', contact: [-.45, 1.1, -.75], soft: true }] },
  lift: { seconds: 2.2, hits: [.15], move: [[.35, .8, go(.5, 1)], [1.15, 1.7, go(-.5, -1)]], strokes: [{ t: .82, shot: 'lift', contact: [.42, .6, -.65], soft: true }] },
  clear: { seconds: 2, hits: [.1], move: [[.3, .7, go(.3, -1)], [1.2, 1.7, go(-.3, 1)]], strokes: [{ t: .85, shot: 'clear', contact: [.3, 2.2, -.3] }] },
  drop: { seconds: 2, hits: [.1], move: [[.3, .7, go(.3, -1)], [1.2, 1.7, go(-.3, 1)]], strokes: [{ t: .85, shot: 'drop', contact: [.3, 2.15, -.4] }] },
  smash: { seconds: 2, hits: [.1], move: [[.3, .6, go(.3, -1)], [1.2, 1.7, go(-.3, 1)]], strokes: [{ t: .85, shot: 'halfSmash', contact: [.35, 2.2, -.45] }] },
  'jump-smash': { seconds: 2.2, hits: [.1], move: [[.25, .55, go(.3, -1)], [.62, .64, jump], [1.5, 1.9, go(-.3, 1)]], strokes: [{ t: .9, shot: 'jumpSmash', contact: [.35, 2.25, -.45] }] },
  drive: { seconds: 1.6, hits: [.1], strokes: [{ t: .6, shot: 'drive', contact: [.8, 1.2, -.45] }] },
  'drive-back': { seconds: 1.6, hits: [.1], strokes: [{ t: .6, shot: 'drive', hand: 'back', contact: [-.5, 1.2, -.5] }] },
  block: { seconds: 1.6, hits: [.1], strokes: [{ t: .45, shot: 'block', hand: 'back', contact: [-.3, .9, -.6], soft: true }] },
  'serve-low': { seconds: 1.6, strokes: [{ t: .6, shot: 'serveShort', hand: 'back', contact: [.1, .95, -.5], soft: true }] },
  'serve-high': { seconds: 1.8, strokes: [{ t: .7, shot: 'serveLong', contact: [.4, .8, -.5] }] },
  dive: { seconds: 2.2, hits: [.1], move: [[.4, .42, { ...go(.6, 1), lungePressed: true, sprint: true }]] },
  win: { seconds: 2, end: [.2, 'near'] }, lose: { seconds: 2, end: [.2, 'far'] },
};
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fa2b4);
const lamp = (c: number, p: number, x: number, y: number, z: number) => { const l = new THREE.DirectionalLight(c, p); l.position.set(x, y, z); scene.add(l, l.target); return l; };
scene.add(new THREE.HemisphereLight(0xffffff, 0x8894a8, .85));
const sun = lamp(0xfff1dd, 3, 1.6, 2.6, -3), box = sun.shadow.camera; lamp(0xbcd6ff, 1.1, -3, 2, 2.5);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .008; sun.shadow.bias = -.0004; Object.assign(box, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: .5, far: 10 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4d6f80, roughness: 1 })); floor.receiveShadow = true;
const grid = new THREE.GridHelper(30, 60, 0xa9c3cf, 0x6f8f9e); grid.position.y = .001; scene.add(floor, grid);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.shadowMap.enabled = true; document.body.append(renderer.domElement);
const templates = new Map<string, Promise<THREE.Group>>(), DT = 1 / 120;
const template = (file: string) => { let t = templates.get(file); if (!t) templates.set(file, t = loadCharacterTemplate('/badminton/models/' + file)); return t; };
const FAMILY = (s: Stroke): StrokeView['family'] => /^serve/.test(s.shot) ? 'serve' : s.contact[1] > 1.5 || s.shot === 'drive' || s.shot === 'netShot' && !s.soft ? 'overhead' : 'under';

interface Shown { pl: PlayerController; fig: SimulationFigure; show(dt: number): void; tick(i: number): void; time: number }
async function actor(who: string, script: Script): Promise<Shown> {
  const id = who as keyof typeof motionStyles, events = new GameEvents(), pl = new PlayerController('kai', 'near'); pl.motion = motionStyles[id] ?? pl.motion; pl.pos.set(0, 0, 4);
  const shuttle = new ShuttleController(events), fig = await createSimulationFigure(await template(who === 'kai' ? 'athlete.glb' : `roster/${who}.glb`), pl, shuttle, events, () => .5);
  const fake = { inPlay: false, held: false, lastHitter: null as string | null, flightAge: Infinity, state: shuttle.state, get at() { return 0; } } as unknown as ShuttleController;
  const present = (await import.meta.glob('../src/player/motion/Presentation.ts')['../src/player/motion/Presentation.ts']?.()) as { presentFigure?(f: SimulationFigure, pl: PlayerController, dt: number, aids?: object): void } | null;
  // With SHUTTLE a shuttle comes to the strings of the game at every contact, as in a match; its places are found in a first run.
  const meets: { t: number; at: THREE.Vector3 }[] = (window as never as { SHUTTLE?: boolean }).SHUTTLE && !finding ? await contacts(who, script) : [];
  const ball = (t: number) => { const next = meets.find(m => t <= m.t + .25); if (!next) return null; const late = t - next.t, way = new THREE.Vector3(.12, late < 0 ? .35 : .3, late < 0 ? -1 : 1).normalize(); return { at: next.at.clone().addScaledVector(way, late < 0 ? 9 * Math.min(.7, -late) : late * -18), struck: late >= 0 }; };
  const a: Shown = { pl, fig, time: 0, show(dt) { if (!(window as never as { OLD?: boolean }).OLD) { const next = script.strokes?.find(s => s.t + (s.soft ? .09 : .12) > a.time && !/^serve/.test(s.shot)), seconds = next ? next.t + (next.soft ? .09 : .12) - a.time : 9; present?.presentFigure?.(fig, pl, dt, { incoming: next && seconds < 1 ? { seconds, height: next.contact[1], right: next.contact[0], forward: -next.contact[2] } : null, ...(shuttleNow => shuttleNow ? { look: shuttleNow.at, struck: shuttleNow.struck } : { look: new THREE.Vector3(pl.pos.x, 2.2, pl.pos.z - 5), ...(meets.length ? { struck: true } : {}) })(ball(a.time)) }); } fig.root.updateMatrixWorld(true); scene.updateMatrixWorld(); }, tick(n) {
    const t = a.time = n * DT, i = emptyIntent(); for (const [from, to, what] of script.move ?? []) if (t >= from && t < to) Object.assign(i, what, what.jumpPressed || what.lungePressed ? { [what.jumpPressed ? 'jumpPressed' : 'lungePressed']: t - DT < from } : {});
    const age = Math.min(...(script.hits ?? []).map(h => t >= h ? t - h : Infinity)); Object.assign(fake, { lastHitter: age < Infinity ? 'far' : null, flightAge: age });
    fig.prev.copy(pl.pos); fig.yaw = pl.facingYaw; pl.step(DT, i, null, false);
    const stroke = script.strokes?.find(s => t >= s.t && t < s.t + (s.soft ? .18 : .24)), last = !stroke && fig.swing.view;
    if (stroke) { const duration = stroke.soft ? .18 : .24, elapsed = t - stroke.t; fig.swing.showStroke({ state: 'swinging', elapsed, charge: stroke.charge ?? .6, button: stroke.soft ? 'soft' : 'power', family: FAMILY(stroke), hand: stroke.hand ?? 'fore', shot: stroke.shot, duration, contact: stroke.contact, human: true, finish: elapsed >= duration / 2 ? .6 : 1 }, DT); } else if (last) fig.swing.showStroke(null, DT);
    const over = script.end && t >= script.end[0];
    poseSimulationFigure(pl, fig, i, { dt: DT, time: t, reactionTime: over ? t - script.end![0] : 0, rallyWinner: over ? script.end![1] : null, server: null, waiting: Boolean(over), bot: false, assist: false, shuttle: fake, bodies: [], flightAge: age });
  } };
  return a;
}
let finding = false;
async function contacts(who: string, script: Script): Promise<{ t: number; at: THREE.Vector3 }[]> {
  finding = true; const a = await actor(who, script); finding = false; const out: { t: number; at: THREE.Vector3 }[] = [];
  for (let n = 0; n < script.seconds * 120; n++) { a.tick(n); const s = script.strokes?.find(s => Math.abs(a.time - s.t - (s.soft ? .09 : .12)) < DT / 2 + 1e-6); if (!s || out.some(o => a.time - o.t < .1)) continue; a.fig.root.position.copy(a.pl.pos); a.fig.root.rotation.y = a.pl.facingYaw; a.fig.root.updateMatrixWorld(true); out.push({ t: a.time, at: a.fig.rig.racketFaceWorld(new THREE.Vector3()) }); }
  return out;
}
function soles(root: THREE.Object3D) {
  root.updateMatrixWorld(true); const out: { shoe: THREE.SkinnedMesh; ids: number[] }[] = [];
  for (const side of ['L', 'R']) {
    const shoe = root.getObjectByName('Shoe_' + side)!.children.find((o): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh)!, p = shoe.geometry.attributes.position!, x0 = Array.from({ length: p.count }, (_, i) => p.getX(i)).reduce((s, x) => s + x, 0) / p.count;
    let low = Infinity; for (let i = 0; i < p.count; i++) low = Math.min(low, p.getY(i)); const sole = Array.from({ length: p.count }, (_, i) => i).filter(i => p.getY(i) < low + .006), zs = sole.map(i => p.getZ(i)), heel = Math.min(...zs) + .01, ankle = heel + .028;
    const nearest = (z: number) => sole.reduce((a, b) => Math.hypot(p.getX(a) - x0, p.getZ(a) - z) < Math.hypot(p.getX(b) - x0, p.getZ(b) - z) ? a : b); out.push({ shoe, ids: [nearest(heel), nearest(ankle + .062), nearest(Math.max(...zs) - .008)] });
  }
  return out;
}
const sole = (shoe: THREE.SkinnedMesh, i: number) => { const v = shoe.getVertexPosition(i, new THREE.Vector3()); return v.applyMatrix4(shoe.matrixWorld); };
/** Numbers of one script at 60 pictures a second, in centimetres and degrees. */
async function measure(who: string, name: string) {
  const script = SCRIPTS[name]!, a = await actor(who, script), { root, rig } = a.fig; root.position.copy(a.pl.pos); a.tick(0); a.show(0);
  const feet = soles(root), skin: THREE.SkinnedMesh[] = []; root.traverse(o => { if (o instanceof THREE.SkinnedMesh) skin.push(o); }); const bones = skin[0]!.skeleton.bones, was = bones.map(() => new THREE.Quaternion()), pace = bones.map(() => 0), strings = root.getObjectByName('Strings') ?? rig.racket!;
  const grip0 = new THREE.Vector3(), game = new THREE.Vector3(), q = new THREE.Quaternion(), hold: (THREE.Vector3 | null)[] = [null, null, null, null]; const r = { drift: 0, under: 0, float: 0, contact: 0, jerk: 0, jerkBone: '', nan: 0, where: '' }, slips: number[] = [];
  let mesh!: THREE.Mesh; strings.traverse(o => { if (o instanceof THREE.Mesh) mesh ??= o; }); mesh.geometry.computeBoundingBox(); const centre = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3());
  for (let n = 1; n < script.seconds * 120; n++) {
    a.tick(n); if (n % 2) continue; root.position.copy(a.pl.pos); root.rotation.y = a.pl.facingYaw; a.show(1 / 60);
    const low: number[] = []; feet.forEach(({ shoe, ids }, f) => { const at = ids.map(i => sole(shoe, i)); const y = Math.min(...at.map(p => p.y)); low.push(y); r.under = Math.max(r.under, -y * 100);
      // A foot stands while its heel or its ball touches; the touching point must not travel.
      [0, 1].forEach(k => { const at0 = at[k]!, id = f * 2 + k; if (at0.y > .012 || !a.pl.grounded) { if (hold[id]) { slips.push(hold[id]!.y); if (hold[id]!.y > 1.5) r.where += `${'RL'[1 - f]}${k ? 'ball' : 'heel'}@${a.time.toFixed(2)}:${hold[id]!.y.toFixed(1)} `; } hold[id] = null; return; } const h = hold[id] ??= at0.clone().setY(0), d = Math.hypot(at0.x - h.x, at0.z - h.z) * 100; h.y = Math.max(h.y, d); }); });
    if (a.pl.grounded && a.pl.lungeDive.state === 'none') r.float = Math.max(r.float, Math.min(...low) * 100);
    const s = script.strokes?.find(s => { const late = a.time - s.t - (s.soft ? .09 : .12); return (window as never as { SHUTTLE?: boolean }).SHUTTLE ? late > -DT / 2 && late < 1 / 60 - DT / 2 : Math.abs(late) < .009; }); if (s) { rig.racketFaceWorld(game); grip0.copy(centre).applyMatrix4(mesh.matrixWorld); r.contact = Math.max(r.contact, game.distanceTo(grip0) * 100); rig.racket!.getWorldPosition(game); }
    bones.forEach((b, i) => { q.setFromRotationMatrix(new THREE.Matrix4().extractRotation(b.matrixWorld)); if (!Number.isFinite(q.x + b.matrixWorld.elements[12]!)) r.nan++; const v = q.angleTo(was[i]!) * 57.3; if (n > 6) { const j = Math.abs(v - pace[i]!); if (j > r.jerk) { r.jerk = j; r.jerkBone = `${b.name.slice(5)}@${a.time.toFixed(2)}`; } } pace[i] = v; was[i]!.copy(q); });
  }
  for (const h of hold) if (h) slips.push(h.y); slips.sort((x, y) => y - x); r.drift = slips[0] ?? 0;
  return Object.fromEntries(Object.entries({ ...r, slips: slips.filter(s => s > 2).length + '/' + slips.length }).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v]));
}
/** Lowest point of the whole skin under the floor, and how far a palm that lies on the floor travels, in centimetres. */
async function touch(who: string, name: string, from: number, to: number) {
  const a = await actor(who, SCRIPTS[name]!), { root } = a.fig; root.position.copy(a.pl.pos); a.tick(0); a.show(0); const skin: THREE.SkinnedMesh[] = []; root.traverse(o => { if (o instanceof THREE.SkinnedMesh && o.visible) skin.push(o); });
  const bones = skin[0]!.skeleton.bones, v = new THREE.Vector3(), r = { deep: 0, part: '', at: 0, palm: {} as Record<string, number> }, first: Record<string, THREE.Vector3> = {};
  for (let n = 1; n < to * 120; n++) { a.tick(n); if (n % 2) continue; root.position.copy(a.pl.pos); root.rotation.y = a.pl.facingYaw; a.show(1 / 60); if (a.time < from) continue;
    for (const side of ['L', 'R']) { const b = bones.find(x => x.name === `bone_finger3-1${side}`) ?? bones.find(x => x.name === `bone_wrist${side}`)!, p = v.setFromMatrixPosition(b.matrixWorld); if (p.y > .06) { delete first[side]; continue; } const f = first[side] ??= p.clone(); const d = Math.hypot(p.x - f.x, p.z - f.z) * 100; if (d > (r.palm[side] ?? 0)) { r.palm[side] = d; r.palm[side + 'at'] = a.time; r.palm[side + 'y'] = p.y; } }
    if (n % 6) continue; for (const m of skin) for (let i = 0; i < m.geometry.getAttribute('position').count; i += 11) { const y = m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y * -100; if (y > r.deep) { r.deep = y; r.part = m.name; r.at = a.time; } }
  }
  return r;
}
/** Turning speed of some bones and the racket, degrees a picture, to find jumps. */
async function trace(who: string, name: string, names: string[], from: number, to: number) {
  const a = await actor(who, SCRIPTS[name]!), { root, rig } = a.fig; root.position.copy(a.pl.pos); a.tick(0); a.show(0); let skin!: THREE.SkinnedMesh; root.traverse(o => { if (o instanceof THREE.SkinnedMesh) skin ??= o; });
  const was: Record<string, THREE.Quaternion> = {}, rows: string[] = [], q = () => new THREE.Quaternion(), turn = (m: THREE.Matrix4) => q().setFromRotationMatrix(new THREE.Matrix4().extractRotation(m));
  for (let n = 1; n < to * 120; n++) { a.tick(n); if (n % 2) continue; root.position.copy(a.pl.pos); root.rotation.y = a.pl.facingYaw; a.show(1 / 60); const row = [a.time.toFixed(3)]; for (const b of [...names, 'racket']) { const m = b === 'racket' ? rig.racket!.matrixWorld : skin.skeleton.bones.find(x => x.name === 'bone_' + b)!.matrixWorld, now = turn(m); row.push(was[b] ? (now.angleTo(was[b]!) * 57.3).toFixed(0) : '-'); was[b] = now; } if (a.time >= from) rows.push(row.join('\t')); }
  return ['t\t' + [...names, 'racket'].join('\t'), ...rows].join('\n');
}
/** Where the game itself carries the racket through a stroke, in the frame of Controls. */
async function gamePath(who: string, name: string) {
  const a = await actor(who, SCRIPTS[name]!), { root } = a.fig, st = SCRIPTS[name]!.strokes![0]!, half = st.soft ? .09 : .12, rows: string[] = [], { bodyOf } = await import('../src/player/HumanBody'), { createControls } = await import('../src/player/motion/Controls'), c = createControls(), f = (x: number) => x.toFixed(2);
  for (let n = 0; n < (st.t + .3) * 120; n++) { a.tick(n); const t = a.time - st.t - half; if (n % 2 || t < -half - .02 || t > half + .02) continue; root.position.copy(a.pl.pos); root.rotation.y = a.pl.facingYaw; root.updateMatrixWorld(true); bodyOf(root)!.readGame(c);
    const e = new THREE.Euler().setFromQuaternion(c.racket.turn), up = new THREE.Vector3(Math.sin(.314), Math.cos(.314), 0).applyQuaternion(c.racket.turn), face = new THREE.Vector3(0, 0, -1).applyQuaternion(c.racket.turn), local = c.racket.at.clone().sub(c.torso.at);
    const q = c.racket.turn.clone().invert(), elbow = new THREE.Vector3().setFromMatrixPosition((a.fig.rig.pivots.elbowR ?? a.fig.rig.pivots.armR).matrixWorld), grip = new THREE.Vector3().setFromMatrixPosition(a.fig.rig.pivots.wrist.matrixWorld), fore = root.worldToLocal(grip).sub(root.worldToLocal(elbow)).normalize().applyQuaternion(q);
    rows.push(`${t.toFixed(3)} grip-waist ${[local.x, local.y, -local.z].map(f)} | euler ${[e.x, e.y, e.z].map(f)} | shaft ${up.toArray().map(f)} | face ${face.toArray().map(f)} | forearm in racket ${fore.toArray().map(f)}`); }
  return rows.join('\n');
}
/** Pictures at `times`, one row per view. The camera rides along at hip height unless `still`. */
async function film({ who = 'kai', name, times, views = [60], w = 260, h = 380, fov = 24, still = false }: { who?: string; name: string; times: number[]; views?: number[]; w?: number; h?: number; fov?: number; still?: boolean }) {
  const a = await actor(who, SCRIPTS[name]!), { root } = a.fig; scene.add(root); renderer.setPixelRatio(1); renderer.setSize(w * times.length, h * views.length); renderer.setScissorTest(true);
  const cam = new THREE.PerspectiveCamera(fov, w / h, .1, 40), at = new THREE.Vector3(); let k = 0;
  for (let n = 0; k < times.length; n++) { a.tick(n); if (n % 2) continue; root.position.copy(a.pl.pos); root.rotation.y = a.pl.facingYaw; a.show(1 / 60); if (a.time + 1e-6 < times[k]!) continue;
    at.copy(still ? new THREE.Vector3(0, 0, 4) : a.pl.pos); at.y = (window as never as { LOOK?: number }).LOOK ?? .88; sun.position.set(at.x + 1.6, 3.6, at.z - 3); sun.target.position.copy(at);
    views.forEach((deg, j) => { const t = deg * Math.PI / 180; cam.position.set(at.x + 5.6 * Math.sin(t), 1.35, at.z - 5.6 * Math.cos(t)); cam.lookAt(at); cam.fov = (window as never as { FOV?: number }).FOV ?? fov; cam.updateProjectionMatrix(); renderer.setViewport(w * k, h * (views.length - 1 - j), w, h); renderer.setScissor(w * k, h * (views.length - 1 - j), w, h); renderer.render(scene, cam); }); k++; }
  scene.remove(root);
}
/** One moment from a few sides, close to the head, a hand, the chest or the whole body, in the same light every time. */
async function closeup({ who = 'kai', s: name = 'ready', t = .5, v: views = [0, 45, 90, 180], fov = 6, at: aim = 'head', w = 420, h = 480 }: { who?: string; s?: string; t?: number; v?: number[]; fov?: number; at?: string; w?: number; h?: number }): Promise<string> {
  const a = await actor(who, SCRIPTS[name]!), { root } = a.fig; scene.add(root); floor.visible = true; grid.visible = false; renderer.setPixelRatio(1); renderer.setSize(w * views.length, h); renderer.setScissorTest(true);
  for (let n = 0; ; n++) { a.tick(n); if (n % 2) continue; root.position.copy(a.pl.pos); root.rotation.y = a.pl.facingYaw; a.show(1 / 60); if (a.time + 1e-6 >= t) break; }
  // Lit as on court: the same tone curve and the hall's own light. The racket of a close view of head or chest would hide it.
  root.updateMatrixWorld(true); const hall = await loadIbl('championship-arena'), before = [renderer.toneMapping, renderer.toneMappingExposure] as const; scene.environment = hall; scene.environmentIntensity = .35; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; if (aim === 'head' || aim === 'chest') a.fig.rig.racket!.visible = false;
  await new Promise(r => setTimeout(r, 300));
  const at = new THREE.Vector3(), skinned = (() => { let m: THREE.SkinnedMesh | undefined; root.traverse(o => { if (!m && (o as THREE.SkinnedMesh).isSkinnedMesh) m = o as THREE.SkinnedMesh; }); return m!; })(), bone = (b: string, y = 0) => { const B = skinned.skeleton.bones.find(x => x.name === 'bone_' + b)!; return at.set(0, y, 0).applyMatrix4(B.matrixWorld); };
  const left = a.fig.rig.hand === -1;
  if (aim === 'head') bone('head').add(new THREE.Vector3(0, .125, 0)); else if (aim === 'racket') bone(left ? 'handL' : 'handR').add(new THREE.Vector3(0, .02, -.05)); else if (aim === 'hip') bone('hips').add(new THREE.Vector3(0, .02, 0)); else if (aim === 'free') bone(left ? 'handR' : 'handL').add(new THREE.Vector3(0, -.06, 0)); else if (aim === 'chest') bone('torso').add(new THREE.Vector3(0, .2, 0)); else at.copy(a.pl.pos).setY(.9);
  const cam = new THREE.PerspectiveCamera(fov, w / h, .1, 40), key = new THREE.DirectionalLight(0xffffff, .5); scene.add(key, key.target); const lights = scene.children.filter((o): o is THREE.Light => (o as THREE.Light).isLight && o !== key), power = lights.map(l => l.intensity); lights.forEach(l => { l.intensity *= .5; }); key.target.position.copy(at);
  views.forEach((deg, j) => { const q = deg * Math.PI / 180; cam.position.set(at.x + 5.6 * Math.sin(q), at.y + (aim === 'body' ? .45 : .25), at.z - 5.6 * Math.cos(q)); cam.lookAt(at); key.position.copy(cam.position).add(new THREE.Vector3(Math.cos(q) * -2.5, 2, Math.sin(q) * -2.5)); sun.position.set(at.x + 1.6, 3.6, at.z - 3); sun.target.position.copy(at); renderer.setViewport(w * j, 0, w, h); renderer.setScissor(w * j, 0, w, h); renderer.render(scene, cam); });
  const url = renderer.domElement.toDataURL('image/png'); scene.remove(root, key, key.target); grid.visible = true; scene.environment = null; hall?.dispose(); lights.forEach((l, n) => { l.intensity = power[n]!; }); [renderer.toneMapping, renderer.toneMappingExposure] = before; return url;
}
/** Consecutive pictures as JPEG, for a video. */
async function clip(o: { who?: string; name: string; fps?: number; slow?: number; view?: number; w?: number; h?: number }): Promise<string[]> {
  const a = await actor(o.who ?? 'kai', SCRIPTS[o.name]!), { root } = a.fig, out: string[] = []; scene.add(root); renderer.setPixelRatio(1); renderer.setScissorTest(false); const w = o.w ?? 480, h = o.h ?? 640; renderer.setSize(w, h); renderer.setViewport(0, 0, w, h);
  const cam = new THREE.PerspectiveCamera(26, w / h, .1, 40), at = new THREE.Vector3(), t = (o.view ?? 55) * Math.PI / 180;
  for (let n = 0; n < SCRIPTS[o.name]!.seconds * 120; n++) { a.tick(n); if (n % 2) continue; root.position.copy(a.pl.pos); root.rotation.y = a.pl.facingYaw; a.show(1 / 60); at.copy(a.pl.pos).setY(.88); sun.position.set(at.x + 1.6, 3.6, at.z - 3); sun.target.position.copy(at); cam.position.set(at.x + 5.6 * Math.sin(t), 1.35, at.z - 5.6 * Math.cos(t)); cam.lookAt(at); renderer.render(scene, cam); out.push(renderer.domElement.toDataURL('image/jpeg', .85)); }
  scene.remove(root); return out;
}
Object.assign(window, { SCRIPTS, closeup, film, clip, measure, touch, trace, gamePath, THREE }); document.title = 'ready';
