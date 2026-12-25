import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lobbyConfig } from '../../server/LobbyConfig';
import { config } from '../../src/game/GameConfig';
import { emptyIntent, type SeatId } from '../../src/game/types';
import { BUTTON, PROTOCOL_VERSION } from '../../src/net/Protocol';
import { readReplay } from '../../src/replay/Replay';
import { SwingSystem } from '../../src/shots/SwingSystem';
import { doublesMatch, doublesRoom, OnlineTable, Seat } from './onlineTable';

const ALL: SeatId[] = ['s1', 's2', 's3', 's4'];
/** Who sits where: account ids, or the bot's difficulty. */
const seating = (seat: Seat) => seat.room!.players.map(p => [p.seat, p.bot ?? p.id]);
const ready = (seat: Seat) => seat.room!.players.filter(p => p.ready).map(p => p.id);

describe.each([['E04-01', 1], ['E04-02', 2], ['E04-03', 3], ['E04-04', 4]] as const)('%s · phòng đôi riêng %i người thật', (id, people) => {
  it(`${id}: đúng bốn ghế, chơi hết 11 điểm, mọi máy cùng điểm, người thắng và thứ tự giao, về đúng ghế`, async () => {
    const recordings: string[] = [], table = new OnlineTable({}, { record: (r, users, replay) => { table.records.push(r); recordings.push(replay!); expect(users).toHaveLength(people); } });
    const seats = await doublesRoom(table, people), host = seats[0];
    const expected = ALL.map((s, n) => [s, n < people ? n + 1 : 'normal']);
    for (const seat of seats) { expect(seating(seat)).toEqual(expected); expect(seat.state.seat).toBe(ALL[seat.id - 1]); expect(seat.state.side).toBe(seat.id < 3 ? 'near' : 'far'); }
    expect(host.room!.players.map(p => p.side)).toEqual(['near', 'near', 'far', 'far']);
    for (const seat of seats) seat.session.setReady(true);
    const served = seats.map(() => new Map<number, SeatId>()), final = seats.map(() => '');
    await table.until(() => seats.every(s => s.room?.state === 'over'), 900, () => seats.forEach((s, n) => {
      const latest = s.session.client?.latest;
      if (latest?.phase === 'serving') served[n].set(latest.rally, latest.serverSeat!);
      if (latest) final[n] = JSON.stringify([latest.score, latest.winner]);
    }));
    const result = host.room!.result!;
    expect(Math.max(result.score.near, result.score.far)).toBeGreaterThanOrEqual(11);
    seats.forEach((s, n) => { expect(s.room!.result).toMatchObject({ winner: result.winner, score: result.score }); expect(final[n]).toBe(JSON.stringify([result.score, result.winner])); expect([...served[n]]).toEqual([...served[0]]); });
    expect(served[0].size).toBe(result.score.near + result.score.far);
    expect(served[0].get(0)).toBe('s1'); expect(new Set(served[0].values()).size).toBeGreaterThan(1);
    // One record for all four, without a rank.
    expect(table.records).toHaveLength(1);
    expect(table.records[0]).toMatchObject({ v: 2, kind: 'private', end: 'score', won: result.winner, winner: null, gone: null });
    expect(table.records[0].players.map(p => [p.seat, p.bot ? 'normal' : p.id])).toEqual(expected);
    // The recording has all four seats and every point.
    const replay = readReplay(JSON.parse(recordings[0]));
    expect(replay.head.seats.map(s => s.id)).toEqual(ALL);

    for (const s of seats) { expect(seating(s)).toEqual(expected); s.session.rematch(); }
    await table.until(() => table.matches.length === 2 && seats.every(s => s.session.client?.latest?.match.startsWith(table.match.id)), 10);
    for (const s of seats) expect(seating(s)).toEqual(expected);
    console.log(id, JSON.stringify(result.score), Math.round(table.records[0].seconds) + ' s', 'longest', table.records[0].longestRally);
  }, 120_000);
});

