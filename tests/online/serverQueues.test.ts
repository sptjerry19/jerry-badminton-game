import { describe, expect, it } from 'vitest';
import { CLOSE, type LobbyOptions, type MatchSetup } from '../../server/Lobby';
import { lobbyConfig } from '../../server/LobbyConfig';
import { casualRules, pickMatches, rankedRules, type Entry } from '../../server/Matchmaking';
import { MatchRoom } from '../../server/MatchRoom';
import type { SeatId } from '../../src/game/types';
import { LOBBY_VERSION, type LobbyMessage, type RoomFormat } from '../../src/net/LobbyProtocol';
import { BUTTON, PROTOCOL_VERSION, type PlayerKey } from '../../src/net/Protocol';
import { endText, problemText, stoppedText } from '../../src/online/texts';
import { rankingConfig } from '../../src/ranking/Ranking';
import { athlete, OnlineTable, Seat, SEED } from './onlineTable';
import { START } from './gameServer';
import { changes, member, rankedServer, rate } from './rankedServer';

/** Ping and rating of a member. */
type Who = readonly [ping: number | null, rating: number];
const NEAR: Who = [40, 1500];
const CHOICE = { court: 'night-stadium', character: 'kai' } as const;
/** The numbers of F02-01. */
const SEARCH = { maxPingMs: 100, gap: (seconds: number) => seconds < 20 ? 50 : 100 };
const ANYONE_S = lobbyConfig.matchAnyoneMs / 1000, OFFER_S = lobbyConfig.offerMs / 1000;

/** Members 1, 2, 3… with ranked play open; nobody searches yet. */
function members(list: readonly Who[], { limits = {}, ...options }: Partial<LobbyOptions> = {}) {
  const setups: MatchSetup[] = [];
  const table = new OnlineTable(limits, { rankedOpen: () => true, rating: id => list[id - 1][1], skill: id => list[id - 1]?.[1] ?? null, rankedSearch: SEARCH,
    createMatch: async setup => { setups.push(setup); const m = await MatchRoom.create(await athlete(), { ...setup, seed: SEED }); table.matches.push(m); return m; }, ...options });
  return { table, setups, seats: list.map(([ping], n) => Object.assign(new Seat(table, n + 1), { ping })) };
}
async function search(table: OnlineTable, format: RoomFormat, ranked: boolean, ...seats: Seat[]) {
  for (const s of seats) { s.session.quick({ ...CHOICE, format, ranked }); await table.run(.1); }
}
/** `a` opens a doubles room, `b` joins it and is ready: two friends about to search. */
async function party(table: OnlineTable, a: Seat, b: Seat) {
  a.session.create({ format: 'doubles', points: 21, ...CHOICE }); await table.until(() => a.room !== null, 5);
  b.session.join(a.room!.code, 'mai'); await table.until(() => b.room !== null, 5);
  b.session.setReady(true); await table.run(.1);
}
const statuses = (...seats: Seat[]) => seats.map(s => s.state.status);
const playing = (...seats: Seat[]) => () => seats.every(s => s.session.client?.latest);
const free = (table: OnlineTable) => expect(table.lobby.stats).toMatchObject({ queue: 0, offers: 0 });
/** Everything the server told this player except play itself. */
const told = (seat: Seat) => JSON.stringify(seat.got.filter(m => m.type !== 'snapshot'));

describe('F02-01 · tách hàng đợi, ưu tiên ping và mở rộng điểm', () => {
  it('F02-01: A chỉ gặp C từ giây 20, đúng một lần; B quá ping và D khác thể thức vẫn chờ đúng hàng', async () => {
    const { table, seats: [a, b, c, d] } = members([[40, 1500], [170, 1505], [50, 1580], [40, 1500]]);
    await search(table, 'singles', true, a, b, c); await search(table, 'doubles', true, d);
    await table.run(18.5);
    expect(statuses(a, b, c, d)).toEqual(['queued', 'queued', 'queued', 'queued']);
    await table.run(1.5);
    expect(statuses(a, b, c, d)).toEqual(['offered', 'queued', 'offered', 'queued']);
    expect(a.state.offer!.id).toBe(c.state.offer!.id); expect(table.lobby.stats).toMatchObject({ offers: 1, queue: 2 });
    a.session.accept(); c.session.accept(); await table.until(playing(a, c), 10);
    await table.run(20);
    expect(table.matches).toHaveLength(1); expect(statuses(b, d)).toEqual(['queued', 'queued']);
    // F06-05: one wait for each search that became a match, none for those still waiting.
    const waits = table.logged.filter(([event]) => event === 'waited').map(([, detail]) => Number(detail.ms) / 1000);
    expect(waits).toHaveLength(2); for (const seconds of waits) { expect(seconds).toBeGreaterThanOrEqual(20); expect(seconds).toBeLessThan(23); }
    expect(b.state.search).toMatchObject({ format: 'singles', ranked: true }); expect(d.state.search).toMatchObject({ format: 'doubles', ranked: true });
  }, 30_000);

  it('F02-01: người quá ping được báo thay vì chờ trong im lặng, và được ghép khi ping xuống', async () => {
    const { table, seats: [a, b] } = members([NEAR, [170, 1500]]);
    await search(table, 'singles', true, a, b); await table.run(.2);
    expect(b.state.search!.slow).toEqual({ id: 2, pingMs: 170, maxMs: 100 }); expect(a.state.search!.slow).toBeUndefined();
    await table.run(120); expect(statuses(a, b)).toEqual(['queued', 'queued']);
    // Said once, not on every tick.
    expect(b.of('queued').length).toBeLessThan(4);
    b.ping = 60; await table.run(.3);
    expect(statuses(a, b)).toEqual(['offered', 'offered']);
  });

  it('đấu thường và xếp hạng, đơn và đôi không trộn vào nhau; đổi hàng thì chỉ còn ở một hàng', async () => {
    const { table, seats } = members([NEAR, NEAR, NEAR, NEAR]), [a, b, c, d] = seats;
    await search(table, 'singles', false, a); await search(table, 'singles', true, b); await search(table, 'doubles', false, c); await search(table, 'doubles', true, d);
    await table.run(ANYONE_S + 1);
    expect(statuses(...seats)).toEqual(['queued', 'queued', 'queued', 'queued']);
    // One request after the other on the same connection: the last one holds.
    for (const [format, ranked] of [['doubles', false], ['singles', false], ['singles', true]] as const) a.wire.send(JSON.stringify({ type: 'quick', ...CHOICE, format, ranked }));
    await table.run(.3);
    expect(table.lobby.stats).toMatchObject({ queue: 2, offers: 1 }); expect(a.state.offer!.id).toBe(b.state.offer!.id);
  });
});

