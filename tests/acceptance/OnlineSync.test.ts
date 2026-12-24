import modelUrl from '../../public/models/athlete.glb?url&inline';
import { Vector3, type Group } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { AutoPlayer } from '../../prototypes/match-server/AutoPlayer';
import { MatchRoom } from '../../prototypes/match-server/MatchRoom';
import { COURT } from '../../src/court/CourtGeometry';
import { config } from '../../src/game/GameConfig';
import type { Side } from '../../src/game/types';
import { NetClient, type NetView } from '../../src/net/NetClient';
import { netConfig } from '../../src/net/NetConfig';
import { NetworkSim, type NetworkProfile } from '../../src/net/NetworkSim';
import { applyPlayer, BUTTON, encodePlayer, parsePacket, PROTOCOL_VERSION, type ClientPacket, type Snapshot } from '../../src/net/Protocol';
import { PlayerController } from '../../src/player/PlayerController';
import { emptyIntent } from '../../src/game/types';
import { predictLanding } from '../../src/shuttle/ShuttlePhysics';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

const SEED = 42, TICK_MS = 1000 / netConfig.tickRate, SIDES = ['near', 'far'] as const;
const PERFECT: NetworkProfile = { rttMs: 0, jitterMs: 0, lossPercent: 0 };
let template: Group;
beforeAll(async () => {
  template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer);
});

/** One server and two clients on a virtual clock; every message crosses as JSON. */
class Table {
  now = 0;
  readonly clients = {} as Record<Side, NetClient>;
  readonly up = {} as Record<Side, NetworkSim<string>>;
  readonly down = {} as Record<Side, NetworkSim<string>>;
  readonly bytes = { up: { near: 0, far: 0 }, down: { near: 0, far: 0 } };
  /** Set to keep one side's snapshots back; releasing delivers them all. */
  hold: { side: Side; snapshots: string[] } | null = null;
  /** A side whose page is suspended: its clock stands still while snapshots keep arriving. */
  asleep: Side | null = null;

  private constructor(readonly room: MatchRoom, profile: NetworkProfile) {
    SIDES.forEach((side, n) => {
      this.up[side] = new NetworkSim(profile, SEED + n);
      this.down[side] = new NetworkSim(profile, SEED + 10 + n);
      this.clients[side] = new NetClient({ match: room.id, side, send: p => this.send(side, p) });
    });
  }
  static async open(profile: NetworkProfile, points: 11 | 21 = 11) {
    return new Table(await MatchRoom.create(template, { id: 'm1', seed: SEED, points }), profile);
  }
  send(side: Side, packet: ClientPacket) {
    const wire = JSON.stringify(packet);
    this.bytes.up[side] += wire.length; this.up[side].send(this.now, wire);
  }
  step(before?: () => void) {
    this.now += TICK_MS;
    for (const side of SIDES) {
      for (const wire of this.down[side].poll(this.now)) {
        if (this.hold?.side === side) this.hold.snapshots.push(wire);
        else this.clients[side].receive(JSON.parse(wire) as Snapshot);
      }
    }
    before?.();
    for (const side of SIDES) if (side !== this.asleep) this.clients[side].advance();
    for (const side of SIDES) for (const wire of this.up[side].poll(this.now)) this.room.receive(side, JSON.parse(wire));
    for (const { side, snapshot } of this.room.step()) {
      const wire = JSON.stringify(snapshot);
      this.bytes.down[side] += wire.length; this.down[side].send(this.now, wire);
    }
  }
  run(ticks: number, before?: () => void) { for (let n = 0; n < ticks; n++) this.step(before); }
  until(done: () => boolean, limitSeconds: number, before?: () => void) {
    for (let n = 0; n < limitSeconds * netConfig.tickRate; n++) { if (done()) return; this.step(before); }
    throw new Error(`Not reached in ${limitSeconds} s: tick ${this.room.tick}, ${JSON.stringify(this.room.log.at(-1))}`);
  }
}

const rallies = (room: MatchRoom) => room.log.filter(e => e.type === 'rally');

