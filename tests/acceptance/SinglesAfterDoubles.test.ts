import modelUrl from '../../public/models/athlete.glb?url&inline';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/game/GameConfig';
import { other, type ShotType, type Side } from '../../src/game/types';
import { solveByApex } from '../../src/shots/ShotSolver';
import { HeadlessSingles } from '../../src/simulation/HeadlessSingles';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';
import { A1, B1, doubles, hit, openRally, place, SEATS } from './doublesMatch';

const FAR_AWAY = new Vector3(-20, 0, 0);
/** A whole match of two against two in this process, before anything below runs. */
const finished = await doubles();
for (let n = 0; n < 120 * 1800 && finished.stage === 'play'; n++) finished.step();

/** Beside the court at |z| = 4 m: outside in singles, inside in doubles. */
const strip = (side: Side, sign: number) => new Vector3(sign * 2.8, 0, side === 'near' ? -4 : 4);
/** A singles match in which `side` has just hit to that point and nobody is near enough to touch it. */
async function singlesShot(side: Side, sign: number) {
  const template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]!), c => c.charCodeAt(0)).buffer);
  const match = await HeadlessSingles.create(template, { seed: 42, points: 11, difficulty: 'normal' }), { shuttle, events, flow } = match;
  const send = (by: Side, shot: ShotType, to: Vector3) => {
    const from = new Vector3(0, 1.4, by === 'near' ? 4 : -4), vel = solveByApex(from, to, 4, config.shuttle, new Vector3());
    shuttle.launch(from, vel, by);
    events.emit('shuttleHit', { owner: by, pos: from, speed: vel.length(), shot, grade: 'good', errorMs: 0 }); events.flush();
  };
  match.start();
  const { server } = flow.rules, middle = (by: Side) => new Vector3(0, 0, by === 'near' ? -5 : 5);
  flow.onServeOutcome('served');
  send(server, 'serveLong', middle(server));
  if (side === server) send(other(server), 'clear', middle(other(server)));
  send(side, 'clear', strip(side, sign));
  for (let n = 0; n < 600 && !flow.lastResult; n++) { for (const s of ['near', 'far'] as const) match.players[s].pos.copy(FAR_AWAY); match.step(config.physics.fixedDt); }
  return match;
}

describe('E05-05 · đánh đơn ngay sau trận đôi', () => {
  it('E05-05: trận đôi trước đó đã xong', () => {
    expect(finished.stage).toBe('result');
    expect(Math.max(finished.rules.score.near, finished.rules.score.far)).toBeGreaterThanOrEqual(11);
  });
  it.each([['near', 1], ['near', -1], ['far', 1], ['far', -1]] as const)('E05-05: %s đánh tới x = %i × 2,80 m, |z| = 4 m là ra ngoài trong đơn và trong sân ở đôi', async (side, sign) => {
    expect((await singlesShot(side, sign)).flow.lastResult).toMatchObject({ call: 'out', winner: other(side) });
    const d = await doubles();
    openRally(d, side);
    for (const id of SEATS) place(d, id, FAR_AWAY.x, 0);
    const to = strip(side, sign);
    hit(d, side === 'near' ? A1 : B1, 'clear', new Vector3(0, 1.4, side === 'near' ? 4 : -4), to.x, to.z, 4);
    for (let n = 0; n < 600 && !d.flow.lastResult; n++) { for (const s of d.seats) s.player.pos.copy(FAR_AWAY); d.step(); }
    expect(d.flow.lastResult).toMatchObject({ call: 'in', winner: side });
  }, 30_000);
  it('E05-05: đơn chỉ có hai người và dùng ô giao đơn: giao dài tới |z| = 6,5 m tốt trong đơn, lỗi ở đôi', async () => {
    const match = await singlesShot('near', 1);
    expect(Object.keys(match.players)).toEqual(['near', 'far']);
    expect(match.shuttle.lastHitterSeat ?? null).toBeNull();
    for (let n = 0; n < 1200 && match.flow.state !== 'serving'; n++) match.step(config.physics.fixedDt);
    const pair = await doubles();
    for (const [flow, call] of [[match.flow, 'in'], [pair.flow, 'serveFault']] as const) {
      const { server } = flow.rules, box = flow.rules.receiverBox();
      flow.onServeOutcome('served');
      flow.onLanded(new Vector3((box.minX + box.maxX) / 2, 0, server === 'near' ? -6.5 : 6.5), server);
      expect(flow.lastResult).toMatchObject({ call });
    }
  });
});

// The Academy's own passing and failing samples, run once more in the process that has just played doubles.
describe('E05-05 · 12 bài Học viện sau trận đôi', async () => {
  await import('./AcademyLessons.test');
  await import('./AcademyLessons7to12.test');
});