describe('F02-02 · tổ đội bạn bè không bị tách, gặp người thật trước', () => {
  it.each([['đấu thường', false], ['xếp hạng', true]] as const)('F02-02: %s, A+B và C không thành trận ba người; có D thì A+B gặp C+D', async (_, ranked) => {
    const { table, setups, seats } = members([NEAR, NEAR, NEAR, NEAR]), [a, b, c, d] = seats;
    await party(table, a, b); a.session.search(ranked); await table.run(.1);
    for (const s of [a, b]) expect(s.room).toMatchObject({ state: 'searching', search: { format: 'doubles', ...(ranked && { ranked }) } });
    await search(table, 'doubles', ranked, c);
    await table.run(ANYONE_S * 2);
    expect(table.matches).toEqual([]); expect(table.lobby.stats).toMatchObject({ offers: 0, queue: 3, rooms: 1 });
    expect(a.room!.players.map(p => [p.id, p.bot])).toEqual([[1, undefined], [2, undefined]]); expect(statuses(a, b, c)).toEqual(['room', 'room', 'queued']);
    await search(table, 'doubles', ranked, d);
    expect(statuses(...seats)).toEqual(['offered', 'offered', 'offered', 'offered']); expect(a.state.offer).toMatchObject({ ready: 0, of: 4, points: ranked ? 21 : 11 });
    for (const s of seats) s.session.accept();
    await table.until(playing(...seats), 10);
    expect(table.matches).toHaveLength(1); expect(table.lobby.stats).toMatchObject({ rooms: 1, queue: 0, offers: 0 });
    for (const s of seats) {
      const { players } = s.room!, side = (id: number) => players.find(p => p.id === id)!.side;
      expect(players.map(p => p.seat)).toEqual(['s1', 's2', 's3', 's4']); expect(players.map(p => p.id).sort()).toEqual([1, 2, 3, 4]); expect(players.some(p => p.bot)).toBe(false);
      expect(side(1)).toBe(side(2)); expect(side(3)).toBe(side(4)); expect(side(1)).not.toBe(side(3));
    }
    expect(setups[0].doubles!.map(p => p.bot)).toEqual([undefined, undefined, undefined, undefined]);
  }, 30_000);

  it('hai cặp gặp nhau, bốn người lẻ được chia đều nhất, ba người lẻ thì chờ', async () => {
    const { table, seats } = members([[40, 1500], [40, 1500], [40, 1510], [40, 1490]]), [a, b, c, d] = seats;
    await party(table, a, b); await party(table, c, d);
    a.session.search(false); c.session.search(false); await table.run(.2);
    for (const s of seats) s.session.accept();
    await table.until(playing(...seats), 10);
    const side = (id: number) => a.room!.players.find(p => p.id === id)!.side;
    expect([side(1), side(3)]).toEqual([side(2), side(4)]); expect(side(1)).not.toBe(side(3));

    const four = members([[40, 1500], [40, 1600], [40, 1540], [40, 1560]]), [e, f, g, h] = four.seats;
    await search(four.table, 'doubles', true, e, f, g); await four.table.run(ANYONE_S * 2);
    expect(statuses(e, f, g)).toEqual(['queued', 'queued', 'queued']);
    await search(four.table, 'doubles', true, h);
    for (const s of four.seats) s.session.accept();
    await four.table.until(() => four.seats.every(s => s.room?.state === 'playing'), 10);
    const team = (id: number) => e.room!.players.find(p => p.id === id)!.side;
    // 1500 + 1600 against 1540 + 1560.
    expect(team(1)).toBe(team(2)); expect(team(3)).toBe(team(4));
  }, 30_000);
});

describe('F02-03 · phiên bản và cấu hình trận chung', () => {
  it('F02-03: bản cũ được báo cập nhật, không vào hàng, không trận, không thua; cập nhật xong thì hai máy cùng luật xếp hạng trước giao cầu', async () => {
    const { table, setups, seats: [a, b] } = members([NEAR, NEAR]);
    await search(table, 'singles', true, a);
    const got: LobbyMessage[] = [], closed: number[] = [];
    const old = table.lobby.open({ send: text => { got.push(JSON.parse(text)); }, close: code => { closed.push(code); }, buffered: 0, pingMs: 40 });
    for (const m of [{ type: 'hello', v: LOBBY_VERSION - 1, token: 'user-2' }, { type: 'quick', ...CHOICE, ranked: true }]) table.lobby.receive(old, JSON.stringify(m));
    await table.run(30);
    expect(LOBBY_VERSION).toBe(7);
    expect(got.map(m => m.type === 'error' && m.code)).toEqual(['version']); expect(closed).toEqual([CLOSE.version]); expect(problemText('version')).toContain('tải lại trang');
    expect(statuses(a)).toEqual(['queued']); expect(table.lobby.stats).toMatchObject({ queue: 1, offers: 0, rooms: 0 }); expect(table.matches).toEqual([]); expect(table.records).toEqual([]);

    // The new version, asking for what it has set for matches against bots.
    b.session.connect(); await table.run(.1);
    b.wire.send(JSON.stringify({ type: 'quick', court: 'rooftop-court', character: 'mai', format: 'singles', ranked: true, points: 11, aimAssist: 'easy' })); await table.run(.2);
    const rules = { points: 21, court: 'jerry-outdoor', aimAssist: 'normal', ranked: true };
    for (const s of [a, b]) expect(s.state.offer).toMatchObject(rules);
    a.auto = b.auto = false; a.session.accept(); b.session.accept(); await table.until(playing(a, b), 10);
    for (const s of [a, b]) { expect(s.room).toMatchObject(rules); expect(s.session.client!.latest).toMatchObject({ phase: 'serving', score: { near: 0, far: 0 } }); }
    expect(setups).toMatchObject([{ points: 21, court: 'jerry-outdoor', aimAssist: 'normal' }]); expect(table.match.log).toEqual([]);
    // The setting reaches the simulation, which would help everybody with another one.
    for (const aimAssist of ['normal', 'easy'] as const) {
      const { match } = await MatchRoom.create(await athlete(), { id: 'm', seed: SEED, aimAssist });
      expect((match as unknown as { options: { difficulty: string } }).options.difficulty).toBe(aimAssist);
    }
  }, 30_000);
});

