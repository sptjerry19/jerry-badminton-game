import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import kaiUrl from '../public/models/athlete.glb?url&inline';
import maiUrl from '../public/models/roster/mai.glb?url&inline';
import { config } from '../src/game/GameConfig';
import { MatchRoster } from '../src/game/MatchRoster';
import { emptyIntent } from '../src/game/types';
import { motionStyles } from '../src/player/MotionStyle';
import { createPose } from '../src/player/Pose';
import { locomotionPose } from '../src/player/poses/Locomotion';
import { swingPose } from '../src/player/poses/Swings';
import { parseSimulationTemplate } from '../src/simulation/SimulationFigure';
import { HeadlessSingles } from '../src/simulation/HeadlessSingles';
import { advanceSimulationFigure } from '../src/simulation/AdvanceFigure';
import type { BodyCapsule } from '../src/shuttle/ShuttleController';

const [kai, mai] = await Promise.all([kaiUrl, maiUrl].map(async url =>
  parseSimulationTemplate(await (await fetch(url)).arrayBuffer())));
const dt = config.physics.fixedDt;
const swapped = new MatchRoster({
  seats: [
    { id: 's1', side: 'near', teamId: 'A', characterId: 'mai', displayName: 'Mai', inputSource: 'keyboard' },
    { id: 's2', side: 'far', teamId: 'B', characterId: 'kai', displayName: 'Kai', inputSource: 'bot' },
  ],
  viewerSeatId: 's1', localControllerSeatId: 's1',
});
const options = { seed: 1, difficulty: 'normal', points: 11 } as const;

it('mounts the racket on the selected forearm and samples the visible string bed', async () => {
  const match = await HeadlessSingles.create(kai, options, mai);
  const pose = swingPose('overhead', 'fore', .43, .5, new Vector3(), createPose(), 0, 'clear');
  const faces = [];
  for (const side of ['near', 'far'] as const) {
    const { rig, root } = match.figures[side];
    const left = side === 'far';
    expect(rig.pivots.wrist.parent).toBe(left ? rig.pivots.elbowL : rig.pivots.elbowR);
    expect(rig.racketArm).toBe(left ? rig.pivots.armL : rig.pivots.armR);
    rig.apply(pose);
    const face = rig.racketFaceWorld(new Vector3());
    const mesh = rig.racket!.getObjectByName('RacketFrame')!.localToWorld(new Vector3(0, .365, 0));
    expect(face.distanceTo(mesh)).toBeLessThan(.00001);
    faces.push(root.worldToLocal(face));
  }
  expect(faces[0].distanceTo(faces[1].multiply(new Vector3(-1, 1, 1)))).toBeLessThan(.00001);
});

it('varies the split beat, backswing and follow-through independently of handedness', () => {
  const split = (motion: typeof motionStyles.kai) => locomotionPose({ motion, receiveT: .21,
    localVel: new Vector3(), grounded: true, speed: 0, vy: 0, landingT: Infinity, time: 0,
    lunge: 'none' }, createPose());
  const stroke = (motion: typeof motionStyles.kai, t: number) =>
    swingPose('overhead', 'fore', t, .9, new Vector3(), createPose(), 0, 'halfSmash', motion);
  expect(split(motionStyles.mai).rootOffset.y).toBeLessThan(split(motionStyles.kai).rootOffset.y);
  for (const t of [.25, .75]) {
    expect(Math.abs(stroke(motionStyles.mai, t).rot.torso.y))
      .toBeGreaterThan(Math.abs(stroke(motionStyles.kai, t).rot.torso.y) + .15);
  }
});

it.each(['serveShort', 'serveLong'] as const)('keeps Mai left-handed when serving %s on the near side', async shot => {
  const m = await HeadlessSingles.create(mai, { ...options, roster: swapped }, kai);
  m.start();
  m.step(dt);
  expect(m.shuttle.state.pos.x).toBeGreaterThan(m.players.near.pos.x);
  expect(m.figures.far.rig.hand).toBe(1);
  const click = emptyIntent();
  click.powerPressed = true;
  click.aim.set(-1.3, 0, shot === 'serveShort' ? -2.65 : -5);
  const hits: string[] = [];
  m.events.on('shuttleHit', e => hits.push(e.shot));
  m.step(dt, { near: click });
  for (let i = 0; i < 120 && !hits.length; i++) m.step(dt);
  expect(hits).toEqual([shot]);
});

it.each(['fore', 'back', 'dive'])('returns a real cork with Mai on the near side (%s)', async action => {
  const m = await HeadlessSingles.create(mai, { ...options, roster: swapped }, kai);
  const { shuttle, players, figures } = m, pl = players.near, f = figures.near;
  const dive = action === 'dive';
  shuttle.launch(new Vector3(dive ? -2.4 : action === 'fore' ? -.42 : .42,
    dive ? 1.6 : .54, dive ? 3 : 2.5), new Vector3(0, dive ? -3 : 0, 0), 'far');
  for (let i = 0; i < 65 && shuttle.lastHitter === 'far'; i++) {
    const input = emptyIntent(), bodies: BodyCapsule[] = [];
    input.aim.set(0, 0, -4);
    input.lungePressed = dive && i === 0;
    input.softPressed = input.softReleased = !dive && i === 1;
    advanceSimulationFigure(pl, f, input, { dt, time: i*dt, reactionTime: 0, rallyWinner: null,
      server: null, waiting: false, bot: false, assist: false, shuttle, bodies });
    f.swing.resolveContact(shuttle);
    shuttle.step(dt, bodies);
    m.events.flush();
  }
  expect(shuttle.lastHitter).toBe('near');
  if (!dive) expect(f.swing.hand).toBe(action);
});
