import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { inBox, inDoubles, inSingles } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import { MatchRoster, type MatchSeat } from '../../src/game/MatchRoster';
import { other, type SeatId, type Side, type TeamId } from '../../src/game/types';
import { DoublesRules } from '../../src/match/DoublesRules';
import { MatchFlow } from '../../src/match/MatchFlow';
import { RallyReferee } from '../../src/match/RallyReferee';

const A1 = 's1', A2 = 's2', B1 = 's3', B2 = 's4';
const seat = (id: SeatId, teamId: TeamId, side: Side): MatchSeat =>
  ({ id, teamId, side, characterId: 'kai', displayName: id, inputSource: 'bot' });
const roster = new MatchRoster({
  seats: [seat(A1, 'A', 'near'), seat(A2, 'A', 'near'), seat(B1, 'B', 'far'), seat(B2, 'B', 'far')],
  localControllerSeatId: null, viewerSeatId: null,
});
function match(server: SeatId = A1, receiver: SeatId = B1) {
  const rules = new DoublesRules(21, roster, server, receiver);
  const emit = vi.fn();
  const flow = new MatchFlow(rules, new RallyReferee(), { emit }, roster);
  return { rules, emit, flow };
}
/** Who serves to whom, from which court, at what score. */
const service = (r: DoublesRules) =>
  [r.score.near, r.score.far, r.serverSeat(), r.serviceCourt(), r.receiverSeat()];
const courts = (r: DoublesRules) => [A1, A2, B1, B2].map(id => r.courtOf(id as SeatId));

describe('E01-01 · Giữ quyền giao và đổi ô theo điểm', () => {
  it('E01-01 người giao giữ quyền và đổi ô, bên nhận đứng yên', () => {
    const { rules } = match();
    expect(service(rules)).toEqual([0, 0, A1, 'right', B1]);
    expect(courts(rules)).toEqual(['right', 'left', 'right', 'left']);
    rules.awardRally('near');
    expect(service(rules)).toEqual([1, 0, A1, 'left', B2]);
    expect(courts(rules)).toEqual(['left', 'right', 'right', 'left']);
    rules.awardRally('near');
    expect(service(rules)).toEqual([2, 0, A1, 'right', B1]);
    expect(courts(rules)).toEqual(['right', 'left', 'right', 'left']);
  });
  it('E01-01 từ chối đội hình hoặc cặp giao/nhận không hợp lệ', () => {
    expect(() => match(A1, A2)).toThrow();
    const singles = new MatchRoster({ seats: [roster.seats[0], roster.seats[2]], localControllerSeatId: null, viewerSeatId: null });
    expect(() => new DoublesRules(21, singles, A1, B1)).toThrow();
  });
  it('E01-01 pha thắng sau khi ván kết thúc không đổi ô', () => {
    const { rules } = match();
    for (let i = 0; i < 21; i++) rules.awardRally('near');
    const before = courts(rules);
    rules.awardRally('near');
    expect(rules.score.near).toBe(21);
    expect(courts(rules)).toEqual(before);
  });
});

describe('E01-02 · Đổi quyền giao luân phiên đủ bốn người', () => {
  it('E01-02 lần lượt B2, A2, B1, A1 và không đổi ô', () => {
    const { rules } = match();
    const start = courts(rules);
    const expected = [
      ['far', [0, 1, B2, 'left', A2]], ['near', [1, 1, A2, 'left', B2]],
      ['far', [1, 2, B1, 'right', A1]], ['near', [2, 2, A1, 'right', B1]],
    ] as const;
    for (const [winner, next] of expected) {
      rules.awardRally(winner);
      expect(service(rules)).toEqual(next);
      expect(courts(rules)).toEqual(start);
    }
  });
});