describe('D03 · Đồng bộ trận 11 điểm qua mạng mô phỏng', () => {
  it.each([
    ['D03-01', { rttMs: 40, jitterMs: 0, lossPercent: 0 }],
    ['D03-02', { rttMs: 100, jitterMs: 20, lossPercent: 1 }],
    ['D03-03', { rttMs: 180, jitterMs: 40, lossPercent: 3 }],
  ] as const)('%s · %o', async (id, profile) => {
    const table = await Table.open({ ...profile, duplicatePercent: profile.lossPercent, reorderPercent: profile.lossPercent });
    const { room, clients } = table;
    const bots = SIDES.map((side, n) => new AutoPlayer(clients[side], side, SEED + n));
    let compared = 0, nearLine = 0;
    room.match.events.on('rallyEnded', ({ result: { pos } }) => {
      if (pos && (Math.abs(Math.abs(pos.x) - COURT.singlesHalfWidth) < 0.4 || Math.abs(Math.abs(pos.z) - COURT.halfLength) < 0.4)) nearLine++;
    });
    table.until(() => room.match.stage === 'result', 600, () => {
      bots.forEach(b => b.think());
      const both = Math.min(clients.near.rallies.length, clients.far.rallies.length);
      for (; compared < both; compared++) {
        expect(clients.near.rallies[compared]).toEqual(rallies(room)[compared]);
        expect(clients.far.rallies[compared]).toEqual(rallies(room)[compared]);
      }
    });
    for (const link of [...Object.values(table.up), ...Object.values(table.down)]) link.profile = PERFECT;
    table.until(() => room.settled, 10);
    table.run(60);

    const called = rallies(room);
    expect(called.map(r => r.rally)).toEqual(called.map((_, n) => n + 1));
    called.forEach((r, n) => expect(r.score.near + r.score.far).toBe(n + 1));
    const { score } = room.match.flow.rules, winner = room.match.flow.rules.winner();
    expect(Math.max(score.near, score.far)).toBeGreaterThanOrEqual(11);
    for (const side of SIDES) {
      const c = clients[side];
      expect(c.rallies).toEqual(called);
      expect(c.latest).toMatchObject({ match: room.id, score, winner, server: room.match.flow.rules.server });
      expect(c.pending).toHaveLength(0);
      expect(room.commandState(side).waiting).toBe(0);
      expect(c.stats().commands).toBeGreaterThan(100);
      expect(c.stats().inputAckP95Ms).toBeGreaterThan(0);
    }
    // The match really contained the situations the case asks for.
    const hits = room.log.filter(e => e.type === 'hit').map(e => e.shot as string);
    expect(hits.some(s => s.startsWith('serve'))).toBe(true);
    expect(hits.some(s => s === 'jumpSmash' || s === 'halfSmash')).toBe(true);
    expect(room.log.some(e => e.type === 'net')).toBe(true);
    expect(nearLine).toBeGreaterThan(0);
    const seconds = room.tick / netConfig.tickRate;
    console.log(JSON.stringify({ id, score, rallies: called.length, seconds: Math.round(seconds), hits: hits.length,
      calls: called.map(r => r.call).join(), rejected: room.rejected,
      clients: Object.fromEntries(SIDES.map(s => [s, { ...clients[s].stats(),
        upBytesPerSecond: Math.round(table.bytes.up[s] / seconds), downBytesPerSecond: Math.round(table.bytes.down[s] / seconds) }])) }));
  }, 120_000);
});

/** Command header plus standing input, as a client would put it on the wire. */
const wire = (seq: number, tick: number, buttons = 0, moveX = 0, aimX = 0) => [seq, tick, 0, moveX, 0, aimX, -4, 0, buttons];
const packet = (id: number, commands: unknown[]) => ({ v: PROTOCOL_VERSION, match: 'm1', id, event: 0, commands });

/** Fixture flight from B's side that would land at the given spot. */
function feed(room: MatchRoom, landing: Vector3) {
  const from = new Vector3(landing.x, 2.6, -4);
  for (let vz = 4; vz < 40; vz += 0.05) {
    const vel = new Vector3(0, 7, vz);
    if ((predictLanding({ pos: from, vel }, config.shuttle)?.pos.z ?? -9) >= landing.z) {
      room.match.shuttle.launch(from, vel, 'far');
      return;
    }
  }
  throw new Error('No fixture flight');
}