describe('F02-04 · chủ ghế, lượt giao và nhịp đánh', () => {
  const seat = (id: SeatId) => ({ id, character: 'kai' as const, name: id });
  /** Commands put straight into the match, as the transport hands them over. */
  async function court(format: RoomFormat) {
    const room = await MatchRoom.create(await athlete(), { id: 'm', seed: SEED, ...(format === 'doubles' && { doubles: (['s1', 's2', 's3', 's4'] as const).map(seat) }) });
    const keys: PlayerKey[] = format === 'doubles' ? ['s1', 's2', 's3', 's4'] : ['near', 'far'], ids = Object.fromEntries(keys.map(key => [key, room.rejoin(key)])), seq = Object.fromEntries(keys.map(key => [key, 0]));
    let rally = 0;
    const run = (ticks: number) => { for (let n = 0; n < ticks; n++) room.step(); };
    /** `as`: whose match id the packet claims. */
    const send = (key: PlayerKey, buttons: number[], { as = key, tick = room.tick + 1, extra = {} }: { as?: PlayerKey; tick?: number; extra?: object } = {}) => {
      const first = as === key ? seq[key] : 0;
      if (as === key) seq[key] += buttons.length;
      room.receive(key, { v: PROTOCOL_VERSION, match: ids[as], id: 1, event: 0, commands: buttons.map((b, n) => [first + n + 1, tick, rally, 0, 0, 0, keys.indexOf(key) < keys.length / 2 ? -6 : 6, 0, b]), ...extra });
    };
    run(30);
    return { room, keys, send, run, next: () => { rally++; } };
  }
  const hits = (room: MatchRoom) => room.log.filter(e => e.type === 'hit');

  it.each(['singles', 'doubles'] as const)('F02-04 bước 1 (%s): xin ghế A hoặc giao từ ghế khác thì không phát cầu, 0–0, A vẫn giao', async format => {
    const { room, keys: [a, ...others], send, run } = await court(format);
    for (const b of others) {
      send(b, [BUTTON.powerPressed], { as: a, extra: { side: 'near', seat: 's1', key: a } });
      for (const press of [BUTTON.powerPressed, BUTTON.softPressed, BUTTON.smashPressed]) { send(b, [press]); run(20); }
    }
    run(120);
    expect(room.rejected).toEqual({ match: others.length, turn: others.length * 3 });
    expect(room.log).toEqual([]); expect(room.score).toEqual({ near: 0, far: 0 });
    const [snapshot] = [...Array(6)].flatMap(() => room.step()).map(o => o.snapshot);
    expect(snapshot).toMatchObject({ phase: 'serving', server: 'near', ...(format === 'doubles' && { serverSeat: 's1' }), shuttle: { held: true } });
    send(a, [BUTTON.powerPressed]); run(120);
    expect(hits(room)).toMatchObject([{ owner: 'near' }]);
  });

  it.each(['singles', 'doubles'] as const)('F02-04 bước 2 (%s): hai lệnh giao cùng tick chỉ phát một lần; đánh khi pha đã chốt không tạo gì', async format => {
    const { room, keys, send, run, next } = await court(format), [a] = keys;
    const press = BUTTON.powerPressed | BUTTON.softPressed | BUTTON.smashPressed;
    send(a, [BUTTON.powerPressed, BUTTON.powerPressed, BUTTON.softPressed]); run(1); send(a, [BUTTON.powerPressed], { tick: room.tick }); run(119);
    expect(hits(room)).toHaveLength(1);
    // Nobody returns it, so the rally ends by itself.
    for (let n = 0; n < 1200 && !room.log.some(e => e.type === 'rally'); n++) run(1);
    run(2);
    const before = JSON.stringify(room.log), { score } = room;
    expect(score.near + score.far).toBe(1); expect(room.match.flow.state).toBe('pointEnd');
    // Once as a late stroke of that rally and once as one for the next.
    for (const key of keys) send(key, [press]);
    run(5); next(); for (const key of keys) send(key, [press]);
    run(30);
    expect(JSON.stringify(room.log)).toBe(before); expect(room.score).toEqual(score); expect(room.rejected).toEqual({ rally: keys.length, turn: keys.length });
    for (let n = 0; n < 1200 && room.match.flow.state !== 'serving'; n++) run(1);
    run(60);
    expect(JSON.stringify(room.log)).toBe(before); expect(room.score).toEqual(score); expect(room.match.flow.state).toBe('serving');
  });
});

