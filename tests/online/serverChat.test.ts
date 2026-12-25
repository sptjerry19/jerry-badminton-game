import { describe, expect, it } from 'vitest';
import { QUICK_PHRASES, type QuickPhrase } from '../../src/net/LobbyProtocol';
import { OnlineTable, privateMatch, Seat, waitingRoom } from './onlineTable';

const said = (seat: Seat) => seat.heard.map(e => 'refused' in e ? 'chặn' : `${e.mine ? 'tôi' : e.name}: ${QUICK_PHRASES[e.phrase as QuickPhrase]}`);

describe('D07 · Quick Chat trong phòng', () => {
  it('D07-01: chỉ người trong phòng nhận; rời phòng là hết, vào lại không thấy tin cũ', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table), c = new Seat(table, 3);
    c.session.connect(); await table.run(.1);
    a.session.chat('nice'); await table.run(.1);
    expect(said(a)).toEqual(['tôi: Hay lắm']); expect(said(b)).toEqual(['Tên 1: Hay lắm']);
    // C has no room, and there is no way to name another one.
    c.wire.send(JSON.stringify({ type: 'chat', channel: 'room', phrase: 'gg', room: a.room!.code })); await table.run(.1);
    expect(c.of('error').at(-1)!.code).toBe('bad-request');
    b.session.leave(); await table.run(.1);
    a.session.chat('gg'); await table.run(.1);
    expect(said(b)).toHaveLength(1); expect(said(c)).toEqual([]); expect(said(a)).toHaveLength(2);
    expect(b.of('chat')).toHaveLength(1);
    b.session.join(a.room!.code, 'mai'); await table.run(.1);
    expect(b.of('chat')).toHaveLength(1);
  });

  it('D07-04: bốn câu đến đúng thứ tự, mỗi câu một lần, không tạo lệnh đánh hay giao cầu', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    a.auto = b.auto = false; await table.run(.5);
    const ack = [match.commandState('near').ack, match.commandState('far').ack];
    for (const phrase of Object.keys(QUICK_PHRASES) as QuickPhrase[]) { a.session.chat(phrase); await table.run(3.5); }
    expect(said(b)).toEqual(['Hay lắm', 'Xin lỗi', 'Cố lên', 'GG'].map(t => 'Tên 1: ' + t));
    b.session.chat('gg'); await table.run(.1);
    expect(said(a).at(-1)).toBe('Tên 2: GG');
    expect([match.commandState('near').ack, match.commandState('far').ack]).toEqual(ack);
    expect(match.log).toEqual([]);
  });

  it('D07-05: ba câu mỗi 10 giây cho từng người gửi, có phản hồi, không phát bù', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    for (let n = 0; n < 4; n++) { a.session.chat('cheer'); await table.run(.2); }
    b.session.chat('gg'); await table.run(.1);
    expect(said(b)).toEqual([...Array(3).fill('Tên 1: Cố lên'), 'tôi: GG']);
    expect(said(a)).toEqual([...Array(3).fill('tôi: Cố lên'), 'chặn', 'Tên 2: GG']);
    expect(a.of('chat-refused')[0].waitMs).toBeGreaterThan(9000);
    await table.run(11);
    expect(said(b)).toHaveLength(4);
    a.session.chat('nice'); await table.run(.1);
    expect(said(b).at(-1)).toBe('Tên 1: Hay lắm'); expect(said(b)).toHaveLength(5);
  });

  it('nối lại không cho thêm lượt, và chỉ bốn câu có sẵn được nhận', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    for (let n = 0; n < 3; n++) a.session.chat('gg');
    await table.run(.1); a.lose(); a.online = true; await table.until(() => a.state.status === 'room', 5);
    a.session.chat('gg'); await table.run(.1);
    expect(said(b)).toHaveLength(3); expect(said(a).at(-1)).toBe('chặn');
    for (const phrase of ['<b>x</b>', 'toString', '', null, ['gg']]) b.wire.send(JSON.stringify({ type: 'chat', channel: 'room', phrase }));
    await table.run(.1);
    expect(b.of('error')).toHaveLength(5); expect(a.of('chat')).toHaveLength(3);
  });
});
