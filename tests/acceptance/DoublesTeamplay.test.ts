import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { doublesServiceBox, inBox } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import { emptyIntent, type SeatId } from '../../src/game/types';
import type { HeadlessDoubles } from '../../src/simulation/HeadlessDoubles';
import { A1, A2, B1, B2, SEATS, doubles, hit, openRally, place } from './doublesMatch';

const dt = config.physics.fixedDt;
const still = { [A1]: { ...emptyIntent() } };
const run = (match: HeadlessDoubles, seconds: number) => { for (let t = 0; t < seconds; t += dt) match.step(dt, still); };
const pos = (match: HeadlessDoubles, id: SeatId) => match.seat(id).player.pos;
const gap = (match: HeadlessDoubles, a: SeatId, b: SeatId) => pos(match, a).distanceTo(pos(match, b));

/** Play a whole match, checking every service and every first return as it happens. */
async function playOut(people: readonly SeatId[], points: 11 | 21, order?: readonly SeatId[]) {
  const match = await doubles(people, { points, order });
  const opening = { score: { ...match.rules.score }, bots: match.seats.length - people.length };
  const hits: string[] = [];
  let strokes = 0, services = 0, server = match.rules.serverSeat(), receiver = match.rules.receiverSeat(), before = '';
  match.events.on('serveReady', () => {
    strokes = 0; services++;
    const last = match.flow.lastResult, previous = server;
    server = match.rules.serverSeat(); receiver = match.rules.receiverSeat();
    // The winner of the last rally serves; a side that keeps the serve keeps its server.
    if (last && last.winner === before) expect(server).toBe(previous);
    before = match.rules.server;
    for (const { id, side, player } of match.seats) {
      expect(inBox(player.pos.x, player.pos.z, doublesServiceBox(side, match.rules.courtOf(id)))).toBe(true);
    }
  });
  before = match.rules.server;
  match.events.on('shuttleHit', e => {
    hits.push(`${e.seatId}:${e.shot}:${e.speed.toFixed(6)}`);
    if (++strokes === 1) expect(e.seatId).toBe(server);
    if (strokes === 2) expect(e.seatId).toBe(receiver);
  });
  while (match.stage === 'play' && match.time < 2400) match.step(dt);
  return { match, hits, services, opening };
}
function expectFinished(match: HeadlessDoubles, points: 11 | 21): void {
  const { near, far } = match.rules.score, high = Math.max(near, far), cap = points === 21 ? 30 : 15;
  expect(match.stage).toBe('result');
  expect(high).toBeGreaterThanOrEqual(points); expect(high).toBeLessThanOrEqual(cap);
  expect(match.rules.winner()).not.toBeNull();
}

describe('E03-01 · Một người và ba bot hoàn tất cả hai thể thức', () => {
  it('E03-01 trận 11 rồi trận 21, lượt nào cũng đủ người giao và nhận', async () => {
    for (const points of [11, 21] as const) {
      const { match, services, opening } = await playOut([A1], points);
      expect(opening).toEqual({ score: { near: 0, far: 0 }, bots: 3 });
      expectFinished(match, points);
      expect(services).toBe(match.rules.score.near + match.rules.score.far - 1); // The first was before listening.
    }
  }, 60_000);

  it('E03-01 bốn bot cũng xong trận, kết quả không đổi theo thứ tự ghế', async () => {
    const a = await playOut([], 11), b = await playOut([], 11, [B2, A2, B1, A1]);
    expectFinished(a.match, 11);
    expect(b.hits).toEqual(a.hits);
    expect(b.match.rules.score).toEqual(a.match.rules.score);
  }, 60_000);
});

