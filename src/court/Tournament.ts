import * as T from 'three';
import { canvasTex as artwork } from './CourtTextures';
import { Solids } from './Solids';
import { buildSpectators } from './Spectators';
import { buildStands } from './Stands';

type Pen = CanvasRenderingContext2D;

/** White feather mark and two-line wordmark, centred on a 400 × 128 design grid. */
function logo(c:Pen,x:number,y:number,scale:number) {
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  c.translate(-200,-64);
  c.fillStyle='white';
  c.save();
  c.translate(33,102);
  c.rotate(.68);
  c.beginPath();
  c.arc(0,0,17,0,Math.PI);
  c.fill();
  for(let i=-2;i<=2;i++) {
    c.save();
    c.rotate(i*.145);
    c.beginPath();
    c.moveTo(-1.8,-7);c.lineTo(-8.5,-85);
    c.quadraticCurveTo(0,-112,8.5,-85);c.lineTo(1.8,-7);
    c.fill();c.restore();
  }
  c.fillStyle='#ff9225';c.fillRect(-17,-6,34,5);
  c.restore();
  c.transform(1,0,-.19,1,0,0);
  c.font='1000 78px Arial Black, Arial';
  c.fillText('JERRY',132,72,262);
  c.font='1000 35px Arial Black, Arial';
  c.fillText('BADMINTON',129,111,266);
  c.restore();
}
/** Event colours on the hoardings, flags and court furniture. */
export interface TournamentKit {
  hoarding: readonly [string,string,string]; wedge: string; stripe: string; tip: string;
  flag: readonly [string,string]; dark: number; main: number; seat: number;
  /** Light on the stands: below 1 in halls, where only the court is lit. */
  stands?: number;
}
const JERRY_OPEN:TournamentKit = {
  hoarding:['#182d96','#2851b8','#112778'], wedge:'#386bef', stripe:'#ff7319', tip:'#ffb93d',
  flag:['#fb531a','#ffad18'], dark:0x112344, main:0x1846be, seat:0x1d4c9e,
};
function sponsor(c:Pen,kit:TournamentKit) {
  const bg=c.createLinearGradient(0,0,1024,275);
  bg.addColorStop(0,kit.hoarding[0]);bg.addColorStop(.55,kit.hoarding[1]);bg.addColorStop(1,kit.hoarding[2]);
  c.fillStyle=bg;c.fillRect(0,0,1024,256);
  for(let i=0;i<2;i++) {
    c.save();
    if(i) {c.translate(1024,256);c.rotate(Math.PI);}
    c.fillStyle=kit.wedge;
    c.fill(new Path2D('M0 0 H235 L12 256 H0 Z'));
    c.fillStyle=kit.stripe;
    c.fill(new Path2D('M0 0 H75 L196 205 L0 70 Z M0 120 L138 233 L0 171 Z'));
    c.fillStyle=kit.tip;
    c.fill(new Path2D('M0 10 L146 196 L0 72 Z'));
    c.restore();
  }
  logo(c,512,128,1.48);
}
function flag(c:Pen,kit:TournamentKit) {
  const bg=c.createLinearGradient(0,0,0,512);
  bg.addColorStop(0,kit.flag[0]);bg.addColorStop(1,kit.flag[1]);
  c.fillStyle=bg;c.fill(new Path2D('M0 0 H256 V512 L0 402 Z'));
  c.strokeStyle=c.fillStyle='white';c.lineCap=c.lineJoin='round';
  c.beginPath();c.arc(122,176,24,0,2*Math.PI);c.fill();
  c.fill(new Path2D('M101 198 Q120 188 142 197 L153 272 L103 261 Z'));
  c.lineWidth=19;c.stroke(new Path2D('M105 210 L68 175 L72 119 M139 205 L172 224 L207 186'));
  c.lineWidth=26;c.stroke(new Path2D('M109 255 L68 293 L32 351 M140 262 L182 291 L152 338'));
  c.lineWidth=6;c.stroke(new Path2D('M72 126 L60 81'));
  c.beginPath();c.ellipse(54,66,15,22,-.35,0,Math.PI*2);c.stroke();
}

