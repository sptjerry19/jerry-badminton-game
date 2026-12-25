import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ReservedRoom } from '../../server/game/EventRooms';
import { lobbyConfig } from '../../server/LobbyConfig';
import { MatchHistory } from '../../server/MatchHistory';
import { RewardReporter } from '../../server/RewardReporter';
import { RunningMatches } from '../../server/RunningMatches';
import type { LobbyRequest } from '../../src/net/LobbyProtocol';
import type { MatchResult } from '../../src/net/MatchResult';
import { endText, eventTitle } from '../../src/online/texts';
import { OnlineTable, Seat } from './onlineTable';

const SINGLES: ReservedRoom = { key: 'tournament:1:1', kind: 'tournament', format: 'singles', points: 11, seats: { s1: 1, s2: 2 } };
const DOUBLES: ReservedRoom = { key: 'friendly:1', kind: 'club', format: 'doubles', points: 11, seats: { s1: 1, s2: 2, s3: 3, s4: 4 } };

async function join(table: OnlineTable, code: string, ...seats: Seat[]) {
  for (const seat of seats) { seat.session.join(code, 'kai'); await table.until(() => seat.room !== null, 5); }
}
/** A reserved room with these accounts in it, in this order of arrival. */
async function inRoom(table: OnlineTable, spec: ReservedRoom, ...ids: number[]) {
  const code = table.lobby.reserve(spec), seats = ids.map(id => new Seat(table, id));
  await join(table, code, ...seats);
  await table.run(.1);
  return { code, seats };
}
async function start(table: OnlineTable, seats: Seat[]) {
  for (const seat of seats) seat.session.setReady(true);
  await table.until(() => seats.every(s => s.session.client?.latest), 10);
}
const ask = async (table: OnlineTable, seat: Seat, request: LobbyRequest) => { seat.wire.send(JSON.stringify(request)); await table.run(.1); };

