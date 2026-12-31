import * as T from 'three';
import { mulberry32 } from '../core/rng';
import { canvasTex } from './CourtTextures';
import { buildFloor, buildOutdoorApron, TREES } from './CourtView';
import { matte, panorama, props } from './Environment';
import { Solids } from './Solids';
import { buildSpectators } from './Spectators';
import { fence } from './Structures';
import { buildTournament } from './Tournament';

const ENDS = [-1, 1] as const;
const STEEL = 0x59636e;
type P3 = [number, number, number];

/** Bulbs or pennants on wires that sag between posts along both sides, clear of the flight path. */
function garlands(g: T.Group, piece: T.BufferGeometry, material: T.Material, colours: readonly number[], x: number, y: number, posts: readonly number[], perSpan = 9): void {
  const at: P3[] = [], f = new Solids();
  for (const side of ENDS) for (let i = 1; i < posts.length; i++) {
    const wire = (t: number): P3 => [side * x, y - Math.sin(Math.PI * t) * .5, posts[i - 1] + (posts[i] - posts[i - 1]) * t];
    f.bar('rubber', 0x1c1e22, [0, .25, .5, .75, 1].map(wire), .008, 5);
    for (let j = 0; j < perSpan; j++) { const p = wire((j + .5) / perSpan); at.push(p); f.bar('rubber', 0x1c1e22, [p, [p[0], p[1] - .07, p[2]]], .012, 5); }
  }
  const mesh = new T.InstancedMesh(piece, material, at.length), matrix = new T.Matrix4(), colour = new T.Color();
  at.forEach(([px, py, pz], i) => { mesh.setMatrixAt(i, matrix.makeTranslation(px, py - .1, pz)); mesh.setColorAt(i, colour.setHex(colours[i % colours.length])); });
  // Without shadows: thin lines across the mat would look like court lines.
  g.add(mesh, f.build(false));
}

/** Tapered mast with two LED floodlights on a cross arm. */
function floodlight(f: Solids, x: number, z: number): void {
  f.turned('steel', STEEL, [[.2, 0], [.2, .03], [.11, .05], [.1, .4], [.055, 5.6], [0, 5.62]], [x, 0, z], 18);
  f.bar('steel', STEEL, [[x, 5.45, z - .85], [x, 5.45, z + .85]], .035);
  for (const d of ENDS) {
    f.frame.makeRotationZ(Math.sign(x) * .75).setPosition(x - Math.sign(x) * .12, 5.55, z + d * .55);
    f.box('paint', 0x23282e, .62, .1, .78, [0, 0, 0], .03);
    for (let i = 0; i < 8; i++) f.box('paint', 0x2f353c, .5, .08, .016, [0, .08, -.32 + i * .09], 0);
    f.box('plastic', 0xe9edf0, .54, .02, .7, [0, -.052, 0], 0);
    f.frame.identity();
  }
}