/** Tall steel chair of the umpire, facing the net from `x`. */
function umpireChair(f: Solids, x: number, kit: TournamentKit): void {
  const steel = 0xb4bbc4, seat = 1.6;
  for (const s of [-1, 1]) {
    const z = s * .3, foot = s * .46;
    f.bar('steel', steel, [[x + .24, seat, z], [x + .42, .02, foot]], .021);
    f.bar('steel', steel, [[x - .28, seat, z], [x - .5, .02, foot]], .021);
    for (const [y, r] of [[.5, .013], [1.05, .013]] as const) { const t = 1 - y / seat; f.bar('steel', steel, [[x + .24 + .18 * t, y, z + (foot - z) * t], [x - .28 - .22 * t, y, z + (foot - z) * t]], r); }
    f.bar('steel', steel, [[x - .28, seat, z], [x - .34, 2.0, z], [x - .37, 2.34, z]], .018);
    f.bar('steel', steel, [[x - .32, 1.9, z], [x - .1, 1.93, z * 1.12], [x + .2, 1.92, z * 1.12], [x + .24, seat, z]], .016);
    f.box('rubber', 0x20242b, .34, .03, .06, [x - .02, 1.945, z * 1.12], .012);
    for (const dx of [.42, -.5]) f.turned('rubber', 0x20242b, [[.034, 0], [.034, .03], [.024, .05]], [x + dx, 0, foot], 12);
  }
  // Treads up the front, the last one for the feet.
  for (let i = 1; i <= 4; i++) { const t = 1 - i * .29 / seat; f.box('steel', 0x8c949e, i === 4 ? .3 : .16, .022, .64 + .28 * t, [x + .26 + .18 * t + (i === 4 ? .1 : 0), i * .29, 0], .006); }
  for (const y of [.35, .95]) f.bar('steel', steel, [[x - .28 - .22 * (1 - y / seat), y, -.44], [x - .28 - .22 * (1 - y / seat), y, .44]], .013);
  f.box('plastic', kit.main, .56, .075, .6, [x - .02, seat, 0], .034);
  f.box('plastic', kit.main, .07, .4, .56, [x - .335, 2.12, 0, 0, 0, .1], .03);
  // Writing board on an arm.
  f.bar('steel', steel, [[x + .22, 1.92, .33], [x + .42, 1.95, .28], [x + .46, 1.98, .1]], .012);
  f.box('plastic', 0x2a2f38, .24, .016, .34, [x + .46, 2.0, .02, 0, 0, -.12], .006); f.box('cloth', 0xe9ebee, .17, .004, .24, [x + .46, 2.011, .02, 0, 0, -.12], 0);
}

/** Bag for six rackets lying on its side: a tapering body with piping, zip, pocket and straps. */
function racketBag(f: Solids, x: number, z: number, colour: number, trim: number): void {
  const body = new T.SphereGeometry(1, 36, 20), at = body.getAttribute('position'), v = new T.Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const bend = (a: number, k: number) => Math.sign(a) * Math.abs(a) ** k, along = bend(v.z, .5);
    at.setXYZ(i, bend(v.x, .62) * (.17 - .03 * along) + Math.sin(along * 7) * .004, bend(v.y, .55) * (.155 - .02 * along), along * .5);
  }
  body.computeVertexNormals();
  f.add('cloth', colour, body, [x, .155, z]);
  for (const y of [.09, .22]) f.bar('cloth', trim, [[x + .178, y, z - .4], [x + .186, y, z - .1], [x + .176, y, z + .15], [x + .15, y, z + .4]], .008, 6);
  f.bar('steel', 0x9aa1aa, [[x + .06, .305, z - .34], [x + .03, .312, z], [x + .02, .3, z + .34]], .004, 5);
  f.box('cloth', colour, .03, .13, .42, [x + .172, .155, z, 0, -.03], .014);
  for (const s of [-1, 1]) f.bar('cloth', 0x15181d, [[x + s * .1, .3, z - .2], [x + s * .12, .4, z - .1], [x + s * .12, .42, z + .06], [x + s * .1, .305, z + .18]], .012, 8);
}

