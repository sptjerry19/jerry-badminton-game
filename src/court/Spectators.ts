import * as T from 'three';
import { GLTFLoader } from '../core/GltfLoader';
import { mulberry32 } from '../core/rng';

/** Where somebody sits: the middle of the seat's surface, facing local +z turned by `yaw`. Feet reach .35 m below and .4 m ahead. */
export interface Seat { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly official?: boolean }
/** Size of a spectator beside a player of the same height; the players are drawn at `config.character.scale`. */
const SCALE = 1.4;
const SHIRTS = [0xe9e8e4, 0x24407f, 0x1b2438, 0xb4532f, 0xc79a35, 0x6f94b5, 0x8a8f96, 0x5c2430, 0x35523f, 0xd8d2c4, 0x2c2c30, 0x9c3a3f];
const POLO = 0x18233c;

/** Light painted on the guests: they sit out of the court's light, and there are too many of them to light one by one. */
function lit(source: T.BufferGeometry): T.BufferGeometry {
  const n = source.getAttribute('normal'), old = source.getAttribute('color'), colours = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const light = .5 + .32 * n.getY(i) + .26 * Math.max(0, n.getZ(i)) + .1 * n.getX(i);
    colours.set([old.getX(i) * light, old.getY(i) * light, old.getZ(i) * light], i * 3);
  }
  return source.setAttribute('color', new T.BufferAttribute(colours, 3));
}

let people: Promise<{ fans: { cloth: T.BufferGeometry; rest: T.BufferGeometry; official: boolean }[]; map: T.Texture }> | undefined;
/** Seated bodies, guests and officials, made by scripts/characters/human/crowd.mjs, shared by every court. */
function load(): NonNullable<typeof people> {
  const base = `${import.meta.env.BASE_URL}models/`;
  people ??= Promise.all([new GLTFLoader().loadAsync(base + 'crowd.glb'), new T.TextureLoader().loadAsync(base + 'human/crowd.webp')]).then(([{ scene }, map]) => {
    map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
    return { map, fans: scene.children.map(fan => ({ cloth: lit((fan.children[0] as T.Mesh).geometry), rest: lit((fan.children[1] as T.Mesh).geometry), official: fan.userData.official === true })) };
  });
  people.catch(() => { people = undefined; });
  return people;
}

/** Seat people on the given places. They are drawn in two batches, and appear once their model has loaded; `shown` tells when. `light` below 1 leaves the guests in the dark of a hall. */
export function seatSpectators(seats: readonly Seat[], shown?: () => void, light = 1): T.Group {
  const root = new T.Group();
  root.name = 'Spectators';
  if (typeof document === 'undefined' || !seats.length) return root;
  void load().then(({ fans, map }) => {
    const random = mulberry32(8252), pick = <V>(from: readonly V[]) => from[Math.floor(random() * from.length)]!;
    const guests = fans.filter(f => !f.official), officials = fans.filter(f => f.official); let dealt = 0;
    const batch = (part: 'cloth' | 'rest', material: T.Material) => {
      const count = (attribute: (g: T.BufferGeometry) => number) => fans.reduce((sum, f) => sum + attribute(f[part]), 0);
      const mesh = new T.BatchedMesh(seats.length, count(g => g.getAttribute('position').count), count(g => g.index!.count), material);
      mesh.sortObjects = false; root.add(mesh);
      const ids = new Map(fans.map(f => [f, mesh.addGeometry(f[part])]));
      return (fan: typeof fans[number], at: T.Matrix4, colour: T.Color) => { const i = mesh.addInstance(ids.get(fan)!); mesh.setMatrixAt(i, at); mesh.setColorAt(i, colour); };
    };
    const cloth = batch('cloth', new T.MeshBasicMaterial({ vertexColors: true })), rest = batch('rest', new T.MeshBasicMaterial({ vertexColors: true, map }));
    const place = new T.Object3D(), tone = new T.Color();
    for (const seat of seats) {
      const fan = seat.official ? officials[dealt++ % officials.length]! : pick(guests);
      place.position.set(seat.x, seat.y, seat.z);
      place.rotation.y = seat.yaw + (seat.official ? 0 : random() * .3 - .15);
      place.scale.setScalar(SCALE * (seat.official ? 1 : .94 + random() * .1)); place.updateMatrix();
      cloth(fan, place.matrix, tone.setHex(seat.official ? POLO : pick(SHIRTS)).multiplyScalar(seat.official ? 1 : light));
      rest(fan, place.matrix, tone.setScalar(seat.official ? 1 : (.86 + random() * .14) * light));
    }
    shown?.();
  }, e => console.error('crowd.glb', e));
  return root;
}

/** Middle of each aisle through the front tier. */
export const AISLES = [-3.71, 3.49] as const;
/** Every seat of the stands on both sides, `rows` tiers deep. */
export function standSeats(rows = 3): Seat[] {
  const seats: Seat[] = [];
  for (const s of [-1, 1]) for (let row = 0; row < rows; row++) for (let i = 0; i < 23; i++) {
    if (i === 6 || i === 16) continue;
    const z = -8.03 + i * .72 + row * .09;
    seats.push({ x: s * (5.31 + row * .9), y: .44 + row * .46, z, yaw: -s * Math.PI / 2 - s * Math.atan(z / 12) * .6 });
  }
  return seats;
}

/** People on the stands on both sides, with the umpire and the line judges. */
export function buildSpectators(rows = 3, officials = true, light = 1): T.Group {
  const random = mulberry32(8252), seats = standSeats(rows).filter(() => random() >= .08);
  if (officials) {
    seats.push({ x: -3.98, y: 1.65, z: 0, yaw: 1.28, official: true });
    for (let i = -3; i <= 3; i++) seats.push({ x: i * .94, y: .5, z: -10.76, yaw: 0, official: true });
  }
  return seatSpectators(seats, undefined, light);
}
