import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { config } from '../../src/game/GameConfig';
import { emptyIntent, type SeatId } from '../../src/game/types';
import type { HeadlessDoubles } from '../../src/simulation/HeadlessDoubles';
import { SwingSystem } from '../../src/shots/SwingSystem';
import { inBox } from '../../src/court/CourtGeometry';
import { A1, A2, B1, B2, SEATS, doubles, hit, openRally, place } from './doublesMatch';

const dt = config.physics.fixedDt, REACH = config.swing.hitRadius + config.shuttle.corkRadius;
const idle = (moveY = 0) => Object.fromEntries(SEATS.map(id => [id, { ...emptyIntent(), moveY, sprint: moveY > 0,
  facingYaw: id === A1 || id === A2 ? 0 : Math.PI }]));
const FAR_AWAY = new Vector3(0, 9, 9);

/** Give a seat a real SwingSystem, already in its active window, whose racket face the test positions. */
function armed(match: HeadlessDoubles, id: SeatId): Vector3 {
  const seat = match.seat(id), face = FAR_AWAY.clone();
  const swing = new SwingSystem(seat.player, { racketFaceWorld: out => out.copy(face) }, match.events, () => 0.5);
  const intent = emptyIntent(); intent.softPressed = true; intent.aim.set(0, 0, -4);
  swing.update(0, intent, match.shuttle, { bot: true });
  for (let k = 0; k < 8; k++) swing.update(dt, emptyIntent(), match.shuttle, { bot: true });
  swing.probeContact(match.shuttle);
  seat.figure.swing = swing;
  return face;
}
/** Move a face without sweeping it across the court. */
function setFace(match: HeadlessDoubles, id: SeatId, face: Vector3, x: number, y: number, z: number): void {
  face.set(x, y, z); match.seat(id).figure.swing.probeContact(match.shuttle);
}
/** A shuttle from B flying straight at the near side, with every player clear of its path. */
function incoming(match: HeadlessDoubles, z: number, speed: number): void {
  match.shuttle.launch(new Vector3(0, 1, z), new Vector3(0, 0, speed), 'far', B1);
}
/** Which seat each event names, plus the shuttle after the tick. */
function observe(match: HeadlessDoubles) {
  const hits: SeatId[] = [], bodies: SeatId[] = [], misses: SeatId[] = [], results: unknown[] = [];
  match.events.on('shuttleHit', e => hits.push(e.seatId!));
  match.events.on('shuttleBody', e => bodies.push(e.seatId!));
  match.events.on('swingMissed', e => misses.push(e.seatId!));
  match.events.on('rallyEnded', e => results.push(e.result));
  return { hits, bodies, misses, results };
}
async function contest(order: readonly SeatId[], a1Ms: number, a2Ms: number) {
  const match = await doubles(SEATS, { order });
  openRally(match);
  place(match, A1, 0.9, 5); place(match, A2, -0.9, 5);
  const speed = 10, z = 3, a1 = armed(match, A1), a2 = armed(match, A2);
  incoming(match, z, speed);
  setFace(match, A1, a1, 0, 1, z + REACH + speed * a1Ms / 1000);
  setFace(match, A2, a2, 0, 1, z + REACH + speed * a2Ms / 1000);
  const seen = observe(match);
  match.step(dt, idle());
  const after = { by: match.shuttle.lastHitterSeat, pos: match.shuttle.state.pos.toArray(), vel: match.shuttle.state.vel.toArray() };
  // The losing swing plays on for the rest of its window.
  for (const face of [a1, a2]) face.copy(FAR_AWAY);
  for (let k = 0; k < 24; k++) match.step(dt, idle());
  return { ...seen, after, state: match.flow.state };
}

describe('E02-01 · Đồng đội cùng vung trong một tick', () => {
  it('E02-01 A2 chạm sớm hơn được chọn, không phụ thuộc thứ tự duyệt', async () => {
    const first = await contest([A1, A2, B1, B2], 5, 2), reversed = await contest([B2, B1, A2, A1], 5, 2);
    expect(first.hits).toEqual([A2]);
    expect(first.after.by).toBe(A2);
    expect(first.after.vel[2]).toBeLessThan(0);
    expect(first.misses).toEqual([]);
    expect(first.state).toBe('rally');
    expect(reversed).toEqual(first);
  });
});

describe('E02-02 · Hòa thời điểm tiếp xúc', () => {
  it('E02-02 luôn chọn A1 trong 20 lần đổi thứ tự khởi tạo', async () => {
    const orders = Array.from({ length: 20 }, (_, n) => {
      const pool = [...SEATS], out: SeatId[] = [];
      for (let size = pool.length, k = n; size > 0; k = Math.floor(k / size), size--) out.push(pool.splice(k % size, 1)[0]!);
      return out;
    });
    const runs = [];
    for (const order of orders) runs.push(await contest(order, 3, 3));
    expect(runs[0]!.hits).toEqual([A1]);
    for (const run of runs) expect(run).toEqual(runs[0]);
  });
});