describe('E01-03 · Sai người nhận giao và quyền đón trong pha', () => {
  it('E01-03 B2 đánh quả giao: một lỗi, A dẫn 1–0, không tính cú trả', () => {
    const { rules, emit, flow } = match();
    flow.onServeOutcome('served');
    flow.onHit('far', 'clear', 20, 'good', 0, B2);
    flow.onLanded(new Vector3(0, 0, 3), 'far'); // the dead shuttle must not score again
    expect(flow.lastResult).toEqual({ winner: 'near', call: 'serveFault', fault: 'wrongReceiver' });
    expect(rules.score).toEqual({ near: 1, far: 0 });
    expect(flow.stats.errors.far).toBe(1);
    expect(emit.mock.calls.filter(([k]) => k === 'seatHit')).toHaveLength(0);
    expect(emit.mock.calls.filter(([k]) => k === 'rallyEnded')).toHaveLength(1);
  });
  it('E01-03 sau khi B1 đỡ đúng, A2 rồi B2 đều được đánh', () => {
    const { rules, emit, flow } = match();
    flow.onServeOutcome('served');
    flow.onHit('far', 'clear', 20, 'good', 0, B1);
    flow.onHit('near', 'clear', 20, 'good', 0, A2);
    flow.onHit('far', 'clear', 20, 'good', 0, B2);
    expect(flow.state).toBe('rally');
    expect(rules.score).toEqual({ near: 0, far: 0 });
    expect(emit.mock.calls.filter(([k]) => k === 'seatHit').map(([, d]) => d.seatId)).toEqual([B1, A2, B2]);
  });
});

describe('E01-04 · Biên dọc đôi rộng hơn đơn ở hai phía', () => {
  it.each(['near', 'far'] as const)('E01-04 biên dọc phía %s', side => {
    const z = side === 'near' ? 4 : -4;
    const check = (x: number) => [inDoubles(x, z, side), inSingles(x, z, side)];
    for (const sign of [1, -1]) {
      expect(check(sign * 2.80)).toEqual([true, false]);
      expect(check(sign * 3.05)).toEqual([true, false]);
      expect(check(sign * 3.051)).toEqual([false, false]);
      expect(check(sign * 2.59)).toEqual([true, true]);
    }
  });
});

describe('E01-05 · Vạch giao dài và biên cuối sân đôi', () => {
  // The case is specified with zero margin; the referee normally allows the cork radius.
  const cork = config.shuttle.corkRadius;
  beforeEach(() => { config.shuttle.corkRadius = 0; });
  afterEach(() => { config.shuttle.corkRadius = cork; });

  for (const server of ['near', 'far'] as const) {
    const sign = server === 'near' ? 1 : -1;
    const start = () => {
      const m = server === 'near' ? match(A1, B1) : match(B1, A1);
      m.flow.onServeOutcome('served');
      return m;
    };
    it.each([[1.979, false], [1.98, true], [5.94, true], [5.941, false], [6.70, false]] as const)(
      `E01-05 giao từ ${server}, |z| = %d, trong ô: %s`, (z, good) => {
        const { flow } = start();
        flow.onLanded(new Vector3(-sign, 0, -sign * z), server);
        expect(flow.lastResult).toMatchObject(good
          ? { call: 'in', winner: server } : { call: 'serveFault', winner: other(server) });
      });
    it.each([[5.941, true], [6.70, true], [6.701, false]] as const)(
      `E01-05 trả giao về ${server}, |z| = %d, trong sân: %s`, (z, good) => {
        const { rules, flow } = start();
        flow.onHit(other(server), 'clear', 20, 'good', 0, rules.receiverSeat());
        flow.onLanded(new Vector3(sign * 2.8, 0, sign * z), other(server));
        expect(flow.lastResult).toMatchObject(good
          ? { call: 'in', winner: other(server) } : { call: 'out', winner: server });
      });
  }
});

describe('E01-06 · Ô giao chéo khi đảo góc nhìn', () => {
  const legal = (r: DoublesRules, z: number) => [-1, 1].filter(x => inBox(x, z, r.receiverBox()));
  it('E01-06 điểm chẵn: A đến (-1,-3), B đến (1,3)', () => {
    expect(legal(match(A1, B1).rules, -3)).toEqual([-1]);
    expect(legal(match(B1, A1).rules, 3)).toEqual([1]);
  });
  it('E01-06 điểm lẻ: A đến (1,-3), B đến (-1,3)', () => {
    const a = match(A1, B1).rules, b = match(B1, A1).rules;
    a.awardRally('near'); b.awardRally('far');
    expect(legal(a, -3)).toEqual([1]);
    expect(legal(b, 3)).toEqual([-1]);
  });
  it('E01-06 người giao và người nhận đứng đúng ô chéo của mình', () => {
    const { rules } = match();
    expect(rules.serverBox()).toEqual({ minX: 0, maxX: 3.05, minZ: 1.98, maxZ: 5.94 });
    expect(rules.receiverBox()).toEqual({ minX: -3.05, maxX: 0, minZ: -5.94, maxZ: -1.98 });
  });
});
