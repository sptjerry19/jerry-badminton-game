import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import athleteUrl from '../public/models/athlete.glb?url&inline';
import { config } from '../src/game/GameConfig';
import { AnimationController } from '../src/player/AnimationController';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';
import { copyPose, createPose } from '../src/player/Pose';
import { locomotionPose, type LocoCtx } from '../src/player/poses/Locomotion';
import { rallyPose, swingPose } from '../src/player/poses/Swings';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';

const idle: LocoCtx = {
  localVel: new Vector3(), speed: 0, grounded: true, vy: 0, landingT: Infinity, time: 0, lunge: 'none',
};
const pose = (extra: Partial<LocoCtx>) => locomotionPose({ ...idle, ...extra }, createPose());

it('unweights, catches wide once per receive, then returns to ready', () => {
  const ready = pose({});
  const hop = pose({ receiveT: .035 });
  const plant = pose({ receiveT: .13 });
  expect(hop.rootOffset.y).toBeGreaterThan(ready.rootOffset.y);
  expect(plant.rootOffset.y).toBeLessThan(ready.rootOffset.y - .04);
  expect(plant.rot.legR.z).toBeGreaterThan(ready.rot.legR.z);
  expect(plant.rot.armL.z).toBeLessThan(ready.rot.armL.z);
  expect(pose({ receiveT: .4 })).toEqual(ready);
  expect(pose({ jumpLoad: .95 }).rootOffset.y).toBeLessThan(ready.rootOffset.y - .04);
});

it('switches knees on an overhead and keeps the new lead through the end of the swing', () => {
  const shown = createPose();
  const animation = new AnimationController({ apply: p => copyPose(p, shown) });
  const air = { ...idle, grounded: false };
  animation.update(.12, { ...air, vy: 3 }, null);
  expect(shown.rot.legL.x).toBeGreaterThan(shown.rot.legR.x);
  animation.update(.12, { ...air, overheadPhase: .75 }, null);
  const lead = shown.rot.legR.x;
  expect(lead).toBeGreaterThan(shown.rot.legL.x);
  animation.update(.12, { ...air, vy: -2 }, null);
  expect(shown.rot.legR.x).toBeCloseTo(lead);
  animation.update(.12, idle, null);
  animation.update(.12, { ...air, vy: 4 }, null);
  expect(shown.rot.legL.x).toBeGreaterThan(shown.rot.legR.x);
});

it('uses a compact net brush and a distinct slice after a common overhead preparation', () => {
  for (const bot of [false, true]) {
    const at = (shot: 'drop' | 'fastDrop' | 'clear' | 'netShot', t: number) => bot
      ? swingPose(shot === 'netShot' ? 'under' : 'overhead', 'fore', t, 0, new Vector3(), createPose(), 0, shot)
      : rallyPose(true, 'fore', shot, t, 0, new Vector3(.4, shot === 'netShot' ? .8 : 1.5, -.5), createPose());
    expect(at('fastDrop', .25)).toEqual(at('clear', .25));
    expect(at('fastDrop', .65).rot.wrist.y).toBeGreaterThan(at('drop', .65).rot.wrist.y + .25);
    expect(at('netShot', .75).rot.wrist.y).toBeGreaterThan(at('netShot', .5).rot.wrist.y + .3);
    expect(at('netShot', .75).rootOffset.y).toBeLessThan(-.09);
  }
});

it('braces with the free hand, tucks a knee and rises over a supporting shoe on the actual rig', async () => {
  const template = await parseSimulationTemplate(await (await fetch(athleteUrl)).arrayBuffer());
  const { root, rig } = await loadCharacter(template, ATHLETE_RIG_DEF);
  const { getUpTime, downShare } = config.dive;
  // Lowest vertex that a render would draw, after the bones have moved the skin.
  const floor = (joint: 'armL' | 'legL' | 'legR') => {
    let low = Infinity; const p = new Vector3();
    rig.pivots[joint].traverse(o => { if (o instanceof Mesh) for (let i = 0; i < o.geometry.getAttribute('position').count; i++) low = Math.min(low, o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).y); });
    return low;
  };
  const ankle = () => rig.pivots.ankleL!.getWorldPosition(new Vector3());
  rig.apply(pose({ lunge: 'down', actionT: 0 }));
  const rear = ankle().z;
  for (const t of [0, .25, .5, .75, 1]) {
    rig.apply(pose({ lunge: 'down', actionT: t*getUpTime*downShare }));
    root.updateMatrixWorld(true);
    expect(Math.abs(floor('armL'))).toBeLessThan(.01);
  }
  expect(ankle().z).toBeLessThan(rear - .3);
  for (let i = 0; i <= 24; i++) {
    rig.apply(pose({ lunge: 'getUp', actionT: i/24*getUpTime*(1-downShare) }));
    root.updateMatrixWorld(true);
    expect(Math.abs(floor('legL'))).toBeLessThan(.005);
    expect(floor('legR')).toBeGreaterThan(-.005);
    expect(floor('armL')).toBeGreaterThan(-.005);
  }
});
