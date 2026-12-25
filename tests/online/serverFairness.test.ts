import { describe, expect, it } from 'vitest';
import { lobbyConfig } from '../../server/LobbyConfig';
import { SeatRequests } from '../../server/SeatRequests';
import { doublesMatch, doublesRoom, OnlineTable, privateMatch, Seat, waitingRoom } from './onlineTable';

/** People in the match; 0 is singles, which always has two. */
const KINDS = [['đơn', 0], ['đôi 2+2', 2], ['đôi 1+3', 1]] as const;
async function playing(table: OnlineTable, people: number) {
  if (people) return doublesMatch(table, people);
  const { a, b, match } = await privateMatch(table, 21);
  return { seats: [a, b], match };
}
/** One tick after the point that decides the match for the near side, long before the result is announced. */
async function decided(people: number) {
  const table = new OnlineTable(), { seats, match } = await playing(table, people), rules = match.doubles?.rules ?? match.match.flow.rules;
  rules.score.near = rules.pointsToWin - 1;
  await table.until(() => rules.winner() !== null, 200);
  await table.run(1 / 120);
  expect(match.winner).toBeNull(); expect(rules.winner()).toBe('near');
  return { table, seats, match };
}

describe.each(KINDS)('điểm cuối đã ghi thì trận %s có kết quả theo tỷ số', (_, people) => {
  it.each(['rời', 'mất mạng rồi không vào lại', 'mất mạng rồi vào lại'])('người thắng %s', async how => {
    const { table, seats: [winner, second], match } = await decided(people);
    if (how === 'rời') winner.session.leave(); else winner.lose();
    if (how === 'mất mạng rồi vào lại') { await table.run(3); winner.online = true; }
    await table.run(lobbyConfig.graceMs / 1000 + 10);
    expect(table.records).toHaveLength(1);
    expect(table.records[0]).toMatchObject({ match: match.id, end: 'score', won: 'near', winner: people ? null : 1, gone: null });
    // Whoever is still there is told the same.
    if (second) expect(second.of('room').some(m => m.room.result?.winner === 'near')).toBe(true);
    expect(table.seats.every(s => s.of('result').every(m => m.result.end === 'score'))).toBe(true);
  });
  it('máy chủ tắt lúc đó cũng không hủy trận đã xong', async () => {
    const { table } = await decided(people);
    table.lobby.shutdown();
    expect(table.records).toMatchObject([{ end: 'score', won: 'near', gone: null }]);
  });
});

describe.each([['đơn', 0], ['đôi', 3]] as const)('vào lại liên tục không giữ trận đứng mãi · %s', (_, people) => {
  const again = (table: OnlineTable) => { const tab = new Seat(table, 1, undefined, new Map([['jb-online-seat', '1']])); tab.session.resume(); return tab; };
  it('đăng nhập đè nửa giây một lần thì hết thời gian chờ và thua', async () => {
    const table = new OnlineTable(); await playing(table, people);
    for (let n = 0; n < 2 * (lobbyConfig.graceBudgetMs / 1000 + 10) && !table.records.length; n++) { again(table); await table.run(.5); }
    expect(table.records).toMatchObject([{ end: 'timeout', gone: 1, won: 'far' }]);
  }, 60_000);
  it('mất mạng rồi vào lại ngay, lặp mãi, cũng vậy', async () => {
    const table = new OnlineTable(), { seats: [a] } = await playing(table, people);
    for (let n = 0, tab = a; n < 2 * (lobbyConfig.graceBudgetMs / 1000 + 10) && !table.records.length; n++) { tab.lose(); tab = again(table); await table.run(.5); }
    expect(table.records).toMatchObject([{ end: 'timeout', gone: 1, won: 'far' }]);
  }, 60_000);
  it('tải lại trang và đổi máy vài lần thì chơi tiếp bình thường', async () => {
    const table = new OnlineTable(), { match } = await playing(table, people);
    for (let n = 0; n < 3; n++) { const tab = again(table); await table.run(4); expect(tab.session.client?.latest).toBeTruthy(); }
    const { tick } = match; await table.run(2);
    expect(match.tick - tick).toBeGreaterThan(230); expect(table.records).toEqual([]);
  });
});
it('đang chờ người khác thì không tính vào phần của người vừa vào lại', async () => {
  const table = new OnlineTable(), { seats: [a, b] } = await playing(table, 0);
  for (let n = 0; n < 3; n++) {
    // A is back at once each time, B only after 25 s: that is B's time.
    b.lose(); a.wire.cut(); await table.run(n < 2 ? 25 : 1); b.online = true; await table.run(9);
  }
  a.lose(); await table.run(.1);
  expect(b.session.graceMs).toBeGreaterThan(lobbyConfig.graceMs - 1000);
});

describe('chủ phòng và người vắng mặt', () => {
  it('quyền chủ phòng về tay người đang có mặt', async () => {
    const table = new OnlineTable(), [a, b, c] = await doublesRoom(table, 3);
    b.lose(); await table.run(.2); a.session.leave(); await table.run(.2);
    expect(c.room!.players.find(p => p.host)?.id).toBe(3);
  });
  it('người khác đổi luật không kéo dài thời gian chờ người vắng', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    b.lose(); await table.run(40); a.session.configure({ points: 21, court: 'jerry-outdoor' }); await table.run(1);
    expect(a.room!.players[1].graceMs).toBeLessThan(21_000);
    await table.run(21); expect(a.room!.players).toHaveLength(1);
  });
});

it('đã từ chối thì vẫn là từ chối, dù người xin hỏi người khác hay đổi chỗ trong lúc đó', () => {
  const asks = new SeatRequests();
  asks.ask(3, 1, 20); expect(asks.answer(3, 1, false)).toBe(false);
  asks.ask(3, 2, 25); asks.ask(3, 1, 30);
  expect(asks.list(0)).toEqual([{ from: 3, to: 1, ms: 20, declined: true }, { from: 3, to: 2, ms: 25 }]);
  asks.forget(3); asks.ask(3, 1, 30);
  expect(asks.list(0)).toEqual([{ from: 3, to: 1, ms: 20, declined: true }]);
  asks.forget(1); expect(asks.list(0)).toEqual([]);
  asks.ask(3, 1, 20); asks.answer(3, 1, false); asks.expire(21); asks.ask(3, 1, 41);
  expect(asks.list(21)).toEqual([{ from: 3, to: 1, ms: 20 }]);
});
