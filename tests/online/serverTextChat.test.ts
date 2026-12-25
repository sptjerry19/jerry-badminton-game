import { describe, expect, it } from 'vitest';
import { CHAT_MAX, chatText, ROOM_TEXT_MAX } from '../../src/net/LobbyProtocol';
import { MatchRoom } from '../../server/MatchRoom';
import { athlete, doublesMatch, OnlineTable, privateMatch, Seat, SEED, waitingRoom } from './onlineTable';

const said = (seat: Seat) => seat.heard.map(e => 'refused' in e ? 'chặn' : `${e.mine ? 'tôi' : e.name}: ${e.text ?? e.phrase}`);

describe('D07 · chat chữ trong phòng và trận', () => {
  it('D07-01: chữ chỉ tới người trong phòng; người ngoài không đọc, không gửi; rời rồi là hết', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table), c = new Seat(table, 3), d = new Seat(table, 4);
    c.session.connect(); d.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await table.run(.1);
    a.session.say('P-01'); await table.run(.1);
    expect(said(a)).toEqual(['tôi: P-01']); expect(said(b)).toEqual(['Tên 1: P-01']);
    for (const s of [c, d]) s.wire.send(JSON.stringify({ type: 'chat', channel: 'room', text: 'nghe lén', room: a.room!.code, code: a.room!.code }));
    await table.run(.1);
    expect(c.of('error').at(-1)!.code).toBe('bad-request'); expect(c.of('chat')).toEqual([]);
    expect(said(a)).toHaveLength(1); expect(said(d)).toEqual(['tôi: nghe lén']);
    b.session.leave(); await table.run(.1); a.session.say('P-02'); await table.run(.1);
    expect(said(b)).toHaveLength(1);
    b.session.join(a.room!.code, 'mai'); await table.run(.1); expect(b.of('chat')).toHaveLength(1);
    // Someone away at that moment does not get it later either.
    b.lose(); await table.run(.2); a.session.say('P-03'); await table.run(.1);
    b.online = true; await table.until(() => b.state.status === 'room', 5);
    expect(b.of('chat')).toHaveLength(1);
  });

  it('D07-03: chữ tiếng Việt tới đúng một lần, đúng nguyên văn, trong trận không thành lệnh đánh', async () => {
    const table = new OnlineTable(), { a, b, match } = await privateMatch(table);
    a.auto = b.auto = false; await table.run(.5);
    const ack = match.commandState('near').ack;
    a.session.say('WASD Q E bỏ nhỏ', 'match'); await table.run(.2);
    expect(said(b)).toEqual(['Tên 1: WASD Q E bỏ nhỏ']); expect(b.of('chat')[0]).toMatchObject({ channel: 'match', from: 1 });
    expect(match.commandState('near').ack).toBe(ack); expect(match.log).toEqual([]);
  });

  it('mỗi tin có mã riêng, nhận trùng vẫn chỉ hiện một lần; tắt tiếng một người chỉ ở máy mình', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    a.session.say('một'); a.session.say('hai'); await table.run(.1);
    const [one, two] = b.of('chat'); expect(one.id).not.toBe(two.id);
    b.wire.deliver(JSON.stringify(one)); b.wire.deliver(JSON.stringify(two));
    expect(said(b)).toEqual(['Tên 1: một', 'Tên 1: hai']);
    b.session.mute(1, true); a.session.say('ba'); await table.run(.1);
    expect(said(b)).toHaveLength(2); expect(said(a)).toHaveLength(3); expect(b.state.muted).toEqual([1]);
    b.session.mute(1, false); await table.run(11); a.session.say('bốn'); await table.run(.1);
    expect(said(b)).toEqual(['Tên 1: một', 'Tên 1: hai', 'Tên 1: bốn']);
  });

  it('D07-05: câu có sẵn và chữ dùng chung một giới hạn', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    a.session.chat('gg'); a.session.say('x'); a.session.chat('nice'); a.session.say('quá'); b.session.say('được'); await table.run(.1);
    expect(said(b)).toEqual(['Tên 1: gg', 'Tên 1: x', 'Tên 1: nice', 'tôi: được']); expect(said(a)).toContain('chặn');
    await table.run(11); expect(b.of('chat')).toHaveLength(4);
  });

  it('tắt cả QUICK_CHAT lẫn ROOM_CHAT: không ai nhắn được, nhưng lời gọi đội vẫn chỉ đạo được bot', async () => {
    const table = new OnlineTable({ chat: false, text: false }), { seats: [a, b], match } = await doublesMatch(table, 2);
    for (const s of [a, b]) s.auto = false;
    a.session.say('có ai không'); await table.run(.1);
    expect(a.of('error').at(-1)!.code).toBe('text-off'); expect(b.of('chat')).toEqual([]);
    a.session.chat('defend', 'team'); await table.run(.1);
    expect(match.doubles!.tactics.called('s1')).toBe('defend'); expect(b.of('chat')).toEqual([]); expect(a.of('error')).toHaveLength(1);
  });

  it('trong phòng tối đa 100 ký tự; tin rỗng hay quá dài bị từ chối và không tốn lượt', async () => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    for (const text of ['', ' \n ', '\u200b', 5, null, 'x'.repeat(ROOM_TEXT_MAX + 1)]) a.wire.send(JSON.stringify({ type: 'chat', channel: 'room', text }));
    await table.run(.1);
    expect(a.of('error').map(m => m.code)).toEqual(Array(6).fill('bad-request'));
    for (let n = 0; n < 3; n++) a.session.say('🏸'.repeat(ROOM_TEXT_MAX));
    await table.run(.1); expect(b.of('chat')).toHaveLength(3);
  });

  it('chữ không bao giờ vào nhật ký máy chủ hay bản ghi trận', async () => {
    const replays: string[] = [], table = new OnlineTable({}, { record: (r, _, replay) => { table.records.push(r); if (replay) replays.push(replay); } }), { a, match } = await privateMatch(table);
    a.session.say('BÍ-MẬT', 'match'); await table.until(() => match.log.some(e => e.type === 'rally'), 60);
    a.session.leave(); await table.run(.2);
    expect(replays).toHaveLength(1); expect(JSON.stringify([replays, table.logged, table.records])).not.toContain('BÍ-MẬT');
  });

  it.each([
    ['  xin   chào \n nhé ', 'xin chào nhé'], ['a\u0000b\u0007c', 'abc'], ['trái\u202Eihp\u2066', 'tráiihp'], ['<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>'],
    ['bo\u0309 nho\u0309', 'bỏ nhỏ'], ['👨‍👩‍👧', '👨‍👩‍👧'], ['x'.repeat(CHAT_MAX), 'x'.repeat(CHAT_MAX)], [' ' + 'x'.repeat(CHAT_MAX) + ' ', 'x'.repeat(CHAT_MAX)],
    ['x'.repeat(CHAT_MAX + 1), null], ['', null], ['   ', null], ['\u200b\u200d\u2060', null], ['\n\t', null], [5, null], [null, null], [['a'], null], [{ toString: () => 'a' }, null],
    // Letters that show nothing, alone and between others.
    ['\u3164', null], ['\u115F\u1160', null], ['\u2800 \u2800', null], ['\u00AD', null], ['\uFFA0\u034F\u180E', null], ['\u{E0041}', null], ['a\u00ADb\u3164c', 'abc'],
    // What emoji are joined with stays; piles of marks do not.
    ['❤️ 1️⃣', '❤️ 1️⃣'], ['a' + '\u0301\u0323\u0302\u0308'.repeat(40), 'ạ' + '\u0323'.repeat(4)], ['Tiếng Việt: ưỡn ẹo, nghiễm nhiên'.normalize('NFD'), 'Tiếng Việt: ưỡn ẹo, nghiễm nhiên'], ['ที่นี่ हिन्दी', 'ที่นี่ हिन्दी'],
  ])('làm sạch %j', (raw, clean) => { expect(chatText(raw)).toBe(clean); });

  it.each([{ channel: 'all', text: 'a' }, { channel: 'toString', text: 'a' }, { text: 'a' }, { channel: 'room' }, { channel: 'room', text: 'a', phrase: 'gg' }, { channel: 'room', phrase: 'defend' },
    { channel: 'room', text: 'x'.repeat(5000) }, { channel: 'team', text: 'a' }])('từ chối tin sai %j', async chat => {
    const table = new OnlineTable(), { a, b } = await waitingRoom(table);
    a.wire.send(JSON.stringify({ type: 'chat', ...chat })); await table.run(.1);
    expect(a.of('error').map(e => e.code)).toEqual(['bad-request']); expect(b.of('chat')).toEqual([]);
  });
});

it('G02 · bản ghi hỏng thì kết quả vẫn được ghi, chỉ thiếu bản ghi', async () => {
  const got: (string | undefined)[] = [], table: OnlineTable = new OnlineTable({}, { record: (r, _, replay) => { table.records.push(r); got.push(replay); },
    createMatch: async setup => { const m = await MatchRoom.create(await athlete(), { ...setup, seed: SEED }); m.replay = () => { throw new Error('hỏng'); }; table.matches.push(m); return m; } });
  const { a, b, match } = await privateMatch(table);
  await table.run(1); a.session.leave(); await table.run(.2);
  expect(table.records).toMatchObject([{ match: match.id, end: 'left', winner: 2 }]); expect(got).toEqual([undefined]);
  expect(b.of('result')).toHaveLength(1);
  expect(table.logged.filter(([e]) => e === 'replay-failed')).toEqual([['replay-failed', { match: match.id, error: 'Error: hỏng' }]]);
  expect(table.logged.some(([e]) => e === 'record-failed')).toBe(false);
});
