import * as THREE from 'three';
import { GLTFLoader } from '../core/GltfLoader';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addOutline, toonMaterial } from '../court/ToonMaterials';
import { config } from '../game/GameConfig';
import { ChibiRig, faceForward, type RigDef } from './ChibiRig';
import { decimate } from './Decimate';
import { thinWhenFar } from './FarDetail';
import { wearBody, type Human } from './HumanBody';
import { dressMaterials } from './HumanTextures';

const OUTLINE = 0.012; // world metres
/** Thin details: an inflated hull would swallow them. */
const NO_OUTLINE = /^(Strings|Lash|Mouth|Shine|Pupil|Brow|EyeWhite|Iris|Blush|Nose|Emblem|Ear)/;
/** Triangle ratio kept per part. The Blender parts are subdivided (~4k tris each); the game wants ≤ 60k per character with outlines. */
const KEEP_RATIO = 0.1;
const NO_DECIMATE = /^(Strings|Lash|Mouth)/;

export interface LoadedCharacter {
  /** Add to the scene; set `root.rotation.y = facingYaw` (yaw 0 faces −z). */
  root: THREE.Group;
  rig: ChibiRig;
}

/** Replace materials with toon ones (shared per colour); optional `palette` overrides by material name. */
function toonify(model: THREE.Object3D, palette?: Record<string, number>): void {
  const cache = new Map<number, THREE.MeshToonMaterial>();
  const toon = (m: THREE.Material): THREE.MeshToonMaterial => {
    const base = m as THREE.MeshStandardMaterial;
    const hex = palette?.[m.name] ?? base.color?.getHex() ?? 0xffffff;
    let t = cache.get(hex);
    if (!t) { t = toonMaterial(hex); cache.set(hex, t); }
    return t;
  };
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(toon) : toon(mesh.material);
    mesh.castShadow = true;
  });
}

/** Position + normal only, non-indexed, one geometry per material slot. */
function splitByMaterial(m: THREE.Mesh): { geo: THREE.BufferGeometry; mat: THREE.Material }[] {
  const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  const groups = Array.isArray(m.material) && g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute | undefined;
  return groups.map((gr) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.array.slice(gr.start * 3, (gr.start + gr.count) * 3), 3));
    if (nor) geo.setAttribute('normal', new THREE.BufferAttribute(nor.array.slice(gr.start * 3, (gr.start + gr.count) * 3), 3));
    return { geo, mat: mats[gr.materialIndex ?? 0] };
  });
}

/**
 * Meshes of one rigid group (pivot, or the racket) with the same material collapse into one mesh:
 * ~120 loose parts would otherwise cost ~250 draw calls per character with outlines.
 */
async function mergeRigidGroups(rig: ChibiRig, model: THREE.Object3D): Promise<void> {
  const containers = new Set<THREE.Object3D>(Object.values(rig.pivots));
  if (rig.racket) containers.add(rig.racket);
  containers.delete(rig.pivots.root);
  model.updateMatrixWorld(true);

  for (const c of containers) {
    const inv = new THREE.Matrix4().copy(c.matrixWorld).invert();
    const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; outline: boolean }>();
    const meshes: THREE.Mesh[] = [];
    const jobs: Promise<void>[] = [];
    const walk = (o: THREE.Object3D): void => {
      for (const ch of o.children) {
        if (containers.has(ch)) continue;           // belongs to its own container
        const m = ch as THREE.Mesh;
        if (m.isMesh) {
          const outline = !NO_OUTLINE.test(m.name);
          const rel = inv.clone().multiply(m.matrixWorld);
          const ratio = NO_DECIMATE.test(m.name) ? 1 : KEEP_RATIO;
          for (const part of splitByMaterial(m)) {
            jobs.push(decimate(part.geo, ratio).then((geo) => {
              geo.applyMatrix4(rel);
              const key = `${part.mat.uuid}|${outline}`;
              let e = groups.get(key);
              if (!e) groups.set(key, (e = { mat: part.mat, geos: [], outline }));
              e.geos.push(geo);
            }));
          }
          meshes.push(m);
        }
        walk(ch);
      }
    };
    walk(c);
    await Promise.all(jobs);
    for (const m of meshes) m.parent?.remove(m);
    let i = 0;
    for (const e of groups.values()) {
      const merged = new THREE.Mesh(mergeGeometries(e.geos, false), e.mat);
      merged.name = `${c.name}_merged${i++}`;
      merged.castShadow = true;
      c.add(merged);
      if (e.outline) addOutline(merged, OUTLINE / config.character.scale / (c === rig.racket ? config.character.racketScale : 1));
    }
  }
}

/** Modelled bodies keep their own materials; each figure gets copies, so that teams and outfits differ. */
function prepareBatches(model: THREE.Group, racket: THREE.Object3D | undefined, palette?: Record<string, number>): void {
  // A coarse body inside the drawn one casts the shadow for all its parts; nothing of it is seen.
  const caster = model.getObjectByName('Shadow') as THREE.Mesh | undefined;
  const unseen = new THREE.MeshBasicMaterial({ name: 'Shadow', colorWrite: false, depthWrite: false });
  const held = new Set<THREE.Object3D>(); racket?.traverse(o => held.add(o));
  const overrides = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (node === caster) { node.material = unseen; node.castShadow = true; return; }
    node.castShadow = !caster || held.has(node); node.receiveShadow = true;
    const base = node.material as THREE.MeshStandardMaterial;
    const color = palette?.[base.name];
    if (!overrides.has(base)) {
      const tinted = base.clone();
      if (color !== undefined) tinted.color.setHex(color);
      overrides.set(base, tinted);
    }
    node.material = overrides.get(base)!;
  });
}

export async function loadCharacterTemplate(url: string): Promise<THREE.Group> {
  const { scene } = await new GLTFLoader().loadAsync(url);
  await dressMaterials(scene);
  return scene;
}

/** A shared template saves a second download and parse for alternate jerseys. */
export async function loadCharacter(source: string | THREE.Group, def: RigDef, palette?: Record<string, number>, hand: 1 | -1 = 1): Promise<LoadedCharacter> {
  const model = typeof source === 'string' ? await loadCharacterTemplate(source) : source.clone();
  if (model.userData.gameReady) prepareBatches(model, model.getObjectByName(def.racket), palette);
  else toonify(model, palette);

  const racket = model.getObjectByName(def.racket);
  racket?.scale.multiplyScalar(config.character.racketScale); // Racket origin sits at the grip

  const rig = new ChibiRig(model, def, hand);
  if (!model.userData.gameReady) await mergeRigidGroups(rig, model);

  // The Blender models face +Z; the game's front is −z. Pose stays in the game body frame (see RigDef).
  const holder = faceForward(model);
  const root = new THREE.Group();
  root.add(holder);
  root.scale.setScalar(config.character.scale);
  const human = model.userData.human as Human | undefined;
  if (human) { wearBody(root, rig, human); thinWhenFar(root, 1.8 * config.character.scale); }
  return { root, rig };
}
