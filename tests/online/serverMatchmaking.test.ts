import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import type { LobbyOptions } from '../../server/Lobby';
import { lobbyConfig } from '../../server/LobbyConfig';
import { startMatchServer, type MatchServer } from '../../server/MatchServer';
import { OnlineTable, Seat } from './onlineTable';

const ANYONE_S = lobbyConfig.matchAnyoneMs / 1000;
/** Ping and skill of a member; null is not known. */
type Member = readonly [ping: number | null, skill: number | null];
const A: Member = [40, 1000], B: Member = [40, 1010], C: Member = [180, 1800];
/** So far apart that only the end of the widening brings them together. */
const EDGE: Member = [40, 0], OTHER_EDGE: Member = [40, 1_000_000];

/** One seat per member, with ids 1, 2, 3...; nobody searches yet. */
function members(list: readonly Member[], limits: LobbyOptions['limits'] = {}) {
  const table = new OnlineTable(limits, { skill: id => list[id - 1][1] });
  return { table, seats: list.map(([ping], n) => Object.assign(new Seat(table, n + 1), { ping })) };
}
/** Search one after the other, so the first has waited longest. */
async function search(table: OnlineTable, ...seats: Seat[]) {
  for (const s of seats) { s.session.quick({ court: s.id === 1 ? 'training-center' : 'jerry-outdoor', character: 'kai' }); await table.run(.1); }
}
const statuses = (...seats: Seat[]) => seats.map(s => s.state.status);

describe('D05-01 · ghép theo độ trễ và trình độ', () => {
  it('A với B thành một trận dù C tìm trước; C vẫn chờ và hủy được; đấu lại có mã mới, 0–0 và kết quả riêng', async () => {
    const { table, seats: [c, a, b] } = members([C, A, B]);
    await search(table, c, a, b);
    expect(statuses(c, a, b)).toEqual(['queued', 'offered', 'offered']);
    a.session.accept(); b.session.accept();
    await table.until(() => Boolean(a.session.client?.latest && b.session.client?.latest), 5);
    expect(table.matches).toHaveLength(1); expect(a.room!.match).toBe(b.room!.match);
    expect(table.lobby.stats).toMatchObject({ rooms: 1, offers: 0, queue: 1 }); expect(c.state.status).toBe('queued');
    c.session.leave(); await table.run(.1);
    expect(c.state.status).toBe('lobby'); expect(table.lobby.stats.queue).toBe(0);

    const over = () => a.room?.state === 'over' && b.room?.state === 'over', first = table.match;
    await table.until(over, 400);
    a.session.rematch(); b.session.rematch();
    await table.until(() => table.matches.length === 2, 10);
    const second = table.match;
    expect(second.id).not.toBe(first.id); expect(second.score).toEqual({ near: 0, far: 0 });
    await table.until(() => a.room?.state === 'playing', 5);
    await table.until(over, 400);
    a.session.leave(); b.session.leave(); await table.run(.2);
    expect(statuses(a, b)).toEqual(['lobby', 'lobby']);
    expect(table.records.map(r => [r.match, r.kind, r.end])).toEqual([[first.id, 'quick', 'score'], [second.id, 'quick', 'score']]);
    expect(table.records[0]).not.toBe(table.records[1]);
    // Nothing the server says or stores speaks of a rank.
    expect(JSON.stringify([table.records, a.got.filter(m => m.type !== 'snapshot')])).not.toMatch(/rank|rating|skill/i);
    expect(table.lobby.stats).toMatchObject({ rooms: 0, offers: 0, queue: 0 });
  }, 30_000);
});

describe('mở rộng tìm kiếm', () => {
  it('hai người rất lệch chỉ được ghép khi hết thời gian mở rộng', async () => {
    const { table, seats: [a, b] } = members([EDGE, OTHER_EDGE]);
    await search(table, a, b);
    await table.run(ANYONE_S - 1);
    expect(statuses(a, b)).toEqual(['queued', 'queued']);
    await table.run(1);
    expect(statuses(a, b)).toEqual(['offered', 'offered']);
  });

  it.each<[string, Member]>([['trình độ', [40, 1150]], ['ping', [130, 1000]]])('chỉ lệch %s vừa phải thì được ghép sớm hơn, nhưng không ghép ngay', async (_, other) => {
    const { table, seats: [a, b] } = members([[40, 1000], other]);
    await search(table, a, b);
    expect(statuses(a, b)).toEqual(['queued', 'queued']);
    await table.run(ANYONE_S / 2);
    expect(statuses(a, b)).toEqual(['offered', 'offered']);
  });

  it('người mới vào được ghép ngay với người đã chờ đủ lâu', async () => {
    const { table, seats: [a, b] } = members([EDGE, OTHER_EDGE]);
    await search(table, a); await table.run(ANYONE_S);
    await search(table, b);
    expect(statuses(a, b)).toEqual(['offered', 'offered']);
  });

  it('thời gian máy chủ đứng hình không tính là thời gian chờ', async () => {
    const { table, seats: [a, b] } = members([EDGE, OTHER_EDGE]);
    await search(table, a, b);
    table.now += lobbyConfig.matchAnyoneMs;
    await table.run(ANYONE_S - 1);
    expect(statuses(a, b)).toEqual(['queued', 'queued']);
    await table.run(1.5);
    expect(statuses(a, b)).toEqual(['offered', 'offered']);
  });
});

