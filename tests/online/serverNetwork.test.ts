import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { MatchRoom } from '../../server/MatchRoom';
import { COURT } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import type { Side } from '../../src/game/types';
import { netConfig } from '../../src/net/NetConfig';
import { BUTTON, PROTOCOL_VERSION } from '../../src/net/Protocol';
import { predictLanding } from '../../src/shuttle/ShuttlePhysics';
import { flush, OnlineTable, PERFECT, privateMatch, SIDES, type LinkMode } from './onlineTable';

describe('D03 · trận 11 điểm qua phòng riêng và mạng mô phỏng', () => {
  it.each([
    ['D03-01', 'datagram', 42, { rttMs: 40, jitterMs: 0, lossPercent: 0 }],
    ['D03-02', 'datagram', 42, { rttMs: 100, jitterMs: 20, lossPercent: 1 }],
    ['D03-03', 'datagram', 17, { rttMs: 180, jitterMs: 40, lossPercent: 3 }],
    ['D03-02', 'stream', 42, { rttMs: 100, jitterMs: 20, lossPercent: 1 }],
    ['D03-03', 'stream', 17, { rttMs: 180, jitterMs: 40, lossPercent: 3 }],
  ] as [string, LinkMode, number, typeof PERFECT][])('%s · %s · %i · %o', async (id, mode, botSeed, profile) => {
    const table = new OnlineTable();
    table.mode = mode; table.botSeed = botSeed; table.profile = { ...profile, duplicatePercent: profile.lossPercent, reorderPercent: profile.lossPercent };
    const { a, b, match } = await privateMatch(table);
    const called = () => match.log.filter(e => e.type === 'rally');
    let compared = 0, nearLine = 0;
    match.match.events.on('rallyEnded', ({ result: { pos } }) => {
      if (pos && (Math.abs(Math.abs(pos.x) - COURT.singlesHalfWidth) < .4 || Math.abs(Math.abs(pos.z) - COURT.halfLength) < .4)) nearLine++;
    });
    const near = a.session.client!, far = b.session.client!, wires = [a.wire, b.wire];
    await table.until(() => match.winner !== null, 600, () => {
      for (const both = Math.min(near.rallies.length, far.rallies.length); compared < both; compared++) {
        expect(near.rallies[compared]).toEqual(called()[compared]); expect(far.rallies[compared]).toEqual(called()[compared]);
      }
    });
    for (const w of wires) w.up.profile = w.down.profile = PERFECT;
    await table.until(() => a.state.room?.state === 'over' && b.state.room?.state === 'over', 10);
    await table.run(.5);

    const rallies = called(), { score, winner } = match;
    expect(rallies.map(r => r.rally)).toEqual(rallies.map((_, n) => n + 1));
    rallies.forEach((r, n) => expect(r.score.near + r.score.far).toBe(n + 1));
    expect(Math.max(score.near, score.far)).toBeGreaterThanOrEqual(11);
    expect(a.state.room).toEqual(b.state.room);
    expect(a.state.room).toMatchObject({ match: match.id, result: { winner, score } });
    for (const [seat, side, client] of [[a, 'near', near], [b, 'far', far]] as const) {
      expect(seat.state.side).toBe(side);
      // The same connection and NetClient from the first serve to the last point.
      expect(seat.wires).toHaveLength(1); expect(seat.clients).toEqual([client]);
      expect(client.rallies).toEqual(rallies);
      expect(client.latest).toMatchObject({ winner, score });
      expect(client.pending).toHaveLength(0);
      expect(match.commandState(side).waiting).toBe(0);
      expect(client.stats().commands).toBeGreaterThan(100);
    }
    const hits = match.log.filter(e => e.type === 'hit').map(e => e.shot as string);
    expect(hits.some(s => s.startsWith('serve'))).toBe(true);
    expect(hits.some(s => s === 'jumpSmash' || s === 'halfSmash')).toBe(true);
    expect(match.log.some(e => e.type === 'net')).toBe(true);
    expect(nearLine).toBeGreaterThan(0);
    const seconds = match.tick / netConfig.tickRate, tidy = (n: number) => Math.round(n * 1000) / 1000;
    const client = (side: Side) => { const s = (side === 'near' ? near : far).stats(), w = wires[side === 'near' ? 0 : 1];
      return { ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, tidy(v)])), upBytesPerSecond: Math.round(w.up.bytes / seconds), downBytesPerSecond: Math.round(w.down.bytes / seconds) }; };
    console.log('D03 ' + JSON.stringify({ id, mode, ...profile, score, rallies: rallies.length, seconds: Math.round(seconds), hits: hits.length, rejected: match.rejected,
      clients: Object.fromEntries(SIDES.map(s => [s, client(s)])) }));
  }, 120_000);
});

