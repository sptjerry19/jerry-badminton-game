import * as T from 'three';
import { picture } from './Environment';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** What a piece is made of; `shade` is for far pieces out of the court's light, whose shading is painted on. */
export type Stuff = 'shade' | 'paint' | 'steel' | 'plastic' | 'rubber' | 'cloth' | 'glow';
const STUFF: Record<Stuff, T.MeshStandardMaterialParameters> = {
  paint: { roughness: .42, metalness: .1 }, steel: { roughness: .34, metalness: .85 }, plastic: { roughness: .5 },
  rubber: { roughness: .88 }, cloth: { roughness: .95, side: T.DoubleSide }, glow: {}, shade: {},
};
export type Place = readonly [x: number, y: number, z: number, turnX?: number, turnY?: number, turnZ?: number];

/** Collects the pieces of an object and draws them with one mesh per material. */
export class Solids {
  private readonly pieces = new Map<Stuff, T.BufferGeometry[]>();
  private readonly item = new T.Object3D();
  private readonly colour = new T.Color();
  /** Everything added stands in this frame. */
  readonly frame = new T.Matrix4();

  add(stuff: Stuff, colour: number, geometry: T.BufferGeometry, [x, y, z, rx = 0, ry = 0, rz = 0]: Place = [0, 0, 0]): this {
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    // Shared corners are worked out once, in the picture and again in the shadow map.
    const flat = geometry.index ? geometry : mergeVertices(geometry);
    this.item.position.set(x, y, z); this.item.rotation.set(rx, ry, rz, 'YXZ'); this.item.updateMatrix();
    flat.applyMatrix4(this.item.matrix).applyMatrix4(this.frame);
    const { r, g, b } = this.colour.setHex(colour), normal = flat.getAttribute('normal'), count = normal.count, colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { const lit = stuff === 'shade' ? .62 + .38 * normal.getY(i) : 1; colours.set([r * lit, g * lit, b * lit], i * 3); }
    flat.setAttribute('color', new T.BufferAttribute(colours, 3));
    const list = this.pieces.get(stuff);
    if (list) list.push(flat); else this.pieces.set(stuff, [flat]);
    return this;
  }

  /** Box with rounded edges; `edge` 0 keeps it sharp, for pieces nobody sees up close. */
  box(stuff: Stuff, colour: number, w: number, h: number, d: number, at: Place, edge = Math.min(w, h, d) * .18): this {
    return this.add(stuff, colour, edge ? new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) > .5 && edge > .02 ? 2 : 1, edge) : new T.BoxGeometry(w, h, d), at);
  }

  /** Round bar through the points; more than two points make a smooth bend. */
  bar(stuff: Stuff, colour: number, points: readonly (readonly [number, number, number])[], radius: number, sides = 10): this {
    const path = points.map(p => new T.Vector3(...p));
    const curve = path.length === 2 ? new T.LineCurve3(path[0], path[1]) : new T.CatmullRomCurve3(path, false, 'centripetal');
    return this.add(stuff, colour, new T.TubeGeometry(curve, path.length === 2 ? 1 : path.length * 5, radius, sides, false));
  }

  /** Turned piece: [radius, height] from foot to top. */
  turned(stuff: Stuff, colour: number, outline: readonly (readonly [number, number])[], at: Place, sides = 24): this {
    return this.add(stuff, colour, new T.LatheGeometry(outline.map(([r, y]) => new T.Vector2(r, y)), sides), at);
  }

  /** `shadows` false is for scenery far from the court: it neither casts nor catches shadows. */
  build(shadows = true): T.Group {
    const root = new T.Group();
    for (const [stuff, list] of this.pieces) {
      const flat = stuff === 'glow' || stuff === 'shade';
      const material = flat ? new T.MeshBasicMaterial({ vertexColors: true }) : new T.MeshStandardMaterial({ ...STUFF[stuff], vertexColors: true });
      const mesh = new T.Mesh(mergeGeometries(list), material);
      mesh.name = stuff;
      mesh.castShadow = mesh.receiveShadow = shadows && !flat;
      list.forEach(g => g.dispose());
      root.add(mesh);
    }
    return root;
  }
}

/** A tiling picture from public/textures, `size` metres wide. Empty where there is no window, as in the tests. */
export function surface(name: string, across: number, along: number, size: number, srgb = !name.endsWith('-normal')): T.Texture {
  const map = picture(`textures/${name}.webp`, srgb);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(across / size, along / size);
  return map;
}
