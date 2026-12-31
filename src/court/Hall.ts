import * as T from 'three';
import { truss } from './Arena';
import { HALL } from './CourtGeometry';
import { canvasTex } from './CourtTextures';
import { buildFloor } from './CourtView';
import { BEHIND } from './Environment';
import { Solids, surface } from './Solids';
import { Fixtures } from './Structures';

const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const ENDS = [-1, 1] as const;
const STEEL = 0x3c4a5c, NAVY = 0x1d3a5f, WOOD = 0xb98a58;
/** Height of the wall pads, and the band of windows. */
const PAD = 2.1, SILL = 6.3, HEAD = 8.7;

/** Rolled steel column with its flanges, foot plate and bolts, `turn`ed so that it stands against a wall. */
function column(f: Solids, x: number, z: number, top: number): void {
  f.box('paint', STEEL, .3, top, .035, [x, top / 2, z], 0);
  for (const s of ENDS) f.box('paint', STEEL, .035, top, .24, [x + s * .15, top / 2, z], .006);
  f.box('steel', 0x7d858f, .46, .03, .38, [x, .015, z], .005);
}

/** Wall bars for stretching: two posts and round wooden rungs. */
function wallBars(f: Solids, side: number, z: number): void {
  const x = side * 8.62;
  for (const e of [-.55, 0, .55]) f.box('plastic', WOOD, .12, 2.7, .045, [x, 1.4, z + e], .012);
  for (let i = 0; i < 14; i++) f.bar('plastic', 0xd0a470, [[x - side * (i === 13 ? .1 : .03), .24 + i * .185, z - .55], [x - side * (i === 13 ? .1 : .03), .24 + i * .185, z + .55]], .019, 10);
}

/** Bench of slats on a bent steel frame. */
function bench(f: Solids, side: number, z: number): void {
  const x = side * 8.05;
  for (let i = 0; i < 4; i++) f.box('plastic', WOOD, .1, .035, 2.6, [x + (i - 1.5) * .118, .62, z], .01);
  for (const e of [-1, 0, 1]) f.bar('steel', 0x6a737f, [[x - .2, 0, z + e], [x - .2, .57, z + e], [x - .17, .6, z + e], [x + .17, .6, z + e], [x + .2, .57, z + e], [x + .2, 0, z + e]], .02, 8);
}

/** Row of steel lockers with louvres, handles and number plates. */
function lockers(f: Solids, side: number, z: number, count: number): void {
  const x = side * 8.38, w = .56;
  f.box('paint', 0x2a3646, .62, .1, count * w, [x, .05, z], .01);
  for (let i = 0; i < count; i++) {
    const at = z + (i - (count - 1) / 2) * w;
    f.box('paint', 0x223044, .6, 2.05, w - .006, [x, 1.13, at], .01);
    f.box('paint', i % 3 === 1 ? 0xc9782c : 0x3c5f8a, .025, 1.95, w - .05, [x - side * .305, 1.13, at], .008);
    for (let k = 0; k < 5; k++) f.box('paint', 0x16202e, .008, .012, .22, [x - side * .32, 1.86 - k * .035, at], 0);
    f.box('steel', 0xbfc6ce, .03, .14, .03, [x - side * .33, 1.1, at + .17], .01);
    f.box('steel', 0xd9dde2, .006, .05, .09, [x - side * .32, 1.98, at], 0);
  }
}

