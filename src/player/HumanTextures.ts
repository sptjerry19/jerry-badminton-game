import * as THREE from 'three';
import phonePictures from './phonePictures.json';

type Slot = 'map' | 'normalMap' | 'aoMap' | 'roughnessMap';
const cache = new Map<string, Promise<THREE.Texture>>();
const folder = () => `${import.meta.env.BASE_URL}models/human/`;
type PictureLoader = { loadAsync(url: string): Promise<THREE.Texture<unknown>>; /** Its decoders start again by themselves. */ workerPool: { dispose(): void } };
let compressed: Promise<PictureLoader | null> | null = null;
/**
 * From now on take the large pictures as KTX2, which stays compressed in the memory of the graphics chip: a quarter or
 * less of what WebP takes there, for somewhat softer pictures. Meant for phones; anything that fails falls back to WebP.
 */
export function usePhonePictures(renderer: THREE.WebGLRenderer): void {
  compressed ??= import('three/addons/loaders/KTX2Loader.js')
    .then(({ KTX2Loader }) => new KTX2Loader().setWorkerLimit(2).detectSupport(renderer)).catch(() => null);
}
/** Milliseconds without a picture to read after which the decoders go: each holds tens of megabytes. */
const REST = 2000;
let reading = 0, rest: ReturnType<typeof setTimeout> | undefined;
async function read(name: string): Promise<THREE.Texture> {
  const loader = phonePictures.includes(name) ? await compressed : null;
  if (loader) {
    reading++; clearTimeout(rest);
    try { return await loader.loadAsync(`${folder()}${name}.ktx2`) as THREE.Texture; } catch { /* No such file, offline, or no transcoder. */ }
    finally { if (!--reading) rest = setTimeout(() => loader.workerPool.dispose(), REST); }
  }
  return new THREE.TextureLoader().loadAsync(`${folder()}${name}.webp`);
}
/** Characters share their pictures, so each file is fetched once and never disposed. */
function picture(name: string, slot: Slot): Promise<THREE.Texture> {
  let made = cache.get(name);
  if (!made) {
    made = read(name).then(t => {
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
      if (slot === 'map') t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    made.catch(() => cache.delete(name));
    cache.set(name, made);
  }
  return made;
}

/** Hair shines in its own colour and far less than a smooth surface; the plain material would give it a grey film. */
const SHEEN = { strength: .45, tint: 2.2 };
function softenHair(model: THREE.Object3D): void {
  const made = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
  model.traverse(o => {
    if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).name !== 'RosterHair' || o.material instanceof THREE.MeshPhysicalMaterial) return;
    const base = o.material as THREE.MeshStandardMaterial; let soft = made.get(base);
    if (!soft) {
      soft = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(soft, base); soft.defines = { STANDARD: '', PHYSICAL: '' };
      const c = base.color, top = Math.max(c.r, c.g, c.b) || 1; soft.specularIntensity = SHEEN.strength; soft.specularColor.setRGB(c.r / top, c.g / top, c.b / top).lerp(new THREE.Color(1, 1, 1), 1 / SHEEN.tint); made.set(base, soft);
    }
    o.material = soft;
  });
}

/**
 * Hang the pictures that a model names on its materials. The model file holds none, so the match server and the tests
 * read it without a browser.
 */
export async function dressMaterials(model: THREE.Object3D): Promise<void> {
  if (typeof document === 'undefined') return;
  const materials = new Set<THREE.MeshStandardMaterial>(); softenHair(model);
  model.traverse(o => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).userData.maps) materials.add(o.material as THREE.MeshStandardMaterial); });
  await Promise.all([...materials].flatMap(m => Object.entries(m.userData.maps as Partial<Record<Slot, string>>).map(async ([slot, name]) => { if (m.alphaTest) m.alphaToCoverage = true; m[slot as Slot] = await picture(name, slot as Slot); m.needsUpdate = true; })));
}