describe('nhận trận', () => {
  /** A party of 1 and 2 and the single players 3 and 4, all with an offer. */
  async function offered(ranked = false, options: Partial<LobbyOptions> = {}) {
    const { table, seats } = members([NEAR, NEAR, NEAR, NEAR, NEAR], options), [a, b, c, d, e] = seats;
    await party(table, a, b); a.session.search(ranked); await table.run(.1); await search(table, 'doubles', ranked, c); await table.run(5); await search(table, 'doubles', ranked, d);
    expect(statuses(a, b, c, d)).toEqual(['offered', 'offered', 'offered', 'offered']);
    return { table, a, b, c, d, e };
  }

  it('mọi người thấy bao nhiêu người đã nhận; nhận hai lần chỉ tính một', async () => {
    const { table, a, b, c, d } = await offered();
    const { id } = a.state.offer!;
    b.session.accept(); b.wire.send(JSON.stringify({ type: 'accept', offer: id })); await table.run(.1);
    for (const s of [a, b, c, d]) expect(s.state.offer).toMatchObject({ ready: 1, of: 4, accepted: s === b, opponentAccepted: s !== b });
    c.session.accept(); d.session.accept(); await table.run(.1);
    expect(a.state.offer).toMatchObject({ ready: 3, accepted: false, opponentAccepted: true }); expect(table.matches).toEqual([]);
  });

  it('người lẻ từ chối thì ra khỏi hàng; cặp bạn và người lẻ kia về lại hàng với thời gian đã chờ, rồi ghép tiếp', async () => {
    const { table, a, b, c, d, e } = await offered();
    a.session.accept(); await table.run(2);
    d.session.cancelSearch(); await table.run(.1);
    expect(d.state).toMatchObject({ status: 'lobby', offer: null, search: null });
    expect(statuses(a, b, c)).toEqual(['room', 'room', 'queued']); expect(table.lobby.stats).toMatchObject({ queue: 3, offers: 0 });
    for (const s of [a, b, c]) { expect(s.state.offer).toBeNull(); expect(s.session.queuedMs).toBeGreaterThan(6_900); expect(endText(s.state.ended!)).toContain('tìm tiếp'); }
    expect(a.room!.state).toBe('searching');
    await search(table, 'doubles', false, e);
    for (const s of [a, b, c, e]) { expect(s.state.offer).toMatchObject({ ready: 0, accepted: false }); s.session.accept(); }
    await table.until(playing(a, b, c, e), 10);
  });

  it('một người trong cặp không nhận kịp: cả cặp ra khỏi hàng, đứng lại trong phòng và biết vì sao; hai người kia về hàng', async () => {
    const { table, a, b, c, d } = await offered(true);
    a.session.accept(); c.session.accept(); d.session.accept(); await table.run(OFFER_S + .2);
    for (const s of [a, b]) { expect(s.state).toMatchObject({ status: 'room', offer: null, room: { state: 'waiting', stopped: { reason: 'expired', by: [2] } } }); }
    expect(stoppedText(a.room!, 1)).toBe('Tên 2 chưa nhận trận kịp nên đội đã dừng tìm.'); expect(stoppedText(b.room!, 2)).toBe('Bạn chưa nhận trận kịp nên đội đã dừng tìm.');
    expect(a.room!.players.some(p => p.ready)).toBe(false);
    expect(statuses(c, d)).toEqual(['queued', 'queued']); expect(table.lobby.stats).toMatchObject({ queue: 2, offers: 0 }); expect(table.records).toEqual([]);
  });

  it('một người trong cặp bấm từ chối: cả cặp dừng tìm, phòng còn nguyên', async () => {
    const { table, a, b, c } = await offered();
    b.session.cancelSearch(); await table.run(.1);
    for (const s of [a, b]) expect(s.room).toMatchObject({ state: 'waiting', stopped: { reason: 'declined', by: [2] }, players: [{ id: 1 }, { id: 2 }] });
    expect(statuses(c)).toEqual(['queued']);
  });

  it('người trong cặp tải lại trang khi có lời mời vào trận: thấy lại lời mời, phải nhận lại', async () => {
    const { table, a, b, c, d } = await offered();
    for (const s of [a, b, c]) s.session.accept(); await table.run(.1);
    b.lose(); await table.run(.1); expect(a.state.offer).toMatchObject({ ready: 2, of: 4 });
    d.session.accept(); await table.run(.2); expect(table.lobby.stats.offers).toBe(1);
    b.online = true; await table.until(() => b.state.status === 'offered', 5);
    expect(b.state.offer).toMatchObject({ accepted: false, ready: 3 }); expect(b.session.offerMs).toBeLessThan(OFFER_S * 1000);
    b.session.accept(); await table.until(playing(a, b, c, d), 10); free(table);
  });

  it('máy chủ đầy phòng: cặp bạn vẫn được ghép vì trận của họ thay cho phòng chờ, người lẻ thì đợi', async () => {
    const { table, seats } = members([NEAR, NEAR, NEAR, NEAR], { limits: { roomCap: 2 } }), [a, b, c, d] = seats;
    await party(table, a, b); await party(table, c, d); a.session.search(false); c.session.search(false); await table.run(.2);
    expect(statuses(...seats)).toEqual(['offered', 'offered', 'offered', 'offered']);
    for (const s of seats) s.session.accept(); await table.run(.2);
    expect(table.lobby.stats.rooms).toBe(1);
  });
});

