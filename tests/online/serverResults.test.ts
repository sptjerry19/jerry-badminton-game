import { describe, expect, it } from 'vitest';
import type { MatchResult } from '../../src/net/MatchResult';
import { endText } from '../../src/online/texts';
import { OnlineTable, privateMatch, Seat } from './onlineTable';

const texts = (...seats: Seat[]) => seats.map(s => s.state.ended && endText(s.state.ended, s.id));
/** A running match some way in, with a score on the board. */
async function running(table = new OnlineTable()) {
  const { a, b, match } = await privateMatch(table);
  await table.until(() => match.score.near + match.score.far >= 3, 120);
  return { table, a, b, match };
}

describe('D06 · một bản ghi cho mỗi trận', () => {
  it('trận đủ điểm: đúng tỷ số, người thắng, pha dài nhất, cú đập nhanh nhất và thời lượng theo sự kiện đánh', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    await table.until(() => a.room?.state === 'over' && b.room?.state === 'over', 400);
    const [r] = table.records, { log } = match;
    expect(table.records).toHaveLength(1);
    // Worked out again from what the players were sent.
    let hits = 0, longest = 0;
    const smash = { near: 0, far: 0 };
    for (const e of log) {
      if (e.type === 'hit') {
        hits++;
        if (e.shot === 'jumpSmash' || e.shot === 'halfSmash') smash[e.owner] = Math.max(smash[e.owner], e.speed * 3.6);
      }
      if (e.type === 'rally') { longest = Math.max(longest, hits); hits = 0; }
    }
    const [first, last] = [Date.parse(r.startedAt), Date.parse(r.endedAt)];
    expect(r).toMatchObject({ v: 2, match: match.id, kind: 'private', points: 11, court: 'jerry-outdoor', end: 'score', won: match.winner, winner: match.winner === 'near' ? 1 : 2, gone: null,
      longestRally: longest, players: [{ id: 1, seat: 's1', side: 'near', character: 'kai', score: match.score.near }, { id: 2, seat: 's2', side: 'far', character: 'mai', score: match.score.far }] });
    expect(Math.abs(r.players[0].smashKmh - smash.near)).toBeLessThan(1); expect(Math.abs(r.players[1].smashKmh - smash.far)).toBeLessThan(1);
    expect(Math.max(smash.near, smash.far)).toBeGreaterThan(50);
    expect(Math.abs(r.seconds - (last - first) / 1000)).toBeLessThan(3);
    expect(a.room!.result!.record).toEqual(r); expect(a.of('result')).toEqual([{ type: 'result', result: r }]); expect(b.of('result')).toHaveLength(1);
    // Neither names nor tokens leave the lobby with it.
    expect(JSON.stringify(r)).not.toMatch(/Tên|user-/);
    // Leaving the result, or letting it run out, adds nothing.
    a.session.leave(); await table.run(1);
    expect(table.records).toHaveLength(1);
    expect(b.state.ended).toMatchObject({ reason: 'left' });
  }, 30_000);

  it('rời ngay sau điểm cuối vẫn là thắng thua theo tỷ số; đấu lại có mã và bản ghi riêng', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    await table.until(() => match.winner !== null, 400);
    b.held = [];
    await table.until(() => a.room?.state === 'over', 10);
    a.session.rematch(); b.session.rematch();
    await table.until(() => table.matches.length === 2 && Boolean(a.session.client?.latest), 10);
    expect(table.match.id).not.toBe(match.id); expect(table.match.score).toEqual({ near: 0, far: 0 });
    a.session.leave(); await table.run(.2);
    expect(table.records.map(r => [r.match, r.end])).toEqual([[match.id, 'score'], [table.match.id, 'left']]);
  });

  // Two seconds pass between the last point and the end of the match.
  it.each([['mất kết nối', false], ['rời trận', true]] as const)('D06-03: %s ngay sau điểm quyết định: tính theo tỷ số, không xử thua', async (_, leaves) => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    const last = () => match.log.at(-1), decided = () => { const e = last(); return e?.type === 'rally' && Math.max(e.score.near, e.score.far) >= 11 && Math.abs(e.score.near - e.score.far) >= 2; };
    await table.until(decided, 400);
    const { score } = match, winner = score.near > score.far ? 1 : 2, [won, other] = winner === 1 ? [a, b] : [b, a];
    if (leaves) won.session.leave(); else won.lose();
    await table.run(35);
    expect(table.records).toMatchObject([{ match: match.id, end: 'score', winner, gone: null, players: [{ score: score.near }, { score: score.far }] }]);
    if (leaves) return;
    expect(other.state.room).toMatchObject({ state: 'over', result: { winner: winner === 1 ? 'near' : 'far', score } });
    won.online = true; won.session.connect();
    await table.until(() => won.state.room?.state === 'over', 8);
    expect(won.state.room).toEqual(other.state.room); expect(table.records).toHaveLength(1);
  }, 30_000);

  it('D06-04: quá hạn giữ ghế, đúng một kết quả dù nối lại hai lần', async () => {
    const { table, a, b, match } = await running(), { score } = match;
    a.lose(); await table.run(35);
    expect(table.records).toMatchObject([{ match: match.id, end: 'timeout', gone: 1, winner: 2, players: [{ score: score.near }, { score: score.far }] }]);
    expect(texts(b)).toEqual(['Đối thủ mất kết nối quá lâu. Bạn thắng!']);
    for (let n = 0; n < 2; n++) {
      a.online = true;
      a.session.connect(); await table.until(() => a.state.status === 'lobby', 8);
      await table.run(.2);
      if (!n) expect(a.of('result')).toHaveLength(1);
      expect(a.state.room).toBeNull(); expect(a.of('start')).toHaveLength(1);
      a.lose(); await table.run(1);
    }
    expect(a.of('result')).toHaveLength(1);
    expect(table.records).toHaveLength(1);
  });

  it('D06-04: người quá hạn mở lại đúng tab đó thì được báo thua vì mất kết nối', async () => {
    const { table, a } = await running();
    // The page itself slept: its own clock did not run out, the server's did.
    a.wire.close(); a.online = false;
    await table.run(31);
    const again = new Seat(table, 1, undefined, new Map([['jb-online-seat', '1']]));
    expect(again.session.resume()).toBe(true);
    await table.until(() => again.state.status === 'lobby', 5); await table.run(.1);
    expect(again.state.ended).toMatchObject({ reason: 'gone', result: { end: 'timeout', gone: 1 } });
    expect(texts(again)).toEqual(['Bạn mất kết nối quá lâu nên bị xử thua.']);
  });

  it('D06-04: chủ động rời là một lý do khác, ghi một lần', async () => {
    const { table, a, b, match } = await running();
    // Opening the menu and closing it again, as with a cancelled warning, ends nothing.
    a.session.setMenuOpen(true); await table.run(1); a.session.setMenuOpen(false); await table.run(.2);
    expect(table.records).toEqual([]);
    a.session.leave(); a.session.leave(); await table.run(.2);
    expect(table.records).toMatchObject([{ match: match.id, end: 'left', gone: 1, won: 'far', winner: 2 }]);
    expect(texts(b)).toEqual(['Đối thủ đã rời trận. Bạn thắng!']);
  });
});