describe('E04 · ghế, bot và quyền của chủ phòng', () => {
  it('E04-01: không ai được thay bằng bot nếu chủ không bảo; thiếu ghế thì không bắt đầu', async () => {
    const table = new OnlineTable(), [a, b] = await doublesRoom(table, 2, { bots: false });
    a.session.setReady(true); b.session.setReady(true); await table.run(1);
    // Being ready is how two friends agree to look for opponents (F02); it does not start anything here.
    expect(a.room!.state).toBe('waiting'); expect(ready(a)).toEqual([1, 2]);
    // Only the host, only onto a seat without a person.
    b.session.setBot('s3', 'easy'); a.session.setBot('s2', 'easy'); await table.run(.1);
    expect(seating(a)).toEqual([['s1', 1], ['s2', 2]]); expect(b.of('error')).toHaveLength(1); expect(a.of('error')).toHaveLength(1);
    a.session.setBot('s3', 'hard'); a.session.setBot('s4', 'easy'); await table.run(.1);
    expect(seating(b)).toEqual([['s1', 1], ['s2', 2], ['s3', 'hard'], ['s4', 'easy']]);
    expect(b.room!.players[2]).toMatchObject({ id: 0, bot: 'hard', avatar: null, connected: true });
    a.session.setBot('s4', null); await table.run(.1);
    expect(seating(a)).toHaveLength(3);
  });

  it('E04-03: người vào trước trận nhận ghế trống trước rồi mới tới ghế bot; đủ bốn người thì đầy', async () => {
    const table = new OnlineTable(), [a, b] = await doublesRoom(table, 2, { bots: false });
    a.session.setBot('s3', 'normal'); await table.run(.1);
    const [c, d, e] = [3, 4, 5].map(n => new Seat(table, n));
    c.session.join(a.room!.code, 'jerry'); await table.run(.2);
    expect(seating(b)).toEqual([['s1', 1], ['s2', 2], ['s3', 'normal'], ['s4', 3]]);
    d.session.join(a.room!.code, 'jerry'); await table.run(.2);
    expect(seating(b)).toEqual([['s1', 1], ['s2', 2], ['s3', 4], ['s4', 3]]);
    e.session.join(a.room!.code, 'jerry'); await table.run(.2);
    expect(e.state).toMatchObject({ room: null, problem: 'room-full' });
    // Whoever leaves leaves an empty seat, and a bot does not become the host.
    a.session.leave(); await table.run(.1);
    expect(seating(b)).toEqual([['s2', 2], ['s3', 4], ['s4', 3]]);
    expect(b.room!.players.filter(p => p.host).map(p => p.id)).toEqual([2]);
  });

  it('chủ mời ra: người đó về sảnh, mã phòng và lời mời cũ không còn dùng được cho họ', async () => {
    const table = new OnlineTable(), [a, b, c] = await doublesRoom(table, 3, { bots: false });
    let invite = ''; void a.session.invite().then(code => { invite = code!; }); await table.run(.1);
    const { code } = a.room!;
    b.session.kick(3); a.session.kick(1); a.session.kick(77); await table.run(.1);
    expect(seating(a)).toHaveLength(3); expect(b.of('error')).toHaveLength(1); expect(a.of('error')).toHaveLength(2);
    a.session.kick(3); await table.run(.1);
    expect(c.state).toMatchObject({ status: 'lobby', room: null }); expect(c.of('closed').at(-1)!.reason).toBe('removed');
    expect(seating(b)).toEqual([['s1', 1], ['s2', 2]]);
    c.session.join(code, 'kai'); await table.run(.1); expect(c.state.problem).toBe('no-room');
    c.session.join(invite, 'kai'); await table.run(.1); expect(c.state.problem).toBe('invite-expired');
    // The host may change their mind.
    void a.session.invite().then(fresh => { invite = fresh!; }); await table.run(.1);
    c.session.join(invite, 'kai'); await table.run(.1); expect(seating(b)).toHaveLength(3);
  });

  it('đơn không có ghế để đổi, bot hay kênh đội', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1);
    a.session.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await table.run(.1);
    expect(a.room).toMatchObject({ format: 'singles' });
    a.session.setBot('s2', 'easy'); a.session.moveTo('s2'); a.session.say('đội?', 'team'); await table.run(.1);
    expect(a.of('error').map(e => e.code)).toEqual(['bad-request', 'bad-request', 'bad-request']);
  });

  it.each([{ type: 'create', format: 'triples', points: 11, court: 'jerry-outdoor', character: 'kai' }, { type: 'seat', seat: 's5' }, { type: 'seat' },
    { type: 'seat-answer', from: '1', ok: true }, { type: 'seat-answer', from: 1 }, { type: 'bot', seat: 's3', difficulty: 'god' }, { type: 'bot', seat: 's3' },
    { type: 'bot', seat: '__proto__', difficulty: 'easy' }, { type: 'kick', id: 1.5 }, { type: 'kick' }])('từ chối yêu cầu sai %j', async message => {
    const table = new OnlineTable(), [a] = await doublesRoom(table, 1, { bots: false }), before = JSON.stringify(a.room);
    a.wire.send(JSON.stringify(message)); await table.run(.1);
    expect(a.of('error').map(e => e.code)).toEqual(['bad-request']); expect(JSON.stringify(a.room)).toBe(before);
  });
});