/** Service by A, then B's reply replaced by a flight that lands where asked. */
async function rally(landing: (a: Vector3) => Vector3, profile = PERFECT) {
  const table = new OnlineTable();
  table.profile = profile;
  const { a, b, match } = await privateMatch(table), { near } = match.match.players;
  a.auto = b.auto = false;
  await table.run(.5);
  a.session.client!.press('powerPressed');
  await table.until(() => match.match.flow.state === 'rally', 3);
  await table.run(.35); // the service follow-through has to finish first
  const at = landing(near.pos), from = new Vector3(at.x, 2.6, -4);
  let vel = new Vector3(0, 7, 4);
  while ((predictLanding({ pos: from, vel }, config.shuttle)?.pos.z ?? -9) < at.z) vel = new Vector3(0, 7, vel.z + .05);
  match.match.shuttle.launch(from, vel, 'far');
  return { table, a, b, match, near };
}
/** Beside A's racket shoulder, clear of the body. */
const inReach = (a: Vector3) => new Vector3(a.x + .47, 0, a.z + .2);
const strokes = (match: MatchRoom) => match.log.filter(e => e.type === 'hit' && e.owner === 'near' && !e.shot.startsWith('serve')).length;

describe('D03-04 · lệnh lặp và lệnh cũ qua phòng', () => {
  it('lệnh 41 hai lần rồi 39, sau đó 42: một cú đánh, số xác nhận không lùi', async () => {
    const { table, a, b, match, near } = await rally(inReach), { swing } = match.match.figures.near;
    // Take over the wire of A at the point its own client has reached.
    const id = a.session.client!.latest!.match, ackOf = () => match.commandState('near').ack;
    const say = (n: number, command: unknown[]) => a.wire.send(JSON.stringify({ type: 'input', packet: { v: PROTOCOL_VERSION, match: id, id: 9000 + n, event: 0, commands: [command] } }));
    const wire = (seq: number, buttons = 0, moveX = 0) => [seq, match.tick + 2, 0, moveX, 0, 0, -4, 0, buttons];
    a.session.sendPacket = () => {};
    const first = ackOf();
    for (let seq = first + 1; seq <= 40; seq++) say(seq, wire(seq));
    await table.run(.05);
    expect(ackOf()).toBe(40);
    let windows = 0, state = swing.state, ack = 40;
    const watch = () => {
      if (swing.state === 'swinging' && state !== 'swinging') windows++;
      state = swing.state;
      expect(ackOf()).toBeGreaterThanOrEqual(ack); ack = ackOf();
    };
    const hit = BUTTON.powerPressed | BUTTON.powerReleased, forty1 = wire(41, hit);
    say(41, forty1); say(41, forty1); say(39, wire(39, hit));
    await table.until(() => strokes(match) > 0, 3, watch);
    say(41, forty1);
    const x = near.pos.x;
    for (let n = 0; n < 3; n++) say(42, wire(42, 0, 1));
    await table.run(.5, watch);
    expect(ack).toBe(42); expect(windows).toBe(1); expect(strokes(match)).toBe(1);
    expect(near.pos.x).toBeGreaterThan(x);
    expect(match.rejected).toMatchObject({ duplicate: expect.any(Number) });
    const [sa, sb] = [a, b].map(s => s.of('snapshot').filter(m => m.snapshot.tick > match.tick - 60).map(m => m.snapshot.shuttle));
    expect(sa).toEqual(sb);
  });
});

describe('D03-05 · đứng hình và menu', () => {
  it('đập hoàn hảo rồi mở menu 2 giây: máy chủ tiến 240 tick, đóng lại thấy đúng trạng thái', async () => {
    const { table, a, b, match } = await rally(inReach), client = a.session.client!;
    client.effects.length = 0;
    client.press('smashPressed');
    await table.until(() => client.effects.some(e => e.type === 'hit' && e.owner === 'near'), 3);
    expect(client.effects.at(-1)).toMatchObject({ shot: 'halfSmash', grade: 'perfect' });
    client.effects.length = 0;
    a.session.setMenuOpen(true);
    const still = a.session.picture(), start = match.tick, seen = new Set<string>();
    for (let n = 0; n < 240; n++) { table.step(); seen.add(b.session.picture()!.shuttle.toArray().join()); }
    await flush();
    expect(match.tick - start).toBeGreaterThanOrEqual(239); expect(match.tick - start).toBeLessThanOrEqual(241);
    expect(a.session.picture()).toBe(still);
    expect(b.session.picture()!.phase).not.toBe('rally'); expect(seen.size).toBeGreaterThan(20);
    expect(client.leaveNeedsWarning).toBe(true);
    a.session.setMenuOpen(false);
    await table.run(.1);
    expect(a.session.picture()).toMatchObject({ phase: match.match.flow.state, score: match.score, rally: 1 });
    expect(client.rallies).toEqual(b.session.client!.rallies);
    expect(client.effects).toEqual([]); expect(strokes(match)).toBe(1);
  });
});

