import { describe, expect, it } from 'vitest';
import { endText } from '../../src/online/texts';
import { OnlineTable, privateMatch, Seat, waitingRoom } from './onlineTable';

const search = (...seats: Seat[]) => { for (const s of seats) s.session.quick({ court: 'jerry-outdoor', character: s.id === 1 ? 'kai' : 'mai' }); };
async function offered() {
  const table = new OnlineTable(), a = new Seat(table, 1), b = new Seat(table, 2);
  search(a); await table.run(.1); search(b);
  await table.until(() => Boolean(a.state.offer && b.state.offer), 2);
  return { table, a, b };
}
const nothing = (table: OnlineTable) => {
  expect(table.matches).toEqual([]); expect(table.records).toEqual([]);
  expect(table.lobby.stats).toMatchObject({ rooms: 0, offers: 0 });
};

describe('D05 · đề nghị ghép trận', () => {
  it('cần cả hai xác nhận mới có phòng và trận', async () => {
    const { table, a, b } = await offered();
    expect(a.state).toMatchObject({ status: 'offered', offer: { points: 11, court: 'jerry-outdoor', accepted: false, opponentAccepted: false } });
    expect(a.session.offerMs).toBeGreaterThan(14_000);
    a.session.accept(); await table.run(1);
    expect(b.state.offer).toMatchObject({ accepted: false, opponentAccepted: true });
    nothing(Object.assign(Object.create(table), { lobby: { stats: { rooms: 0, offers: 0 } } }));
    expect(table.lobby.stats).toMatchObject({ rooms: 0, offers: 1 });
    b.session.accept();
    await table.until(() => Boolean(a.session.client?.latest && b.session.client?.latest), 5);
    expect(table.matches).toHaveLength(1); expect(a.room!.match).toBe(b.room!.match);
  });

  it('D05-02: A hủy đúng lúc đề nghị được tạo; vào lại sau hạn cũ thì chỉ có một mục tìm trận', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1), b = new Seat(table, 2);
    search(a); await table.run(.1);
    // B's request and A's cancelling reach the server in the same step, the offer first.
    search(b); b.session.connect(); await table.until(() => b.wire?.readyState === 1, 1);
    await table.until(() => table.lobby.stats.offers === 1, 2);
    a.session.leave(); await table.run(.2);
    nothing(table);
    expect(a.state).toMatchObject({ status: 'lobby', ended: null, offer: null });
    expect(b.state).toMatchObject({ status: 'lobby', offer: null, ended: { reason: 'declined', mine: false } });
    search(a); await table.run(16);
    nothing(table);
    expect(table.lobby.stats.queue).toBe(1); expect(a.state.status).toBe('queued');
  });

  it('D05-03: A xác nhận, B từ chối; ghép lại có hạn mới; lần sau B im lặng 16 giây', async () => {
    const { table, a, b } = await offered(), first = a.state.offer!.id;
    a.session.accept(); await table.run(5);
    b.session.leave(); await table.run(.1);
    nothing(table);
    expect(endText(a.state.ended!)).toBe('Đối thủ đã từ chối trận này. Bạn có thể tìm lại.');
    search(a, b); await table.until(() => Boolean(a.state.offer && b.state.offer), 2);
    expect(a.state.offer!.id).not.toBe(first); expect(a.session.offerMs).toBeGreaterThan(14_000);
    a.session.accept();
    await table.run(14); expect(a.state.status).toBe('offered');
    await table.run(2);
    nothing(table);
    expect(endText(a.state.ended!)).toBe('Đối thủ chưa nhận trận kịp. Bạn có thể tìm lại.');
    expect(endText(b.state.ended!)).toBe('Bạn chưa nhận trận kịp nên đã rời hàng đợi.');
    // Too late, and for an offer that is gone.
    b.wire.send(JSON.stringify({ type: 'accept', offer: first })); await table.run(.1);
    nothing(table);
    search(a); await table.run(.1);
    expect(a.state.status).toBe('queued');
  });

  it('không nhận thay đề nghị của người khác', async () => {
    const { table, a, b } = await offered(), c = new Seat(table, 3);
    c.session.connect(); await table.run(.1);
    c.wire.send(JSON.stringify({ type: 'accept', offer: a.state.offer!.id })); a.session.accept(); await table.run(.1);
    expect(table.lobby.stats).toMatchObject({ rooms: 0, offers: 1 }); expect(b.state.offer!.accepted).toBe(false);
  });

  it('mất mạng khi đang có đề nghị: người kia được tự do, người mất mạng tìm lại', async () => {
    const { table, a, b } = await offered();
    a.lose(); await table.run(.1);
    nothing(table); expect(b.state.status).toBe('lobby');
    a.online = true; await table.until(() => a.state.status === 'queued', 5);
  });
});

describe('D05-04 · người trong phòng hoặc đang đấu', () => {
  it('C chờ một mình: không kéo A, B khỏi phòng riêng và không có bot', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table), c = new Seat(table, 3);
    search(c); await table.run(60);
    expect(c.state.status).toBe('queued'); expect(a.room!.players).toHaveLength(2); expect(b.room!.state).toBe('waiting');
    nothing(Object.assign(Object.create(table), { lobby: { stats: { rooms: 0, offers: 0 } } }));
    c.session.leave(); await table.run(.1); expect(c.state.status).toBe('lobby');
  });

  it.each(['waiting', 'playing'] as const)('A tìm trận trên máy thứ hai khi phòng đang %s: bị từ chối, máy thứ nhất không hề hấn', async state => {
    const table = new OnlineTable(), { a } = state === 'waiting' ? await waitingRoom(table) : await privateMatch(table);
    const other = new Seat(table, 1);
    search(other); await table.run(1);
    expect(other.state).toMatchObject({ status: 'failed', problem: 'busy', room: null });
    expect(table.lobby.stats).toMatchObject({ queue: 0, offers: 0, rooms: 1 });
    expect(a.wires).toHaveLength(1); expect(a.state).toMatchObject({ status: 'room', room: { state } });
    if (state === 'playing') { const { tick } = table.match; await table.run(.5); expect(table.match.tick).toBeGreaterThan(tick + 50); }
    // "Chơi ở đây" is a choice of its own: then the seat moves, and still nothing is queued.
    other.session.retry(); await table.run(1);
    expect(other.room!.state).toBe(state); expect(a.state.problem).toBe('replaced');
    expect(table.lobby.stats.queue).toBe(0); expect(table.matches.length).toBeLessThan(2);
  });

  it('máy thứ nhất đã mất mạng thì máy thứ hai vẫn tiếp quản trận đang đấu', async () => {
    const table = new OnlineTable(), { a } = await privateMatch(table), { match } = table;
    a.lose(); await table.run(.5);
    const other = new Seat(table, 1);
    search(other);
    await table.until(() => Boolean(other.session.client?.latest), 5);
    expect(other.room!.match).toBe(match.id); expect(table.lobby.stats.queue).toBe(0);
  });
});