describe('D06-05 · sự cố dịch vụ', () => {
  const free = async (table: OnlineTable, ...seats: Seat[]) => {
    for (const s of seats) s.session.quick({ court: 'jerry-outdoor', character: s.id === 1 ? 'kai' : 'mai' });
    await table.until(() => seats.every(s => s.state.status === 'offered'), 5);
  };
  const service = (r: MatchResult[]) => { expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ end: 'service', won: null, winner: null, gone: null }); };

  it('trận hỏng giữa chừng: hủy do dịch vụ, không ai thua, cả hai tìm trận mới được', async () => {
    const { table, a, b, match } = await running();
    match.step = () => { throw new Error('boom'); };
    await table.run(.2);
    service(table.records);
    expect(texts(a, b)).toEqual(Array(2).fill('Trận bị hủy vì máy chủ gặp sự cố. Không ai bị xử thua.'));
    await free(table, a, b);
  });

  it('tắt máy chủ khi đang đấu', async () => {
    const { table, a, b } = await running();
    table.lobby.shutdown(); await table.run(.1);
    service(table.records);
    for (const seat of [a, b]) expect(seat.of('result').map(m => m.result.end)).toEqual(['service']);
    expect(texts(a, b)).toEqual(Array(2).fill('Trận bị hủy vì máy chủ gặp sự cố. Không ai bị xử thua.'));
  });

  it('máy chủ đứng hình 40 giây khi đang chờ người mất kết nối: thời gian đó không tính vào hạn', async () => {
    const { table, a, b } = await running();
    a.lose(); await table.run(5);
    table.now += 40_000;
    a.online = true; a.session.connect();
    await table.run(3);
    if (a.state.status !== 'room') { a.session.resume(); await table.run(3); }
    expect(table.records).toEqual([]);
    expect(b.room?.state).toBe('playing');
  });

  it('Jbam ngừng trả lời nên không ai đăng nhập lại được: không xử thua', async () => {
    let down = false;
    const table = new OnlineTable({}, { authenticate: async token => down ? { error: 'auth-unavailable' } : { user: { id: Number(token.slice(5)), name: 'x', avatar: null } } });
    const { a, b } = await running(table);
    down = true; a.lose(); await table.run(1); a.online = true;
    await table.run(32);
    service(table.records);
    expect(b.state.ended?.result?.end).toBe('service');
  });

  it('chưa dựng xong trận thì không có bản ghi nào', async () => {
    const table = new OnlineTable({}, { createMatch: () => new Promise(() => {}) }), a = new Seat(table, 1), b = new Seat(table, 2);
    await free(table, a, b);
    a.session.accept(); b.session.accept();
    await table.until(() => a.room?.state === 'playing', 5);
    b.session.leave(); await table.run(.1);
    expect(table.records).toEqual([]);
    expect(a.state).toMatchObject({ status: 'lobby', ended: { reason: 'left' } });
  });
});