/** Peaked canopies over the officials: stretched cloth on a frame of tubes. */
function canopies(g: T.Group, f: Solids): void {
  const at: number[] = [], index: number[] = [], rgb: number[] = [], z = -11.6, n = 12, rise = 7, colour = new T.Color();
  for (const x of [-4, 0, 4]) {
    for (const s of ENDS) for (const t of ENDS) {
      f.bar('steel', 0xc3c9d0, [[x + s * 1.81, 0, z + t * 1.56], [x + s * 1.81, 2.46, z + t * 1.56]], .033); f.box('steel', 0x8b929a, .24, .015, .24, [x + s * 1.81, .01, z + t * 1.56], 0);
      f.bar('steel', 0xc3c9d0, [[x + s * 1.81, 2.44, z + t * 1.56], [x, 3.2, z]], .018, 6);
    }
    for (const t of ENDS) { f.bar('steel', 0xc3c9d0, [[x - 1.81, 2.44, z + t * 1.56], [x + 1.81, 2.44, z + t * 1.56]], .022); f.bar('steel', 0xc3c9d0, [[x + t * 1.81, 2.44, z - 1.56], [x + t * 1.81, 2.44, z + 1.56]], .022); }
    const corners = [[-1.95, 1.72], [1.95, 1.72], [1.95, -1.72], [-1.95, -1.72]];
    for (let side = 0; side < 4; side++) {
      const a = corners[side], b = corners[(side + 1) % 4], base = at.length / 3, high = x ? .78 : 1;
      for (let j = -1; j <= rise; j++) for (let i = 0; i <= n; i++) {
        const u = i / n, v = 1 - Math.max(0, j) / rise, px = (a[0] + (b[0] - a[0]) * u) * v, pz = (a[1] + (b[1] - a[1]) * u) * v;
        // The lowest row is the hanging edge.
        at.push(x + px, j < 0 ? 2.3 + Math.abs(Math.sin(u * Math.PI * 4)) * .05 : 2.5 + (1 - v) ** 1.65 * high - Math.sin(Math.PI * u) * .07 * v, z + pz);
        colour.setHex(j < 0 ? 0x24499c : 0xe9ecee); rgb.push(colour.r, colour.g, colour.b);
      }
      for (let j = 0; j <= rise; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
    }
  }
  const cloth = new T.BufferGeometry();
  cloth.setAttribute('position', new T.Float32BufferAttribute(at, 3)); cloth.setAttribute('color', new T.Float32BufferAttribute(rgb, 3)); cloth.setIndex(index); cloth.computeVertexNormals();
  const mesh = new T.Mesh(cloth, matte({ vertexColors: true, side: T.DoubleSide }));
  mesh.castShadow = true;
  g.add(mesh);
}

/** Jerry Outdoor: a tournament court in a city park. */
export function park(): T.Group {
  const g = new T.Group(), f = new Solids();
  g.add(panorama('jerry-outdoor', .92, 2.3), buildOutdoorApron('track', 1.4, 0xb4604a, 'jerry-outdoor'));
  buildTournament(g);
  fence(g); canopies(g, f);
  for (const x of ENDS) for (const z of ENDS) floodlight(f, x * 8.9, z * 9);
  g.add(f.build(), props('tree', TREES['jerry-outdoor']), props('bench', ENDS.flatMap(s => [-11.4, 11.4].map(z => ({ x: s * 8.6, z, turn: -s * Math.PI / 2, size: 1.35 })))));
  return g;
}

/** Basketball stand: bent post, board with its painted frame, ring and net. */
function hoop(f: Solids, x: number, z: number): void {
  const s = -Math.sign(x), board = x + s * .95;
  f.turned('steel', STEEL, [[.24, 0], [.24, .03], [.09, .06], [.085, .2]], [x, 0, z]);
  f.bar('steel', STEEL, [[x, .1, z], [x, 2.7, z], [x + s * .12, 3.25, z], [board - s * .08, 3.62, z]], .075, 14);
  f.bar('steel', STEEL, [[x, 2.3, z], [board - s * .06, 3.25, z]], .03);
  f.box('plastic', 0xe6eaec, .05, 1.2, 1.85, [board, 3.7, z], .02);
  for (const [y, h, d, w] of [[3.12, .05, 0, 1.8], [4.28, .05, 0, 1.8], [3.7, 1.2, -.9, .05], [3.7, 1.2, .9, .05], [3.42, .04, 0, .62], [3.86, .04, 0, .62], [3.64, .46, -.3, .04], [3.64, .46, .3, .04]] as const) f.box('paint', 0xb5382a, .012, h, w, [board + s * .03, y, z + d], 0);
  f.add('steel', 0xc94f22, new T.TorusGeometry(.24, .012, 8, 28), [board + s * .32, 3.34, z, Math.PI / 2]);
  f.box('steel', 0xc94f22, .1, .1, .16, [board + s * .06, 3.32, z], .01);
  for (let i = 0; i < 12; i++) for (const turn of ENDS) { const a = i * Math.PI / 6, b = a + turn * .5, c = b + turn * .4; f.bar('cloth', 0xeceff0, [[board + s * .32 + Math.cos(a) * .24, 3.33, z + Math.sin(a) * .24], [board + s * .32 + Math.cos(b) * .18, 3.15, z + Math.sin(b) * .18], [board + s * .32 + Math.cos(c) * .15, 2.95, z + Math.sin(c) * .15]], .004, 3); }
}

/** School Court: in the courtyard of an old college, with benches for the pupils and basketball stands. */
export function school(): T.Group {
  const g = new T.Group(), f = new Solids(), wood = 0xa9794a;
  // Paving grey enough for the white shuttle to stand out low over the far baseline.
  g.add(panorama('school-court', .8, 2.4), buildOutdoorApron('concrete', 3, 0x7b8997, 'school-court'), buildSpectators(1, false));
  for (const side of ENDS) {
    // Benches of three planks on concrete feet, with a back rail.
    for (const z of [-5.65, 0, 5.65]) {
      for (let i = 0; i < 3; i++) f.box('plastic', wood, .19, .05, 5.5, [side * (5.24 + i * .2), .415, z], .012);
      f.box('plastic', wood, .045, .2, 5.5, [side * 5.86, .82, z, 0, 0, side * -.14], .012);
      for (const d of [-2.2, 0, 2.2]) { f.box('paint', 0x8e9294, .5, .39, .14, [side * 5.44, .195, z + d], .02); f.bar('steel', STEEL, [[side * 5.7, .2, z + d], [side * 5.86, .92, z + d]], .022); }
    }
    hoop(f, side * 8.2, side * -9.6);
    for (const z of [-13, -6.5, 0, 6.5, 13]) { f.bar('steel', STEEL, [[side * 8.6, 0, z], [side * 8.6, 4.75, z]], .04); f.turned('steel', STEEL, [[.14, 0], [.14, .02], [.05, .05]], [side * 8.6, 0, z], 14); }
    // Bicycle stands behind the baseline.
    for (let i = 0; i < 6; i++) { const x = side * 6 + i * .7 - 1.8, z = side * 12.4; f.bar('steel', 0xaab1b8, [[x, 0, z - .4], [x, .8, z - .36], [x, .92, z - .2], [x, .92, z + .2], [x, .8, z + .36], [x, 0, z + .4]], .024); }
  }
  const pennant = new T.Shape().moveTo(-.2, 0).lineTo(.2, 0).lineTo(0, -.46);
  garlands(g, new T.ShapeGeometry(pennant).rotateY(Math.PI / 2), matte({ side: T.DoubleSide }), [0xc9503a, 0xd9a13a, 0x3f7fb5, 0x4d9560], 8.6, 4.7, [-13, -6.5, 0, 6.5, 13]);
  g.add(f.build(), props('tree', TREES['school-court']), props('bench', ENDS.map(s => ({ x: s * -4, z: s * 12.2, turn: s > 0 ? Math.PI : 0, size: 1.35 }))));
  return g;
}

/** Sunset Park: a court on the grass with a timber fence, park benches and lit lanterns. */
export function sunset(): T.Group {
  const g = new T.Group(), f = new Solids(), wood = 0x6e4c38, posts = [-10.5, -5.25, 0, 5.25, 10.5];
  g.add(panorama('sunset-park', .84, 2.4, 0xffe6d2), buildOutdoorApron('track', 1.4, 0x9c5f4c, 'sunset-park'));
  const random = mulberry32(3);
  for (const side of ENDS) {
    for (const y of [.42, .86]) {
      for (let i = 0; i < 10; i++) f.box('plastic', wood, .05, .15, 2.62, [side * 8.68, y + random() * .02, -11.88 + i * 2.64, random() * .008], .012);
      for (let i = 0; i < 6; i++) f.box('plastic', wood, 2.85, .15, .05, [-7.17 + i * 2.87, y + random() * .02, side * 13.28], .012);
    }
    for (let i = 0; i <= 10; i++) f.box('plastic', 0x5c3f2f, .13, 1.12, .13, [side * 8.6, .56, -13.2 + i * 2.64, 0, random() * .05], .02);
    for (let i = 0; i <= 6; i++) f.box('plastic', 0x5c3f2f, .13, 1.12, .13, [-8.6 + i * 2.87, .56, side * 13.2, 0, random() * .05], .02);
  }
  garlands(g, new T.SphereGeometry(.055, 12, 8), new T.MeshBasicMaterial(), [0xffdb9a, 0xffc67c], 6.9, 4.7, posts);
  g.add(f.build(), props('lamp', ENDS.flatMap(s => posts.map(z => ({ x: s * 6.9, z, size: 1.32 })))),
    props('bench', ENDS.flatMap(s => [-7.9, -2.62, 2.62, 7.9].map(z => ({ x: s * 7.5, z, turn: -s * Math.PI / 2, size: 1.38 }))), true), props('tree', TREES['sunset-park']));
  return g;
}

/** Rooftop Court: a caged court on a flat roof among the towers of a city at dusk. */
export function rooftop(): T.Group {
  const g = new T.Group(), f = new Solids(), wall = 0x8d8a88, dark = 0x3a4048;
  // The roof ends at its parapet; beyond it the photograph goes on down to the streets.
  const deck = buildFloor(25.4, 37.4, 'concrete', 3, 0x8a8886);
  deck.position.y = -.012;
  g.add(panorama('rooftop-court', .9), deck, buildOutdoorApron('concrete', 3, 0xa39d98));
  fence(g, 0x4a525c, '#59636c', 3.6);
  for (const side of ENDS) {
    f.box('paint', wall, .3, 1.05, 37.6, [side * 12.7, .52, 0], .02); f.box('paint', wall, 25.7, 1.05, .3, [0, .52, side * 18.7], .02);
    f.box('steel', 0xa3a9af, .42, .05, 37.8, [side * 12.7, 1.07, 0], .012); f.box('steel', 0xa3a9af, 25.9, .05, .42, [0, 1.07, side * 18.7], .012);
    for (let i = 0; i < 3; i++) f.bar('steel', 0x9aa1a8, [[side * (11.9 + i * .14), .1, -17], [side * (11.9 + i * .14), .1, 17]], .04 + i * .012, 10);
    for (let z = -16; z <= 16; z += 3.2) f.box('rubber', 0x2c3035, .6, .06, .1, [side * 12.05, .03, z], .01);

    const end = side * 16.4, x = side * -7.4;
    // Stairwell with its door, lamp and flashing.
    f.box('paint', wall, 4, 3.1, 2.8, [x, 1.55, end], .02); f.box('steel', 0x8d949b, 4.3, .12, 3.1, [x, 3.14, end], .02);
    f.box('paint', dark, 1.14, 2.2, .06, [x, 1.1, end - side * 1.4], .01); f.box('paint', 0x5f6872, .98, 2.06, .06, [x, 1.05, end - side * 1.43], .01);
    f.bar('steel', 0xc2c8ce, [[x + .34, 1.0, end - side * 1.47], [x + .34, 1.0, end - side * 1.54], [x + .2, 1.0, end - side * 1.54]], .014, 8);
    f.box('paint', dark, .3, .12, .18, [x, 2.5, end - side * 1.48], .02); f.box('glow', 0xffd9a0, .24, .02, .12, [x, 2.43, end - side * 1.48], 0);
    for (let i = 0; i < 9; i++) f.box('paint', 0x4d555e, .9, .05, .02, [x + 1.4, 1.5 + i * .09, end - side * 1.41, side * .4], 0);
    // Water tank of staves in steel hoops on a braced stand.
    const tx = side * 7.6, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    legs.forEach(([a, b], i) => { const [c, d] = legs[(i + 1) % 4]; f.bar('steel', dark, [[tx + a * 1.15, 0, end + b * 1.15], [tx + a * 1.05, 2.7, end + b * 1.05]], .07); f.bar('steel', dark, [[tx + a * 1.14, .3, end + b * 1.14], [tx + c * 1.06, 2.5, end + d * 1.06]], .022, 6); f.bar('steel', dark, [[tx + a * 1.05, 2.7, end + b * 1.05], [tx + c * 1.05, 2.7, end + d * 1.05]], .06); });
    f.turned('steel', dark, [[0, 2.74], [1.62, 2.74], [1.62, 2.82], [0, 2.82]], [tx, 0, end], 32);
    for (let i = 0; i < 40; i++) { const a = i * Math.PI / 20; f.box('plastic', i % 3 ? 0x7c5a44 : 0x6b4c39, .05, 2.6, .238, [tx + Math.cos(a) * 1.5, 4.12, end + Math.sin(a) * 1.5, 0, -a], 0); }
    for (const y of [3.0, 3.6, 4.2, 4.8, 5.3]) f.add('steel', 0x4a5058, new T.TorusGeometry(1.535, .018, 6, 40), [tx, y, end, Math.PI / 2]);
    f.turned('steel', 0x59616a, [[1.68, 5.4], [1.66, 5.46], [.12, 6.15], [.1, 6.3], [0, 6.3]], [tx, 0, end], 32);
    for (const z of [-12, -6, 0, 6, 12]) f.bar('steel', dark, [[side * 7.9, 0, z], [side * 7.9, 4.05, z]], .04);
  }
  // Neon tubes on a frame above each stairwell.
  const neon = canvasTex(1024, 512, c => {
    c.fillStyle = '#0c0d14'; c.fillRect(0, 0, 1024, 512);
    c.textAlign = 'center'; c.lineJoin = 'round';
    for (const [text, y, font, tone] of [['JERRY', 262, 'italic 700 230px Arial', '#58d6ee'], ['ROOFTOP', 420, '600 108px Arial', '#ff6fae']] as const) {
      c.font = font; c.shadowColor = c.strokeStyle = tone; c.shadowBlur = 34; c.lineWidth = 11; c.strokeText(text, 512, y, 880); c.shadowBlur = 0; c.strokeStyle = '#fff4fa'; c.lineWidth = 3.5; c.strokeText(text, 512, y, 880);
    }
  });
  const lit = new T.MeshBasicMaterial({ map: neon });
  for (const side of ENDS) {
    const x = side * -7.4, z = side * 17.2, face = new T.Mesh(new T.PlaneGeometry(4.4, 2.2), lit);
    face.position.set(x, 5.2, z - side * .09); face.rotation.y = side > 0 ? Math.PI : 0; g.add(face);
    f.box('paint', 0x1b1d23, 4.56, 2.36, .14, [x, 5.2, z], .03);
    for (const d of [-1.7, 1.7]) { f.bar('steel', dark, [[x + d, 3.1, z + side * .1], [x + d, 6.3, z + side * .1]], .05); f.bar('steel', dark, [[x + d, 5.6, z + side * .1], [x + d, 3.2, z + side * 1]], .03); }
  }
  garlands(g, new T.SphereGeometry(.06, 12, 8), new T.MeshBasicMaterial(), [0xffdba0, 0xffcf88], 7.9, 4, [-12, -6, 0, 6, 12]);
  g.add(f.build(), props('aircon', ENDS.flatMap(s => [-9.8, -8.2, 8.2, 9.8].map(z => ({ x: s * 9.1, z, turn: -s * Math.PI / 2, size: 1.5 })))),
    props('planter', ENDS.flatMap(s => [-3, -1, 1, 3].map(z => ({ x: s * 9.1, z, turn: Math.PI / 2, size: 1.9 })))), props('tree', ENDS.flatMap(s => [-3, -1, 1, 3].map((z, i) => ({ x: s * 9.1, y: .45, z, turn: i * 2 + s, size: .36 })))));
  return g;
}