describe('thứ tự ghép', () => {
  it('người chờ lâu nhất đi trước, với đối thủ gần nhất và trên sân của mình', async () => {
    // The last two would fit each other best, and the second came before the third.
    const { table, seats: [first, second, third, host] } = members([[40, 1000], [40, 1060], [40, 1050], A], { roomCap: 1 });
    host.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await table.run(.1);
    await search(table, first, second, third);
    expect(table.lobby.stats).toMatchObject({ queue: 3, offers: 0 });
    host.session.leave(); await table.run(.1);
    expect(statuses(first, second, third)).toEqual(['offered', 'queued', 'offered']);
    expect(third.state.offer!.court).toBe('training-center');
  });

  it.each<[string, Member, Member, string]>([
    ['ping, trình độ gần', [null, 1000], [180, 1010], 'offered'], ['ping, trình độ xa', [null, 1000], [180, 1800], 'queued'],
    ['trình độ, ping gần', [40, null], [50, 1800], 'offered'], ['trình độ, ping xa', [40, null], [180, null], 'queued'],
    ['cả hai', [null, null], [180, 1800], 'offered'],
  ])('chưa biết %s: chỉ xét phần đã biết', async (_, one, two, status) => {
    for (const pair of [[one, two], [two, one]]) {
      const { table, seats } = members(pair);
      await search(table, ...seats);
      expect(statuses(...seats)).toEqual([status, status]);
    }
  });
});

describe('ping đo trên socket thật', () => {
  let server: MatchServer;
  afterEach(() => server?.close());

  it('pingMs là thời gian đi về của từng kết nối', async () => {
    const DELAY_MS = 150;
    server = await startMatchServer({ port: 0, host: '127.0.0.1', authenticate: async () => ({ error: 'auth' }), createMatch: () => new Promise(() => {}) });
    const open = vi.spyOn(server.lobby, 'open');
    const connect = async (delay: number) => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}/badminton/ws`), pong = ws.pong.bind(ws);
      // ws answers pings through this method.
      ws.pong = ((...args: Parameters<typeof pong>) => { setTimeout(() => pong(...args), delay); }) as typeof ws.pong;
      await new Promise(resolve => ws.on('open', resolve));
      return open.mock.lastCall![0];
    };
    const far = await connect(DELAY_MS);
    expect(far.pingMs).toBeNull();
    const near = await connect(0);
    await vi.waitFor(() => { expect(near.pingMs).toEqual(expect.any(Number)); expect(far.pingMs).toEqual(expect.any(Number)); });
    // Timers may fire a moment early.
    expect(far.pingMs).toBeGreaterThan(DELAY_MS - 10);
    expect(near.pingMs).toBeLessThan(far.pingMs!);
  });

  it('lần đo đầu bị chậm vì máy đang bận tải trang thì các lần sau sửa lại ngay', async () => {
    const BUSY_MS = 200;
    server = await startMatchServer({ port: 0, host: '127.0.0.1', authenticate: async () => ({ error: 'auth' }), createMatch: () => new Promise(() => {}) });
    const open = vi.spyOn(server.lobby, 'open'), ws = new WebSocket(`ws://127.0.0.1:${server.port}/badminton/ws`), pong = ws.pong.bind(ws);
    let answered = 0;
    ws.pong = ((...args: Parameters<typeof pong>) => { setTimeout(() => pong(...args), answered++ ? 0 : BUSY_MS); }) as typeof ws.pong;
    await new Promise(resolve => ws.on('open', resolve));
    await vi.waitFor(() => expect(open.mock.lastCall![0].pingMs).toBeLessThan(BUSY_MS / 2), { timeout: 3000 });
  });

  it('bỏ qua pong bịa số, nếu không người đó chẳng bao giờ được ghép', async () => {
    server = await startMatchServer({ port: 0, host: '127.0.0.1', authenticate: async () => ({ error: 'auth' }), createMatch: () => new Promise(() => {}) });
    const open = vi.spyOn(server.lobby, 'open'), ws = new WebSocket(`ws://127.0.0.1:${server.port}/badminton/ws`), pong = ws.pong.bind(ws);
    ws.pong = (() => { pong('-1'); pong('x'); pong('-Infinity'); }) as typeof ws.pong;
    await new Promise(resolve => ws.on('open', resolve));
    const conn = open.mock.lastCall![0];
    await vi.waitFor(() => expect(conn.pingMs).toEqual(expect.any(Number)));
    expect(Number.isFinite(conn.pingMs)).toBe(true);
  });
});
