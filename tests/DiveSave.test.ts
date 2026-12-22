import modelUrl from '../public/models/athlete.glb?url&inline';
import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { config } from '../src/game/GameConfig';
import { GameEvents } from '../src/game/GameEvents';
import { emptyIntent } from '../src/game/types';
import { AnimationController } from '../src/player/AnimationController';
import { BodyHitbox } from '../src/player/BodyHitbox';
import { loadCharacter } from '../src/player/CharacterLoader';
import { ATHLETE_RIG_DEF } from '../src/player/ChibiRig';
import { PlayerController } from '../src/player/PlayerController';
import { SwingSystem } from '../src/shots/SwingSystem';
import { ShuttleController, type BodyCapsule } from '../src/shuttle/ShuttleController';
import { predictLanding } from '../src/shuttle/ShuttlePhysics';

const model = fetch(modelUrl).then(r => r.arrayBuffer()).then(data => new GLTFLoader().parseAsync(data, ''));

it.each([
  ['left', -2.4, 3, 1.6, 0],
  ['diagonal', 1.8, 1, 1.6, 0],
  ['behind', 0, 5, 1.6, 0],
  ['short', -.65, 3, 1.1, 0],
  ['late', 0, .7, 1, 0],
  ['cross-court', -1.8, .45, 1.3, 6],
  ['fast', 1.9, .45, 1.1, 12],
] as const)('Q puts the actual strings under the cork for a %s save', async (_, x, z, height, vz) => {
  const { rig, root } = await loadCharacter((await model).scene, ATHLETE_RIG_DEF);
  const animation = new AnimationController(rig);
  const player = new PlayerController('kai', 'near');
  player.pos.set(0, 0, 3);
  const events = new GameEvents();
  const shuttle = new ShuttleController(events);
  shuttle.launch(new Vector3(x, height, z), new Vector3(0, -3, vz), 'far');
  const target = predictLanding(shuttle.state, config.shuttle)!;
  const swing = new SwingSystem(player, rig, events, () => 0.5);
  const body = new BodyHitbox('near');
  const input = emptyIntent();
  input.aim.set(0, 0, -4);
  const dt = config.physics.fixedDt;
  const dive = player.lungeDive;
  for (let tick = 0; tick < 65; tick++) {
    input.lungePressed = tick === 0;
    swing.update(dt, input, shuttle);
    player.step(dt, input, tick === 0 ? target : null);
    if (tick === 0) swing.startDive(input);
    root.position.copy(player.pos);
    root.rotation.y = player.facingYaw;
    animation.update(dt, {
      time: tick * dt, grounded: player.grounded, localVel: player.localVelocity(new Vector3()),
      speed: player.vel.length(), vy: player.vel.y, landingT: player.timeSinceLanding, lunge: dive.state,
      actionT: dive.elapsed, diveDuration: dive.duration, diveSetback: dive.setback,
    }, null);
    const capsules: BodyCapsule[] = [];
    body.capsules(player, capsules);
    swing.resolveContact(shuttle);
    shuttle.step(dt, capsules);
    events.flush();
  }
  const centre = rig.racket!.getObjectByName('RacketFrame')!.localToWorld(new Vector3(0, .365, 0));
  expect(centre.distanceTo(rig.racketFaceWorld(new Vector3()))).toBeLessThan(.00001);
  expect(centre.y).toBeGreaterThan(0);
  expect(centre.y).toBeLessThan(.15);
  expect(Math.hypot(centre.x - target.pos.x, centre.z - target.pos.z)).toBeLessThan(.015);
  expect(events.recent.filter(e => e.type === 'shuttleHit')).toHaveLength(1);
  expect(shuttle.lastHitter).toBe('near');
});