describe('E04 · đổi ghế', () => {
  it('ghế trống và ghế bot nhận ngay, đổi xong mọi người phải sẵn sàng lại', async () => {
    const table = new OnlineTable(), [a, b] = await doublesRoom(table, 2, { bots: false });
    a.session.setBot('s3', 'normal'); a.session.setBot('s4', 'hard'); await table.run(.1);
    b.session.setReady(true); await table.run(.1); expect(ready(a)).toEqual([2]);
    a.session.moveTo('s4'); await table.run(.1);
    // The bot moves over, so no seat is lost.
    expect(seating(b)).toEqual([['s1', 'hard'], ['s2', 2], ['s3', 'normal'], ['s4', 1]]);
    expect(ready(a)).toEqual([]); expect(a.state).toMatchObject({ seat: 's4', side: 'far' });
    a.session.setBot('s3', null); await table.run(.1); b.session.moveTo('s3'); await table.run(.1);
    expect(seating(a)).toEqual([['s1', 'hard'], ['s3', 2], ['s4', 1]]);
  });

  it('ghế của người khác cần người đó đồng ý; có thể từ chối và không bị hỏi dồn', async () => {
    const table = new OnlineTable(), [a, , c] = await doublesRoom(table, 4);
    a.session.setReady(true); await table.run(.1);
    c.session.moveTo('s1'); await table.run(.1);
    expect(seating(a)).toEqual([['s1', 1], ['s2', 2], ['s3', 3], ['s4', 4]]); expect(ready(c)).toEqual([1]);
    expect(a.room!.requests).toMatchObject([{ from: 3, to: 1 }]); expect(a.room!.requests![0].ms).toBeGreaterThan(0);
    a.session.answerSeat(3, false); await table.run(.1);
    expect(c.room!.requests).toMatchObject([{ from: 3, to: 1, declined: true }]);
    c.session.moveTo('s1'); await table.run(.1);
    expect(a.room!.requests).toMatchObject([{ declined: true }]);
    a.session.answerSeat(3, true); await table.run(.1);
    expect(seating(a)[0]).toEqual(['s1', 1]);
    await table.run(lobbyConfig.seatRequestMs / 1000 + .2);
    expect(a.room!.requests).toBeUndefined();
    c.session.moveTo('s1'); await table.run(.1);
    // Only the person asked can agree.
    c.session.answerSeat(3, true); await table.run(.1); expect(seating(a)[0]).toEqual(['s1', 1]);
    a.session.answerSeat(3, true); await table.run(.1);
    expect(seating(a)).toEqual([['s1', 3], ['s2', 2], ['s3', 1], ['s4', 4]]); expect(ready(a)).toEqual([]); expect(a.room!.requests).toBeUndefined();
    expect(a.room!.players.find(p => p.host)!.id).toBe(1);
  });

  it('lời xin hết hạn thì đồng ý muộn không đổi gì; hai người cùng xin nhau là đồng ý', async () => {
    const table = new OnlineTable(), [a, , c] = await doublesRoom(table, 4);
    c.session.moveTo('s1'); await table.run(lobbyConfig.seatRequestMs / 1000 + .2);
    a.session.answerSeat(3, true); await table.run(.1); expect(seating(a)[0]).toEqual(['s1', 1]);
    c.session.moveTo('s1'); await table.run(.1); a.session.moveTo('s3'); await table.run(.1);
    expect(seating(a)[0]).toEqual(['s1', 3]); expect(seating(a)[2]).toEqual(['s3', 1]);
  });

  it('trong trận không đổi ghế được', async () => {
    const table = new OnlineTable(), { seats: [a, b] } = await doublesMatch(table, 2);
    a.session.moveTo('s3'); a.session.setBot('s4', null); a.session.kick(2); b.session.answerSeat(1, true); await table.run(.1);
    expect(a.room!.state).toBe('playing'); expect(seating(a)).toHaveLength(4); expect(a.of('error')).toHaveLength(3);
  });
});

