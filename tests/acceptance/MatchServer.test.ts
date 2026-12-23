import { fork, type ChildProcess } from 'node:child_process';
import { connect as dial, createServer as createTcpServer, type AddressInfo, type Socket } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Group } from 'three';
import { build } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import modelUrl from '../../public/models/athlete.glb?url&inline';
import { AutoPlayer } from '../../prototypes/match-server/AutoPlayer';
import { NetClient } from '../../src/net/NetClient';
import { netConfig } from '../../src/net/NetConfig';
import { PROTOCOL_VERSION } from '../../src/net/Protocol';
import { createRoom, joinRoom, openLink, type RoomLink, type RoomTicket, type ServerMessage } from '../../src/net/RoomLink';
import type { Side } from '../../src/game/types';
import { RoomHost, type Peer, type RoomResult } from '../../src/server/RoomHost';
import { serverConfig } from '../../src/server/serverConfig';
import { parseSimulationTemplate } from '../../src/simulation/SimulationFigure';

const TICK_MS = 1000 / netConfig.tickRate;

describe('RoomHost', () => {
  const TICKETS = { near: 'near-ticket', far: 'far-ticket' };
  let template: Group;
  beforeAll(async () => { template = await parseSimulationTemplate(Uint8Array.from(atob(modelUrl.split(',')[1]), c => c.charCodeAt(0)).buffer); });

  /** A host with one open room 'R' and a hand-moved clock. */
  function setup() {
    const closed: string[] = [], results: RoomResult[] = [];
    const host = new RoomHost(template, (room, result) => { closed.push(`${room}:${result.why}`); results.push(result); });
    const connect = () => {
      const heard: ServerMessage[] = [];
      const peer: Peer & { heard: ServerMessage[]; open: boolean; unsent: number } = {
        heard, open: true, unsent: 0, send: text => heard.push(JSON.parse(text)), close() { this.open = false; }, backlog() { return this.unsent; },
      };
      return peer;
    };
    const enter = async (ticket: string, now = 0, v = PROTOCOL_VERSION) => {
      const peer = connect();
      await host.receive(peer, 'R', JSON.stringify({ type: 'join', v, ticket }), now);
      return peer;
    };
    host.open('R', TICKETS, 0);
    return { host, closed, results, connect, enter };
  }
  const types = (p: { heard: ServerMessage[] }) => p.heard.map(m => m.type);

  it('starts one match for the holders of both tickets', async () => {
    const { host, enter } = setup();
    const a = await enter(TICKETS.near), b = await enter(TICKETS.far);
    expect(types(a)).toEqual(['waiting', 'start']);
    expect(b.heard).toEqual([{ type: 'start', side: 'far', match: (a.heard[1] as { match: string }).match }]);
    expect(host.playing).toBe(1);
  });

  it('refuses a wrong ticket and an old version without disturbing the room', async () => {
    const { host, enter } = setup();
    const a = await enter(TICKETS.near);
    for (const [ticket, v, why] of [['guess', PROTOCOL_VERSION, 'ticket'], [TICKETS.far, 0, 'version']] as const) {
      const p = await enter(ticket, 0, v);
      expect(p.heard).toEqual([{ type: 'refused', why }]);
      expect(p.open).toBe(false);
    }
    expect(a.open).toBe(true);
    expect(host.size).toBe(1);
  });

  it('closes a connection whose first message is not a join', async () => {
    const { host, connect } = setup();
    for (const text of ['', 'null', '[]', '{"type":"input","packet":{}}']) {
      const p = connect();
      await host.receive(p, 'R', text, 0);
      expect(p.open, text).toBe(false);
    }
    expect(host.size).toBe(1);
  });

  it('runs 120 ticks a second and drops a long stall instead of replaying it', async () => {
    const { host, enter } = setup();
    const a = await enter(TICKETS.near); await enter(TICKETS.far);
    const lastTick = () => (a.heard.filter(m => m.type === 'snapshot').at(-1) as { snapshot: { tick: number } }).snapshot.tick;
    for (let t = 0; t <= 1000; t += 10) host.run(() => t);
    expect(lastTick()).toBe(120);
    host.run(() => 6000);
    expect(lastTick()).toBeLessThanOrEqual(126);
    expect(host.droppedMs).toBeGreaterThan(4900);
  });

  it('skips snapshots for a connection that cannot keep up', async () => {
    const { host, enter } = setup();
    const a = await enter(TICKETS.near), b = await enter(TICKETS.far);
    a.unsent = serverConfig.maxBacklogBytes + 1;
    for (let t = 0; t <= 200; t += 10) host.run(() => t);
    expect(types(a)).not.toContain('snapshot');
    expect(types(b)).toContain('snapshot');
  });

  it('frees rooms nobody enters, rooms without a second player and matches gone silent', async () => {
    const empty = setup(), alone = setup(), silent = setup();
    await alone.enter(TICKETS.near);
    await silent.enter(TICKETS.near); await silent.enter(TICKETS.far);
    for (const [{ host, closed }, limit, why] of [[empty, serverConfig.firstPlayerMs, 'expired'],
      [alone, serverConfig.secondPlayerMs, 'expired'], [silent, serverConfig.holdMs, 'expired']] as const) {
      host.sweep(limit); expect(closed).toEqual([]);
      host.sweep(limit + 1); expect(closed).toEqual([`R:${why}`]);
      expect(host.size).toBe(0);
    }
  });

  it('lets the creator drop out while waiting, and starts only when both are there', async () => {
    const { host, closed, enter } = setup();
    host.drop(await enter(TICKETS.near));
    host.sweep(60_000);
    const b = await enter(TICKETS.far, 60_000);
    expect(types(b)).toEqual(['waiting']);
    const a = await enter(TICKETS.near, 61_000);
    expect([types(a), types(b)]).toEqual([['start'], ['waiting', 'start']]);
    expect(closed).toEqual([]);
  });

  it('gives the seat to the newest connection with its ticket', async () => {
    const { host, enter } = setup();
    const old = await enter(TICKETS.near), b = await enter(TICKETS.far), again = await enter(TICKETS.near);
    expect(old.heard.at(-1)).toEqual({ type: 'closed', why: 'replaced' });
    expect(old.open).toBe(false);
    expect(types(again)).toEqual(['start']);
    host.drop(old);
    expect(types(b)).toEqual(['start']);
    expect(host.playing).toBe(1);
  });

  describe('D06 · Kết nối lại', () => {
    /** Two real clients on the host, on a virtual clock. A closed connection leaves its client behind. */
    async function table() {
      const { host, closed, results, enter } = setup();
      let now = 0;
      const seats = {} as Record<Side, { peer: Awaited<ReturnType<typeof enter>>; client: NetClient; bot: AutoPlayer | null; read: number; online: boolean }>;
      const join = async (side: Side, bot = true) => {
        const peer = await enter(TICKETS[side], now);
        const seat = seats[side] = { peer, client: null as unknown as NetClient, bot: null as AutoPlayer | null, read: 0, online: true };
        const settle = () => {
          for (const m of peer.heard.slice(seat.read)) {
            seat.read++;
            if (m.type === 'start') {
              seat.client = new NetClient({ match: m.match, side: m.side, send: p => {
                if (seat.online) void host.receive(peer, 'R', JSON.stringify({ type: 'input', packet: p }), now);
              } });
              seat.bot = bot ? new AutoPlayer(seat.client, side, side === 'near' ? 42 : 43) : null;
            }
            if (m.type === 'snapshot') seat.client.receive(m.snapshot);
          }
        };
        return Object.assign(seat, { settle });
      };
      const step = () => {
        now += TICK_MS;
        host.run(() => now);
        for (const s of Object.values(seats)) {
          if (!s.online || !s.peer.open) continue;
          (s as unknown as { settle(): void }).settle();
          s.bot?.think(); s.client?.advance();
        }
        if (Math.floor(now / 1000) !== Math.floor((now - TICK_MS) / 1000)) host.sweep(now);
      };
      const run = (seconds: number) => { for (let n = 0; n < seconds * netConfig.tickRate; n++) step(); };
      const until = (done: () => boolean, seconds = 60) => { for (let n = 0; n < seconds * netConfig.tickRate; n++) { if (done()) return; step(); } throw new Error('Not reached'); };
      const cut = (side: Side) => { seats[side].online = false; host.drop(seats[side].peer); };
      /** The server's own record of the running match. */
      const truth = () => (host as unknown as { rooms: Map<string, { match: import('../../src/server/MatchRoom').MatchRoom }> }).rooms.get('R')!.match;
      const rallies = () => truth().log.filter(e => e.type === 'rally');
      return { host, closed, results, seats, join, run, until, cut, truth, rallies, enter, now: () => now };
    }

    it('D06-01 nối lại sau 5 giây khi đang giữ cầu giao', async () => {
      const t = await table();
      await t.join('near', false); await t.join('far'); t.run(1);
      const { placement } = t.seats.far.client.latest!, { id } = t.truth();
      t.cut('near'); t.run(5);
      expect(t.seats.far.peer.open).toBe(true);
      expect(t.seats.far.peer.heard).toContainEqual({ type: 'opponent', away: true, holdMs: serverConfig.holdMs });
      await t.join('near'); t.run(0.2);
      expect(t.seats.far.peer.heard).toContainEqual({ type: 'opponent', away: false, holdMs: serverConfig.holdMs });
      expect(t.seats.near.peer.heard[0]).toEqual({ type: 'start', side: 'near', match: id });
      for (const s of Object.values(t.seats)) expect(s.client.latest).toMatchObject({ phase: 'serving', server: 'near', score: { near: 0, far: 0 }, placement });
      // The returned player can really play on.
      t.until(() => t.seats.near.client.rallies.length > 0 && t.seats.far.client.rallies.length > 0);
      expect(t.seats.near.client.rallies).toEqual(t.rallies());
      expect(t.truth().log.some(e => e.type === 'hit' && e.owner === 'near')).toBe(true);
    });

    it('D06-02 nối lại sau 25 giây khi đang đánh giữa pha', async () => {
      const t = await table();
      await t.join('near'); await t.join('far');
      t.until(() => t.truth().log.filter(e => e.type === 'hit').length >= 2 && t.truth().match.flow.state === 'rally');
      const during = t.rallies().length;
      t.cut('near'); t.run(25);
      expect(t.seats.far.peer.open).toBe(true);
      expect(t.rallies().length).toBeGreaterThan(during);
      await t.join('near', false); t.run(0.2);
      const { client } = t.seats.near, { rules } = t.truth().match.flow;
      expect(client.latest).toMatchObject({ match: t.truth().id, score: rules.score, server: rules.server, phase: t.seats.far.client.latest!.phase });
      expect(client.rallies).toEqual(t.rallies());
      // Points from before the return are known but their effects are not played again.
      expect(client.effects.filter(e => t.truth().tick - e.tick > 120)).toEqual([]);
      t.run(10);
      expect(t.closed).toEqual([]);
    });

    it('D06-03 nối lại sau 5 giây khi vừa chốt điểm cuối', async () => {
      const t = await table();
      await t.join('near'); await t.join('far'); t.run(0.5);
      Object.assign(t.truth().match.flow.rules.score, { near: 10, far: 9 });
      const { rules } = t.truth().match.flow;
      let over = false; t.truth().match.events.on('gameOver', () => { over = true; });
      t.until(() => over, 300);
      const score = { ...rules.score }, { id } = t.truth();
      t.cut('near'); t.run(5);
      expect(t.closed).toEqual([]);
      await t.join('near'); t.run(0.5);
      for (const s of Object.values(t.seats)) expect(s.client.latest).toMatchObject({ match: id, score, winner: rules.winner() });
      t.run(5);
      expect(t.results).toEqual([{ why: 'finished', match: id, score, winner: rules.winner() }]);
    });

    it('D06-04 quá hạn giữ ghế xử thua đúng một lần, rời chủ động cũng vậy', async () => {
      const late = await table();
      await late.join('near'); await late.join('far'); late.run(1);
      late.cut('near'); late.run(29);
      expect(late.closed).toEqual([]);
      late.run(6);
      expect(late.results).toHaveLength(1);
      expect(late.results[0]).toMatchObject({ why: 'away', by: 'near', winner: 'far' });
      expect(late.seats.far.peer.heard.at(-1)).toEqual({ type: 'closed', why: 'away', by: 'near' });
      for (let n = 0; n < 2; n++) expect((await late.enter(TICKETS.near, late.now())).heard).toEqual([{ type: 'refused', why: 'ticket' }]);
      expect(late.results).toHaveLength(1);

      const quit = await table();
      await quit.join('near'); await quit.join('far'); quit.run(1);
      await quit.host.receive(quit.seats.near.peer, 'R', '{"type":"leave"}', quit.now());
      quit.host.drop(quit.seats.near.peer); quit.run(40);
      expect(quit.results).toHaveLength(1);
      expect(quit.results[0]).toMatchObject({ why: 'left', by: 'near', winner: 'far' });
    });

    it('D06-05 lỗi máy chủ hủy trận, không xử thua ai', async () => {
      const t = await table(), quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
      await t.join('near'); await t.join('far'); t.run(1);
      t.truth().match.step = () => { throw new Error('simulated fault'); };
      t.run(0.1); quiet.mockRestore();
      expect(t.results).toEqual([{ why: 'server', match: expect.any(String), score: { near: 0, far: 0 }, winner: null }]);
      for (const s of Object.values(t.seats)) expect(s.peer.heard.at(-1)).toEqual({ type: 'closed', why: 'server' });
    });

    it('báo cho người quay lại biết đối thủ đang mất mạng', async () => {
      const t = await table();
      await t.join('near'); await t.join('far'); t.run(1);
      t.cut('near'); t.cut('far'); t.run(2);
      const { peer } = await t.join('near');
      expect(peer.heard).toEqual([{ type: 'start', side: 'near', match: t.truth().id }, { type: 'opponent', away: true, holdMs: expect.closeTo(serverConfig.holdMs - 2000, -2) }]);
    });

    it('không xử thua ai khi cả hai cùng mất mạng', async () => {
      const t = await table();
      await t.join('near'); await t.join('far'); t.run(1);
      t.cut('near'); t.run(10); t.cut('far'); t.run(25);
      expect(t.results).toMatchObject([{ why: 'expired', winner: null }]);
    });

    it('nhận ra kết nối chết mà không đóng, rồi giữ ghế như thường', async () => {
      const t = await table();
      await t.join('near'); await t.join('far'); t.run(1);
      t.seats.near.online = false; t.run(5);
      const notice = t.seats.far.peer.heard.find(m => m.type === 'opponent')!;
      expect(notice.away).toBe(true);
      // The time already spent in silence is not offered again.
      expect(notice.holdMs).toBeLessThan(serverConfig.holdMs - serverConfig.awayMs);
      expect(notice.holdMs).toBeGreaterThan(serverConfig.holdMs - serverConfig.awayMs - 1100);
      await t.join('near'); t.run(35);
      expect(t.closed).toEqual([]);
    });
  });
});

