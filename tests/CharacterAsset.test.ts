import modelUrl from '../assets/reference-models/naruto.glb?url&inline';
import athleteUrl from '../public/models/athlete.glb?url&inline';
import bonaUrl from '../public/models/roster/bona.glb?url&inline';
import jerryUrl from '../public/models/roster/jerry.glb?url&inline';
import maiUrl from '../public/models/roster/mai.glb?url&inline';
import { expect, it } from 'vitest';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF, KAI_RIG_DEF } from '../src/player/ChibiRig';
import { createPose } from '../src/player/Pose';
import { locomotionPose } from '../src/player/poses/Locomotion';
import { rallyPose } from '../src/player/poses/Swings';
import { defaultOutfit, type Outfit } from '../src/wardrobe/WardrobeCatalog';
import { WardrobeLook } from '../src/wardrobe/WardrobeLook';

it('keeps the slim athlete grounded, the grip in the palm and the teams distinct', async () => {
  const data = await (await fetch(athleteUrl)).arrayBuffer();
  const { scene } = await new GLTFLoader().parseAsync(data, '');
  const near = await loadCharacter(scene, ATHLETE_RIG_DEF);
  const far = await loadCharacter(scene, ATHLETE_RIG_DEF, { Jacket: 0xff6824 });
  const { rig, root } = near;
  root.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(root.getObjectByName('Head')!);
  expect(bounds.getSize(new Vector3()).y).toBeLessThan(.3);
  expect(new Box3().setFromObject(root).min.y).toBeCloseTo(0, 5);
  const shirt = (obj: typeof root) =>
    (obj.getObjectByName('Torso')!.children.find(m => m instanceof Mesh && m.material.name === 'Jacket') as Mesh).material as MeshStandardMaterial;
  expect( shirt(root).color.b ).toBeGreaterThan( shirt(root).color.r );
  expect( shirt(far.root).color.r ).toBeGreaterThan( shirt(far.root).color.b );
  const pose = createPose();
  pose.rot.armR.x = 2.2;
  expect(rig.pivots.wrist.parent).toBe(rig.pivots.elbowR);
  expect(root.getObjectByName('Forearm_R')!.parent).toBe(rig.pivots.elbowR);
  pose.rot.elbowR.x = 1.45;
  pose.rot.wrist.z = -1.6;
  rig.apply(pose);
  const origin = (obj: typeof rig.pivots.wrist) => obj.getWorldPosition(new Vector3());
  expect(origin(rig.racket!).distanceTo(origin(rig.pivots.wrist))).toBeLessThan(1e-5);
  const centre = rig.racket!.getObjectByName('RacketFrame')!.localToWorld(new Vector3(0, .365, 0));
  expect(centre.distanceTo(rig.racketFaceWorld(new Vector3()))).toBeLessThan(1e-5);
});

it('plants each supporting shoe in world space and bends the other knee in flight', async () => {
  const data = await (await fetch(athleteUrl)).arrayBuffer();
  const { scene } = await new GLTFLoader().parseAsync(data, '');
  const { root, rig } = await loadCharacter(scene, ATHLETE_RIG_DEF);
  const pose = createPose();
  const shoe = root.getObjectByName('Shoe_L')!;
  expect(shoe.parent).toBe(rig.pivots.ankleL);
  expect(shoe.parent!.parent).toBe(rig.pivots.kneeL);
  for (const localVel of [new Vector3(0,0,-4), new Vector3(0,0,3), new Vector3(0,0,-5.8),
    new Vector3(-4,0,0), new Vector3(4,0,0), new Vector3(-3,0,-4),
    new Vector3(3.8,0,-3.82), new Vector3(2.8,0,-2.82)]) {
    const planted = new Vector3();
    const endSupport = Math.abs(localVel.x) > Math.abs(localVel.z) ? .32 : .55;
    for (const distance of [0, .07, .16, .24, endSupport]) {
      root.position.copy(localVel).setLength(distance);
      rig.apply(locomotionPose({ localVel, speed: localVel.length(), distance, grounded: true,
        vy: 0, landingT: Infinity, time: 0, lunge: 'none' }, pose));
      root.updateMatrixWorld(true);
      const pos = rig.pivots.ankleL!.getWorldPosition(new Vector3());
      if (distance === 0) planted.copy(pos);
      expect(pos.distanceTo(planted)).toBeLessThan(.001);
      expect(new Box3().setFromObject(shoe).min.y).toBeCloseTo(0, 5);
      if (distance === .24) expect(pose.rot.kneeR.x).toBeLessThan(pose.rot.kneeL.x);
    }
  }
  root.position.setScalar(0);
  for (const shot of ['netShot', 'lift'] as const) {
    const rear = new Vector3();
    for (const t of [0, .25, .5, .75, 1]) {
      rig.apply(rallyPose(shot === 'netShot', 'fore', shot, t, 0, new Vector3(.42,.75,-.5), pose));
      const pos = rig.pivots.ankleL!.getWorldPosition(new Vector3());
      if (t === 0) rear.copy(pos);
      expect(pos.distanceTo(rear)).toBeLessThan(.001);
    }
  }
});

