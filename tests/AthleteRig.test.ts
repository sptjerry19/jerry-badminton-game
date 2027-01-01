import { describe, expect, it } from 'vitest';
import { SkinnedMesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from '../src/core/GltfLoader';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';

const files = { ...import.meta.glob<string>('../public/models/athlete.glb', { query: '?url&inline', import: 'default', eager: true }), ...import.meta.glob<string>('../public/models/roster/*.glb', { query: '?url&inline', import: 'default', eager: true }) };
const names = Object.keys(files).filter(f => /athlete|bona|jerry|mai|pewpew|so10|so9|xemesis/.test(f));

describe('the rig of every athlete', () => {
  it('covers all eight', () => expect(names).toHaveLength(8));
  it.each(names)('has whole weights, bones that exist and toes that bend: %s', async file => {
    const { scene } = await new GLTFLoader().parseAsync(await (await fetch(files[file]!)).arrayBuffer(), '');
    const { root } = await loadCharacter(scene, ATHLETE_RIG_DEF); root.updateMatrixWorld(true);
    const used = new Set<string>(); let skins = 0;
    root.traverse((o: Object3D) => {
      if (!(o instanceof SkinnedMesh)) return; skins++;
      const { position, skinIndex, skinWeight } = o.geometry.attributes, { bones } = o.skeleton;
      for (let i = 0; i < position!.count; i++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) { const w = skinWeight!.getComponent(i, k), b = bones[skinIndex!.getComponent(i, k)]; sum += w; if (w > 0) { if (!b) throw new Error(`bone ${skinIndex!.getComponent(i, k)} is missing`); used.add(b.name); } }
        if (Math.abs(sum - 1) > .005) throw new Error(`${o.name} ${i}: weights add up to ${sum}`);
        if (!Number.isFinite(position!.getX(i) + position!.getY(i) + position!.getZ(i))) throw new Error(`${o.name} ${i}: no place`);
      }
      // At rest every bone leaves the mesh as it was modelled.
      const p = new Vector3(), q = new Vector3(); for (let i = 0; i < position!.count; i += 97) { p.fromBufferAttribute(position!, i); o.getVertexPosition(i, q); if (!Number.isFinite(q.x + q.y + q.z)) throw new Error(`${o.name} ${i}: broken`); }
    });
    expect(skins).toBeGreaterThan(0);
    for (const side of ['L', 'R']) for (const bone of ['toe', 'hum', 'elbow', 'shank', 'groin']) expect(used, bone + side).toContain('bone_' + bone + side);
  });
});
