import modelUrl from '../../public/models/athlete.glb?url&inline';
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { MatchRoom } from '../../server/MatchRoom';
import { config } from '../../src/game/GameConfig';
import { NetClient } from '../../src/net/NetClient';
import { predictLanding } from '../../src/shuttle/ShuttlePhysics';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

const SIDES = ['near', 'far'] as const;

/** Where a save lands that began aiming left, with the aim moved to `later` while the player is in the air. */
async function save(later: number): Promise<number> {
  const template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
  const room = await MatchRoom.create(template, { id: 'm', seed: 7 });
  const clients = Object.fromEntries(SIDES.map(side => [side, new NetClient({ match: room.rejoin(side), side, send: p => room.receive(side, JSON.parse(JSON.stringify(p))) })])) as Record<typeof SIDES[number], NetClient>;
  const run = (ticks: number, until = () => false) => {
    for (let n = 0; n < ticks && !until(); n++) {
      for (const side of SIDES) clients[side].advance();
      for (const { side, snapshot } of room.step()) clients[side].receive(JSON.parse(JSON.stringify(snapshot)));
    }
  };
  const { match } = room, { shuttle } = match, me = match.players.near;
  run(60); clients.near.press('powerPressed'); run(240, () => match.flow.state === 'rally');
  expect(match.flow.state).toBe('rally');
  // The opponent's ball drops two metres to the side.
  shuttle.launch(new Vector3(me.pos.x - 2.2, 1.7, me.pos.z), new Vector3(0, -3, 0), 'far');
  clients.near.set({ aimX: -2, aimZ: -5 }); clients.near.press('lungePressed'); run(12);
  expect(me.lungeDive.state).toBe('dive');
  clients.near.set({ aimX: later, aimZ: -5 });
  run(80, () => shuttle.lastHitter === 'near');
  expect(shuttle.lastHitter).toBe('near');
  return predictLanding(shuttle.state, config.shuttle)!.pos.x;
}

it('sends an online save to where the player aims during the dive, not where the dive began', async () => {
  const [left, right] = await Promise.all([save(-2), save(2)]);
  expect(left).toBeLessThan(-1); expect(right - left).toBeGreaterThan(3);
});