it('loads both jerseys with shared geometry, independent poses and the original racket reach', async () => {
  const data = await (await fetch(modelUrl)).arrayBuffer();
  const { scene } = await new GLTFLoader().parseAsync(data, '');
  const near = await loadCharacter(scene, KAI_RIG_DEF);
  const far = await loadCharacter(scene, KAI_RIG_DEF, { Jacket: 0x2584ff });
  const jersey = (root: typeof near.root) => {
    const pieces: Mesh[] = [];
    root.traverse(node => {
      if (node instanceof Mesh && node.material.name === 'Jacket') pieces.push(node);
    });
    expect(pieces).toHaveLength(3);
    return pieces[0];
  };
  const orange = jersey(near.root), blue = jersey(far.root);
  expect(orange.geometry).toBe(blue.geometry);
  const a = (orange.material as MeshStandardMaterial).color;
  const b = (blue.material as MeshStandardMaterial).color;
  expect(a.r).toBeGreaterThan(a.b);
  expect(b.b).toBeGreaterThan(b.r);
  for (const [joint, pivot] of Object.entries(near.rig.pivots)) {
    if (joint !== 'root') expect(pivot.children.some(c => !c.name.startsWith('pivot_'))).toBe(true);
  }
  const pose = createPose();
  pose.rot.armR.x = 1.2;
  near.rig.apply(pose);
  expect(far.rig.pivots.armR.rotation.x).toBe(0);
  expect(near.rig.racketFaceLocal.distanceTo(new Vector3(-.197989, .273920, .03))).toBeLessThan(.00001);
  const centre = near.rig.racket!.getObjectByName('RacketFrame')!.localToWorld(new Vector3(0, .365, 0));
  expect(near.rig.racketFaceWorld(new Vector3()).distanceTo(centre)).toBeLessThan(.00001);
});

it('B08-03 · bốn nhân vật mặc cùng một bộ đồ như nhau, đổi đồ không đụng tới đầu', async () => {
  const worn = async (url: string) => {
    const { scene } = await new GLTFLoader().parseAsync(await (await fetch(url)).arrayBuffer(), '');
    const { root } = await loadCharacter(scene, ATHLETE_RIG_DEF), look = new WardrobeLook(root);
    expect(look.ready).toBe(true);
    const skin = (name: string) => { const parts: unknown[] = []; root.getObjectByName(name)!.traverse(o => {
      if (o instanceof Mesh) parts.push((o.material as MeshStandardMaterial).color.getHex(), Array.from(o.geometry.getAttribute('color')?.array ?? []).slice(0, 60)); }); return parts; };
    const head = skin('Head'), before = skin('Shoe_L');
    look.apply({ racket: 'racket-b', shoes: 'shoes-b', pants: 'pants-b', shirt: 'shirt-b' } as Outfit);
    expect(skin('Head')).toEqual(head); expect(skin('Shoe_L')).not.toEqual(before);
    return ['Torso', 'ShortsHip', 'Shoe_L', 'Shoe_R', 'RacketFrame'].map(name => name === 'Torso'
      ? (root.getObjectByName(name)!.children.find(m => m instanceof Mesh && m.material.name === 'Jacket') as Mesh<never, MeshStandardMaterial>).material.color.getHex() : skin(name));
  };
  const kai = await worn(athleteUrl);
  for (const url of [bonaUrl, jerryUrl, maiUrl]) expect(await worn(url)).toEqual(kai);
});

it('F05-01 băng tay ở tay cầm vợt, băng đầu, hai tất trên cả bốn nhân vật; da không đổi màu, tháo ra thì trở lại như cũ', async () => {
  for (const [url, hand] of [[athleteUrl, 1], [bonaUrl, 1], [jerryUrl, 1], [maiUrl, -1]] as const) {
    const { scene } = await new GLTFLoader().parseAsync(await (await fetch(url)).arrayBuffer(), '');
    const { root } = await loadCharacter(scene, ATHLETE_RIG_DEF, undefined, hand), look = new WardrobeLook(root);
    const colors = (name: string) => { const out: number[][] = []; root.getObjectByName(name)!.traverse(o => {
      const c = o instanceof Mesh && o.geometry.getAttribute('color'); if (c && !o.name.startsWith('Racket')) for (let i = 0; i < c.count; i++) out.push([c.getX(i), c.getY(i), c.getZ(i)]); }); return out; };
    const parts = ['Forearm_L', 'Forearm_R', 'Shin_L', 'Shin_R'], count = () => { let n = 0; root.traverse(o => { if (o instanceof Mesh) n++; }); return n; };
    look.apply(defaultOutfit());
    const before = parts.map(colors), meshes = count();
    look.apply({ ...defaultOutfit(), wristband: 'wristband-b', headband: 'headband-b', socks: 'socks-b' });
    // One more draw call for the headband; the others colour what is there.
    expect(count()).toBe(meshes + 1);
    const changed = parts.map((name, n) => { const now = colors(name); return before[n]!.filter((c, i) => c.some((v, k) => Math.abs(v - now[i]![k]!) > .01)); });
    expect(changed.map(c => c.length > 0)).toEqual([hand === -1, hand === 1, true, true]);
    // Skin is warm: much more red than blue.
    for (const c of changed.flat()) expect(c[2]).toBeGreaterThan(c[0]! * .6);
    const band = root.getObjectByName('Headband')!;
    expect(band.parent!.name).toBe('pivot_head');
    look.apply(defaultOutfit());
    expect([count(), parts.map(colors)]).toEqual([meshes, before]);
    look.apply({ ...defaultOutfit(), headband: 'headband-c' }); look.dispose();
    expect(count()).toBe(meshes);
  }
});