describe('D03-06 · dự đoán vượt giới hạn', () => {
  it('máy chủ giữ A trong vùng, B chỉ thấy vị trí hợp lệ, A khớp lại trong 1 cm', async () => {
    const limit = COURT.singlesHalfWidth + config.movement.sideLimit;
    const { table, a, b, match, near } = await rally(at => new Vector3(limit + 1.6, 0, at.z), { rttMs: 100, jitterMs: 0, lossPercent: 0 });
    const client = a.session.client!, valid: number[] = [];
    near.pos.x = limit - .2;
    await table.run(.25);
    client.set({ moveX: 1 }); a.held = [];
    let furthest = 0;
    await table.run(.5, () => {
      client.player.restrictTo({ minX: -20, maxX: 20, minZ: 0, maxZ: 20 });
      furthest = Math.max(furthest, client.player.pos.x);
      if (client.tick % 20 === 0) { client.press('powerPressed'); client.press('powerReleased'); }
      expect(near.pos.x).toBeLessThanOrEqual(limit);
      valid.push(b.session.client!.latest!.foe[0]);
      const { x } = b.session.picture()!.foe;
      expect(x).toBeGreaterThanOrEqual(Math.min(...valid) - 1e-9); expect(x).toBeLessThanOrEqual(Math.max(...valid) + 1e-9);
    });
    expect(furthest).toBeGreaterThan(limit + .3); expect(strokes(match)).toBe(0);
    client.set({ moveX: 0 }); a.release();
    await table.run(.5);
    expect(client.pending).toHaveLength(0); expect(match.commandState('near').waiting).toBe(0);
    expect(client.player.pos.distanceTo(near.pos)).toBeLessThan(.01);
    expect(client.stats().corrections).toBeGreaterThan(0); expect(strokes(match)).toBe(0);
  });
});

/** Losing the network and coming back, with the game's own reconnecting. */
describe('D06 · nối lại', () => {
  const same = (table: OnlineTable) => {
    const [a, b] = table.seats, { match } = table;
    for (const seat of [a, b]) {
      expect(seat.state).toMatchObject({ status: 'room', matchNo: 1, side: seat === a ? 'near' : 'far', room: { match: match.id } });
      expect(seat.session.picture()).toMatchObject({ score: match.score, server: match.match.flow.rules.server, phase: match.match.flow.state });
    }
  };
  it('D06-01: 5 giây khi đang giữ cầu giao', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    a.auto = b.auto = false; await table.run(.5);
    const { flow, shuttle } = match.match;
    expect(flow.state).toBe('serving'); expect(flow.rules.server).toBe('near');
    a.lose(); await table.run(.1);
    const tick = match.tick;
    expect(b.state).toMatchObject({ status: 'room', away: 'near', room: { players: [{ id: 1, side: 'near', connected: false }, { id: 2 }] } });
    await table.run(5); a.online = true;
    expect(match.tick).toBe(tick);
    await table.until(() => a.state.status === 'room' && Boolean(a.session.client?.latest), 6);
    await table.run(.5);
    same(table);
    expect(shuttle.held).toBe(true); expect(flow.state).toBe('serving'); expect(match.log).toEqual([]);
    a.session.client!.press('powerPressed');
    await table.until(() => flow.state === 'rally', 3);
    expect(match.log.filter(e => e.type === 'hit')).toHaveLength(1);
    expect(table.matches).toHaveLength(1);
  });

  it('D06-02: 25 giây khi đang đánh giữa pha', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    await table.until(() => match.score.near + match.score.far >= 2 && match.match.flow.state === 'rally' && match.log.at(-1)!.type === 'hit', 120);
    a.lose(); await table.run(.1);
    const { tick } = match, { score } = match, events = match.log.length, flying = match.match.shuttle.state.pos.toArray();
    await table.run(25); a.online = true;
    expect(b.state.away).toBe('near'); expect(b.session.graceMs).toBeLessThan(5100);
    await table.until(() => a.state.status === 'room' && Boolean(a.session.client?.latest), 4.8);
    // The rally stood still and goes on; nothing was scored meanwhile.
    expect(match.score).toEqual(score); expect(match.tick - tick).toBeLessThan(20);
    expect(match.log.slice(events).every(e => e.type === 'hit')).toBe(true);
    expect(match.match.shuttle.state.pos.distanceTo(new Vector3().fromArray(flying))).toBeLessThan(8);
    await table.until(() => match.score.near + match.score.far >= 4, 60);
    await table.run(.2);
    same(table);
    // Event numbers are the client's own; everything else is the server's log, each rally once.
    const plain = (all: readonly object[]) => all.map(e => ({ ...e, id: 0 }));
    expect(plain(a.session.client!.rallies)).toEqual(plain(match.log.filter(e => e.type === 'rally')));
  });

  it('D06-03: 5 giây khi vừa chốt điểm cuối', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    await table.until(() => match.winner !== null, 400);
    a.lose(); await table.run(5);
    expect(b.state.room).toMatchObject({ state: 'over', result: { winner: match.winner, score: match.score } });
    a.online = true;
    await table.until(() => a.state.status === 'room', 6);
    expect(a.state.room).toEqual(b.state.room);
    expect(a.state).toMatchObject({ side: 'near', room: { state: 'over', match: match.id } });
    expect(table.matches).toHaveLength(1);
    expect(table.logged.filter(([event]) => event === 'over')).toHaveLength(1);
  }, 30_000);
});