/** Drinks, a folded towel on a crate, and shuttle tubes. */
function courtside(f: Solids, x: number, z: number, kit: TournamentKit): void {
  const w = .44, d = .34, h = .26;
  for (const s of [-1, 1]) { f.box('plastic', kit.main, w, h, .02, [x, h / 2, z + s * d / 2], .008); f.box('plastic', kit.main, .02, h, d, [x + s * w / 2, h / 2, z], .008); }
  f.box('plastic', kit.dark, w, .02, d, [x, .02, z], .004);
  for (const s of [-1, 1]) f.box('plastic', kit.main, w + .035, .03, .035, [x, h, z + s * d / 2], .012), f.box('plastic', kit.main, .035, .03, d, [x + s * w / 2, h, z], .012);
  for (let i = 0; i < 3; i++) f.box('cloth', i % 2 ? 0xdfe5ec : 0xf2f5f8, .36 - i * .015, .035, .26 - i * .01, [x, h + .012 + i * .034, z, 0, i * .03], .016);
  for (const [dx, dz, colour] of [[.36, .08, 0x4fa8d8], [.44, -.1, 0xd9e6ee]] as const) {
    f.turned('plastic', colour, [[0, 0], [.036, .002], [.038, .02], [.038, .09], [.034, .1], [.038, .11], [.038, .17], [.03, .2], [.015, .222], [.014, .235]], [x + dx, 0, z + dz], 18);
    f.turned('plastic', 0x1b2027, [[.017, .232], [.017, .256], [0, .258]], [x + dx, 0, z + dz], 14);
  }
  for (const dz of [-.05, .03]) { f.turned('plastic', 0xf0f2f4, [[0, 0], [.034, 0], [.034, .38], [0, .38]], [x - .32 + dz, 0, z + .04 + dz * 2], 18); f.turned('plastic', 0x1c7a4b, [[.035, .3], [.035, .383], [0, .384]], [x - .32 + dz, 0, z + .04 + dz * 2], 18); }
}

/** Cloth hanging from its upper edge in soft folds that deepen downwards. */
export function hangingCloth(w: number, h: number): T.BufferGeometry {
  const cloth = new T.PlaneGeometry(w, h, 18, 26), at = cloth.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const down = .5 - at.getY(i) / h, u = at.getX(i) * 1.13 / w;
    at.setZ(i, w * down * (Math.sin(u * 7.5 + down * 2.4) * .066 + Math.sin(u * 3 - down * 5) * .035));
    at.setX(i, at.getX(i) * (1 - .05 * down));
  }
  cloth.computeVertexNormals();
  return cloth;
}