/** Beside A's racket shoulder, clear of the body. */
const inReach = (a: Vector3) => new Vector3(a.x + 0.47, 0, a.z + 0.2);

/** A serves, then B's reply is replaced by a fixture flight. */
async function rally(landing: (a: Vector3) => Vector3, profile = PERFECT) {
  const table = await Table.open(profile), { room, clients } = table;
  table.run(60);
  clients.near.press('powerPressed');
  table.until(() => room.match.flow.state === 'rally', 3);
  table.run(40); // the service follow-through has to finish first
  feed(room, landing(room.match.players.near.pos));
  return table;
}
const strokes = (room: MatchRoom, side: Side) => room.log.filter(e => e.type === 'hit' && e.owner === side && !e.shot.startsWith('serve')).length;

describe('D03-04 · Lệnh lặp và lệnh cũ', () => {
  async function play(repeated: boolean) {
    const table = await Table.open(PERFECT), { room, clients } = table, { near } = room.match.figures;
    let id = 1000;
    const send = (command: unknown[], times = 1) => {
      for (let n = 0; n < (repeated ? times : 1); n++) room.receive('near', packet(++id, [command]));
    };
    table.run(60);
    send(wire(1, room.tick + 1, BUTTON.powerPressed));
    for (let seq = 2; seq <= 40; seq++) { table.step(); send(wire(seq, room.tick + 1, 0, 0, seq / 100)); }
    table.until(() => room.match.flow.state === 'rally', 3);
    table.run(40); // the service follow-through has to finish first
    expect(room.commandState('near').ack).toBe(40);
    feed(room, inReach(room.match.players.near.pos));

    let windows = 0, state = near.swing.state, ack = 40;
    const seen: Record<Side, string[]> = { near: [], far: [] };
    const watch = () => {
      if (near.swing.state === 'swinging' && state !== 'swinging') windows++;
      state = near.swing.state;
      expect(room.commandState('near').ack).toBeGreaterThanOrEqual(ack);
      ack = room.commandState('near').ack;
      for (const side of SIDES) seen[side].push(JSON.stringify([clients[side].latest!.tick, clients[side].latest!.shuttle]));
    };
    send(wire(41, room.tick + 1, BUTTON.powerPressed | BUTTON.powerReleased), 2);
    if (repeated) room.receive('near', packet(++id, [wire(39, room.tick + 1, BUTTON.powerPressed | BUTTON.powerReleased)]));
    table.until(() => strokes(room, 'near') > 0, 3, watch);
    expect(ack).toBe(41);
    if (repeated) send(wire(41, room.tick + 1, BUTTON.powerPressed | BUTTON.powerReleased), 2);
    send(wire(42, room.tick + 1, 0, 1), 3);
    table.run(60, watch);
    expect(ack).toBe(42);
    expect(windows).toBe(1);
    expect(strokes(room, 'near')).toBe(1);
    expect(seen.near).toEqual(seen.far);
    expect(room.rejected.duplicate ?? 0).toBe(repeated ? 6 : 0);
    return { log: room.log, at: room.match.players.near.pos.toArray(), shuttle: room.match.shuttle.state.pos.toArray() };
  }

  it('41 hai lần rồi 39, sau đó 42: một cú đánh, giống hệt khi không lặp', async () => {
    expect(await play(true)).toEqual(await play(false));
  });

  it('từ chối sai ghế, sai trận, sai định dạng, lệnh quá xa và gửi quá nhanh', async () => {
    const { room } = await Table.open(PERFECT);
    room.receive(undefined, packet(1, [wire(1, 1)]));
    room.receive('near', { ...packet(1, [wire(1, 1)]), match: 'other' });
    room.receive('near', packet(2, [wire(1, netConfig.server.maxLeadTicks + 1)]));
    room.receive('near', packet(3, [wire(2, 1)]));
    for (const bad of [null, 7, {}, packet(4, [[1, 1]]), packet(4, [wire(1.5, 1)]), packet(4, [wire(1, 1, -1)]),
      packet(4, [[1, 1, 0, Infinity, 0, 0, 0, 0, 0]]), packet(4, Array(65).fill(wire(1, 1))), { ...packet(4, []), v: 99 }]) {
      room.receive('near', bad);
    }
    expect(room.rejected).toEqual({ seat: 1, match: 1, future: 1, gap: 1, malformed: 9 });
    expect(room.commandState('near')).toEqual({ ack: 0, waiting: 0 });
    for (let n = 1; n <= 200; n++) room.receive('near', packet(n, [wire(n, 1)]));
    expect(room.rejected.rate).toBeGreaterThan(100);
    expect(room.commandState('near').waiting).toBe(netConfig.server.commandBurst);
    expect(parsePacket(packet(1, [[1, 1, 0, 50, -50, 99, -99, 0, 0]]))!.commands[0])
      .toMatchObject({ moveX: 1, moveY: -1, aimX: 8, aimZ: -8 });
  });
});

