import * as T from 'three';
import { mulberry32 } from '../core/rng';
import { canvasTex } from './CourtTextures';
import { buildFloor } from './CourtView';
import { BEHIND, picture } from './Environment';
import { Solids, surface } from './Solids';
import { Fixtures } from './Structures';
import { buildTournament, hangingCloth, type TournamentKit } from './Tournament';

const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const ENDS = [-1, 1] as const;

/** Rectangle with round corners, `x` and `z` from the middle to its sides. Every ring of an arena is this line moved outwards. */
interface Outline { readonly x: number; readonly z: number; readonly corner: number }
interface Spot { readonly x: number; readonly z: number; readonly outX: number; readonly outZ: number }
/** One straight or round stretch, between two aisles. `at` runs from 0 to 1 along it, `out` metres outside the outline. */
interface Sector { length(out: number): number; at(t: number, out: number): Spot; readonly round: boolean }

function sectors({ x, z, corner }: Outline, block = 7.5): Sector[] {
  const list: Sector[] = [];
  const sides: [number, number, number, number, number][] = [[x, corner - z, x, z - corner, 0], [x - corner, z, corner - x, z, Math.PI / 2], [-x, z - corner, -x, corner - z, Math.PI], [corner - x, -z, x - corner, -z, Math.PI * 1.5]];
  for (const [x0, z0, x1, z1, facing] of sides) {
    const long = Math.hypot(x1 - x0, z1 - z0), parts = Math.max(1, Math.round(long / block)), outX = Math.cos(facing), outZ = Math.sin(facing);
    for (let i = 0; i < parts; i++) list.push({ round: false, length: () => long / parts, at: (t, out) => { const u = (i + t) / parts; return { x: x0 + (x1 - x0) * u + outX * out, z: z0 + (z1 - z0) * u + outZ * out, outX, outZ }; } });
    const cx = x1 + (outX ? -outX * corner : 0), cz = z1 + (Math.abs(outZ) > .5 ? -outZ * corner : 0);
    for (let i = 0; i < 2; i++) list.push({ round: true, length: out => (corner + out) * Math.PI / 4, at: (t, out) => { const a = facing + (i + t) * Math.PI / 4; return { x: cx + Math.cos(a) * (corner + out), z: cz + Math.sin(a) * (corner + out), outX: Math.cos(a), outZ: Math.sin(a) }; } });
  }
  return list;
}

/** Sweep a section, given as [metres outside the outline, height, colour of the face up to the next point], round the arena. */
function sweep(outline: readonly Sector[], section: readonly (readonly [number, number, number?])[], picture?: number): T.BufferGeometry {
  const at: number[] = [], uv: number[] = [], rgb: number[] = [], c = new T.Color();
  let along = 0;
  for (const sector of outline) {
    const cuts = sector.round ? 5 : 1;
    for (let i = 0; i < cuts; i++) {
      const step = sector.length(0) / cuts;
      let up = 0;
      for (let k = 0; k + 1 < section.length; k++) {
        const [o0, y0, colour = 0xffffff] = section[k], [o1, y1] = section[k + 1], wide = Math.hypot(o1 - o0, y1 - y0);
        const a = sector.at(i / cuts, o0), b = sector.at((i + 1) / cuts, o0), d = sector.at(i / cuts, o1), e = sector.at((i + 1) / cuts, o1);
        at.push(a.x, y0, a.z, d.x, y1, d.z, b.x, y0, b.z, b.x, y0, b.z, d.x, y1, d.z, e.x, y1, e.z);
        const u0 = along, u1 = along + step, [v0, v1] = picture ? [0, 1] : [up, up + wide];
        uv.push(u0, v0, u0, v1, u1, v0, u1, v0, u0, v1, u1, v1);
        c.setHex(colour);
        for (let n = 0; n < 6; n++) rgb.push(c.r, c.g, c.b);
        up += wide;
      }
      along += step;
    }
  }
  if (picture) { const times = Math.round(along / picture) / along; for (let i = 0; i < uv.length; i += 2) uv[i] *= times; }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3)); geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const dim = (colour: number, by: number) => new T.Color(colour).multiplyScalar(by).getHex();

