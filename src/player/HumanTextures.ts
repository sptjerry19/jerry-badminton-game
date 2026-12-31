import * as THREE from 'three';

type Slot = 'map' | 'normalMap' | 'aoMap';
const cache = new Map<string, Promise<THREE.Texture>>();
/** Characters share their pictures, so each file is fetched once and never disposed. */
function picture(name: string, slot: Slot): Promise<THREE.Texture> {
  let made = cache.get(name);
  if (!made) {
    made = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}models/human/${name}.webp`).then(t => {
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
      if (slot === 'map') t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    made.catch(() => cache.delete(name));
    cache.set(name, made);
  }
  return made;
}

/**
 * Hang the pictures that a model names on its materials. The model file holds none, so the match server and the tests
 * read it without a browser.
 */
export async function dressMaterials(model: THREE.Object3D): Promise<void> {
  if (typeof document === 'undefined') return;
  const materials = new Set<THREE.MeshStandardMaterial>();
  model.traverse(o => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).userData.maps) materials.add(o.material as THREE.MeshStandardMaterial); });
  await Promise.all([...materials].flatMap(m => Object.entries(m.userData.maps as Partial<Record<Slot, string>>).map(async ([slot, name]) => { m[slot as Slot] = await picture(name, slot as Slot); m.needsUpdate = true; })));
}
