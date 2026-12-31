import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import type { CourtVisualId } from './CourtRegistry';
import { courtMatTexture, crownShadows, shadeTexture, type CrownShadow } from './CourtTextures';
import { BEHIND, matte, type Spot } from './Environment';
import { sunOf } from './Lighting';
import { surface as tiles } from './Solids';

const MAT = { width: 7.2, length: 15 };

/** Trees on both sides and behind both ends, clear of the court; `near` is their distance from the side of it. */
function trees(near: number, count: number, seed: number, size = 1.55): Spot[] {
  const random = mulberry32(seed), spots: Spot[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < count; i++)
    spots.push({ x: s * (near + random() * 4.5), z: -15 + (i + .5) * 30 / count + random() * 2 - 1, turn: random() * 6.3, size: size * (.85 + random() * .4) });
  for (const s of [-1, 1]) for (const x of [-9.5, -5.6, 5.2, 9.8]) spots.push({ x: x + random(), z: s * (17.5 + random() * 3), turn: random() * 6.3, size: size * (.85 + random() * .4) });
  return spots;
}
/** Courts with trees beside them, whose shadows are painted on the mat and the paving. */
export const TREES = { 'jerry-outdoor': trees(12.4, 4, 5), 'school-court': trees(11.6, 3, 11, 1.35), 'sunset-park': trees(11, 4, 21) } satisfies Partial<Record<CourtVisualId, Spot[]>>;
/** A court with trees beside it. */
export type LeafyCourt = keyof typeof TREES;
/** The court itself if it has trees beside it. */
export const leafy = (id: CourtVisualId): LeafyCourt | undefined => id in TREES ? id as LeafyCourt : undefined;
const treeShadows = (id?: LeafyCourt): CrownShadow[] => id ? crownShadows(TREES[id], sunOf(id)) : [];

/** Picture of the mat, with the shadows of the trees of `court`. */
export const matPicture = (court?: LeafyCourt): THREE.Texture => courtMatTexture(MAT.width, MAT.length, treeShadows(court));

function surface(w: number, l: number, y: number, map: THREE.Texture): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), matte({ map }));
  mesh.renderOrder = BEHIND;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

/** The mat all courts share, in the state for court `id`. */
export function buildPlayableMat(id: CourtVisualId = 'jerry-outdoor'): THREE.Mesh {
  const mat = surface(MAT.width, MAT.length, .004, matPicture(leafy(id)));
  Object.assign(mat.material, { normalMap: tiles('track-normal', MAT.width, MAT.length, 1.1), normalScale: new THREE.Vector2(.5, .5) });
  // The taped edge that runs down from the mat to the floor.
  const w = MAT.width / 2, l = MAT.length / 2, out = .035, y = .004, shape = new THREE.Shape(), hole = new THREE.Path();
  shape.moveTo(-w - out, -l - out).lineTo(w + out, -l - out).lineTo(w + out, l + out).lineTo(-w - out, l + out);
  hole.moveTo(-w, -l).lineTo(-w, l).lineTo(w, l).lineTo(w, -l);
  shape.holes.push(hole);
  const edge = new THREE.ShapeGeometry(shape), at = edge.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.abs(at.getX(i)) > w + .01 || Math.abs(at.getY(i)) > l + .01 ? -y + .001 : 0);
  edge.computeVertexNormals();
  const tape = new THREE.Mesh(edge, matte({ color: 0x0c4a36 }));
  tape.receiveShadow = true;
  mat.add(tape);
  return mat;
}

/** Floor around the mat: a tiling picture tinted by `color`. */
export function buildFloor(w: number, l: number, picture: 'track' | 'wood' | 'concrete', size: number, color: number): THREE.Mesh {
  const mesh = surface(w, l, 0, tiles(picture, w, l, size));
  Object.assign(mesh.material, { color: new THREE.Color(color), normalMap: tiles(`${picture}-normal`, w, l, size) });
  return mesh;
}

/** Paving around the mat; `court` adds the shadows of its trees, which meet those on the mat. */
export function buildOutdoorApron(picture: 'track' | 'concrete', size: number, color: number, court?: LeafyCourt): THREE.Mesh {
  const mesh = buildFloor(20, 27.2, picture, size, color);
  if (!court) return mesh;
  const shade = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ map: shadeTexture(20, 27.2, treeShadows(court)), transparent: true, depthWrite: false }));
  shade.position.z = .002;
  shade.renderOrder = BEHIND + .5;
  mesh.add(shade);
  return mesh;
}