/** `out` and `y`: front edge of the first row. */
interface Tier { readonly out: number; readonly y: number; readonly rows: number; readonly run: number; readonly rise: number; readonly light: number }

/** Pictures of seated people, baked from the game's own spectators by scripts/courts/crowd-far.mjs: 8 × 5 places, the last four empty. */
function farCrowd(outline: readonly Sector[], tiers: readonly Tier[]): T.Mesh {
  const random = mulberry32(77), at: number[] = [], uv: number[] = [], rgb: number[] = [], index: number[] = [];
  for (const tier of tiers) for (let row = 0; row < tier.rows; row++) {
    const out = tier.out + (row + .5) * tier.run, y = tier.y + row * tier.rise + .08;
    outline.forEach((sector, n) => {
      const long = sector.length(out) - 1.3, places = Math.floor(long / .76), whole = sector.length(out);
      for (let i = 0; i < places; i++) {
        const t = (.65 + (i + .5) * long / places) / whole;
        if (doorway(n, tier, row) && Math.abs(t - .5) * whole < 1.35) continue;
        const { x, z, outX, outZ } = sector.at(t, out), cell = random() < .1 ? 36 + Math.floor(random() * 4) : Math.floor(random() * 36);
        const u = (cell % 8) / 8, v = 1 - (Math.floor(cell / 8) + 1) / 5, base = at.length / 3, flip = random() < .5;
        // Light falls off towards the back rows.
        const lit = tier.light * (.82 + random() * .3) * (1 - .45 * row / tier.rows);
        for (const [s, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
          at.push(x + s * -outZ * .625, y - .5 + h * 2, z + s * outX * .625);
          uv.push(u + (s > 0 !== flip ? .125 : 0), v + h * .2); rgb.push(lit, lit, lit);
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    });
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3)); geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geometry.setIndex(index);
  const map = picture('models/human/crowd-far.webp');
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ map, vertexColors: true, alphaTest: .45, side: T.DoubleSide }));
  mesh.name = 'Far crowd';
  return mesh;
}
/** Tunnels into the stand open in every third block, three rows high. */
const doorway = (sector: number, tier: Tier, row: number) => sector % 3 === 1 && tier.rows > 5 && row >= 1 && row <= 3;

interface ArenaLook {
  readonly outline: Outline; readonly tiers: readonly Tier[]; readonly concrete: number;
  /** Bands of moving text: outside distance, lower and upper edge, picture, metres per picture, brightness. */
  readonly ribbons: readonly { out: number; y0: number; y1: number; map: T.Texture; size: number; light: number }[];
}