/** Wire trolley full of shuttles, beside the court. */
function trolley(f: Solids, x: number, z: number): void {
  const w = .34, d = .26, low = .45, high = .82;
  for (const y of [low, high]) f.bar('steel', 0xb4bbc4, [[x - w, y, z - d], [x + w, y, z - d]], .012), f.bar('steel', 0xb4bbc4, [[x - w, y, z + d], [x + w, y, z + d]], .012), f.bar('steel', 0xb4bbc4, [[x - w, y, z - d], [x - w, y, z + d]], .012), f.bar('steel', 0xb4bbc4, [[x + w, y, z - d], [x + w, y, z + d]], .012);
  for (const sx of ENDS) for (const sz of ENDS) { f.bar('steel', 0xb4bbc4, [[x + sx * w, .06, z + sz * d], [x + sx * w, high, z + sz * d]], .012); f.turned('rubber', 0x23272e, [[0, -.014], [.035, -.014], [.035, .014], [0, .014]], [x + sx * w, .036, z + sz * d, Math.PI / 2], 14); }
  for (let i = -6; i <= 6; i++) for (const sz of ENDS) f.bar('steel', 0x9aa2ac, [[x + i * w / 6.5, low, z + sz * d], [x + i * w / 6.5, high, z + sz * d]], .003, 4);
  for (let i = -5; i <= 5; i++) for (const sx of ENDS) f.bar('steel', 0x9aa2ac, [[x + sx * w, low, z + i * d / 5.5], [x + sx * w, high, z + i * d / 5.5]], .003, 4);
  f.box('paint', 0x8c949e, 2 * w, .012, 2 * d, [x, low, z], 0);
  for (let i = 0; i < 34; i++) {
    const a = i * 2.4, r = .055 * Math.sqrt(i % 17), y = .55 + (i > 16 ? .12 : 0);
    f.turned('plastic', 0xf1efe8, [[.014, 0], [.014, .02], [.034, .085]], [x + Math.cos(a) * r * 1.25, y, z + Math.sin(a) * r, i * .9, i, 0], 9);
  }
}

/** Double door with panic bars, frame, a lit exit sign and an extinguisher beside it. */
function door(f: Solids, x: number, end: number): void {
  const z = end * (HALL.maxZ - .02), out = -end;
  f.box('paint', 0x2b3542, 2.3, 2.7, .1, [x, 1.35, z], .01);
  for (const s of ENDS) {
    f.box('paint', 0x8b98a8, 1.02, 2.48, .06, [x + s * .53, 1.26, z + out * .05], .01);
    f.box('paint', 0x101823, .26, .8, .02, [x + s * .5, 1.75, z + out * .085], .01);
    f.bar('steel', 0xc6ccd3, [[x + s * .12, 1.06, z + out * .1], [x + s * .16, 1.06, z + out * .16], [x + s * .9, 1.06, z + out * .16], [x + s * .94, 1.06, z + out * .1]], .016, 8);
    f.box('steel', 0xaab2bb, .94, .24, .006, [x + s * .53, .15, z + out * .083], 0);
  }
  f.box('glow', 0x1f9a58, .74, .24, .05, [x, 2.95, z + out * .06], .012);
  f.turned('paint', 0xb3261e, [[0, 0], [.075, 0], [.08, .03], [.08, .42], [.05, .48], [.022, .5], [.022, .55], [0, .56]], [x + 1.6, .55, z + out * .14], 20);
  f.bar('rubber', 0x16181c, [[x + 1.6, 1.09, z + out * .14], [x + 1.72, 1.04, z + out * .16], [x + 1.7, .72, z + out * .18]], .014, 8);
}