describe('cặp bạn', () => {
  async function pair(ranked = false, limits: LobbyOptions['limits'] = {}) {
    const { table, seats: [a, b, c, d] } = members([NEAR, NEAR, NEAR, NEAR], { limits });
    await party(table, a, b); a.session.search(ranked); await table.run(.1);
    expect(a.room!.state).toBe('searching');
    return { table, a, b, c, d };
  }

  it('chỉ chủ phòng cho tìm, chỉ khi hai người cùng đội, không máy, không ai bên kia và người kia đã sẵn sàng', async () => {
    const { table, seats: [a, b, c] } = members([NEAR, NEAR, NEAR]), refused = async (by: Seat) => { const n = by.of('error').length; by.session.search(false); await table.run(.1); expect(by.of('error')).toHaveLength(n + 1); expect(table.lobby.stats.queue).toBe(0); };
    a.session.create({ format: 'doubles', points: 11, ...CHOICE }); await table.run(.2); await refused(a);
    b.session.join(a.room!.code, 'mai'); await table.run(.1); await refused(a);
    b.session.setReady(true); await table.run(.1); await refused(b);
    a.session.setBot('s3', 'easy'); await table.run(.1); b.session.setReady(true); await table.run(.1); await refused(a);
    a.session.setBot('s3', null); await table.run(.1); b.session.moveTo('s3'); await table.run(.1); b.session.setReady(true); await table.run(.1); await refused(a);
    b.session.moveTo('s2'); await table.run(.1); c.session.join(a.room!.code, 'kai'); await table.run(.1); b.session.setReady(true); await table.run(.1); await refused(a);
    c.session.leave(); await table.run(.1);
    // Both on the far side are a party as well.
    a.session.moveTo('s4'); await table.run(.1); b.session.moveTo('s3'); await table.run(.1); b.session.setReady(true); await table.run(.1);
    a.session.search(false); await table.run(.1); expect(table.lobby.stats.queue).toBe(2);
    // Singles rooms have no party.
    c.session.create({ points: 11, ...CHOICE }); await table.run(.1); const before = c.of('error').length;
    c.session.search(false); await table.run(.1); expect(c.of('error')).toHaveLength(before + 1); expect(table.lobby.stats.queue).toBe(2);
  });

  it('đang tìm thì không ai vào, đổi chỗ, đổi luật, thêm máy, mời ra hay mời thêm được', async () => {
    const { table, a, b, c } = await pair(), before = JSON.stringify(a.room);
    c.session.join(a.room!.code, 'kai'); await table.run(.1);
    expect(c.state).toMatchObject({ room: null, problem: 'room-searching' });
    for (const m of [{ type: 'seat', seat: 's4' }, { type: 'configure', points: 11, court: 'school-court' }, { type: 'bot', seat: 's3', difficulty: 'easy' }, { type: 'kick', id: 2 }, { type: 'invite' }, { type: 'search', ranked: true }, { type: 'quick', ...CHOICE }])
      a.wire.send(JSON.stringify(m));
    b.wire.send(JSON.stringify({ type: 'seat', seat: 's3' })); await table.run(.2);
    expect(a.of('error')).toHaveLength(7); expect(b.of('error')).toHaveLength(1);
    expect(JSON.stringify(a.room)).toBe(before); expect(table.lobby.stats).toMatchObject({ queue: 2, rooms: 1 });
    // They may still talk.
    a.session.chat('cheer'); await table.run(.1); expect(b.heard).toMatchObject([{ phrase: 'cheer' }]);
  });

  it.each(['a', 'b'] as const)('%s hủy: cả hai dừng tìm, biết ai hủy, còn trong phòng và tìm lại được', async who => {
    const { table, a, b } = await pair(), by = who === 'a' ? 1 : 2;
    (who === 'a' ? a : b).session.cancelSearch(); await table.run(.1);
    free(table);
    for (const s of [a, b]) expect(s.room).toMatchObject({ state: 'waiting', stopped: { reason: 'cancelled', by: [by] } });
    expect(stoppedText(a.room!, by)).toBe('Bạn đã dừng tìm trận.'); expect(stoppedText(a.room!, 3 - by)).toBe(`Tên ${by} đã dừng tìm trận.`);
    b.session.setReady(true); await table.run(.1); a.session.search(false); await table.run(.1);
    expect(a.room).toMatchObject({ state: 'searching' }); expect(a.room!.stopped).toBeUndefined();
  });

  it.each([['a', 'tìm'], ['b', 'tìm'], ['b', 'có lời mời vào trận']] as const)('%s rời phòng khi đang %s: người còn lại đứng một mình trong phòng và biết vì sao', async (who, when) => {
    const { table, a, b, c, d } = await pair(), [gone, stays] = who === 'a' ? [a, b] : [b, a];
    if (when !== 'tìm') { await search(table, 'doubles', false, c, d); expect(stays.state.offer).not.toBeNull(); }
    gone.session.leave(); await table.run(.1);
    expect(gone.state).toMatchObject({ status: 'lobby', room: null });
    expect(stays.state).toMatchObject({ status: 'room', offer: null, room: { state: 'waiting', stopped: { reason: 'left', by: [gone.id] }, players: [{ id: stays.id, host: true }] } });
    expect(stoppedText(stays.room!, stays.id, gone.state.user!.name)).toBe(`Tên ${gone.id} đã rời phòng nên đội dừng tìm trận.`);
    if (when !== 'tìm') { expect(statuses(c, d)).toEqual(['queued', 'queued']); expect(table.lobby.stats).toMatchObject({ queue: 2, offers: 0 }); } else free(table);
  });

  it('mất kết nối trong hạn: chưa ghép ai với đội thiếu người, quay lại thì tìm tiếp; quá hạn thì dừng tìm và người còn lại biết', async () => {
    const { table, a, b, c, d } = await pair();
    b.lose(); await search(table, 'doubles', false, c, d); await table.run(20);
    expect(table.lobby.stats).toMatchObject({ queue: 4, offers: 0 }); expect(a.room).toMatchObject({ state: 'searching', players: [{ connected: true }, { connected: false }] });
    b.online = true; await table.until(() => a.state.offer !== null && b.state.offer !== null, 10);
    c.session.cancelSearch(); d.session.leave(); await table.run(.2);
    expect(a.room!.state).toBe('searching');
    b.lose(); await table.run(lobbyConfig.waitingGraceMs / 1000 + .3);
    free(table); expect(a.room).toMatchObject({ state: 'waiting', stopped: { reason: 'lost', by: [2] }, players: [{ id: 1 }] });
    expect(stoppedText(a.room!, 1, 'Tên 2')).toBe('Tên 2 mất kết nối quá lâu nên đội dừng tìm trận.');
  });

  // Short limits instead of jumps of the clock: a jump counts as a stall of the server, which moves every deadline.
  const SHORT = { waitingRoomMs: 5_000, searchMs: 12_000 };
  it('phòng của cặp đang tìm sống lâu hơn phòng chờ; tìm quá lâu thì dừng cho cả hai, cả hai biết vì sao và tìm lại được', async () => {
    const { table, a, b } = await pair(true, SHORT);
    await table.run(11.5); expect(a.room!.state).toBe('searching'); expect(table.lobby.stats.queue).toBe(2);
    await table.run(1); free(table);
    for (const s of [a, b]) { expect(s.room).toMatchObject({ state: 'waiting', stopped: { reason: 'too-long', by: [] }, players: [{ id: 1 }, { id: 2 }] }); expect(stoppedText(s.room!, s.id)).toMatch(/^Đã tìm khá lâu/); }
    b.session.setReady(true); await table.run(.1); a.session.search(true); await table.run(.1); expect(a.room!.state).toBe('searching');
  });

  it('hết giờ tìm khi đang có lời mời vào trận: lời mời vẫn còn cho mọi người, chỉ dừng nếu nó không thành', async () => {
    const { table, a, c, d } = await pair(false, SHORT);
    await table.run(11); await search(table, 'doubles', false, c, d); await table.run(2);
    expect(statuses(a, c, d)).toEqual(['offered', 'offered', 'offered']);
    c.session.cancelSearch(); await table.run(.2);
    expect(a.room).toMatchObject({ state: 'waiting', stopped: { reason: 'too-long' } }); expect(statuses(d)).toEqual(['queued']);
  });

  it('tài khoản không bao giờ gặp chính mình hay ngồi hai phòng: máy thứ hai của người đang tìm bị từ chối', async () => {
    const { table, a, b, c } = await pair(), other = new Seat(table, 1);
    await search(table, 'doubles', false, other); await search(table, 'doubles', false, c); await table.run(ANYONE_S + 1);
    expect(other.state).toMatchObject({ status: 'failed', problem: 'busy' }); expect(table.lobby.stats).toMatchObject({ queue: 3, offers: 0, rooms: 1 }); expect(statuses(a, b)).toEqual(['room', 'room']);
  });

  it('không có bot trong hàng nào: yêu cầu có bot hay định dạng lạ bị bỏ', async () => {
    const { table, a } = await pair();
    for (const m of [{ type: 'quick', ...CHOICE, format: 'triples' }, { type: 'quick', ...CHOICE, ranked: 'yes' }, { type: 'search' }, { type: 'search', ranked: 1 }]) a.wire.send(JSON.stringify(m));
    await table.run(.1); expect(a.of('error').map(e => e.code)).toEqual(['bad-request', 'bad-request', 'bad-request', 'bad-request']); expect(table.lobby.stats.queue).toBe(2);
  });
});