describe('G03-04 · G04 · phòng giữ chỗ cho trận của câu lạc bộ và giải đấu', () => {
  it('G04: người không có tên nhận đúng câu trả lời của mã không tồn tại, và tính cùng giới hạn thử mã', async () => {
    const table = new OnlineTable(), code = table.lobby.reserve(SINGLES), stranger = new Seat(table, 9), other = new Seat(table, 8);
    const unknown = code === 'ABCDEF' ? 'ABCDEG' : 'ABCDEF';
    const tries = async (seat: Seat, what: string) => {
      const answers = [];
      for (let n = 0; n <= lobbyConfig.joinBurst; n++) { seat.session.join(what, 'kai'); await table.run(.1); answers.push(seat.state.problem, seat.room); }
      return answers;
    };
    expect(await tries(stranger, code)).toEqual(await tries(other, unknown));
    expect(stranger.of('room')).toEqual([]);
  });

  it('G04: mỗi người có tên ngồi đúng ghế dù vào theo thứ tự nào; phòng không có chủ', async () => {
    const table = new OnlineTable(), { seats: [second, first] } = await inRoom(table, SINGLES, 2, 1);
    expect(first.room).toMatchObject({ event: 'tournament', points: 11, court: 'jerry-outdoor', format: 'singles' });
    expect(first.room!.players.map(p => [p.seat, p.id, p.side, p.host])).toEqual([['s1', 1, 'near', undefined], ['s2', 2, 'far', undefined]]);
    expect([first.state.side, second.state.side]).toEqual(['near', 'far']);
    expect(JSON.stringify(first.got)).not.toContain('tournament:1:1');

    const four = new OnlineTable(), { seats } = await inRoom(four, DOUBLES, 4, 2, 3, 1);
    expect(seats[0].room!.players.map(p => [p.seat, p.id])).toEqual([['s1', 1], ['s2', 2], ['s3', 3], ['s4', 4]]);
  });

  it('G04: không đổi luật, đổi chỗ, thêm máy, mời, đuổi hay tìm trận được', async () => {
    const table = new OnlineTable(), { seats: [a, b] } = await inRoom(table, DOUBLES, 1, 2);
    b.session.setReady(true); await table.run(.1);
    const before = a.room;
    const requests: LobbyRequest[] = [{ type: 'configure', points: 21, court: 'night-stadium' }, { type: 'seat', seat: 's3' }, { type: 'seat-answer', from: 2, ok: true },
      { type: 'bot', seat: 's3', difficulty: 'easy' }, { type: 'invite' }, { type: 'kick', id: 2 }, { type: 'search', ranked: false }, { type: 'rematch' }];
    for (const request of requests) {
      const errors = a.of('error').length;
      await ask(table, a, request);
      expect([request.type, a.of('error').slice(errors).map(e => e.code)]).toEqual([request.type, ['bad-request']]);
    }
    expect(a.room).toEqual(before);
    expect(a.of('invite')).toEqual([]);
    // Two partners alone are no party, and not all named people are there.
    a.session.setReady(true); await table.run(.2);
    expect(a.room).toMatchObject({ state: 'waiting' });
  });

  it('G04: cùng khóa cùng mã; phòng trống vẫn còn, đóng sau thời gian chờ rồi được giữ lại bằng mã mới', async () => {
    const table = new OnlineTable(), code = table.lobby.reserve(SINGLES);
    await table.run(lobbyConfig.waitingRoomMs / 1000 - 1);
    expect(table.lobby.reserve(SINGLES)).toBe(code);
    await table.run(lobbyConfig.waitingRoomMs / 1000 - 1);
    expect(table.lobby.stats.rooms).toBe(1);
    await table.run(2);
    expect(table.lobby.stats.rooms).toBe(0);
    expect(table.lobby.reserve(SINGLES)).not.toBe(code);
  }, 60_000);

  it('G04: người rời trước trận, kể cả người duy nhất, không làm mất phòng và chỗ', async () => {
    const table = new OnlineTable(), { code, seats: [a, b] } = await inRoom(table, SINGLES, 1, 2);
    a.session.leave(); await table.run(.2);
    expect(b.room!.players.map(p => p.seat)).toEqual(['s2']);
    b.session.leave(); await table.run(.2);
    expect(table.lobby.stats.rooms).toBe(1);
    await join(table, code, b, a);
    await table.run(.1);
    expect(a.room!.players.map(p => [p.seat, p.id])).toEqual([['s1', 1], ['s2', 2]]);
  });

  it('G04: thu hồi trước trận thì đóng phòng và báo người trong phòng; đang đấu thì không đóng', async () => {
    const table = new OnlineTable(), { code, seats: [a] } = await inRoom(table, SINGLES, 1);
    table.lobby.release(SINGLES.key); await table.run(.2);
    expect(a.state).toMatchObject({ room: null, ended: { reason: 'expired' } });
    expect(endText(a.state.ended!)).toContain('Giải đấu');
    a.session.join(code, 'kai'); await table.run(.2);
    expect(a.state.problem).toBe('no-room');
    table.lobby.release(SINGLES.key);

    const next = await inRoom(table, { ...SINGLES, key: SINGLES.key, seats: { s1: 4, s2: 5 } }, 4, 5);
    await start(table, next.seats);
    table.lobby.release(SINGLES.key); await table.run(.2);
    expect(next.seats[0].room).toMatchObject({ state: 'playing' });
    expect(table.lobby.reserve(SINGLES)).toBe(next.code);
  });

  it('G04: hết chỗ hoặc tắt chơi online thì không giữ được phòng', () => {
    const full = new OnlineTable({ roomCap: 1 });
    full.lobby.reserve(SINGLES);
    expect(() => full.lobby.reserve(DOUBLES)).toThrow('server full');
    expect(full.lobby.reserve(SINGLES)).toMatch(/^.{6}$/);
    expect(() => new OnlineTable({ online: false }).lobby.reserve(SINGLES)).toThrow('online play is off');
    full.lobby.shutdown();
    expect(() => full.lobby.reserve(SINGLES)).toThrow();
  });

  it('G04: mất mạng 5 giây giữa trận thì về đúng ghế', async () => {
    const table = new OnlineTable(), { seats } = await inRoom(table, SINGLES, 2, 1), [b, a] = seats;
    await start(table, seats);
    b.lose(); await table.run(5);
    b.online = true;
    await table.until(() => a.state.away === null && b.room?.state === 'playing' && b.state.status === 'room', 10);
    expect(b.state).toMatchObject({ side: 'far', seat: 's2' });
    expect(table.records).toEqual([]);
  });

  it('G04: rời giữa trận đôi thì cả phòng đóng và đội đó thua', async () => {
    const table = new OnlineTable(), { seats } = await inRoom(table, DOUBLES, 1, 2, 3, 4);
    await start(table, seats);
    seats[2].session.leave(); await table.run(.2);
    expect(table.records).toMatchObject([{ kind: 'club', event: 'friendly:1', end: 'left', won: 'near', gone: 3 }]);
    expect(table.lobby.stats.rooms).toBe(0);
  });

  it('G03-04 · G04: đấu hết trận thì kết quả có loại và khóa, lưu lại được, và không đấu lại được', async () => {
    const dir = mkdtempSync(path(tmpdir(), 'jb-reserved-'));
    try {
      const table = new OnlineTable(), { seats: [b, a] } = await inRoom(table, SINGLES, 2, 1);
      await start(table, [b, a]);
      await table.until(() => table.records.length === 1 && a.room?.state === 'over', 600);
      expect(table.records[0]).toMatchObject({ kind: 'tournament', event: 'tournament:1:1', end: 'score' });
      expect(table.records[0].players.map(p => [p.id, p.seat, p.side])).toEqual([[1, 's1', 'near'], [2, 's2', 'far']]);
      const file = path(dir, 'matches.jsonl'), people = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
      new MatchHistory(file).add(table.records[0], people);
      expect([...new MatchHistory(file).finished()][0].result).toEqual(table.records[0]);

      await ask(table, a, { type: 'rematch' });
      expect(a.of('error').at(-1)!.code).toBe('bad-request');
      a.session.leave(); await table.run(.2);
      expect(table.lobby.stats.rooms).toBe(0);
      expect(b.state).toMatchObject({ room: null, ended: { reason: 'left' } });
    } finally { rmSync(dir, { recursive: true }); }
  }, 60_000);

  it('G04: máy chủ chết giữa trận, bản ghi hủy vẫn giữ loại và khóa', async () => {
    const dir = mkdtempSync(path(tmpdir(), 'jb-reserved-'));
    try {
      const table = new OnlineTable(), { seats } = await inRoom(table, DOUBLES, 1, 2, 3, 4), file = path(dir, 'matches.jsonl');
      await start(table, seats);
      new RunningMatches(file, () => {}).save(table.lobby.running);
      const [left] = new RunningMatches(file, () => {}).left();
      new MatchHistory(file).add(left.result, left.players);
      expect([...new MatchHistory(file).finished()][0].result).toMatchObject({ kind: 'club', event: 'friendly:1', end: 'service', won: null });
    } finally { rmSync(dir, { recursive: true }); }
  });

  it('G04: Jbam chỉ biết private và quick, nên trận đơn câu lạc bộ và giải đấu được báo là private, không kèm khóa', async () => {
    const bodies: MatchResult[] = [], request = vi.fn(async (_: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return new Response('{}'); });
    const reporter = new RewardReporter({ apiUrl: 'http://api', key: 'k', file: null, request: request as never });
    const table = new OnlineTable(), { seats } = await inRoom(table, SINGLES, 1, 2);
    await start(table, seats);
    seats[1].session.leave(); await table.run(.2);
    reporter.add(table.records[0]); reporter.add({ ...table.records[0], match: 'm2', kind: 'club', event: 'friendly:1' });
    await vi.waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies.map(b => [b.kind, 'event' in b])).toEqual([['private', false], ['private', false]]);
    expect([eventTitle('club'), eventTitle('tournament')]).toEqual(['Giao hữu câu lạc bộ', 'Trận giải đấu']);
  });
});