/** Everything the organisers put around the court: stands with people, boards, flags and the officials' places. None of it is read by the rules. */
export function buildTournament(scene: T.Object3D, kit = JERRY_OPEN): void {
  const root = new T.Group(), f = new Solids();
  root.name = 'Jerry Open';
  root.add(buildStands({ seat: kit.seat, light: kit.stands }), buildSpectators(3, true, kit.stands));
  scene.add(root);
  const face = (map: T.Texture, w: number, h: number, at: readonly [number, number, number, number?, number?], glow = 0, geometry: T.BufferGeometry = new T.PlaneGeometry(w, h)) => {
    const material = glow ? new T.MeshBasicMaterial({ map, color: new T.Color().setScalar(glow) })
      : new T.MeshStandardMaterial({ map, roughness: .85, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true });
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(at[0], at[1], at[2]); mesh.rotation.set(at[3] ?? 0, at[4] ?? 0, 0, 'YXZ');
    mesh.receiveShadow = !glow;
    root.add(mesh);
    return mesh;
  };
  const steel = 0xaab1ba, black = 0x14171d;
  const ad = artwork(1024, 256, c => sponsor(c, kit)), banner = artwork(256, 512, c => flag(c, kit)), paint = artwork(1024, 320, c => logo(c, 512, 160, 2.44));

  /** LED board leaning back in its cabinet, on two feet. */
  const board = (x: number, z: number, w: number, h: number, yaw: number, lean: number) => {
    const turn = new T.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
    f.frame.copy(turn);
    const y = h / 2 + .045, at = (dx: number, dy: number, dz: number): [number, number, number, number] => [dx, y + dy * Math.cos(lean) - dz * Math.sin(lean), dy * Math.sin(lean) + dz * Math.cos(lean), lean];
    f.box('paint', black, w, h, .07, at(0, 0, -.045), .012);
    for (const s of [-1, 1]) { f.box('paint', 0x2a2f37, w + .01, .022, .1, at(0, s * (h / 2 - .008), -.03), .006); f.box('paint', 0x2a2f37, .022, h, .1, at(s * (w / 2 - .006), 0, -.03), .006); }
    for (const s of [-1, 1]) {
      const dx = s * w * .32;
      f.bar('steel', steel, [[dx, y + h * .3, -.1 - Math.sin(-lean) * h * .3], [dx, .03, -.42]], .014, 8);
      f.box('rubber', 0x23272e, .06, .03, .5, [dx, .016, -.2], .01);
    }
    f.frame.identity();
    const mesh = face(ad, w - .04, h - .036, [0, 0, 0], .8);
    const [mx, my, mz] = at(0, 0, .003);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(turn).multiply(new T.Matrix4().makeRotationX(lean).setPosition(mx, my, mz));
  };
  for (const side of [-1, 1]) {
    face(paint, 1.97, .57, [0, .009, side * 6.32, -Math.PI / 2, side < 0 ? Math.PI : 0]);
    for (const z of [-6.32, -3.13, 3.13, 6.32]) board(4.66 * side, z, 3.13, .77, -side * Math.PI / 2, -.2);
    // Flag hung from a mast behind the front rail.
    const x = side * 6.18;
    f.bar('steel', steel, [[x, .8, -3.9], [x, 4.9, -3.9]], .032, 14);
    f.turned('steel', steel, [[.13, 0], [.13, .02], [.05, .05], [.042, .14], [.034, .16]], [x, .88, -3.9]);
    f.turned('steel', 0xd4b25a, [[0, -.03], [.045, 0], [.05, .03], [.03, .07], [0, .085]], [x, 4.92, -3.9], 18);
    f.bar('steel', steel, [[x, 4.84, -3.9], [x - side * 1.22, 4.84, -3.9]], .018);
    const hung = face(banner, 0, 0, [x - side * .62, 3.62, -3.9, 0, -side * .1], 0, hangingCloth(1.13, 2.43));
    Object.assign(hung.material, { transparent: false, depthWrite: true, alphaTest: .5 });
    courtside(f, side * 4.0, side < 0 ? 1.42 : .95, kit);
  }
  umpireChair(f, -3.98, kit);
  racketBag(f, -4.02, 2.3, kit.dark, 0xe9ecf0);
  racketBag(f, 4.02, 1.95, 0x1b1e24, kit.main);

  // The officials' table with a cloth over it, their chairs and screens, behind a long board.
  f.box('cloth', kit.dark, 7.7, .05, .72, [0, .74, -10.24], .02);
  const drape = new T.PlaneGeometry(7.7, .7, 150, 1), at = drape.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getY(i) < 0 ? Math.sin(at.getX(i) * 21) * .03 + .02 : 0);
  drape.computeVertexNormals();
  f.add('cloth', kit.dark, drape, [0, .39, -9.88]);
  for (let i = -3; i <= 3; i++) {
    const x = i * .94, z = -10.76;
    f.box('plastic', black, .5, .05, .46, [x, .46, z], .022); f.box('plastic', black, .46, .4, .04, [x, .86, z - .27, -.1], .018);
    for (const [dx, dz] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]] as const) f.bar('steel', steel, [[x + dx, .45, z + dz], [x + dx * 1.15, 0, z + dz * 1.15]], .012, 8);
    if (i % 2) continue;
    f.box('plastic', 0x23272e, .36, .014, .25, [x, .775, -10.16], .005);
    f.box('plastic', 0x23272e, .36, .24, .012, [x, .895, -10.0, .28], .005);
    f.box('paint', 0x9aa2ac, .06, .045, .003, [x, .9, -9.99, .28], 0);
  }
  for (const x of [-5.46, 0, 5.46]) board(x, -9.33, x === 0 ? 6.96 : 3.85, 1.1, 0, -.04);
  root.add(f.build());
}