describe('sau trận từ hàng đợi', () => {
  it('đôi: người rời giữa trận làm đội mình thua, phòng đóng cho mọi người, ai cũng thấy kết quả', async () => {
    const { table, seats } = members([NEAR, NEAR, NEAR, NEAR]), [a, b, c, d] = seats;
    await search(table, 'doubles', false, ...seats); for (const s of seats) s.session.accept();
    await table.until(playing(...seats), 10); await table.run(3);
    const side = b.state.side!, mates = seats.filter(s => s !== b && s.state.side === side);
    b.session.leave(); await table.run(.2);
    expect(table.records).toMatchObject([{ kind: 'quick', end: 'left', gone: 2, won: side === 'near' ? 'far' : 'near' }]);
    expect(table.lobby.stats.rooms).toBe(0);
    for (const s of [a, c, d]) {
      expect(s.state).toMatchObject({ status: 'lobby', room: null, ended: { reason: 'forfeit' } });
      expect(endText(s.state.ended!, s.id)).toBe(mates.includes(s) ? 'Tên 2 đã rời trận nên đội bạn bị xử thua.' : 'Tên 2 đã rời trận. Đội bạn thắng!');
    }
  }, 30_000);

  it('đôi: mất kết nối quá hạn cũng thua, và ai cũng về sảnh', async () => {
    const { table, seats } = members([NEAR, NEAR, NEAR, NEAR]), [a, b, c, d] = seats;
    await search(table, 'doubles', false, ...seats); for (const s of seats) s.session.accept();
    await table.until(playing(...seats), 10); await table.run(1);
    d.lose(); await table.run(lobbyConfig.graceMs / 1000 + .5);
    expect(table.records).toMatchObject([{ end: 'timeout', gone: 4 }]); expect(statuses(a, b, c)).toEqual(['lobby', 'lobby', 'lobby']);
  }, 30_000);

  it('đôi: hết trận, một người đi thì phòng đóng cho mọi người với kết quả trên màn hình; ai cũng tìm trận mới được ngay', async () => {
    const { table, seats } = members([NEAR, NEAR, NEAR, NEAR]), [a, b, c, d] = seats;
    await search(table, 'doubles', false, ...seats); for (const s of seats) s.session.accept();
    await table.until(() => seats.every(s => s.room?.state === 'over'), 900);
    const { won, players } = table.records[0], sideOf = new Map(players.map(p => [p.id, p.side])), scoreOf = (id: number) => players.find(p => p.id === id)!.score;
    // A page that was reloaded knows the result only from its room.
    d.lose(); const again = new Seat(table, 4, undefined, d.memory); again.session.connect(); await table.run(.5); expect(again.room?.state).toBe('over');
    b.session.leave(); b.session.quick({ ...CHOICE, format: 'doubles' }); await table.run(.2);
    expect(b.state.status).toBe('queued'); expect(table.lobby.stats).toMatchObject({ rooms: 0, queue: 1 });
    for (const s of [a, c, again]) expect(s.state).toMatchObject({ status: 'lobby', room: null, ended: { reason: 'left', result: { end: 'score', won } } });
    for (const { id, state } of [a, c, again]) {
      const mate = sideOf.get(id) === sideOf.get(2), foe = players.find(p => p.side !== sideOf.get(id))!.score;
      expect(endText(state.ended!, id)).toBe(`Trận vừa kết thúc: đội bạn ${sideOf.get(id) === won ? 'thắng' : 'thua'} ${scoreOf(id)}–${foe}. ${mate ? 'Đồng đội' : 'Đối thủ'} đã rời phòng.`);
    }
  }, 120_000);

  it('xếp hạng: không đấu lại, mỗi trận một bản ghi loại ranked và một biến động mỗi người', async () => {
    const t = await rankedServer();
    try {
      for (const id of [1, 2]) rate(t.store, id, 'singles', 1500);
      const { table, seats: [a, b] } = members([NEAR, NEAR], { rating: (id, format) => t.ranked.rating(id, format).rating, rankedOpen: () => t.ranked.season() !== null, date: () => START + table.now,
        record: (result, users) => { table.records.push(result); t.store.finish(result, users.map(u => member(u.id))); } });
      await search(table, 'singles', true, a, b); a.session.accept(); b.session.accept();
      await table.until(() => a.room?.state === 'over' && b.room?.state === 'over', 900);
      a.session.rematch(); b.session.rematch(); await table.run(.2);
      expect(a.room).toMatchObject({ state: 'over', ranked: true }); expect(a.of('error')).toHaveLength(1); expect(table.matches).toHaveLength(1);
      const [record] = table.records, won = record.won === a.state.side ? 1 : 2;
      expect(record).toMatchObject({ kind: 'ranked', points: 21, court: 'jerry-outdoor', end: 'score' }); expect(Math.max(...record.players.map(p => p.score))).toBeGreaterThanOrEqual(21);
      // Written in seat order, whoever won.
      expect(changes(t.store).map(c => [c.match, c.account, c.change]).sort((x, y) => Number(y[2]) - Number(x[2]))).toEqual([[record.match, won, 16], [record.match, 3 - won, -16]]);
      // "Tìm trận mới" of the first one is a `leave` too; the other one still reads how it ended.
      const [mine, theirs] = [2, 1].map(id => record.players.find(p => p.id === id)!.score);
      a.session.leave(); await table.run(.2); expect(b.state).toMatchObject({ status: 'lobby', room: null });
      expect(endText(b.state.ended!, 2)).toBe(`Trận vừa kết thúc: bạn ${won === 2 ? 'thắng' : 'thua'} ${mine}–${theirs}. Đối thủ đã rời phòng.`);
    } finally { await t.close(); }
  }, 120_000);
});