describe('E03-02 · Chuyển đội hình tấn công và phòng thủ', () => {
  it('E03-02 B trước/sau khi đập, trái/phải khi A sắp đập, đổi vai theo cầu', async () => {
    const match = await doubles([A1]), { tactics } = match;
    openRally(match);
    place(match, A1, 0, 4); place(match, A2, -1.5, 4); place(match, B1, 0.3, -5); place(match, B2, -0.5, -3.5);

    hit(match, A1, 'lift', new Vector3(0, 0.6, 3.5), 0.3, -5.6, 5.5);
    expect(tactics.responsible()).toBe(B1);
    run(match, 1);
    hit(match, B1, 'halfSmash', new Vector3(0.3, 1.6, -5), 0, 4, 1.7);
    run(match, 0.1);
    expect(tactics.formation('far')).toMatchObject({ shape: 'column', front: B2 });
    expect(Math.abs(pos(match, B2).z)).toBeLessThan(2.4);
    expect(tactics.formation('near').shape).toBe('sides');

    hit(match, A1, 'block', new Vector3(0, 0.9, 3.8), 0, -1.5, 1.9);
    expect(tactics.responsible()).toBe(B2);
    run(match, 0.3);
    hit(match, B2, 'lift', new Vector3(0, 0.5, -1.4), 0, 5.5, 5.5);
    run(match, 1.2);
    expect(tactics.formation('far').shape).toBe('sides');
    const xs = [pos(match, B1).x, pos(match, B2).x].sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(-0.8); expect(xs[1]).toBeGreaterThan(0.8);

    hit(match, A1, 'netShot', new Vector3(0, 1.4, 2), pos(match, B2).x, -1.6, 1.9);
    expect(tactics.responsible()).toBe(B2);
    expect(tactics.home(B1).distanceTo(tactics.home(B2))).toBeGreaterThan(1);
    run(match, 0.3);
    expect(gap(match, B1, B2)).toBeGreaterThan(1);
    hit(match, B2, 'netShot', new Vector3(pos(match, B2).x, 1, -1.5), 0, 1.5, 1.9);
    run(match, 0.2);
    hit(match, A1, 'drive', new Vector3(0, 1.4, 3), Math.sign(pos(match, B1).x) * 2.2, -5, 2.2);
    expect(tactics.responsible()).toBe(B1);
    run(match, 0.3);
    expect(gap(match, B1, B2)).toBeGreaterThan(1);
  });
});

describe('E03-03 · Hai mươi quả giữa sân', () => {
  it('E03-03 mỗi quả một người chịu trách nhiệm, không có hai cú trả', async () => {
    const match = await doubles([A1]), summary: Record<string, number> = {};
    let hits: SeatId[] = [];
    match.events.on('shuttleHit', e => { if (e.owner === 'far') hits.push(e.seatId!); });
    const balls = Array.from({ length: 20 }, (_, n) => ({
      // Ten to each side of the middle, 0.1 to 1.0 m off centre, at three heights and depths.
      x: (n % 2 ? 1 : -1) * (0.1 + 0.1 * Math.floor(n / 2)), z: -4 - 0.6 * (n % 3), apex: [2.4, 3.2, 4.5][n % 3]!,
      together: n >= 14,
    }));
    for (const { x, z, apex, together } of balls) {
      openRally(match);
      place(match, A1, 2.5, 6); place(match, A2, -2.5, 6);
      place(match, B1, together ? 0.35 : 1.45, -3.7); place(match, B2, together ? -0.35 : -1.45, -3.7);
      hits = [];
      hit(match, A1, apex > 4 ? 'lift' : 'drive', new Vector3(0, 1.3, 4), x, z, apex);
      const record = match.tactics.log.at(-1)!;
      expect(record.side).toBe('far');
      expect(record.reachable.length).toBeGreaterThan(0);
      for (let k = 0; k < 4 / dt && record.outcome === 'pending'; k++) match.step(dt, still);
      // Let the partner's racket through too, before the return crosses the net.
      run(match, 0.15);
      expect([B1, B2]).toContain(record.seat);
      expect(record.changes[0]!.seat).not.toBeNull();
      expect(record.changes.every(c => c.reason === 'closer' || c.reason === 'onlyReach' || c.reason === 'leastLate')).toBe(true);
      expect(Object.keys(record.swings).length).toBeLessThanOrEqual(1);
      expect(['returned', 'whiff']).toContain(record.outcome);
      expect(record.contacts).toBe(hits.length);
      expect(hits.length).toBe(record.outcome === 'returned' ? 1 : 0);
      summary[record.outcome] = (summary[record.outcome] ?? 0) + 1;
    }
    expect((summary.returned ?? 0) + (summary.whiff ?? 0)).toBe(20);
  }, 20_000);
});

