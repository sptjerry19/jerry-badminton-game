import kaiUrl from '../public/models/athlete.glb?url&inline';
import xemesisUrl from '../public/models/roster/xemesis.glb?url&inline';
import { describe, expect, it } from 'vitest';
import { Box3, Matrix4, Mesh, Scene, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';
import { createPose, type Pose } from '../src/player/Pose';

async function court(url: string) {
  const bytes = Uint8Array.from(atob(url.split(',')[1]!), c => c.charCodeAt(0));
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '');
  const made = await loadCharacter(scene, ATHLETE_RIG_DEF), world = new Scene();
  world.add(made.root);
  made.root.position.set(1.2, .3, -2); made.root.rotation.y = .7;
  return { ...made, world };
}
/** Box of what a render would draw: the world matrices as the last scene update left them. */
function drawn(node: Object3D): Box3 {
  const box = new Box3();
  node.traverse(o => { if (o instanceof Mesh) box.union(o.geometry.clone().applyMatrix4(o.matrixWorld).boundingBox ?? new Box3().setFromBufferAttribute(o.geometry.clone().applyMatrix4(o.matrixWorld).getAttribute('position') as never)); });
  return box;
}
const reach = (): Pose => { const pose = createPose(); pose.rot.armR.set(2.7, .2, -.3); pose.rot.elbowR.x = .25; pose.rot.torso.set(-.1, .4, 0); pose.rootOffset.y = .1; return pose; };
const poses: [string, () => Pose][] = [['đứng yên', createPose], ['vươn tay đập cầu', reach]];

describe('vóc dáng riêng chỉ đổi phần nhìn thấy', () => {
  it.each(poses)('%s: mặt vợt, cán vợt và khớp trùng với Kai, trước và sau khi vẽ', async (_, pose) => {
    const [kai, xemesis] = [await court(kaiUrl), await court(xemesisUrl)];
    for (const c of [kai, xemesis]) { c.rig.apply(pose()); c.world.updateMatrixWorld(); }
    const racket = (c: typeof kai) => new Matrix4().copy(c.rig.racket!.matrixWorld).elements;
    racket(xemesis).forEach((v, i) => expect(v).toBeCloseTo(racket(kai)[i]!, 6));
    const face = (c: typeof kai) => c.rig.racketFaceWorld(new Vector3());
    expect(face(xemesis).distanceTo(face(kai))).toBeLessThan(1e-6);
    xemesis.world.updateMatrixWorld();
    expect(face(xemesis).distanceTo(face(kai))).toBeLessThan(1e-6);
  });
  it.each(poses)('%s: bàn tay vẫn cầm cán vợt, bàn chân vẫn chạm sân', async (_, pose) => {
    const { rig, root, world } = await court(xemesisUrl), at = pose();
    at.rootOffset.y = 0; rig.apply(at); world.updateMatrixWorld();
    const grip = new Vector3().setFromMatrixPosition(rig.racket!.matrixWorld);
    const hand = rig.pivots.elbowR!.getObjectByName('Forearm_R')!;
    expect(drawn(hand).distanceToPoint(grip)).toBeLessThan(.01);
    expect(Math.min(drawn(rig.pivots.ankleL!).min.y, drawn(rig.pivots.ankleR!).min.y) - root.position.y).toBeCloseTo(0, 2);
  });
  it('thấp và đậm người hơn Kai; vẽ nhiều lần không co dần', async () => {
    const [kai, xemesis] = [await court(kaiUrl), await court(xemesisUrl)];
    for (const c of [kai, xemesis]) { c.root.rotation.y = 0; c.world.updateMatrixWorld(); }
    const size = (c: typeof kai, name: string) => drawn(c.root.getObjectByName(name)!).getSize(new Vector3());
    const top = (c: typeof kai) => drawn(c.root.getObjectByName('Head')!).max.y - c.root.position.y;
    expect(top(xemesis) / top(kai)).toBeLessThan(.93);
    expect(size(xemesis, 'Torso').z).toBeGreaterThan(size(kai, 'Torso').z * 1.2);
    const before = top(xemesis);
    for (let i = 0; i < 5; i++) xemesis.world.updateMatrixWorld();
    expect(top(xemesis)).toBeCloseTo(before, 9);
  });
});
