import * as T from 'three';
import { Solids, surface } from './Solids';
import { AISLES, standSeats } from './Spectators';

/** Moulded stadium seat: a pan that turns up into the back, with raised sides. Its sitting point is the origin and it faces +z. */
export function seatShell(): T.BufferGeometry {
  // Painted light: darker down in the pan, brighter up the back.
  // [z, y] down the middle, from the front edge to the top of the back.
  const profile = [[.27, -.045], [.25, .0], [.1, -.012], [-.1, -.016], [-.2, .02], [-.255, .14], [-.29, .33], [-.315, .5], [-.335, .515]] as const;
  const rgb: number[] = [], across = [-1, -.86, -.5, 0, .5, .86, 1], at: number[] = [], index: number[] = [];
  profile.forEach(([z, y], i) => {
    const back = i / (profile.length - 1), half = .29 - .05 * Math.max(0, back - .7) / .3;
    for (const u of across) {
      const side = Math.abs(u) ** 3 * .05;
      at.push(u * half, y + side * (1 - back), z + side * back * 1.4);
      const light = .45 + .55 * back ** .7 + side * 3; rgb.push(light, light, light);
    }
  });
  const n = across.length;
  for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + 1, c = a + n, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const shell = new T.BufferGeometry();
  shell.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  shell.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  shell.setIndex(index); shell.computeVertexNormals();
  return shell;
}

/** `light` below 1 leaves the stands in the dark of a hall. */
export interface StandLook { readonly seat: number; readonly concrete?: number; readonly rail?: number; readonly light?: number }
const TIER = { depth: .9, rise: .46, first: .42, front: 5.15, length: 17 };

/** The three tiers on both sides of the court: concrete steps, seats, stairs in the aisles and rails. */
export function buildStands({ seat, concrete = 0x9298a0, rail = 0xb9c0c8, light = 1 }: StandLook): T.Group {
  const root = new T.Group();
  root.name = 'Stands';
  const block = new T.BoxGeometry(), up = block.getAttribute('normal');
  block.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: up.count * 3 }, (_, i) => up.getY(Math.floor(i / 3)) > .5 ? .8 : .34), 3));
  const steps = new T.InstancedMesh(block, new T.MeshBasicMaterial({ color: new T.Color(concrete).multiplyScalar(light), map: surface('concrete', 1, 1, .5), vertexColors: true }), 6);
  const place = new T.Object3D(), solids = new Solids();
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
    const top = TIER.first + row * TIER.rise, x = side * (TIER.front + (row + .5) * TIER.depth);
    place.position.set(x, top / 2, 0); place.scale.set(TIER.depth, top, TIER.length); place.updateMatrix();
    steps.setMatrixAt(row * 2 + (side + 1) / 2, place.matrix);
    // Out of sight inside the front step: its shadow is the only one of the concrete that reaches anything lit.
    if (!row) solids.box('paint', 0x6d737b, .05, top, TIER.length, [x - side * (TIER.depth / 2 - .03), top / 2, 0], 0);
    // Nosing along the edge, and a half step with a grip strip in each aisle.
    solids.box('steel', 0x8b929b, .05, .03, TIER.length, [x - side * (TIER.depth / 2 - .02), top + .002, 0], 0);
    for (const aisle of AISLES) {
      const z = aisle + row * .09;
      solids.box('paint', 0x6d737b, .42, .21, 1.1, [x - side * (TIER.depth / 2 + .21), top - TIER.rise / 2 - (row ? 0 : .02) - .105, z], .012);
      solids.box('rubber', 0xc9a13a, .05, .008, 1.06, [x - side * (TIER.depth / 2 + .38), top - TIER.rise / 2 + (row ? 0 : -.02), z], 0);
      solids.box('rubber', 0xc9a13a, .05, .008, 1.06, [x - side * (TIER.depth / 2 - .08), top + .018, z], 0);
    }
  }
  root.add(steps);

  const places = standSeats(), seats = new T.InstancedMesh(seatShell(), new T.MeshBasicMaterial({ color: new T.Color(seat).multiplyScalar(light), vertexColors: true, side: T.DoubleSide }), places.length);
  places.forEach(({ x, y, z, yaw }, i) => {
    place.position.set(x, y + .012, z); place.rotation.set(0, yaw, 0); place.scale.setScalar(1.12); place.updateMatrix();
    seats.setMatrixAt(i, place.matrix);
  });
  root.add(seats);

  const half = TIER.length / 2;
  for (const s of [-1, 1]) {
    const front = s * 4.97, back = s * 7.86, high = TIER.first + 2 * TIER.rise;
    // Front rail, open at the aisles.
    const cuts = [-half, ...AISLES.flatMap(z => [z - .6, z + .6]), half];
    for (let i = 0; i < cuts.length; i += 2) {
      const [a, b] = [cuts[i], cuts[i + 1]], posts = Math.max(1, Math.round((b - a) / 1.6));
      solids.bar('steel', rail, [[front, 0, a], [front, .84, a], [front, .95, a + .11], [front, .95, b - .11], [front, .84, b], [front, 0, b]].map(p => p as [number, number, number]), .024);
      solids.bar('steel', rail, [[front, .52, a], [front, .52, b]], .016);
      for (let j = 1; j < posts; j++) solids.bar('steel', rail, [[front, 0, a + (b - a) * j / posts], [front, .95, a + (b - a) * j / posts]], .02);
      for (let j = 0; j <= posts; j++) solids.turned('steel', rail, [[.07, 0], [.07, .012], [.03, .02]], [front, 0, a + (b - a) * j / posts], 12);
    }
    solids.bar('steel', rail, [[back, high + 1, -half], [back, high + 1, half]], .024); solids.bar('steel', rail, [[back, high + .55, -half], [back, high + .55, half]], .016);
    for (let j = 0; j <= 10; j++) solids.bar('steel', rail, [[back, high, -half + j * TIER.length / 10], [back, high + 1, -half + j * TIER.length / 10]], .02);
    for (const z of [-half, half]) {
      solids.bar('steel', rail, [[front, .95, z], [s * 5.9, 1.36, z], [back, high + 1, z]], .024);
      solids.bar('steel', rail, [[front, .52, z], [s * 5.9, .93, z], [back, high + .55, z]], .016);
      for (const row of [1, 2]) { const x = s * (TIER.front + row * TIER.depth); solids.bar('steel', rail, [[x, 0, z], [x, .98 + row * .47, z]], .02); }
    }
  }
  root.add(solids.build());
  return root;
}
