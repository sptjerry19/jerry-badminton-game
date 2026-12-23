import modelUrl from '../../public/models/athlete.glb?url&inline';
import { Vector3, type Group } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { MatchRoom } from '../../server/MatchRoom';
import type { Side } from '../../src/game/types';
import { NetClient } from '../../src/net/NetClient';
import { motionStyles } from '../../src/player/MotionStyle';
import { feedIntent, homeYaw, seatSign } from '../../src/online/seatView';
import { emptyIntent } from '../../src/game/types';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

const SIDES = ['near', 'far'] as const;
/** One-way delay of the test link in ticks: 50 ms. */
const DELAY = 6;
let template: Group;
beforeAll(async () => {
  template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
});

/** One seat over a delayed link; heights of both ends are kept per server tick. */
async function table(side: Side) {
  const room = await MatchRoom.create(template, { id: 'm', seed: 7, characters: { near: 'jerry', far: 'jerry' } });
  const up: [number, unknown][] = [], down: [number, unknown][] = [], heights = { client: new Map<number, number>(), server: new Map<number, number>() };
  let now = 0;
  const client: NetClient = new NetClient({ match: room.rejoin(side), side, character: 'jerry', send: p => up.push([now + DELAY, JSON.parse(JSON.stringify(p))]) });
  const run = (ticks: number) => {
    for (let n = 0; n < ticks; n++) {
      now++;
      while (down[0]?.[0] <= now) client.receive(down.shift()![1] as never);
      client.advance();
      heights.client.set(client.tick, client.player.pos.y);
      while (up[0]?.[0] <= now) room.receive(side, up.shift()![1]);
      for (const out of room.step()) if (out.side === side) down.push([now + DELAY, JSON.parse(JSON.stringify(out.snapshot))]);
      heights.server.set(room.tick, room.match.players[side].pos.y);
    }
  };
  return { room, client, heights, run };
}

describe('own character', () => {
  it.each(SIDES)('is used for prediction on the %s side, with the old default without it', side => {
    const make = (character?: 'mai' | 'kai') => new NetClient({ match: 'm', side, character, send() {} }).player.motion;
    expect(make('mai')).toBe(motionStyles.mai);
    expect(make('kai')).toBe(motionStyles.kai);
    expect(make()).toBe(side === 'near' ? motionStyles.kai : motionStyles.mai);
  });
});

describe('Space + E', () => {
  it.each(SIDES)('waits on the ground and jumps at the same moment as the server from the %s side', async side => {
    const { room, client, heights, run } = await table(side), sign = seatSign(side), player = room.match.players[side];
    run(120);
    room.match.flow.onServeOutcome('served'); player.restrictTo(null); player.pos.set(0, 0, sign * 3);
    room.match.shuttle.launch(new Vector3(0, 6.2, sign * 2.6), new Vector3(0, 2, sign * .4), side === 'near' ? 'far' : 'near');
    run(20);
    client.press('jumpPressed'); client.press('smashPressed');
    run(200);
    expect(room.log.find(e => e.type === 'hit')).toMatchObject({ owner: side, shot: 'jumpSmash' });
    const takeoff = (h: Map<number, number>) => [...h].find(([, y]) => y > 0.01)![0];
    expect(Math.max(...heights.server.values())).toBeGreaterThan(0.5);
    // The jump comes well after the press, so jumping at once would be visible.
    expect(takeoff(heights.server)).toBeGreaterThan(120 + 20 + 40);
    expect(Math.abs(takeoff(heights.client) - takeoff(heights.server))).toBeLessThanOrEqual(3);
  });

  it.each(SIDES)('is an ordinary jump when there is nothing to smash (%s)', async side => {
    const { client, run } = await table(side);
    run(120);
    client.press('jumpPressed'); client.press('smashPressed');
    run(12);
    expect(client.player.pos.y).toBeGreaterThan(0);
  });
});

describe('steering through the wire', () => {
  /** Up is towards the net and left is the left of someone who faces it, on both sides. */
  it.each(SIDES)('up and left go the right way on the server for the %s player', async side => {
    const { room, client, run } = await table(side), sign = seatSign(side), player = room.match.players[side];
    run(120);
    room.match.flow.onServeOutcome('served'); player.restrictTo(null); player.pos.set(0, 0, sign * 4);
    run(20);
    const from = player.pos.clone(), i = { ...emptyIntent(), moveX: -1, moveY: 1, facingYaw: homeYaw(side) };
    i.aim.set(0, 0, -sign * 5);
    feedIntent(client, i);
    run(60);
    expect((player.pos.z - from.z) * sign).toBeLessThan(-0.3);
    expect((player.pos.x - from.x) * sign).toBeLessThan(-0.3);
    expect(client.player.pos.distanceTo(player.pos)).toBeLessThan(0.4);
  });
});
