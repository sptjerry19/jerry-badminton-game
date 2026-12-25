import { describe, expect, it } from 'vitest';
import { QUICK_PHRASES, type QuickPhrase } from '../../src/net/LobbyProtocol';
import { OnlineTable, privateMatch, Seat, waitingRoom } from './onlineTable';

const said = (seat: Seat) => seat.heard.map(e => 'refused' in e ? 'chặn' : `${e.mine ? 'tôi' : e.name}: ${'phrase' in e ? QUICK_PHRASES[e.phrase] : e.text}`);

describe('D07 · Quick Chat trong phòng', () => {
  it('D07-01: chỉ người trong phòng nhận; rời phòng là hết, vào lại không thấy tin cũ', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table), c = new Seat(table, 3);
    c.session.connect(); await table.run(.1);
    a.session.chat('nice'); await table.run(.1);
    expect(said(a)).toEqual(['tôi: Hay lắm']); expect(said(b)).toEqual(['Tên 1: Hay lắm']);
    // C has no room, and there is no way to name another one.
    c.wire.send(JSON.stringify({ type: 'chat', phrase: 'gg', room: a.room!.code })); await table.run(.1);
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
    for (const phrase of ['<b>x</b>', 'toString', '', null, ['gg']]) b.wire.send(JSON.stringify({ type: 'chat', phrase }));
    await table.run(.1);
    expect(b.of('error')).toHaveLength(5); expect(a.of('chat')).toHaveLength(3);
  });
});

describe('D07 · chữ tự do trong phòng', () => {
  it('D07-01: chỉ người đang ngồi trong phòng nhận; rời phòng là hết, vào lại không thấy tin cũ', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table), c = new Seat(table, 3);
    c.session.connect(); await table.run(.1);
    a.session.say('P-01'); await table.run(.1);
    expect(said(a)).toEqual(['tôi: P-01']); expect(said(b)).toEqual(['Tên 1: P-01']);
    c.wire.send(JSON.stringify({ type: 'chat', text: 'cho xem với', room: a.room!.code })); await table.run(.1);
    expect(c.of('error').at(-1)!.code).toBe('bad-request');
    b.session.leave(); await table.run(.1);
    a.session.say('P-02'); await table.run(.1);
    expect(said(b)).toHaveLength(1); expect(b.of('chat')).toHaveLength(1); expect(said(a)).toHaveLength(2);
    b.session.join(a.room!.code, 'mai'); await table.run(.1);
    expect(b.of('chat')).toHaveLength(1); expect(said(c)).toEqual([]);
    // Someone away at that moment does not get it later either.
    b.lose(); await table.run(.2); a.session.say('P-03'); await table.run(.1);
    b.online = true; await table.until(() => b.state.status === 'room', 5);
    expect(b.of('chat')).toHaveLength(1);
  });

  it('D07-03: chữ tiếng Việt đến đúng một lần trong trận, không tạo lệnh nào, phòng khác không nhận', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table), c = new Seat(table, 3), d = new Seat(table, 4);
    c.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await table.until(() => c.room !== null, 5);
    d.session.join(c.room!.code, 'mai'); a.auto = b.auto = false; await table.run(.5);
    const ack = match.commandState('near').ack;
    a.session.say('WASD Q E bỏ nhỏ'); await table.run(1);
    expect(said(b)).toEqual(['Tên 1: WASD Q E bỏ nhỏ']); expect(said(a)).toEqual(['tôi: WASD Q E bỏ nhỏ']);
    expect([...said(c), ...said(d)]).toEqual([]); expect(match.commandState('near').ack).toBe(ack);
  }, 30_000);

  it('D07-05: chung một giới hạn với Quick Chat', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    a.session.say('một'); a.session.chat('nice'); a.session.say('ba'); a.session.say('bốn'); a.session.chat('gg');
    await table.run(.1);
    expect(said(b)).toEqual(['Tên 1: một', 'Tên 1: Hay lắm', 'Tên 1: ba']); expect(said(a).slice(3)).toEqual(['chặn', 'chặn']);
    await table.run(11); a.session.say('năm'); await table.run(.1);
    expect(said(b).slice(3)).toEqual(['Tên 1: năm']);
  });

  it('bỏ ký tự điều khiển, cắt đúng độ dài, tin rỗng không gửi và không tốn lượt', async () => {
    const table = new OnlineTable({ textMax: 10 }), { a, b } = await waitingRoom(table), send = (text: unknown) => a.wire.send(JSON.stringify({ type: 'chat', text }));
    for (const text of ['', '  \n\t ', '\u200b\u2060', 5, null, 'x'.repeat(5000)]) send(text);
    await table.run(.1);
    expect(a.of('error').map(m => m.code)).toEqual(Array(6).fill('bad-request'));
    send('  Đánh\u0000\u202e\nhay  '); send('bỏ nhỏ'.normalize('NFD') + ' 12345'); send('🏸'.repeat(12));
    await table.run(.1);
    expect(b.of('chat').map(m => 'text' in m && m.text)).toEqual(['Đánh hay', 'bỏ nhỏ 123', '🏸'.repeat(10)]);
    await table.run(11); send('a' + '\u0301'.repeat(40) + 'b'); await table.run(.1);
    expect((b.of('chat').at(-1) as { text: string }).text).toHaveLength(4);
  });

  it('không ghi vào nhật ký của máy chủ', async () => {
    const table = new OnlineTable(), { a } = await waitingRoom(table);
    a.session.say('chuyện riêng'); await table.run(.1);
    expect(JSON.stringify(table.logged)).not.toContain('chuyện riêng');
  });
});