/** Bowl of terraces with stairs, tunnels, rails, people and text bands. */
function bowl(look: ArenaLook): T.Group {
  const g = new T.Group(), outline = sectors(look.outline), f = new Solids();
  const section: [number, number, number][] = [];
  for (const { out, y, rows, run, rise, light } of look.tiers) {
    section.push([out, section.length ? section[section.length - 1][1] : 0, dim(look.concrete, .3 * light)]);
    for (let row = 0; row < rows; row++) {
      const fade = light * (1 - .45 * row / rows);
      section.push([out + row * run, y + row * rise, dim(look.concrete, .8 * fade)], [out + (row + 1) * run, y + row * rise, dim(look.concrete, .42 * fade)]);
    }
    const back = out + rows * run, high = y + rows * rise;
    section.push([back, high, dim(look.concrete, .1 * light)]);
    outline.forEach((sector, n) => {
      // Stairs in the aisle at the start of the block.
      for (let row = 0; row < rows; row++) {
        const p = sector.at(0, out + row * run + .0), turn = -Math.atan2(p.outZ, p.outX);
        f.box('shade', dim(look.concrete, .85 * light * (1 - .45 * row / rows)), run * .5, rise * .5, 1.05, [p.x - p.outX * run * .25, y + (row - .75) * rise, p.z - p.outZ * run * .25, 0, turn], 0);
      }
      if (doorway(n, { out, y, rows, run, rise, light }, 1)) {
        const p = sector.at(.5, out + run * 2.4), turn = -Math.atan2(p.outZ, p.outX);
        const wall = dim(look.concrete, .5 * light), tall = rise * 3 + .7, foot = y + rise * .2;
        const put = (dx: number, dy: number, dz: number): [number, number, number, number, number] => [p.x + p.outX * dx - p.outZ * dz, foot + dy, p.z + p.outZ * dx + p.outX * dz, 0, turn];
        for (const s of ENDS) f.box('shade', wall, run * 3, tall, .16, put(0, tall / 2, s * 1.2), .02);
        f.box('shade', wall, run * 3, .18, 2.56, put(0, tall, 0), .02);
        f.box('glow', dim(0xffd9a0, .1 * light), .05, tall, 2.3, put(run * 1.3, tall / 2, 0), 0);
        f.box('glow', dim(0x58ff9a, .4), .04, .2, .6, put(-run * 1.5, tall + .02, 0), 0);
      }
      // Rail along the front, open at the aisle.
      const long = sector.length(out), posts = Math.max(2, Math.round(long / 1.5)), rail = dim(0xb9c0c8, 1.1 * light), arc = sector.round ? 5 : 1;
      const rim = (t: number, h: number) => { const p = sector.at(t, out + .06); return [p.x, y + h, p.z] as [number, number, number]; };
      const edge = .6 / long;
      for (let i = 0; i < arc; i++) for (const [h, r] of [[1, .026], [.55, .015]]) f.bar('shade', rail, [rim(edge + (1 - 2 * edge) * i / arc, h), rim(edge + (1 - 2 * edge) * (i + 1) / arc, h)], r, 6);
      for (let i = 0; i <= posts; i++) { const t = edge + (1 - 2 * edge) * i / posts; f.bar('shade', rail, [rim(t, 0), rim(t, 1)], .018, 5); }
    });
  }
  const concrete = surface('concrete', 1, 1, 2.2);
  // Its light is painted on: the key light of the court would fall on it as if there were no roof.
  g.add(new T.Mesh(sweep(outline, section), new T.MeshBasicMaterial({ map: concrete, vertexColors: true, side: T.DoubleSide })));
  for (const { out, y0, y1, map, size, light } of look.ribbons) {
    map.wrapS = T.RepeatWrapping;
    g.add(new T.Mesh(sweep(outline, [[out - .09, y0], [out - .09, y1]], size), new T.MeshBasicMaterial({ map, color: new T.Color().setScalar(light), side: T.DoubleSide })));
    f.add('shade', 0x15181d, sweep(outline, [[out, y0 - .05], [out - .12, y0 - .05], [out - .12, y0]])); f.add('shade', 0x15181d, sweep(outline, [[out - .12, y1], [out - .12, y1 + .05], [out, y1 + .05]]));
  }
  g.add(farCrowd(outline, look.tiers), f.build(false));
  behind(g);
  return g;
}

const behind = (root: T.Object3D) => root.traverse(o => { o.renderOrder = BEHIND; });

const backdrop = (root: T.Object3D, mesh: T.Mesh) => { mesh.renderOrder = BEHIND; root.add(mesh); };

/** Text on an LED band. */
function band(text: string, back: string, ink: string): T.CanvasTexture {
  return canvasTex(1024, 64, c => {
    c.fillStyle = back; c.fillRect(0, 0, 1024, 64);
    c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '700 40px Arial'; c.fillText(text, 512, 35, 940);
    c.fillStyle = 'rgba(0,0,0,.28)';
    for (let x = 0; x < 1024; x += 64) c.fillRect(x, 0, 1.5, 64);
  });
}

