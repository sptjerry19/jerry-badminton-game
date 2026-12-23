import modelUrl from '../../public/models/athlete.glb?url&inline';
import type { Group } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { MatchRoom } from '../../server/MatchRoom';
import type { Side } from '../../src/game/types';
import { NetClient } from '../../src/net/NetClient';
import { BUTTON, PROTOCOL_VERSION, type Snapshot } from '../../src/net/Protocol';
import { motionStyles } from '../../src/player/MotionStyle';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

const SIDES = ['near', 'far'] as const;
let template: Group;
beforeAll(async () => {
  template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
});
const create = (characters?: Record<Side, 'kai' | 'mai' | 'jerry' | 'bona'>) => MatchRoom.create(template, { id: 'm', seed: 7, characters });

/** Two clients on a perfect link. */
function connect(room: MatchRoom) {
  const link = { clients: {} as Record<Side, NetClient>, got: { near: [] as Snapshot[], far: [] as Snapshot[] },
    join() {
      for (const side of SIDES) {
        link.got[side] = [];
        link.clients[side] = new NetClient({ match: room.rejoin(side), side, send: p => room.receive(side, JSON.parse(JSON.stringify(p))) });
      }
    },
    run(ticks: number) {
      for (let n = 0; n < ticks; n++) {
        for (const side of SIDES) link.clients[side].advance();
        for (const { side, snapshot } of room.step()) { link.got[side].push(snapshot); link.clients[side].receive(JSON.parse(JSON.stringify(snapshot))); }
      }
    } };
  link.join();
  return link;
}

it('takes both characters, on the one shared skeleton', async () => {
  const { match } = await create({ near: 'mai', far: 'bona' });
  expect(match.players.near.motion).toBe(motionStyles.mai);
  expect(match.players.far.motion).toBe(motionStyles.bona);
  expect(match.figures.near.rig.hand).toBe(-1);
  expect(match.figures.far.rig.hand).toBe(1);
});

it('a reloaded client continues from sequence 1 with the score, without old hits', async () => {
  const room = await create(), link = connect(room);
  link.run(60);
  link.clients.near.press('powerPressed');
  for (let n = 0; n < 40 && !room.log.some(e => e.type === 'rally'); n++) link.run(60);
  link.run(300);
  const called = room.log.filter(e => e.type === 'rally').length, at = room.tick, { pos } = room.match.players.near;
  expect(called).toBeGreaterThan(0);
  expect(room.log.length).toBeGreaterThan(called);
  link.clients.near.set({ moveX: 1, buttons: BUTTON.sprint }); link.run(5);
  const x = pos.x;

  link.join();
  expect(room.tick).toBe(at + 5);
  expect(pos.x).toBe(x);
  // NetClient cannot tell the age of events before its clock is known: drop what the first snapshot replays.
  link.run(1);
  for (const side of SIDES) link.clients[side].effects.length = 0;
  link.run(120);
  for (const side of SIDES) {
    const c = link.clients[side];
    expect(link.got[side][0].events.map(e => [e.id, e.type])).toEqual(Array.from({ length: called }, (_, n) => [n + 1, 'rally']));
    expect(c.rallies).toHaveLength(called);
    expect(c.effects).toEqual([]);
    expect(c.view()).toMatchObject({ score: room.score, rally: called });
    expect(c.latest!.events).toEqual([]);
  }
  const before = room.commandState('near').ack, from = pos.x;
  link.clients.near.set({ moveX: -1 }); link.run(60);
  expect(room.commandState('near').ack).toBeGreaterThan(before);
  expect(pos.x).toBeLessThan(from);
  expect(link.clients.near.player.pos.distanceTo(pos)).toBeLessThan(0.1);
  // Unacknowledged commands are repeated by design; nothing else may be refused.
  expect(Object.keys(room.rejected).filter(why => why !== 'duplicate')).toEqual([]);
});

it('packets of the replaced client change nothing', async () => {
  const room = await create(), old = room.rejoin('near'), now = room.rejoin('near');
  const packet = (match: string) => ({ v: PROTOCOL_VERSION, match, id: 1, event: 99, commands: [[1, 1, 0, 1, 0, 0, 0, 0, 0]] });
  room.receive('near', packet(old));
  expect(room.rejected).toEqual({ match: 1 });
  room.receive('near', packet(now));
  expect(room.commandState('near').waiting).toBe(1);
});