describe('E04-05 · đổi ghế không làm lộ tin đội', () => {
  it('E04-05: tin đội chỉ tới đội lúc gửi, đổi đội không đem theo tin cũ', async () => {
    const table = new OnlineTable(), [a1, a2, b1, b2] = await doublesRoom(table, 4), texts = (s: Seat) => s.of('chat').map(m => m.text);
    a1.session.say('A-cũ', 'team'); b1.session.say('B-cũ', 'team'); await table.run(.1);
    expect([a1, a2, b1, b2].map(texts)).toEqual([['A-cũ'], ['A-cũ'], ['B-cũ'], ['B-cũ']]);
    a1.session.setReady(true); await table.run(.1);
    a2.session.moveTo('s4'); await table.run(.1); b2.session.answerSeat(2, true); await table.run(.1);
    expect(seating(a1)).toEqual([['s1', 1], ['s2', 4], ['s3', 3], ['s4', 2]]); expect(ready(a1)).toEqual([]);
    a1.session.say('A-mới', 'team'); b1.session.say('B-mới', 'team'); await table.run(.1);
    expect([a1, a2, b1, b2].map(texts)).toEqual([['A-cũ', 'A-mới'], ['A-cũ', 'B-mới'], ['B-cũ', 'B-mới'], ['B-cũ', 'A-mới']]);
  });
});