/** Square truss from `a` to `b`: four chords and a zigzag on each face. */
export function truss(f: Fixtures, a: T.Vector3, b: T.Vector3, size: number, colour: number, bay = size * 1.6): void {
  const along = b.clone().sub(a), bays = Math.max(1, Math.round(along.length() / bay)), right = V(0, 1, 0).cross(along).normalize();
  if (!right.lengthSq()) right.set(1, 0, 0);
  const up = along.clone().cross(right).normalize(), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([r, u]) => right.clone().multiplyScalar(r * size / 2).addScaledVector(up, u * size / 2));
  corners.forEach((corner, k) => {
    f.pole(colour, a.clone().add(corner), b.clone().add(corner), size * .06);
    const next = corners[(k + 1) % 4];
    for (let i = 0; i < bays; i++) f.pole(colour, a.clone().addScaledVector(along, i / bays).add(i % 2 ? next : corner), a.clone().addScaledVector(along, (i + 1) / bays).add(i % 2 ? corner : next), size * .035);
  });
}

/** Rig along both sides, over the stands and never over the court: truss, floodlights with their glow, and loudspeakers. */
function lightRig(g: T.Group, { x, y, half, colour, lamp }: { x: number; y: number; half: number; colour: number; lamp: number }): void {
  const f = new Fixtures(), s = new Solids(), glow: number[] = [];
  for (const side of ENDS) {
    truss(f, V(side * x, y, -half), V(side * x, y, half), .55, colour);
    for (let z = -half + 1; z <= half; z += 6) f.pole(0x2a2d33, V(side * x, y, z), V(side * x, y + 6, z), .012);
    const count = 8;
    for (let i = 0; i < count; i++) {
      const z = -half + (i + .5) * 2 * half / count, lean = side * .62;
      // Lamp in a yoke, turned towards the court.
      s.frame.makeRotationZ(-lean).setPosition(side * x, y - .62, z);
      s.box('paint', 0x1a1d23, .5, .16, .66, [0, 0, 0], .03);
      for (let k = 0; k < 7; k++) s.box('paint', 0x24282f, .42, .09, .02, [0, .11, -.24 + k * .08], 0);
      s.box('glow', lamp, .42, .02, .56, [0, -.085, 0], 0);
      for (const e of ENDS) s.bar('paint', 0x2a2d33, [[0, 0, e * .36], [side * -.06, .2, e * .36], [side * -.12, .36, e * .1]], .018, 6);
      glow.push(side * x - side * .06, y - .72, z);
    }
    for (const z of [-half * .62, half * .62]) for (let k = 0; k < 7; k++) {
      s.frame.identity();
      s.box('paint', 0x16181d, .46, .24, .8, [side * (x - .9 - .02 * k * k), y - .5 - k * .25, z, 0, 0, side * -.07 * k], .025);
    }
  }
  // Without shadows: the rig's would fall along the sideline and look like court lines.
  f.addTo(g, false, 1, new T.MeshStandardMaterial({ roughness: .5, metalness: .5 }));
  g.add(s.build(false));
  const halo = canvasTex(128, 128, c => { const r = c.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(.18, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); });
  const points = new T.BufferGeometry();
  points.setAttribute('position', new T.Float32BufferAttribute(glow, 3));
  const lights = new T.Points(points, new T.PointsMaterial({ map: halo, color: lamp, size: 2.4, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false }));
  g.add(lights);
}
/** Closed roof: dark deck on deep trusses across the hall. */
function roof(g: T.Group, x: number, z: number, y: number, deck: number, steel: number): void {
  const plane = new T.Mesh(new T.PlaneGeometry(2 * x, 2 * z), new T.MeshBasicMaterial({ color: deck }));
  plane.rotation.x = Math.PI / 2; plane.position.y = y; plane.renderOrder = BEHIND; g.add(plane);
  const f = new Fixtures();
  for (let at = -Math.floor(z / 5) * 5; at < z; at += 5) truss(f, V(-x, y - .9, at), V(x, y - .9, at), 1.1, steel, 2.4);
  for (const at of [-x * .66, -x * .33, x * .33, x * .66]) f.pole(steel, V(at, y - .2, -z), V(at, y - .2, z), .07);
  f.addTo(g, false, 1, new T.MeshBasicMaterial());
}

