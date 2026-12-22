import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { config } from '../../src/game/GameConfig';
import { GameEvents } from '../../src/game/GameEvents';
import { GameLoop } from '../../src/game/GameLoop';
import { other, type Side } from '../../src/game/types';
import { MatchFlow } from '../../src/match/MatchFlow';
import { MatchRules } from '../../src/match/MatchRules';
import { RallyReferee } from '../../src/match/RallyReferee';
import { ShuttleController } from '../../src/shuttle/ShuttleController';
import { gradeTiming } from '../../src/shots/ShotTable';
import { formatGrade, formatMiss } from '../../src/ui/HUD';

function match(points: 11 | 21 = 21, server: Side = 'near') {
  const events = new GameEvents();
  const rules = new MatchRules(points, server);
  const flow = new MatchFlow(rules, new RallyReferee(), events);
  flow.beginServe();
  events.flush();
  return { events, rules, flow };
}

describe('A03-02 · Biên đơn và giao chéo', () => {
  const r = config.shuttle.corkRadius;
  for (const server of ['near', 'far'] as const) {
    const sign = server === 'near' ? 1 : -1;
    for (const delta of [0, .001]) {
      it(`giao từ ${server}, vượt giới hạn ${delta} m`, () => {
        const { flow } = match(21, server);
        flow.onServeOutcome('served');
        flow.onLanded(new Vector3(-sign, 0, -sign * (1.98 - r - delta)), server);
        expect(flow.lastResult).toMatchObject(delta
          ? { call: 'serveFault', winner: other(server) } : { call: 'in', winner: server });
      });
      it(`trả về ${server}, vượt biên dọc ${delta} m`, () => {
        const { flow } = match(21, server);
        flow.onServeOutcome('served');
        flow.onHit(other(server), 'drive', 20, 'good', 30);
        flow.onLanded(new Vector3(sign * (2.59 + r + delta), 0, sign * 3), other(server));
        expect(flow.lastResult).toMatchObject(delta
          ? { call: 'out', winner: server } : { call: 'in', winner: other(server) });
      });
    }
  }
});

describe('A03-03 · Từ 0–0 đến điểm trần', () => {
  for (const target of [11, 21] as const) {
    it.each(['near','far'] as const)(`ván ${target} điểm, %s thắng`, winner => {
      const { flow, events, rules } = match(target);
      const cap = target === 11 ? 15 : 30;
      let intervals = 0;
      function rally(side: Side) {
        expect(flow.state).toBe('serving');
        flow.onServeOutcome('served');
        flow.onBody(other(side));
        // A later floor event from the same flight must not award another point.
        flow.onLanded(new Vector3(0, 0, -3), 'near');
        flow.update(config.match.resetDelay);
        if (flow.state === 'interval') {
          intervals++;
          flow.skipInterval();
        }
        events.flush();
        expect(rules.server).toBe(side);
        expect(rules.serviceCourt()).toBe(rules.score[side] % 2 ? 'left' : 'right');
      }
      for (let i = 1; i < cap; i++) {
        rally('near');
        rally('far');
        expect(rules.score).toEqual({ near: i, far: i });
        expect(rules.winner()).toBeNull();
      }
      rally(winner);
      flow.update(5);
      events.flush();
      expect(intervals).toBe(target === 21 ? 1 : 0);
      expect(rules.score[winner]).toBe(cap);
      expect(rules.score[other(winner)]).toBe(cap - 1);
      expect(rules.winner()).toBe(winner);
      expect(flow.state).toBe('gameOver');
      expect(events.recent.filter(e => e.type === 'rallyEnded')).toHaveLength(2 * cap - 1);
      expect(events.recent.filter(e => e.type === 'gameOver')).toHaveLength(1);
      expect(events.recent.at(-1)?.type).toBe('gameOver');
    });
  }
});

it.each([
  ['net', 'near'], ['in', 'far'], ['body', 'far'], ['outOfHall', 'near'],
] as const)('A03-04 · %s chỉ chốt một điểm', (call, winner) => {
  const { flow, events, rules } = match();
  flow.onServeOutcome('served');
  flow.onHit('far', 'clear', 23, 'perfect', 0);
  if (call === 'body') flow.onBody('near');
  else if (call === 'outOfHall') flow.onOutOfHall();
  else {
    flow.onNet();
    expect(flow.state).toBe('rally');
    flow.onLanded(new Vector3(1, 0, call === 'net' ? -.1 : 2), 'far');
  }
  flow.onLanded(new Vector3(0, 0, 2), 'far');
  events.flush();
  expect(flow.lastResult).toMatchObject({ call, winner });
  expect(events.recent.filter(e => e.type === 'rallyEnded')).toHaveLength(1);
  expect(rules.score[winner]).toBe(1);
  expect(rules.score[other(winner)]).toBe(0);
});

it('A03-07 · giữ đúng dấu và ngưỡng khi chuyển điểm nhịp sang lời nhắc', () => {
  for (const sign of [-1, 1]) {
    for (const ms of [0, 24, 25, 26, 54, 55, 56]) {
      const error = sign * ms;
      const label = ms <= 25 ? 'HOÀN HẢO' : ms <= 55 ? 'TỐT' : sign < 0 ? 'SỚM 56ms' : 'MUỘN 56ms';
      expect(formatGrade(gradeTiming(error), error)).toBe(label);
    }
  }
  expect(formatMiss()).toBe('TRƯỢT');
});

it('A05-02 · cùng lần chạm sàn ở 30, 60 và 144 FPS', () => {
  function run(fps: number) {
    const events = new GameEvents();
    const shuttle = new ShuttleController(events);
    const land = vi.fn();
    let tick = 0;
    events.on('shuttleLanded', e => land(tick, e.pos.clone(), e.lastHitter));
    const loop = new GameLoop({
      fixedDt: () => config.physics.fixedDt, maxFrameDt: () => config.physics.maxFrameDt,
      step: dt => { tick++; shuttle.step(dt, []); events.flush(); }, render: () => {},
    });
    shuttle.launch(new Vector3(0, 2, .5), new Vector3(0, 0, -20), 'near');
    for (let f = 0; f < fps * 2; f++) loop.advance(1 / fps);
    expect(tick).toBe(240);
    expect(land).toHaveBeenCalledTimes(1);
    const [at, pos, hitter] = land.mock.calls[0];
    expect(hitter).toBe('near');
    expect(pos.z).toBeLessThan(0);
    return { at, pos };
  }
  const base = run(60);
  for (const fps of [30, 144]) {
    const current = run(fps);
    expect(current.at).toBe(base.at);
    expect(current.pos.distanceTo(base.pos)).toBeLessThan(.001);
  }
});
