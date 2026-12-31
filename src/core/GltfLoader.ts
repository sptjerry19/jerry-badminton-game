import type { LoadingManager } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader as PlainLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * three's loader with the decoder that the files of public/models need: scripts/compress-glb.mjs packs them.
 * Use it wherever one of those files is read, in the browser, the match server and the tests alike.
 * @example const { scene } = await new GLTFLoader().loadAsync(url);
 */
export class GLTFLoader extends PlainLoader {
  constructor(manager?: LoadingManager) { super(manager); this.setMeshoptDecoder(MeshoptDecoder); }
}
