import * as T from 'three';
import { GLTFLoader } from '../core/GltfLoader';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';

/** Drawing order of large surfaces that much else stands in front of: drawn late, most of their hidden pixels cost nothing. */
export const BEHIND = 1;

const SKY = { value: 0 };
/** Strength of the court's light picture on every `matte` surface; one court is on stage at a time. */
export function skyLight(strength: number): void { SKY.value = strength; }
/** Diffuse material without reflections, for what fills much of the picture. The light picture adds the same to all of it, which is exact on level ground. */
export function matte(look: T.MeshLambertMaterialParameters): T.MeshLambertMaterial {
  const material = new T.MeshLambertMaterial(look);
  material.onBeforeCompile = shader => {
    shader.uniforms.skyLight = SKY;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float skyLight;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * skyLight;');
  };
  material.customProgramCacheKey = () => 'matte';
  return material;
}

/** A picture of public/, empty where there is no window, as in the tests. */
export function picture(file: string, srgb = true, flipY = true): T.Texture {
  const url = import.meta.env.BASE_URL + file;
  const map = typeof window === 'undefined' ? new T.Texture() : new T.TextureLoader().load(url, undefined, undefined, () => console.warn('No picture', url));
  map.anisotropy = 8;
  map.flipY = flipY;
  if (srgb) map.colorSpace = T.SRGBColorSpace;
  return map;
}

/** Photographed surroundings, the same place as the court's light picture. `ground` is the height the photo was taken from; without it the picture stays all round, also below. */
export function panorama(court: string, light: number, ground?: number, tint = 0xffffff): T.Mesh {
  const map = picture(`env/${court}.webp`);
  const mesh: T.Mesh = ground ? new GroundedSkybox(map, ground, 80, 64) : new T.Mesh(new T.SphereGeometry(80, 64, 32).scale(1, 1, -1), new T.MeshBasicMaterial({ map, depthWrite: false }));
  mesh.position.y = ground ? ground - .02 : 2.4;
  mesh.name = 'Panorama';
  mesh.renderOrder = BEHIND + 1;
  // Already a finished photograph: neither tone mapping nor haze may touch it a second time.
  Object.assign(mesh.material, { toneMapped: false, fog: false, color: new T.Color(tint).multiplyScalar(light) });
  return mesh;
}

type Prop = 'tree' | 'lamp' | 'bench' | 'aircon' | 'planter';
const loaded = new Map<Prop, Promise<Map<string, T.BufferGeometry>>>();
/** Parts of a model in public/models/props, made by scripts/courts/props.mjs from CC0 scans. */
function parts(name: Prop): Promise<Map<string, T.BufferGeometry>> {
  let model = loaded.get(name);
  if (!model) {
    model = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/props/${name}.glb`).then(({ scene }) => {
      const found = new Map<string, T.BufferGeometry>();
      scene.traverse(o => { if (o instanceof T.Mesh) found.set(o.name, o.geometry); });
      return found;
    });
    model.catch(() => loaded.delete(name));
    loaded.set(name, model);
  }
  return model;
}
/** Picture of a scan: its coordinates start at the top. */
const scan = (name: string) => picture(`models/props/${name}.webp`, true, false);
const FINISH: Record<Prop, Record<string, () => T.Material>> = {
  tree: { bark: () => matte({ map: scan('bark') }), leaves: () => matte({ map: picture('models/props/leaves.webp'), color: 0xd6d4c4, vertexColors: true, alphaTest: .42, alphaToCoverage: true, side: T.DoubleSide }) },
  lamp: { body: () => new T.MeshStandardMaterial({ map: scan('lamp'), roughness: .5, metalness: .4 }), glass: () => new T.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .55, depthWrite: false }), bulb: () => new T.MeshBasicMaterial({ color: 0xfff0cf }) },
  bench: { timber: () => matte({ map: scan('timber') }), steel: () => new T.MeshStandardMaterial({ color: 0x33383f, roughness: .45, metalness: .6 }) },
  aircon: { body: () => matte({ map: scan('aircon') }), grille: () => matte({ color: 0x1c2024 }) },
  planter: { body: () => matte({ map: scan('planter') }) },
};
/** Soft dark patch where each trunk meets the ground. */
function contact(spots: readonly Spot[]): T.InstancedMesh {
  const n = 24, patch = new T.CircleGeometry(1.5, n).rotateX(-Math.PI / 2), alpha = new Float32Array((n + 2) * 4);
  alpha[3] = .62;
  patch.setAttribute('color', new T.BufferAttribute(alpha, 4));
  const mesh = new T.InstancedMesh(patch, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), spots.length);
  spots.forEach(({ x, y = 0, z, size = 1 }, i) => mesh.setMatrixAt(i, new T.Matrix4().makeScale(size, 1, size).setPosition(x, y + .01, z)));
  mesh.renderOrder = BEHIND + 2;
  return mesh;
}
export interface Spot { readonly x: number; readonly z: number; readonly y?: number; readonly turn?: number; readonly size?: number }
/** Copies of one prop. They appear when their model has loaded. */
export function props(name: Prop, spots: readonly Spot[], shadows = false): T.Group {
  const root = new T.Group();
  root.name = name;
  if (typeof window === 'undefined') return root;
  void parts(name).then(found => {
    const place = new T.Object3D();
    for (const [part, geometry] of found) {
      const mesh = new T.InstancedMesh(geometry, FINISH[name][part]!(), spots.length);
      spots.forEach(({ x, y = 0, z, turn = 0, size = 1 }, i) => { place.position.set(x, y, z); place.rotation.y = turn; place.scale.setScalar(size); place.updateMatrix(); mesh.setMatrixAt(i, place.matrix); });
      mesh.castShadow = shadows; mesh.receiveShadow = shadows;
      root.add(mesh);
    }
    if (name === 'tree') root.add(contact(spots));
  }, e => console.error(name + '.glb', e));
  return root;
}