describe('E02-03 · Hai lần chạm riêng biệt cùng đội', () => {
  it('E02-03 một lỗi, B có đúng một điểm và B2 giao ở 0–1', async () => {
    const match = await doubles(SEATS);
    openRally(match);
    place(match, A1, 0.9, 6); place(match, A2, -0.9, 6);
    const a1 = armed(match, A1), seen = observe(match);
    incoming(match, 4, 10);
    setFace(match, A1, a1, 0, 1, 4 + REACH + 0.03);
    match.step(dt, idle());
    expect(seen.hits).toEqual([A1]);
    match.step(dt, idle());
    const a2 = armed(match, A2), p = match.shuttle.state.pos;
    expect(p.z).toBeGreaterThan(0);
    setFace(match, A2, a2, p.x, p.y, p.z);
    match.step(dt, idle());
    a2.copy(FAR_AWAY); a1.copy(FAR_AWAY);
    expect(seen.hits).toEqual([A1, A2]);
    expect(match.tactics.log.at(-1)).toMatchObject({ side: 'near', hitBy: A1, contacts: 2 });
    expect(match.flow.state).toBe('pointEnd');
    match.step(dt, idle()); // The call is delivered with the next tick's events.
    expect(seen.results).toEqual([{ winner: 'far', call: 'body', fault: 'doubleTouch' }]);
    for (let k = 0; k < 6 / dt && match.flow.state !== 'serving'; k++) match.step(dt, idle());
    expect(match.flow.state).toBe('serving');
    expect(seen.results).toHaveLength(1);
    expect(match.rules.score).toEqual({ near: 0, far: 1 });
    expect([match.rules.serverSeat(), match.rules.receiverSeat()]).toEqual([B2, A2]);
    expect(match.shuttle.held).toBe(true);
    for (const id of SEATS) expect(match.seat(id).figure.serve.state).toBe(id === B2 ? 'holding' : 'done');
    const server = match.seat(B2).player.pos;
    expect(inBox(server.x, server.z, match.rules.serverBox())).toBe(true);
  });
});

describe('E02-04 · Chạm thân trước vợt và giới hạn di chuyển', () => {
  it.each([['nhiều tick', 1.5, 12, 3.9], ['cùng một tick', 2.7, 45, 3.2]])('E02-04 cầu chạm thân A2 trước vợt A1 (%s)', async (_, z, speed, faceZ) => {
    const match = await doubles(SEATS);
    openRally(match);
    place(match, A2, 0, 3); place(match, A1, 0.6, 4.6);
    const a1 = armed(match, A1), seen = observe(match);
    incoming(match, z, speed);
    setFace(match, A1, a1, 0, 1, faceZ);
    for (let k = 0; k < 40; k++) match.step(dt, idle());
    expect(seen.bodies).toEqual([A2]);
    expect(seen.hits).toEqual([]);
    expect(seen.results).toMatchObject([{ winner: 'far', call: 'body' }]);
    expect(match.rules.score).toEqual({ near: 0, far: 1 });
  });

  it('E02-04 cú đánh của A1 không xuyên qua lưng A2', async () => {
    const match = await doubles(SEATS);
    openRally(match);
    place(match, A2, 0, 3); place(match, A1, 0, 4.6);
    const seen = observe(match);
    match.step(dt, idle());
    match.shuttle.launch(new Vector3(0, 1, 3.9), new Vector3(0, 0, -24), 'near', A1);
    for (let k = 0; k < 10; k++) match.step(dt, idle());
    expect(seen.bodies).toEqual([A2]);
  });

  it('E02-04 bốn người chạy vào lưới vẫn ở nửa sân mình, mỗi người có thân riêng', async () => {
    const match = await doubles(SEATS);
    openRally(match);
    hit(match, A1, 'clear', new Vector3(0, 2, 5), 0, -5, 9);
    for (let k = 0; k < 1.2 / dt; k++) {
      match.step(dt, idle(1));
      for (const { side, player } of match.seats) expect(player.pos.z * (side === 'near' ? 1 : -1)).toBeGreaterThanOrEqual(config.movement.netGap);
    }
    expect(match.flow.state).toBe('rally');
    for (const { player } of match.seats) expect(Math.abs(player.pos.z)).toBeCloseTo(config.movement.netGap);
    for (const id of SEATS) {
      const parts = match.bodies.filter(b => b.seatId === id);
      expect(parts).toHaveLength(2);
      for (const part of parts) expect(part.a1.x).toBeCloseTo(match.seat(id).player.pos.x, 1);
    }
  });
});