describe('E04-06, E05-03 · mất kết nối và rời trận đôi', () => {
  it('E04-06: A2 vào lại sau 25 giây đúng ghế, đúng trận; tin đội và tin trận tới đúng người', async () => {
    const table = new OnlineTable(), { seats, match } = await doublesMatch(table, 4), [a1, a2, b1, b2] = seats;
    await table.until(() => match.score.near + match.score.far >= 2, 120);
    a2.lose(); await table.run(1);
    const { tick } = match, before = JSON.stringify([match.score, match.doubles!.rules.serverSeat()]);
    expect(b1.room!.players.filter(p => !p.connected).map(p => p.id)).toEqual([2]);
    await table.run(24); expect(match.tick).toBe(tick);
    a2.online = true; await table.until(() => Boolean(a2.session.client?.latest) && match.tick > tick, 10);
    expect(JSON.stringify([match.score, match.doubles!.rules.serverSeat()])).toBe(before);
    expect(a2.state).toMatchObject({ seat: 's2', side: 'near' });
    for (const s of seats) { expect(seating(s)).toHaveLength(4); expect(s.session.client!.latest!.score).toEqual(match.score); }
    const order = match.doubles!.rules.serverSeat();
    for (const s of seats) s.auto = false;
    a2.session.chat('defend', 'team'); await table.run(.1);
    expect(seats.map(s => s.of('chat').length)).toEqual([1, 1, 0, 0]);
    b1.session.chat('gg', 'match'); await table.run(.1);
    expect(seats.map(s => s.of('chat').filter(m => m.phrase === 'gg' && m.channel === 'match').length)).toEqual([1, 1, 1, 1]);
    expect(match.doubles!.rules.serverSeat()).toBe(order); expect(table.matches).toHaveLength(1);
  }, 60_000);

  it('E05-03: B2 mất mạng 5 giây giữa pha rồi cả bốn máy lại cùng trạng thái', async () => {
    const table = new OnlineTable(), { seats, match } = await doublesMatch(table, 4), b2 = seats[3];
    await table.until(() => match.match.flow.state === 'rally' && match.log.filter(e => e.type === 'hit').length > 3, 60);
    b2.lose(); await table.run(5); b2.online = true;
    await table.until(() => Boolean(b2.session.client?.latest), 10); await table.run(3);
    for (const s of seats) { s.held = null; expect(s.session.client!.latest).toMatchObject({ score: match.score, serverSeat: match.doubles!.rules.serverSeat(), rally: seats[0].session.client!.latest!.rally }); }
    expect(match.winner).toBeNull(); expect(b2.state.seat).toBe('s4');
  }, 60_000);

  it('E05-03: A1 mất mạng ngay sau điểm cuối, vào lại sau 25 giây thấy cùng kết quả, chỉ một bản ghi', async () => {
    const table = new OnlineTable(), { seats } = await doublesMatch(table, 4), [a1, , b1] = seats;
    await table.until(() => table.match.winner !== null, 900); a1.lose(); await table.run(25);
    a1.online = true; await table.until(() => a1.room !== null && a1.state.status === 'room', 10);
    expect(a1.room).toMatchObject({ state: 'over', result: { winner: b1.room!.result!.winner, score: b1.room!.result!.score } });
    // No rally is opened again on the screen that came back.
    expect(table.records).toHaveLength(1); expect(a1.of('start')).toHaveLength(1);
  }, 120_000);

  it('hết thời gian giữ ghế thì đội thua, ghi tên người mất; ba người còn lại về phòng chờ, đúng ghế', async () => {
    const table = new OnlineTable(), { seats } = await doublesMatch(table, 4), [a1, a2, b1, b2] = seats;
    await table.run(3); b1.lose(); await table.run(lobbyConfig.graceMs / 1000 + 1);
    expect(table.records).toHaveLength(1); expect(table.records[0]).toMatchObject({ end: 'timeout', won: 'near', winner: null, gone: 3 });
    for (const s of [a1, a2, b2]) { expect(s.room).toMatchObject({ state: 'waiting', result: { winner: 'near', record: { gone: 3 } } }); expect(seating(s)).toEqual([['s1', 1], ['s2', 2], ['s4', 4]]); expect(s.session.client).toBeNull(); }
    // Back later: the result, but no seat.
    b1.online = true; await table.run(8);
    expect(b1.of('result')).toHaveLength(1); expect(b1.room).toBeNull();
    a1.session.setBot('s3', 'normal'); await table.run(.1);
    for (const s of [a1, a2, b2]) s.session.setReady(true);
    await table.until(() => table.matches.length === 2, 5);
  }, 60_000);

  it('hai người cùng mất mạng: người hết hạn trước làm đội mình thua, phòng không kẹt', async () => {
    const table = new OnlineTable(), { seats } = await doublesMatch(table, 4), [a1, a2, b1, b2] = seats;
    await table.run(2); b2.lose(); await table.run(10); a2.lose(); await table.run(5);
    expect(a1.room!.players.filter(p => !p.connected).map(p => p.id)).toEqual([2, 4]);
    b2.online = true; await table.until(() => b2.state.status === 'room', 8); await table.run(1);
    // Still one missing: nothing moves.
    const { tick } = table.match; await table.run(5); expect(table.match.tick).toBe(tick);
    await table.run(20);
    expect(table.records).toMatchObject([{ end: 'timeout', won: 'far', gone: 2 }]);
    expect(seating(b1)).toEqual([['s1', 1], ['s3', 3], ['s4', 4]]); expect(a1.room!.state).toBe('waiting');
  }, 60_000);

  it('cả bốn cùng mất mạng: một kết quả, rồi phòng tự đóng', async () => {
    const table = new OnlineTable(), { seats } = await doublesMatch(table, 4);
    for (const s of seats) { s.lose(); await table.run(.1); }
    await table.run(1200);
    expect(table.records).toMatchObject([{ end: 'timeout', gone: 1, won: 'far' }]); expect(table.lobby.stats.rooms).toBe(0);
  }, 60_000);

  it('rời giữa trận: đội thua ngay, người rời không được bot thế, một mình với bot thì phòng đóng', async () => {
    const table = new OnlineTable(), { seats: [a, b] } = await doublesMatch(table, 2);
    await table.run(2); b.session.leave(); await table.run(.2);
    expect(table.records).toMatchObject([{ end: 'left', won: 'far', gone: 2 }]);
    expect(b.state).toMatchObject({ status: 'lobby', room: null });
    expect(seating(a)).toEqual([['s1', 1], ['s3', 'normal'], ['s4', 'normal']]); expect(a.room!.state).toBe('waiting');
    a.session.setBot('s2', 'easy'); await table.run(.1); a.session.setReady(true);
    await table.until(() => table.matches.length === 2 && Boolean(a.session.client?.latest), 5);
    a.session.leave(); await table.run(.2);
    expect(table.records[1]).toMatchObject({ end: 'left', won: 'far', gone: 1 }); expect(table.lobby.stats.rooms).toBe(0);
  }, 60_000);

  it('máy chủ lỗi giữa trận thì hủy, không ai thắng', async () => {
    const table = new OnlineTable(), { seats } = await doublesMatch(table, 4);
    await table.run(2); table.lobby.shutdown(); await table.run(.2);
    expect(table.records).toMatchObject([{ end: 'service', won: null, gone: null }]); expect(seats[0].room).toBeNull();
  }, 60_000);

  it('hết trận: chủ đưa cả phòng về phòng chờ, người rời lúc này không đổi kết quả', async () => {
    const table = new OnlineTable(), { seats } = await doublesMatch(table, 3), [a, b, c] = seats;
    table.match.match.flow.rules.score.near = 10; await table.until(() => a.room?.state === 'over' || table.match.score.far > 9, 600);
    await table.until(() => a.room?.state === 'over', 600);
    b.session.setReady(false); await table.run(.1); expect(a.room!.state).toBe('over');
    c.session.leave(); await table.run(.1);
    for (const s of [a, b]) { expect(s.room).toMatchObject({ state: 'waiting' }); expect(s.room!.result).toBeDefined(); }
    expect(table.records).toHaveLength(1); expect(table.records[0].end).toBe('score');
  }, 120_000);
});