describe('D03-05 · Đứng hình và menu không dừng máy chủ', () => {
  it('đập hoàn hảo, mở menu A 240 tick rồi đóng', async () => {
    const table = await rally(inReach), { room, clients: { near: a, far: b } } = table;
    a.press('smashPressed');
    table.until(() => a.effects.some(e => e.type === 'hit' && e.owner === 'near' && e.shot === 'halfSmash'), 3);
    expect(a.effects.at(-1)).toMatchObject({ shot: 'halfSmash', grade: 'perfect' });

    const stopped = a.view(), hitTick = room.tick, predicted = a.tick;
    table.step();
    expect(a.view()).toBe(stopped);
    expect(room.tick).toBe(hitTick + 1);
    expect(a.tick).toBeGreaterThan(predicted);
    table.run(Math.ceil(config.fx.hitStopPerfect * netConfig.tickRate));
    expect(a.view()).not.toBe(stopped);

    a.effects.length = 0;
    a.openMenu();
    const still = a.view(), start = room.tick, seen = new Set<string>();
    let phase: NetView['phase'] = 'rally';
    table.run(240, () => { const v = b.view(); phase = v.phase; seen.add(v.shuttle.toArray().join()); });
    expect(room.tick).toBe(start + 240);
    expect(a.view()).toBe(still);
    expect(phase).not.toBe('rally');
    expect(seen.size).toBeGreaterThan(20);

    expect(a.leaveNeedsWarning).toBe(true);
    a.closeMenu();
    table.run(12);
    expect(a.view()).toMatchObject({ phase: room.match.flow.state, score: room.match.flow.rules.score,
      server: room.match.flow.rules.server, rally: 1 });
    expect(a.rallies).toEqual(b.rallies);
    expect(a.effects).toEqual([]);
    expect(strokes(room, 'near')).toBe(1);
  });
});

describe('Trang bị treo rồi chạy tiếp', () => {
  it.each([1, 2, 5, 10, 20])('sau %i giây vẫn điều khiển được, không kẹt lệnh', async seconds => {
    const table = await Table.open({ rttMs: 100, jitterMs: 20, lossPercent: 1 }), { room, clients: { near: a } } = table;
    let n = 0;
    const wiggle = () => { n++; a.set({ moveX: Math.sin(n / 9), aimX: Math.cos(n / 7) }); };
    table.run(240, wiggle);
    table.asleep = 'near'; table.run(seconds * netConfig.tickRate);
    table.asleep = null; table.run(240, wiggle);
    const { ack } = room.commandState('near');
    table.run(120, wiggle);
    expect(room.commandState('near').ack, JSON.stringify(room.rejected)).toBeGreaterThan(ack + 10);
    a.set({ moveX: 0 }); table.run(120);
    expect(a.pending.length).toBeLessThan(5);
  });
});