const CHAMPIONSHIP: TournamentKit = { hoarding: ['#5a0f2c', '#8f1c3c', '#470b24'], wedge: '#b62a4c', stripe: '#d99a2b', tip: '#ffd56a',
  flag: ['#8f1c3c', '#d99a2b'], dark: 0x241019, main: 0x8f1c3c, seat: 0x692837, stands: .42 };

export function championship(): T.Group {
  const g = new T.Group();
  g.add(buildFloor(34, 42, 'track', 1.6, 0x4a2731), bowl({ outline: { x: 12.4, z: 16.4, corner: 7 }, concrete: 0xa8a2a6,
    tiers: [{ out: 0, y: 2, rows: 7, run: 1, rise: .58, light: .3 }, { out: 6.6, y: 8.2, rows: 7, run: 1, rise: .72, light: .2 }],
    ribbons: [{ out: 0, y0: .5, y1: 1.7, map: band('CHAMPIONSHIP ARENA   ★   GRAND FINAL', '#2c0716', '#e6b048'), size: 13, light: .75 }, { out: 6.6, y0: 6.75, y1: 7.7, map: band('JERRY BADMINTON WORLD CHAMPIONSHIP', '#25050f', '#d8a03c'), size: 14, light: .65 }] }));
  buildTournament(g, CHAMPIONSHIP);
  backdrop(g, new T.Mesh(sweep(sectors({ x: 12.4, z: 16.4, corner: 7 }), [[13.7, 13, 0x0a070c], [13.7, 16.6]]), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  roof(g, 28, 32, 16.5, 0x07050a, 0x17141b);
  lightRig(g, { x: 9.4, y: 10.6, half: 13, colour: 0x3c3a42, lamp: 0xfff0d2 });
  const pennant = canvasTex(256, 640, c => {
    const bg = c.createLinearGradient(0, 0, 0, 640); bg.addColorStop(0, '#a3203f'); bg.addColorStop(1, '#5c1030');
    c.fillStyle = bg; c.fill(new Path2D('M0 0 H256 V640 L128 560 L0 640 Z'));
    c.strokeStyle = c.fillStyle = '#ffc94d'; c.lineWidth = 12; c.stroke(new Path2D('M10 6 H246 V620 L128 546 L10 620 Z'));
    c.fill(new Path2D('M78 170 H178 V230 Q178 300 140 314 V352 H168 V376 H88 V352 H116 V314 Q78 300 78 230 Z'));
    c.lineWidth = 14; c.stroke(new Path2D('M78 188 H48 Q48 252 88 262 M178 188 H208 Q208 252 168 262'));
    c.textAlign = 'center'; c.font = '900 64px Arial'; c.fillText('JERRY', 128, 466, 200);
  });
  const cloth = new T.MeshStandardMaterial({ map: pennant, roughness: .9, side: T.DoubleSide, alphaTest: .5, color: 0x9a9a9a }), sheet = hangingCloth(2, 5), f = new Fixtures();
  for (const end of ENDS) for (const x of [-9, -4.5, 4.5, 9]) {
    const flag = new T.Mesh(sheet, cloth), z = end * 17;
    flag.position.set(x, 10.4, z); flag.rotation.y = end > 0 ? Math.PI : 0; g.add(flag);
    f.pole(0x6d5a34, V(x - 1.1, 12.9, z), V(x + 1.1, 12.9, z), .035);
    for (const dx of [-1, 1]) f.pole(0x1b1a1e, V(x + dx, 12.9, z), V(x + dx, 15.4, z), .01);
  }
  f.addTo(g, false);
  // The cup on its stand, level with the scoreboard.
  const cup = new Solids(), gold = 0xe0a83a;
  cup.frame.setPosition(-4.9, 0, -10.1);
  cup.box('paint', 0x1d1418, 1.3, 1.1, 1.3, [0, .55, 0], .03); cup.box('steel', gold, 1.36, .05, 1.36, [0, 1.1, 0], .02); cup.box('paint', 0x120d10, .62, .16, .62, [0, 1.2, 0], .02);
  cup.turned('steel', gold, [[0, 1.28], [.27, 1.28], [.28, 1.31], [.22, 1.35], [.1, 1.42], [.062, 1.54], [.085, 1.6], [.062, 1.66], [.09, 1.76], [.22, 1.86], [.35, 2.02], [.42, 2.24], [.44, 2.5], [.46, 2.52], [.43, 2.53], [.4, 2.26], [.3, 2.02], [0, 1.9]], [0, 0, 0], 56);
  for (const s of ENDS) cup.bar('steel', gold, [[s * .42, 2.4, 0], [s * .6, 2.44, 0], [s * .66, 2.26, 0], [s * .5, 2.06, 0], [s * .33, 2.02, 0]], .026, 12);
  g.add(cup.build());
  return g;
}

export function professional(): T.Group {
  const g = new T.Group(), f = new Solids();
  const outline = { x: 10.2, z: 14.2, corner: 2.2 }, wall = sectors(outline, 3.6);
  g.add(buildFloor(30, 38, 'track', 1.6, 0x2c3f55), bowl({ outline, concrete: 0x9aa3b4,
    tiers: [{ out: 0, y: 3.1, rows: 5, run: .95, rise: .62, light: .32 }],
    ribbons: [{ out: 0, y0: 1.75, y1: 2.75, map: band('PROFESSIONAL ARENA   ★   JERRY BADMINTON', '#0b1c42', '#8fb8ee'), size: 13, light: .75 }] }));
  buildTournament(g, { ...PRO, stands: .5 });
  // Acoustic panels on the walls behind the last row.
  const back = 4.75, foot = 6.2, top = 11.6;
  backdrop(g, new T.Mesh(sweep(wall, [[back + .12, foot - .2, 0x131c30], [back + .12, top + .4]]), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  wall.forEach(sector => {
    if (sector.round) return;
    const p = sector.at(.5, back), turn = -Math.atan2(p.outZ, p.outX), wide = sector.length(0) - .18;
    for (const [y, h, colour] of [[foot + 1, 1.75, 0x26385c], [foot + 2.85, 1.75, 0x1f3052], [foot + 4.7, 1.75, 0x1a2947]]) f.box('cloth', colour, .1, h, wide, [p.x, y, p.z, 0, turn], .03);
  });
  g.add(f.build(false));
  roof(g, 15, 19, 12.6, 0x0a0f1b, 0x222c42);
  lightRig(g, { x: 7.6, y: 9.9, half: 12.5, colour: 0x4a5670, lamp: 0xeaf2ff });
  return g;
}
const PRO: TournamentKit = { hoarding: ['#13246f', '#2347a5', '#0e1f63'], wedge: '#3566e0', stripe: '#ff7319', tip: '#ffb93d',
  flag: ['#fb531a', '#ffad18'], dark: 0x101c38, main: 0x1846be, seat: 0x1b3f86 };

export function nightStadium(): T.Group {
  const g = new T.Group(), f = new Fixtures(), s = new Solids();
  const dome = new T.SphereGeometry(95, 32, 16), at = dome.getAttribute('position'), rgb: number[] = [], low = new T.Color(0x22376a), high = new T.Color(0x050a1a), c = new T.Color();
  // No stars: from the court they are as big as a high shuttle, and brighter.
  for (let i = 0; i < at.count; i++) { c.copy(low).lerp(high, Math.min(1, Math.max(0, at.getY(i) / 95) ** .55 * 1.15)); rgb.push(c.r, c.g, c.b); }
  dome.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  backdrop(g, new T.Mesh(dome, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false })));
  const outline = { x: 13, z: 17, corner: 8 }, ring = sectors(outline);
  g.add(buildFloor(64, 72, 'track', 1.4, 0x7a4638), bowl({ outline, concrete: 0xa9afb8,
    tiers: [{ out: 0, y: 2.1, rows: 11, run: 1, rise: .62, light: .32 }],
    ribbons: [{ out: 0, y0: .55, y1: 1.75, map: band('JERRY BADMINTON   ★   NIGHT CUP', '#0a1f4c', '#f0a945'), size: 13, light: .75 }] }));
  buildTournament(g, { ...PRO, stands: .5 });
  // Roof over the back rows only, open above the court, on raking beams.
  const eaves = 6.2, heel = 12.4;
  backdrop(g, new T.Mesh(sweep(ring, [[heel, 8.9, 0x0f1626], [heel, 12.2, 0x2c3850], [eaves, 13.6, 0x18223a], [eaves, 13.9, 0x202a40], [heel, 12.6]]), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  g.add(new T.Mesh(sweep(ring, [[eaves - .02, 13.62], [eaves - .02, 13.74]]), new T.MeshBasicMaterial({ color: 0x9fc0ea, side: T.DoubleSide })));
  for (const sector of ring) for (const t of [0, .5]) {
    const a = sector.at(t, heel), b = sector.at(t, eaves), m = sector.at(t, heel - 2.2);
    f.pole(0x55627c, V(a.x, 12, a.z), V(b.x, 13.45, b.z), .1); f.pole(0x4a566e, V(a.x, 9, a.z), V(a.x, 12.2, a.z), .14); f.pole(0x4a566e, V(a.x, 9.6, a.z), V(m.x, 12.4, m.z), .08);
  }
  // Four lattice masts with a bank of floodlights.
  const lamps: number[] = [];
  for (const x of ENDS) for (const z of ENDS) {
    const px = x * 27, pz = z * 31;
    truss(f, V(px, 0, pz), V(px, 26, pz), 1.1, 0x55627c, 1.6);
    s.frame.lookAt(V(px, 28, pz), V(0, 4, 0), V(0, 1, 0)).setPosition(px, 28, pz);
    s.box('paint', 0x2a3242, 7, 4.2, .25, [0, 0, .2], .04);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const lx = (i - 2.5) * 1.14, ly = (j - 1.5) * 1.02;
      s.turned('paint', 0x1a1f29, [[.3, 0], [.46, .3], [.48, .34], [.45, .34]], [lx, ly, .05, -Math.PI / 2], 16);
      s.turned('glow', 0xfff6e0, [[.43, 0], [0, 0]], [lx, ly, -.26, -Math.PI / 2], 16);
    }
    lamps.push(px * .985, 27.8, pz * .985);
  }
  f.addTo(g, false, 1, new T.MeshBasicMaterial());
  g.add(s.build(false));
  const halo = canvasTex(256, 256, c2 => { const r = c2.createRadialGradient(128, 128, 4, 128, 128, 128); r.addColorStop(0, 'rgba(220,235,255,.8)'); r.addColorStop(.25, 'rgba(190,215,255,.25)'); r.addColorStop(1, 'rgba(160,190,255,0)'); c2.fillStyle = r; c2.fillRect(0, 0, 256, 256); });
  const points = new T.BufferGeometry(); points.setAttribute('position', new T.Float32BufferAttribute(lamps, 3));
  g.add(new T.Points(points, new T.PointsMaterial({ map: halo, size: 16, transparent: true, opacity: .6, blending: T.AdditiveBlending, depthWrite: false })));
  lightRig(g, { x: 9.6, y: 10.4, half: 12, colour: 0x4a566e, lamp: 0xf2f6ff });
  return g;
}