describe('đóng mở xếp hạng', () => {
  it('đóng khi đang chờ: ai ở hàng xếp hạng hay đang có lời mời đều được báo và ra khỏi hàng; đấu thường và trận đang đánh không đổi; mở lại không tự xếp ai', async () => {
    let open = true, asked = 0;
    const { table, seats } = members(Array.from({ length: 10 }, () => NEAR), { rankedOpen: () => { asked++; return open; } }), [a, b, c, d, e, f, g, h, i, j] = seats;
    await search(table, 'singles', true, a, b); a.session.accept(); b.session.accept(); await table.until(playing(a, b), 10);
    await party(table, c, d); c.session.search(true); await search(table, 'doubles', true, e);
    await search(table, 'singles', true, f, g); expect(statuses(f, g)).toEqual(['offered', 'offered']);
    await search(table, 'singles', true, h); await search(table, 'singles', false, i); await search(table, 'doubles', false, j);
    open = false; await table.run(.3);
    for (const s of [e, f, g, h]) expect(s.state).toMatchObject({ status: 'lobby', offer: null, problem: 'ranked-off', search: null });
    expect(problemText('ranked-off')).toMatch(/^Xếp hạng đang đóng/);
    for (const s of [c, d]) expect(s.state).toMatchObject({ status: 'room', room: { state: 'waiting', stopped: { reason: 'ranked-off' } } });
    expect(stoppedText(c.room!, 3)).toContain('Xếp hạng'); expect(statuses(i, j)).toEqual(['queued', 'queued']); expect(table.lobby.stats).toMatchObject({ queue: 2, offers: 0 });
    expect(table.records).toEqual([]);
    await search(table, 'singles', true, h); expect(h.state).toMatchObject({ status: 'lobby', problem: 'ranked-off' });
    d.session.setReady(true); await table.run(.1); c.session.search(true); await table.run(.1); expect(c.state).toMatchObject({ status: 'room', problem: 'ranked-off' });
    c.session.search(false); await table.run(.1); expect(c.room!.state).toBe('searching');
    // The match that was on goes on and counts.
    a.session.leave(); await table.run(.1); expect(table.records).toMatchObject([{ kind: 'ranked', end: 'left' }]);
    open = true; await table.run(1); expect(statuses(e, f, g, h)).toEqual(['lobby', 'lobby', 'lobby', 'lobby']);
    // Nobody waits for ranked play, so it is not asked about.
    asked = 0; await table.run(1); expect(asked).toBe(0);
  }, 30_000);

  it('đóng giữa lúc nhận trận: người nhận sau cùng không mở được trận nào nữa, cả hai biết vì sao', async () => {
    let open = true;
    // No regular look at the switch comes in between.
    const { table, seats: [a, b] } = members([NEAR, NEAR], { rankedOpen: () => open, limits: { matchEveryMs: 60_000 } });
    await search(table, 'singles', true, a, b); a.session.accept(); await table.run(.1); expect(b.state.offer).toMatchObject({ ready: 1 });
    open = false; b.session.accept(); await table.run(.2);
    for (const s of [a, b]) expect(s.state).toMatchObject({ status: 'lobby', room: null, offer: null, problem: 'ranked-off' });
    expect(table.lobby.stats).toMatchObject({ rooms: 0, queue: 0, offers: 0 }); expect(table.matches).toEqual([]);
  });

  it('lỗi khi hỏi trạng thái được coi là đóng, không làm hỏng trận nào', async () => {
    let broken = false;
    const { table, seats: [a, b] } = members([NEAR, NEAR], { rankedOpen: () => { if (broken) throw new Error('disk'); return true; } });
    await search(table, 'singles', true, a); await table.run(.1); broken = true; await table.run(.3);
    expect(a.state).toMatchObject({ status: 'lobby', problem: 'ranked-off' }); b.session.connect(); await table.run(.1); expect(b.state.service).toEqual(['ranked']);
  });

  it('trạng thái dịch vụ nêu xếp hạng khi đóng', async () => {
    let open = false;
    const { table, seats: [a, b] } = members([NEAR, NEAR], { rankedOpen: () => open });
    a.session.connect(); await table.run(.1); expect(a.state.service).toEqual(['ranked']); expect(table.lobby.off).toEqual(['ranked']);
    open = true; expect(table.lobby.off).toEqual([]); b.session.connect(); await table.run(.1); expect(b.state.service).toEqual([]);
    expect(new OnlineTable({ matchmaking: false }, { rankedOpen: () => true }).lobby.off).toEqual(['matchmaking', 'ranked']);
  });
});

