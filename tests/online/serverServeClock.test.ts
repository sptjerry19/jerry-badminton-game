import modelUrl from '../../public/models/athlete.glb?url&inline';
import type { Group } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { MatchRoom } from '../../server/MatchRoom';
import { netConfig } from '../../src/net/NetConfig';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

const LIMIT = netConfig.server.serveLimitTicks;
let template: Group;
beforeAll(async () => {
  template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
});
const create = () => MatchRoom.create(template, { id: 'm', seed: 3 });
const run = (room: MatchRoom, ticks: number) => { for (let n = 0; n < ticks; n++) room.step(); };

it('serves for a player who holds the shuttle too long, and not before', async () => {
  const room = await create();
  run(room, LIMIT - 1);
  expect(room.match.shuttle.held).toBe(true);
  run(room, netConfig.tickRate * 2);
  expect(room.log[0]).toMatchObject({ type: 'hit', owner: 'near' });
});

it('gives a returning server the full time again', async () => {
  const room = await create();
  run(room, LIMIT - 1);
  room.rejoin('near');
  run(room, LIMIT - 1);
  expect(room.match.shuttle.held).toBe(true);
});

it('brings a match nobody plays to its end', async () => {
  const room = await create();
  for (let n = 0; n < 40 * LIMIT && room.winner === null; n++) room.step();
  expect(room.winner).not.toBeNull();
}, 60_000);
