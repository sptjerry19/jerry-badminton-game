import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { CourtVisualId } from './CourtRegistry';

/** Light picture of a court, built by scripts/courts/env.mjs. Resolves to nothing where it cannot be had: the court then keeps its plain fill light. */
export async function loadIbl(id: CourtVisualId): Promise<THREE.DataTexture | undefined> {
  if (typeof window === 'undefined') return undefined;
  try {
    const map = await new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}env/${id}.hdr`);
    map.mapping = THREE.EquirectangularReflectionMapping;
    return map;
  } catch (error) {
    console.warn('No light picture for', id, error);
    return undefined;
  }
}