describe('Online service with two match processes', () => {
  const out = mkdtempSync(join(tmpdir(), 'jerry-server-'));
  let service: ChildProcess, url = '';
  const log: Record<string, unknown>[] = [], links: RoomLink[] = [], timers: ReturnType<typeof setInterval>[] = [];
  const status = async () => await (await fetch(url + '/api/status')).json() as { rooms: number; workers: { id: number; ready: boolean; rooms: number }[] };
  const until = async (done: () => boolean | Promise<boolean>) => {
    await vi.waitFor(async () => { if (!await done()) throw new Error(`Not reached: ${done}`); }, { timeout: 8000, interval: 30 });
  };

  beforeAll(async () => {
    await build({ configFile: 'vite.server.config.ts', logLevel: 'error', build: { outDir: out } });
    service = fork(join(out, 'main.js'), { silent: true, env: { ...process.env, PORT: '0', HOST: '127.0.0.1', MATCH_WORKERS: '2', ROOMS_PER_WORKER: '1' } });
    let text = '';
    service.stdout!.on('data', d => {
      const lines = (text += d).split('\n'); text = lines.pop()!;
      log.push(...lines.map(l => JSON.parse(l) as Record<string, unknown>));
    });
    await until(() => log.filter(l => l.ready).length === 2 && log.some(l => l.listening));
    url = log.find(l => l.listening)!.listening as string;
  }, 30_000);
  afterEach(async () => {
    timers.splice(0).forEach(clearInterval); links.splice(0).forEach(l => l.close());
    await until(async () => (await status()).rooms === 0);
  });
  afterAll(async () => {
    const gone = new Promise(resolve => service.once('exit', resolve));
    service.kill('SIGTERM'); await gone;
    rmSync(out, { recursive: true });
  });

  /** A real client on a real socket; the test player plays its seat. */
  function play(ticket: RoomTicket, server = url) {
    const seat = { ended: '', client: null as NetClient | null, starts: 0, outages: 0 };
    const link = openLink(server, ticket, m => {
      if (m.type === 'reconnecting') seat.outages++;
      if (m.type === 'start') {
        seat.starts++;
        const client = seat.client = new NetClient({ match: m.match, side: m.side, send: p => link.send(p) });
        const player = new AutoPlayer(client, m.side, m.side === 'near' ? 42 : 43), begun = performance.now();
        let ticks = 0;
        timers.push(setInterval(() => { for (; client === seat.client && ticks < (performance.now() - begun) / TICK_MS; ticks++) { player.think(); client.advance(); } }, 4));
      }
      if (m.type === 'snapshot') seat.client!.receive(m.snapshot);
      if (m.type === 'closed' || m.type === 'refused') seat.ended = m.why;
    });
    links.push(link);
    return { ...seat, seat, link };
  }
  async function match() {
    const ticket = await createRoom(url);
    const a = play(ticket), b = play(await joinRoom(url, ticket.room.toLowerCase()));
    await until(() => Boolean(a.seat.client?.latest && b.seat.client?.latest));
    return { ticket, a, b };
  }

  it('plays a rally that both players see the same way', async () => {
    const { a, b } = await match();
    const [x, y] = [a.seat.client!, b.seat.client!];
    await expect.poll(() => Math.min(x.rallies.length, y.rallies.length), { timeout: 40_000 }).toBeGreaterThan(0);
    expect(x.rallies[0]).toEqual(y.rallies[0]);
    expect(x.latest!.match).toBe(y.latest!.match);
  }, 50_000);

  it('spreads rooms over processes, answers 503 when full and frees a room after a player leaves', async () => {
    const { a, b } = await match();
    await match();
    expect((await status()).workers.map(w => w.rooms)).toEqual([1, 1]);
    await expect(createRoom(url)).rejects.toMatchObject({ status: 503 });
    a.link.close();
    await until(() => b.seat.ended === 'left');
    await until(async () => (await status()).rooms === 1);
    await match();
  }, 30_000);

  it('brings a player back into the same match after the network drops, and gives the seat to nobody else', async () => {
    let up = true;
    const wires = new Set<Socket>();
    const network = createTcpServer(near => {
      if (!up) return void near.destroy();
      const far = dial(Number(new URL(url).port), '127.0.0.1');
      for (const s of [near, far]) { wires.add(s); s.on('error', () => {}); s.on('close', () => { wires.delete(s); near.destroy(); far.destroy(); }); }
      near.pipe(far).pipe(near);
    });
    await new Promise<void>(ready => network.listen(0, '127.0.0.1', ready));
    try {
      const ticket = await createRoom(url), a = play(ticket, `http://127.0.0.1:${(network.address() as AddressInfo).port}`);
      const b = play(await joinRoom(url, ticket.room));
      await until(() => Boolean(a.seat.client?.latest && b.seat.client?.latest));
      const { match: id } = a.seat.client!.latest!;
      up = false; wires.forEach(w => w.destroy());
      await until(() => a.seat.outages === 1);
      await expect(joinRoom(url, ticket.room)).rejects.toMatchObject({ status: 409 });
      await new Promise(r => setTimeout(r, 1500));
      up = true;
      await until(() => a.seat.starts === 2 && Boolean(a.seat.client!.latest));
      expect(a.seat.client!.latest!.match).toBe(id);
      const { tick } = a.seat.client!.latest!;
      await until(() => a.seat.client!.latest!.tick > tick + 60);
      expect([a.seat.ended, b.seat.ended, b.seat.starts]).toEqual(['', '', 1]);
    } finally { wires.forEach(w => w.destroy()); network.close(); }
  }, 30_000);

  it('answers 404 for an unknown room', async () => {
    await expect(joinRoom(url, 'NOROOM')).rejects.toMatchObject({ status: 404 });
  });

  it('keeps the other process playing when one dies, and starts a new one', async () => {
    const first = await match(), second = await match();
    const { workers } = await status(), dead = log.filter(l => l.room === undefined && l.worker === workers[0].id && l.pid).at(-1)!;
    process.kill(dead.pid as number, 'SIGKILL');
    await until(() => [first, second].some(m => m.a.seat.ended === 'gone' && m.b.seat.ended === 'gone'));
    const alive = [first, second].find(m => !m.a.seat.ended)!;
    const tick = alive.a.seat.client!.latest!.tick;
    await until(() => alive.a.seat.client!.latest!.tick > tick + 120);
    await until(async () => (await status()).workers.every(w => w.ready));
    expect((await status()).rooms).toBe(1);
  }, 30_000);
});
