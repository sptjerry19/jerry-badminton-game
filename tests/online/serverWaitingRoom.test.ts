import { describe, expect, it } from 'vitest';
import { lobbyConfig } from '../../server/LobbyConfig';
import { INVITE_CODE, type RoomState } from '../../src/net/LobbyProtocol';
import { endText, problemText } from '../../src/online/texts';
import { OnlineTable, Seat, waitingRoom } from './onlineTable';

const flags = (room: RoomState | null) => room?.players.map(p => [p.id, p.host === true, p.ready === true]);
/** Member 3 with a session and an invite from the host. */
async function invited(table: OnlineTable, host: Seat) {
  let code: string | null = null;
  void host.session.invite().then(c => { code = c; });
  await table.until(() => code !== null, 2);
  return code!;
}

describe('D04-02 · vào phòng bằng mã và lời mời', () => {
  it('B vào bằng mã, thấy đúng chủ, sân và điểm; rời đi thì ghế trống lại', async () => {
    const table = new OnlineTable(), c = new Seat(table, 3);
    c.session.create({ points: 21, court: 'professional-arena', character: 'jerry' });
    const { a, b } = await waitingRoom(table);
    expect(b.room).toMatchObject({ code: a.room!.code, points: 11, court: 'jerry-outdoor', state: 'waiting', players: [{ id: 1, host: true }, { id: 2 }] });
    b.session.leave(); await table.run(.1);
    expect(a.room).toMatchObject({ state: 'waiting', players: [{ id: 1, host: true }] });
    expect(b.state).toMatchObject({ status: 'lobby', room: null });
    // Two players in the room no longer start a match by themselves.
    expect(table.matches).toHaveLength(0);

    const code = await invited(table, a);
    expect(code).toMatch(INVITE_CODE);
    b.session.join(code, 'mai'); await table.run(.1);
    expect(b.room!.code).toBe(a.room!.code); expect(b.room!.players.map(p => p.id)).toEqual([1, 2]);
    expect(c.room!.players.map(p => p.id)).toEqual([3]);
    // The same invite again just shows the room.
    expect(b.session.leadsHere(code)).toBe(true);
  });

  it('chỉ chủ phòng còn ghế trống mới tạo được lời mời', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    for (const seat of [a, b]) seat.wire.send('{"type":"invite"}');
    await table.run(.1);
    for (const seat of [a, b]) { expect(seat.of('invite')).toEqual([]); expect(seat.of('error')).toHaveLength(1); }
  });
});

describe('D04-03 · lời mời hết hạn và ghế cuối', () => {
  it('sau 61 giây lời mời bị từ chối kèm thông báo, mã phòng vẫn dùng được', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1), b = new Seat(table, 2);
    a.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await table.run(.1);
    const code = await invited(table, a);
    await table.run(61);
    b.session.join(code, 'mai'); await table.run(.1);
    expect(b.state).toMatchObject({ status: 'lobby', room: null, problem: 'invite-expired' });
    expect(problemText('invite-expired')).toContain('hết hạn');
    expect(a.room!.players).toHaveLength(1);
    b.session.join(a.room!.code, 'mai'); await table.run(.1);
    expect(b.room!.players).toHaveLength(2);
  });

  it('tuổi lời mời nằm ở máy chủ: mã không chứa thời gian, sửa mã hay đồng hồ máy khách đều vô ích', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1), b = new Seat(table, 2);
    a.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await table.run(.1);
    const [one, two] = [await invited(table, a), await invited(table, a)];
    expect([...one].filter((ch, n) => ch === two[n]).length).toBeLessThan(6);
    b.session.join((one[0] === 'A' ? 'B' : 'A') + one.slice(1), 'mai'); await table.run(.1);
    expect(b.state.problem).toBe('invite-expired');
    b.wire.send(JSON.stringify({ type: 'join', code: one, character: 'mai', ms: 9e9, at: 0 })); await table.run(.1);
    expect(b.wire.client!.phase).toBe('ready'); expect(a.room!.players).toHaveLength(2);
  });

  it('phòng đóng thì lời mời cũng hết; mỗi phòng chỉ giữ một số lời mời', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1), b = new Seat(table, 2);
    a.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await table.run(.1);
    const first = await invited(table, a);
    for (let n = 0; n < lobbyConfig.invitesPerRoom; n++) await invited(table, a);
    b.session.join(first, 'mai'); await table.run(.1);
    expect(b.state.problem).toBe('invite-expired');
    const last = await invited(table, a);
    a.session.leave(); await table.run(.1);
    b.session.join(last, 'mai'); await table.run(.1);
    expect(b.state.problem).toBe('invite-expired');
  });

  it('B và C cùng vào ghế cuối: một người vào, người kia được báo đầy', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1), b = new Seat(table, 2), c = new Seat(table, 3);
    a.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' });
    b.session.connect(); c.session.connect(); await table.run(.1);
    b.session.join(a.room!.code, 'mai'); c.session.join(a.room!.code, 'jerry');
    await table.run(.1);
    expect([b, c].filter(s => s.room)).toHaveLength(1);
    expect([b, c].find(s => !s.room)!.state.problem).toBe('room-full');
    expect(a.room!.players).toHaveLength(2);
  });
});

