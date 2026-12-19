import * as THREE from 'three';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const simplifier = new SimplifyModifier();

/**
 * Reduce a (smooth, blobby) part to about `ratio` of its triangles. Returns an indexed geometry with
 * position + smooth normals. Parts at or under `minTris` are only welded and re-normalled.
 */
export async function decimate(src: THREE.BufferGeometry, ratio: number, minTris = 300): Promise<THREE.BufferGeometry> {
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', src.attributes.position.clone());
  if (src.index) g.setIndex(src.index.clone());
  g = mergeVertices(g, 1e-5);
  const tris = g.index!.count / 3;
  const target = Math.max(minTris, Math.round(tris * ratio));
  if (tris > target * 1.2) {
    const verts = g.attributes.position.count;
    const keep = Math.max(24, Math.round(verts * (target / tris)));
    g = await simplifier.modify(g, verts - keep);
  }
  g.computeVertexNormals();
  return g;
}