it('không tin nào từ máy chủ nói về điểm: ghép, lời mời vào trận, phòng và kết quả', async () => {
  const { table, seats: [a, b] } = members([[40, 1517], [40, 1523]]);
  await search(table, 'singles', true, a, b); a.session.accept(); b.session.accept(); await table.until(playing(a, b), 10); a.session.leave(); await table.run(.2);
  for (const s of [a, b]) expect(told(s)).not.toMatch(/1517|1523|1520|rating|skill|tier/i);
}, 30_000);

describe('ghép cặp là hàm thuần', () => {
  type Person = Entry & { name: string };
  const entry = (name: string, since: number, ...people: [rating: number | null, ping: number | null][]): Person => ({ name, since, members: people.map(([skill, pingMs]) => ({ skill, client: { conn: { pingMs } } })) });
  const names = (found: { near: Person[]; far: Person[] }[]) => found.map(({ near, far }) => [near.map(e => e.name).join('+'), far.map(e => e.name).join('+')]);
  const ranked = (format: RoomFormat, search = SEARCH) => rankedRules(format, search, lobbyConfig), casual = casualRules(lobbyConfig);

  it('điểm của đội là trung bình, và chênh lệch xét giữa hai đội', () => {
    const queue = [entry('P', 0, [1300, 40], [1700, 40]), entry('Q', 0, [1560, 40], [1560, 40]), entry('R', 0, [1400, 40], [1580, 40])];
    expect(names(pickMatches(queue, 1000, 2, ranked('doubles')))).toEqual([['P', 'R']]);
    expect(names(pickMatches(queue.slice(0, 2), 1000, 2, ranked('doubles')))).toEqual([]);
    expect(names(pickMatches(queue.slice(0, 2), 20_000, 2, ranked('doubles')))).toEqual([['P', 'Q']]);
  });

  it('người chờ lâu nhất đi trước và một người chỉ ở một trận', () => {
    const queue = ['A', 'B', 'C', 'D', 'E'].map((name, n) => entry(name, n * 1000, [1500, 40])), found = names(pickMatches(queue, 5000, 1, ranked('singles')));
    expect(found).toEqual([['A', 'B'], ['C', 'D']]);
    const eight = Array.from({ length: 9 }, (_, n) => entry(String(n), n * 1000, [1500 + n, 40])), pairs = pickMatches(eight, 9000, 2, ranked('doubles'));
    expect(pairs).toHaveLength(2); expect(new Set(pairs.flatMap(p => [...p.near, ...p.far])).size).toBe(8); expect(pairs[0].near[0].name).toBe('0');
  });

  it('xếp hạng: ping quá giới hạn hoặc chưa đo được thì chưa ghép, dù chờ bao lâu', () => {
    for (const ping of [101, null]) expect(pickMatches([entry('A', 0, [1500, 40]), entry('B', 0, [1500, ping])], 3_600_000, 1, ranked('singles'))).toEqual([]);
    expect(names(pickMatches([entry('A', 0, [1500, 100]), entry('B', 0, [1500, 0])], 0, 1, ranked('singles')))).toEqual([['A', 'B']]);
    // One slow friend holds up the pair.
    expect(pickMatches([entry('A', 0, [1500, 40], [1500, 170]), entry('B', 0, [1500, 40], [1500, 40])], 3_600_000, 2, ranked('doubles'))).toEqual([]);
  });

  it('luật mặc định của xếp hạng là của rankingConfig', () => {
    const rules = rankedRules('singles', undefined, lobbyConfig), at = (s: number) => pickMatches([entry('A', 0, [1500, 40]), entry('B', 0, [1500 + rankingConfig.search.maxRatingGap, 40])], s * 1000, 1, rules).length;
    const { ratingGap, widenSeconds, maxRatingGap } = rankingConfig.search, full = (maxRatingGap / ratingGap - 1) * widenSeconds;
    expect([at(full - 1), at(full)]).toEqual([0, 1]);
  });

  it('đôi thường: ping của cả bốn người và trung bình trình độ, chờ đủ lâu thì ai cũng hợp, chưa biết thì không cản', () => {
    const three = [entry('A', 0, [1500, 40]), entry('B', 0, [1500, 40]), entry('C', 0, [1500, 40])];
    expect(pickMatches([...three, entry('D', 0, [1500, 400])], 1000, 2, casual)).toEqual([]);
    expect(pickMatches([...three, entry('D', 0, [1500, 400])], lobbyConfig.matchAnyoneMs, 2, casual)).toHaveLength(1);
    expect(pickMatches([...three, entry('D', 0, [null, null])], 0, 2, casual)).toHaveLength(1);
    expect(pickMatches(three, lobbyConfig.matchAnyoneMs * 10, 2, casual)).toEqual([]);
  });

  it('500 người chờ mà không ai hợp ai: số phép so có chặn', () => {
    // Everybody alone in rating and ping, so that no search ends early.
    const queue = Array.from({ length: 500 }, (_, n) => entry(String(n), 0, [n % 2 ? n * 1000 : -n * 1000, n * 1000]));
    let teams = 0; const count = { ...casual, skill: (skills: readonly (number | null)[]) => { teams++; return casual.skill(skills); } };
    expect(pickMatches(queue, 0, 2, count)).toEqual([]);
    expect(teams).toBeLessThan(500 * 60);
  });
});

it('hàng nào cũng có giới hạn riêng, hàng này đầy không chặn hàng kia', async () => {
  const { table, seats } = members([[40, 1000], [40, 3000], [40, 5000], NEAR], { limits: { queueCap: 2 } }), [a, b, c, d] = seats;
  await search(table, 'singles', true, a, b, c);
  expect(c.state).toMatchObject({ status: 'lobby', problem: 'server-full' }); await search(table, 'singles', false, d); expect(d.state.status).toBe('queued');
});