describe('E05-02 · hai đồng đội chạm cầu sát nhau', () => {
  const REACH = config.swing.hitRadius + config.shuttle.corkRadius, DT = config.physics.fixedDt, AWAY = new Vector3(0, 9, 9);
  /** Both partners swing at one shuttle; `ms` is when each racket face meets it. Their commands arrive in the given order, 25 ms apart. */
  async function contest(side: 'near' | 'far', ms: Partial<Record<SeatId, number>>, order: readonly SeatId[]) {
    const table = new OnlineTable(), { seats, match } = await doublesMatch(table, 4), d = match.doubles!, sign = side === 'near' ? 1 : -1, speed = 10;
    for (const s of seats) s.auto = false;
    await table.run(.2);
    d.flow.onServeOutcome('served');
    for (const { player, id } of d.seats) { player.restrictTo(null); player.vel.set(0, 0, 0); player.pos.set(id === 's1' || id === 's3' ? 1.5 : -1.5, 0, (id < 's3' ? 1 : -1) * 5); }
    for (const id of order) {
      match.receive(id, { v: PROTOCOL_VERSION, match: seats[Number(id[1]) - 1].session.client!.latest!.match, id: 9999, event: 0,
        commands: [[match.commandState(id).ack + 1, match.tick + 3, 0, 0, 0, 0, 0, side === 'near' ? 0 : Math.PI, BUTTON.sprint]] });
      for (let n = 0; n < 3; n++) table.step();
    }
    const faces = order.map(id => {
      const seat = d.seat(id), face = AWAY.clone(), swing = new SwingSystem(seat.player, { racketFaceWorld: out => out.copy(face) }, d.events, () => .5);
      swing.update(0, { ...emptyIntent(), softPressed: true, aim: new Vector3(0, 0, -sign * 4) }, d.shuttle, { bot: true });
      for (let k = 0; k < 8; k++) swing.update(DT, emptyIntent(), d.shuttle, { bot: true });
      swing.probeContact(d.shuttle); seat.figure.swing = swing;
      return { id, face, swing };
    });
    d.shuttle.launch(new Vector3(0, 1, sign * 3), new Vector3(0, 0, sign * speed), side === 'near' ? 'far' : 'near', side === 'near' ? 's3' : 's1');
    for (const { id, face, swing } of faces) { face.set(0, 1, sign * (3 + REACH + speed * ms[id]! / 1000)); swing.probeContact(d.shuttle); }
    const got = seats.map(s => s.got.length);
    table.step();
    for (const { face } of faces) face.copy(AWAY);
    await table.run(.3);
    const seen = seats.map((s, n) => s.got.slice(got[n]).flatMap(m => m.type === 'snapshot' ? [m.snapshot] : []));
    return { hits: match.log.flatMap(e => e.type === 'hit' ? [[e.seat, e.pos, e.speed]] : []),
      events: seen.map(list => [...new Map(list.flatMap(s => s.events).map(e => [e.id, e])).values()].flatMap(e => e.type === 'hit' ? [[e.seat, e.pos, e.speed]] : [])),
      flights: seen.map(list => JSON.stringify(list.map(s => [s.tick, s.shuttle]))) };
  }

  it.each([['near', 's1', 's2'], ['near', 's2', 's1'], ['far', 's3', 's4'], ['far', 's4', 's3']] as const)('E05-02 sân %s: %s chạm sớm hơn %s 2 ms nên chỉ người đó đánh trúng, lệnh nào tới trước cũng vậy, bốn máy thấy một quỹ đạo', async (side, soon, late) => {
    const ms = { [soon]: 2, [late]: 4 }, a = await contest(side, ms, [late, soon]), b = await contest(side, ms, [soon, late]);
    expect(a.hits).toHaveLength(1); expect(a.hits[0][0]).toBe(soon);
    for (const events of a.events) expect(events).toEqual(a.hits);
    expect(new Set(a.flights).size).toBe(1);
    expect(b).toEqual(a);
  }, 60_000);
});

it('E04: gói trận đôi không lộ tin của đối thủ và nằm trong ngân sách', async () => {
  const table = new OnlineTable(), { seats, match } = await doublesMatch(table, 4);
  const got = seats.map(s => s.got.length), t0 = match.tick;
  for (const s of seats) s.held = null;
  const bytes = seats.map(s => s.wire.down.bytes);
  await table.run(60);
  const rate = seats.map((s, n) => Math.round((s.wire.down.bytes - bytes[n]) / ((match.tick - t0) / 120)));
  const up = seats.map(s => Math.round(s.sent.join('').length / (table.now / 1000)));
  console.log('E04 đôi, byte mỗi giây xuống mỗi máy', rate, 'lên', up);
  expect(Math.max(...rate)).toBeLessThan(40_000);
  for (const [n, s] of seats.entries()) for (const m of s.got.slice(got[n])) {
    if (m.type !== 'snapshot') continue;
    const { others, taker, call } = m.snapshot, mine = n < 2 ? ['s1', 's2'] : ['s3', 's4'];
    expect(others).toHaveLength(2);
    if (taker) expect(mine).toContain(taker);
    if (call) expect(mine).toContain(call[0]);
  }
}, 60_000);