describe('D03-06 · Dự đoán vượt giới hạn', () => {
  it('máy chủ giữ A trong vùng, B chỉ thấy vị trí hợp lệ, A khớp lại trong 1 cm', async () => {
    const limit = COURT.singlesHalfWidth + config.movement.sideLimit;
    // Only reachable from outside the walkable area.
    const table = await rally(a => new Vector3(limit + 1.6, 0, a.z), { rttMs: 100, jitterMs: 0, lossPercent: 0 });
    const { room, clients: { near: a, far: b } } = table, server = room.match.players.near;
    const valid: number[] = [];
    server.pos.x = limit - 0.2;
    table.run(30);
    a.set({ moveX: 1 });
    table.hold = { side: 'near', snapshots: [] };
    let furthest = 0;
    table.run(60, () => {
      a.player.restrictTo({ minX: -20, maxX: 20, minZ: 0, maxZ: 20 });
      furthest = Math.max(furthest, a.player.pos.x);
      if (a.tick % 20 === 0) { a.press('powerPressed'); a.press('powerReleased'); }
      expect(server.pos.x).toBeLessThanOrEqual(limit);
      valid.push(b.latest!.foe[0]);
      const x = b.view().foe.x;
      expect(x).toBeGreaterThanOrEqual(Math.min(...valid) - 1e-9);
      expect(x).toBeLessThanOrEqual(Math.max(...valid) + 1e-9);
    });
    expect(furthest).toBeGreaterThan(limit + 0.3);
    expect(strokes(room, 'near')).toBe(0);

    a.set({ moveX: 0 });
    const { snapshots } = table.hold;
    table.hold = null;
    snapshots.forEach(s => a.receive(JSON.parse(s) as Snapshot));
    table.run(60);
    expect(a.pending).toHaveLength(0);
    expect(room.commandState('near').waiting).toBe(0);
    expect(a.player.pos.distanceTo(server.pos)).toBeLessThan(0.01);
    expect(a.stats().corrections).toBeGreaterThan(0);
    expect(strokes(room, 'near')).toBe(0);
  });
});

describe('Mạng mô phỏng', () => {
  const fates = (seed: number) => {
    const link = new NetworkSim<number>({ rttMs: 180, jitterMs: 40, lossPercent: 10, duplicatePercent: 10, reorderPercent: 10 }, seed);
    const got: number[] = [];
    for (let n = 0; n < 500; n++) { link.send(n * 10, n); got.push(...link.poll(n * 10)); }
    return { got: [...got, ...link.poll(Infinity)], stats: link.stats };
  };
  it('cùng hạt cho cùng kết quả, có mất, lặp và đảo thứ tự', () => {
    const { got, stats } = fates(SEED);
    expect(fates(SEED).got).toEqual(got);
    expect(fates(SEED + 1).got).not.toEqual(got);
    expect(stats.lost).toBeGreaterThan(0);
    expect(stats.duplicated).toBeGreaterThan(0);
    expect(got.length).toBe(stats.sent - stats.lost + stats.duplicated);
    expect(got.some((n, i) => i > 0 && n < got[i - 1])).toBe(true);
  });
});

describe('Trạng thái di chuyển trên đường truyền', () => {
  it('khôi phục giữa cú nhảy rồi đi tiếp y hệt, không mang theo ghế', () => {
    const dt = 1 / netConfig.tickRate, move = { ...emptyIntent(), moveX: 1, sprint: true };
    const a = new PlayerController('kai', 'near'), b = new PlayerController('kai', 'near', 's1');
    a.restrictTo({ minX: 0, maxX: 2, minZ: 2, maxZ: 6 });
    a.step(dt, { ...move, jumpPressed: true });
    for (let n = 0; n < 20; n++) a.step(dt, move);
    expect(a.grounded).toBe(false);
    applyPlayer(b, JSON.parse(JSON.stringify(encodePlayer(a))));
    expect(encodePlayer(b)).toEqual(encodePlayer(a));
    expect(b.seatId).toBe('s1');
    for (let n = 0; n < 120; n++) { a.step(dt, move); b.step(dt, move); }
    expect(b.grounded).toBe(true);
    expect(b.pos.distanceTo(a.pos)).toBeLessThan(0.001);
  });
});