describe('D04-04 · đổi cấu hình buộc xác nhận lại', () => {
  it('đổi điểm và sân xóa sẵn sàng; chỉ bắt đầu khi cả hai xác nhận lại', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    b.session.setReady(true); await table.run(.1);
    expect(flags(a.room)).toEqual([[1, true, false], [2, false, true]]);
    a.session.configure({ points: 21, court: 'training-center' }); await table.run(.1);
    for (const seat of [a, b]) {
      expect(seat.room).toMatchObject({ state: 'waiting', points: 21, court: 'training-center' });
      expect(flags(seat.room)).toEqual([[1, true, false], [2, false, false]]);
    }
    a.session.setReady(true); await table.run(2);
    expect(table.matches).toHaveLength(0); expect(a.room!.state).toBe('waiting');
    b.session.setReady(true); await table.run(.5);
    expect(table.matches).toHaveLength(1);
    expect(b.room).toMatchObject({ state: 'playing', points: 21, court: 'training-center' });
    expect(table.match.match.flow.rules.pointsToWin).toBe(21);
  });

  it('sẵn sàng cho cấu hình cũ không tính cho cấu hình mới, và khách không đổi được cấu hình', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    a.session.setReady(true);
    // Both cross on the way.
    a.session.configure({ points: 21, court: 'jerry-outdoor' }); b.session.setReady(true);
    await table.run(.5);
    expect(flags(a.room)).toEqual([[1, true, false], [2, false, false]]);
    b.session.configure({ points: 11, court: 'jerry-outdoor' }); await table.run(.1);
    expect(a.room!.points).toBe(21); expect(b.of('error').at(-1)!.code).toBe('bad-request');
    // Sending the same rules again takes nothing back.
    b.session.setReady(true); await table.run(.1);
    a.session.configure({ points: 21, court: 'jerry-outdoor' }); await table.run(.1);
    expect(flags(a.room)).toEqual([[1, true, false], [2, false, true]]);
  });
});

describe('D04-05 · chuyển chủ và lỗi tải sân', () => {
  it('A rời, B thành chủ và mời C; C tải lỗi rồi thử lại, trận chỉ có B và C', async () => {
    let broken = true;
    const table = new OnlineTable(), { a, b } = await waitingRoom(table), c = new Seat(table, 3, async () => !broken);
    const { code } = b.room!;
    a.session.leave(); await table.run(.1);
    expect(b.room).toMatchObject({ code, state: 'waiting' }); expect(flags(b.room)).toEqual([[2, true, false]]);
    expect(b.state.side).toBe('near');
    c.session.join(await invited(table, b), 'jerry'); await table.run(.1);
    b.session.setReady(true); c.session.setReady(true); await table.run(3);
    expect(c.state).toMatchObject({ load: 'failed', room: { state: 'loading', players: [{ id: 2, load: 'done' }, { id: 3, load: 'failed' }] } });
    expect(b.room!.players[1].load).toBe('failed');
    expect(table.matches).toHaveLength(0);

    broken = false; c.session.reload();
    await table.until(() => Boolean(b.session.client?.latest && c.session.client?.latest), 5);
    expect(table.matches).toHaveLength(1);
    expect(b.room!.match).toBe(table.match.id); expect(c.room!.match).toBe(table.match.id);
    expect(c.room!.players.map(p => p.id)).toEqual([2, 3]);
    a.session.join(code, 'kai'); await table.run(.1);
    expect(a.state).toMatchObject({ room: null, problem: 'room-full' });
  });

  it('về phòng khi tải lỗi: cả hai ở lại phòng chờ và phải sẵn sàng lại', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table, 11, async () => false);
    a.session.setReady(true); b.session.setReady(true); await table.run(.2);
    b.session.setReady(false); await table.run(.1);
    for (const seat of [a, b]) { expect(seat.room!.state).toBe('waiting'); expect(flags(seat.room)).toEqual([[1, true, false], [2, false, false]]); expect(seat.state.load).toBe('idle'); }
    expect(table.records).toEqual([]);
  });

  it('không ai tải xong trong hạn thì về phòng chờ; câu trả lời muộn không bắt đầu lượt sau', async () => {
    const answers: ((ok: boolean) => void)[] = [];
    const table = new OnlineTable(), { a, b } = await waitingRoom(table, 11, () => new Promise(resolve => answers.push(resolve)));
    a.session.setReady(true); b.session.setReady(true); await table.run(lobbyConfig.loadMs / 1000 + 1);
    expect(a.room!.state).toBe('waiting');
    a.session.setReady(true); b.session.setReady(true); await table.run(.2);
    expect(answers).toHaveLength(2);
    answers[0](true); await table.run(.5);
    expect(a.room!.state).toBe('loading');
    answers[1](true); await table.run(.5);
    expect(a.room!.state).toBe('playing');
  });

  it('chủ phòng mất mạng: giữ ghế 60 giây khi có khách, quá hạn thì chuyển chủ', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    b.session.setReady(true); a.lose(); await table.run(20);
    expect(b.room!.players[0]).toMatchObject({ connected: false, host: true });
    a.online = true; await table.until(() => a.state.status === 'room', 8); await table.run(.1);
    expect(flags(b.room)).toEqual([[1, true, false], [2, false, true]]);
    expect(b.room!.players[0].graceMs).toBeUndefined();
    a.lose(); await table.run(61);
    expect(flags(b.room)).toEqual([[2, true, false]]);
  });

  it('phòng tìm nhanh không có phòng chờ: một người bỏ khi đang tải thì cả hai được tự do', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1), b = new Seat(table, 2, async () => false);
    for (const s of [a, b]) s.session.quick({ court: 'training-center', character: 'kai' });
    await table.until(() => Boolean(a.state.offer && b.state.offer), 2);
    a.session.accept(); b.session.accept(); await table.run(.2);
    expect(a.room).toMatchObject({ quick: true, state: 'loading' });
    b.session.leave(); await table.run(.1);
    expect(a.state).toMatchObject({ status: 'lobby', room: null });
    expect(endText(a.state.ended!, 1)).toBe('Đối thủ đã rời trước khi trận bắt đầu.');
    expect(table.records).toEqual([]);
  });
});