describe('E03-04 · Bot phản ứng với ba lệnh phối hợp', () => {
  /** A lob that A2 is nearer to, although A1 can also reach it. */
  const lob = async () => {
    const match = await doubles([A1]);
    openRally(match, 'far');
    place(match, A1, 1.3, 4); place(match, A2, -0.6, 4);
    hit(match, B1, 'clear', new Vector3(0, 1.5, -4), 0, 4.6, 6);
    return match;
  };

  it('E03-04 Để tôi: A2 nhường và che phần còn lại', async () => {
    const plain = await lob();
    expect(plain.tactics.responsible()).toBe(A2);
    const match = await lob(), record = match.tactics.log.at(-1)!;
    expect(match.tactics.call(A1, 'mine')).toBe(true);
    run(match, 0.8);
    expect(match.tactics.responsible()).toBe(A1);
    expect(record).toMatchObject({ seat: A1, reason: 'call' });
    expect(pos(match, A2).distanceTo(record.contact!)).toBeGreaterThan(1);
    expect(record.swings[A2]).toBeUndefined();
    // One shuttle only: the call ends when the pair has played it.
    expect(match.tactics.called(A1)).toBe('mine');
    hit(match, A1, 'clear', new Vector3(0, 1.4, 4), 0, -5, 6);
    expect(match.tactics.called(A1)).toBeNull();
    place(match, A2, -1.5, 4);
    hit(match, B1, 'clear', new Vector3(0, 1.5, -4), -1.5, 4.6, 6);
    expect(match.tactics.responsible()).toBe(A2);
  });

  it.each([['defend', 'Tôi thủ', 2.4], ['net', 'Lên lưới', 1.7]] as const)('E03-04 %s (%s): A2 lên phía trước rồi quên lệnh khi hết pha', async (call, _, depth) => {
    const match = await doubles([A1]);
    openRally(match);
    place(match, A1, 0, 4.5); place(match, A2, -1, 4.5);
    hit(match, A1, 'clear', new Vector3(0, 1.4, 4.5), 0, -5.5, 6);
    match.tactics.call(A1, call);
    expect(match.tactics.called(A1)).toBe(call); expect(match.tactics.called(A2)).toBeNull();
    run(match, 1);
    expect(pos(match, A2).z).toBeLessThan(depth);
    // Low enough that not even a dive can save it.
    match.shuttle.launch(new Vector3(0, 0.4, -5), new Vector3(0, -3, 0), 'near', A1);
    run(match, 0.5);
    expect(match.flow.state).toBe('pointEnd');
    expect(match.tactics.call(A1, call)).toBe(false);
    expect(match.tactics.called(A1)).toBeNull();
    for (let k = 0; k < 6 / dt && match.flow.state !== 'serving'; k++) match.step(dt, still);
    for (const { id, side, player } of match.seats) {
      const box = doublesServiceBox(side, match.rules.courtOf(id));
      expect(inBox(player.pos.x, player.pos.z, box)).toBe(true);
    }
    // With the order gone, a high shuttle of their own puts A side by side again.
    openRally(match);
    hit(match, A1, 'clear', new Vector3(0, 1.4, 4.5), 0, -5.5, 6);
    expect(Math.abs(match.tactics.home(A2).z)).toBeCloseTo(config.bot.doubles.sidesZ);
  });
});
