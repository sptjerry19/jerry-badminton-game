import modelUrl from '../../public/models/athlete.glb?url&inline';
import { Vector3, type Group } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { MatchRoom } from '../../server/MatchRoom';
import type { Side } from '../../src/game/types';
import { BUTTON, PROTOCOL_VERSION } from '../../src/net/Protocol';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

let template: Group;
beforeAll(async () => {
  template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
});

/** One stroke from `side` at the same incoming flight, turned half a circle for the far court. */
async function stroke(side: Side, buttons: number, offset: Vector3) {
  const sign = side === 'near' ? 1 : -1, foe = side === 'near' ? 'far' : 'near';
  const room = await MatchRoom.create(template, { id: 'm', seed: 3, characters: { near: 'jerry', far: 'jerry' } });
  const match = room.rejoin(side), player = room.match.players[side], { flow, shuttle } = room.match;
  flow.onServeOutcome('served'); player.restrictTo(null);
  player.pos.set(0, 0, sign * 3);
  shuttle.launch(new Vector3(sign * offset.x, offset.y, sign * offset.z), new Vector3(0, -1, 0), foe);
  room.receive(side, { v: PROTOCOL_VERSION, match, id: 1, event: 0,
    commands: [[1, room.tick + 2, 0, 0, 0, 0, -sign * 5, side === 'near' ? 0 : Math.PI, buttons]] });
  for (let n = 0; n < 90; n++) room.step();
  return room.log.filter(e => e.type === 'hit').map(e => [e.owner === side, e.shot, e.grade]);
}

it.each([
  ['E smash', BUTTON.smashPressed, new Vector3(0, 3, 3)],
  ['assisted receive', BUTTON.softPressed | BUTTON.softReleased, new Vector3(0.95, 2.2, 3)],
])('%s works the same from both courts', async (_name, buttons, at) => {
  const near = await stroke('near', buttons, at);
  expect(near).toHaveLength(1);
  expect(await stroke('far', buttons, at)).toEqual(near);
});

it('tells the opponent nothing about an aim before the shuttle is struck', async () => {
  /** What the far player receives while the near one swings at a target, up to the contact. */
  const seen = async (aimX: number, aimZ: number) => {
    const room = await MatchRoom.create(template, { id: 'm', seed: 3 }), match = room.rejoin('near'), packets: string[] = [];
    room.match.flow.onServeOutcome('served'); room.match.players.near.restrictTo(null);
    room.match.players.near.pos.set(0, 0, 3);
    room.match.shuttle.launch(new Vector3(.4, 5, 2.8), new Vector3(0, -1, 0), 'far');
    room.receive('near', { v: PROTOCOL_VERSION, match, id: 1, event: 0,
      commands: [[1, room.tick + 2, 0, 0, 0, aimX, aimZ, 0, BUTTON.powerPressed | BUTTON.powerReleased]] });
    const struck = () => room.log.some(e => e.type === 'hit');
    for (let n = 0; n < 200 && !struck(); n++) {
      const sent = room.step().filter(o => o.side === 'far');
      if (!struck()) packets.push(...sent.map(o => JSON.stringify(o.snapshot)));
    }
    expect(struck()).toBe(true);
    expect(packets.some(p => p.includes('foeStroke'))).toBe(true);
    return packets;
  };
  expect(await seen(-2.4, -6)).toEqual(await seen(2.4, -2));
});