/** Training hall: sprung floor, padded walls, steel frames under a sheet roof, a band of windows and gym equipment along the walls. */
export function buildHall(): T.Group {
  const g = new T.Group(), f = new Solids(), rig = new Fixtures();
  const w = HALL.maxX - HALL.minX, l = HALL.maxZ - HALL.minZ, top = 10.6;
  g.add(buildFloor(w, l, 'wood', 3.2, 0xc4a380));

  const wall = (wide: number, y0: number, y1: number, x: number, z: number, turn: number, colour: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(wide, y1 - y0), new T.MeshStandardMaterial({ color: colour, roughness: .9, emissive: colour, emissiveIntensity: .12, normalMap: surface('concrete-normal', wide, y1 - y0, 3) }));
    mesh.position.set(x, (y0 + y1) / 2, z); mesh.rotation.y = turn; mesh.receiveShadow = true; mesh.renderOrder = BEHIND; g.add(mesh);
  };
  // The walls behind the players are darker: a white shuttle has to stand out against them.
  const paint = 0xa9b6be, behind = 0x5d7c94;
  for (const s of ENDS) {
    wall(w, 0, top + 1.4, 0, s * HALL.maxZ, s > 0 ? Math.PI : 0, behind);
    wall(l, 0, SILL, s * HALL.maxX, 0, -s * Math.PI / 2, paint); wall(l, HEAD, top + .4, s * HALL.maxX, 0, -s * Math.PI / 2, paint);
    // Frosted panes with daylight behind them, set back in aluminium frames.
    const pane = new T.Mesh(new T.PlaneGeometry(l, HEAD - SILL), new T.MeshBasicMaterial({ color: 0x9fb1be }));
    pane.position.set(s * (HALL.maxX + .06), (SILL + HEAD) / 2, 0); pane.rotation.y = -s * Math.PI / 2; g.add(pane);
    for (const y of [SILL, (SILL + HEAD) / 2, HEAD]) f.box('paint', 0x7b8794, .1, .07, l, [s * (HALL.maxX - .01), y, 0], 0);
    for (let z = -12; z <= 12; z += 1.2) f.box('paint', 0x7b8794, .09, HEAD - SILL, .05, [s * (HALL.maxX - .01), (SILL + HEAD) / 2, z], 0);
    f.box('paint', 0xb9c1c6, .28, .06, l, [s * (HALL.maxX - .1), SILL - .06, 0], .01);
  }

  // Separate pads, each with its own rounded edge, behind the ends and between the equipment.
  const pads: T.Matrix4[] = [], pad = new T.Object3D();
  for (const s of ENDS) for (let i = -7; i <= 7; i++) { if (i * 1.17 > 4.2 && s < 0) continue; pad.position.set(i * 1.17, PAD / 2 + .1, s * (HALL.maxZ - .07)); pad.rotation.y = 0; pad.updateMatrix(); pads.push(pad.matrix.clone()); }
  for (const s of ENDS) for (let i = -10; i <= 10; i++) { pad.position.set(s * (HALL.maxX - .07), PAD / 2 + .1, i * 1.17); pad.rotation.y = Math.PI / 2; pad.updateMatrix(); pads.push(pad.matrix.clone()); }
  const shape = new Solids().box('cloth', 0xffffff, 1.15, PAD, .13, [0, 0, 0], .045).build(false).children[0] as T.Mesh;
  const padding = new T.InstancedMesh(shape.geometry, new T.MeshStandardMaterial({ color: NAVY, roughness: .52, normalMap: surface('track-normal', 1, 1, 1) }), pads.length);
  (shape.material as T.Material).dispose(); padding.receiveShadow = true;
  pads.forEach((m, i) => padding.setMatrixAt(i, m)); g.add(padding);

  // Frames: columns, trusses, purlins and the sheet they carry.
  for (const z of [-12, -7.2, -2.4, 2.4, 7.2, 12]) {
    for (const s of ENDS) column(f, s * (HALL.maxX - .32), z, top);
    truss(rig, V(-HALL.maxX, top - .1, z), V(HALL.maxX, top - .1, z), .8, 0x5b6a7c, 1.5);
  }
  const sheet = canvasTex(64, 8, c => { const s = c.createLinearGradient(0, 0, 64, 0); for (const [at, tone] of [[0, '#7d868f'], [.2, '#c4cacf'], [.45, '#ccd1d5'], [.6, '#8f979f'], [.8, '#6f7881'], [1, '#7d868f']] as const) s.addColorStop(at, tone); c.fillStyle = s; c.fillRect(0, 0, 64, 8); });
  sheet.wrapS = T.RepeatWrapping; sheet.repeat.x = l / .32;
  const deck = new T.Mesh(new T.PlaneGeometry(l, w), new T.MeshBasicMaterial({ map: sheet, color: 0xb4bac0 }));
  deck.rotation.set(Math.PI / 2, 0, Math.PI / 2); deck.position.y = top + .55; deck.renderOrder = BEHIND; g.add(deck);
  for (let x = -8; x <= 8; x += 2) rig.box(0x67758a, x, top + .42, 0, .1, .2, l);

  // Lamps over the sides of the court, where nobody looks up at a shuttle, and one air duct on each side.
  for (const s of ENDS) {
    for (const z of [-9.6, -4.8, 0, 4.8, 9.6]) {
      f.box('paint', 0xc3c9cf, .5, .1, 1.5, [s * 5.2, 9.1, z], .03); f.box('glow', 0xf6faff, .4, .02, 1.36, [s * 5.2, 9.045, z], 0);
      for (const e of [-.6, .6]) f.bar('steel', 0x8a929c, [[s * 5.2, 9.15, z + e], [s * 5.2, 10.1, z + e]], .006, 5);
    }
    f.turned('steel', 0xaab1b9, [[.34, -12.6], [.34, 12.6]], [s * 7.4, 9.35, 0, Math.PI / 2], 28);
    for (let z = -12; z <= 12; z += 2) f.turned('steel', 0x8d959e, [[.34, -.03], [.362, -.03], [.362, .03], [.34, .03]], [s * 7.4, 9.35, z, Math.PI / 2], 28);
    for (let z = -11; z <= 11; z += 2) f.box('paint', 0x5f6872, .05, .16, .7, [s * 7.07, 9.24, z, 0, 0, s * .3], .01);
  }

  for (const z of [-9.4, -8.1, 8.1, 9.4]) wallBars(f, -1, z);
  bench(f, 1, 9); bench(f, 1, -9.2); bench(f, -1, 4.9);
  lockers(f, 1, -4.8, 7); lockers(f, -1, -4.4, 5);
  trolley(f, 7.5, 1.4);
  door(f, 6.4, -1);
  // Mats rolled up in the corner.
  for (const [x, y, z] of [[-8.0, .26, 11.2], [-7.45, .26, 11.2], [-7.72, .73, 11.2]]) f.turned('rubber', 0x2f6d8c, [[.05, -.85], [.26, -.85], [.27, -.82], [.27, .82], [.26, .85], [.05, .85]], [x, y, z, Math.PI / 2], 24);

  const sign = canvasTex(1536, 384, c => {
    c.fillStyle = '#0f2f57'; c.fillRect(0, 0, 1536, 384);
    c.fillStyle = '#e88a2a'; c.fillRect(0, 0, 26, 384);
    c.textAlign = 'center'; c.fillStyle = '#f2f5f8';
    c.font = '800 142px Arial'; c.fillText('JERRY BADMINTON', 780, 184, 1360);
    c.fillStyle = '#9fc0df'; c.font = '600 74px Arial'; c.fillText('TRAINING CENTER', 780, 296, 1100);
  });
  for (const s of ENDS) {
    const z = s * (HALL.maxZ - .16);
    const face = new T.Mesh(new T.PlaneGeometry(7.4, 1.85), new T.MeshStandardMaterial({ map: sign, roughness: .75 }));
    face.position.set(-.6, 4.6, z); face.rotation.y = s > 0 ? Math.PI : 0; face.receiveShadow = true; g.add(face);
    f.box('paint', 0xc2c8ce, 7.52, 1.97, .09, [-.6, 4.6, s * (HALL.maxZ - .1)], .02);
  }
  g.add(f.build());
  // Without shadows: thin ones across the mat would look like court lines.
  rig.addTo(g, false, 1, new T.MeshStandardMaterial({ roughness: .6, metalness: .3 }));
  return g;
}
