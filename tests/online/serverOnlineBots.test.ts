import { describe, expect, it } from 'vitest';
import type { LobbyOptions, MatchSetup } from '../../server/Lobby';
import { lobbyConfig, type LobbyConfig } from '../../server/LobbyConfig';
import { botLevels } from '../../server/botLevels';
import { Bots, startOfBots, type BotAccount } from '../../server/Bots';
import { MatchHistory } from '../../server/MatchHistory';
import { MatchRoom } from '../../server/MatchRoom';
import { mulberry32 } from '../../src/core/rng';
import type { LobbyMessage, RoomFormat } from '../../src/net/LobbyProtocol';
import { athlete, OnlineTable, Seat, SEED } from './onlineTable';

const CHOICE = { court: 'night-stadium', character: 'kai' } as const, BOT = 9000;
const ACCOUNTS: BotAccount[] = Array.from({ length: 60 }, (_, n) => ({ id: BOT + n, name: 'Tên ' + (BOT + n), character: n % 2 ? 'mai' : 'jerry', level: n % 10 + 1 }));
const [soonest, latest] = lobbyConfig.botWaitMs.map(ms => ms / 1000);

interface Options extends Partial<LobbyOptions> { limits?: Partial<LobbyConfig>; accounts?: BotAccount[] | null; skills?: number[]; pings?: (number | null)[] }
/** Members 1, 2, 3… of a server with bot accounts; nobody searches yet. */
function server(people: number, { limits = {}, accounts = ACCOUNTS, skills = [], pings = [], ...options }: Options = {}) {
  const setups: MatchSetup[] = [], history = new MatchHistory(null, undefined, startOfBots(accounts ?? [])), rng = mulberry32(SEED), skill = (id: number) => skills[id - 1] ?? 1500;
  const table = new OnlineTable(limits, { rankedOpen: () => true, rating: skill, skill, random: rng, bots: accounts && new Bots(accounts, { history, random: rng }),
    createMatch: async setup => { setups.push(setup); const m = await MatchRoom.create(await athlete(), { ...setup, seed: SEED }); table.matches.push(m); return m; }, ...options });
  return { table, setups, history, seats: Array.from({ length: people }, (_, n) => Object.assign(new Seat(table, n + 1), { ping: pings[n] === undefined ? 40 : pings[n] })) };
}
const search = async (table: OnlineTable, format: RoomFormat, ranked: boolean, ...seats: Seat[]) => { for (const s of seats) { s.session.quick({ ...CHOICE, format, ranked }); await table.run(.1); } };
async function party(table: OnlineTable, a: Seat, b: Seat) {
  a.session.create({ format: 'doubles', points: 21, ...CHOICE }); await table.until(() => a.room !== null, 5);
  b.session.join(a.room!.code, 'mai'); await table.until(() => b.room !== null, 5);
  b.session.setReady(true); await table.run(.1);
}
const offered = (...seats: Seat[]) => () => seats.every(s => s.state.status === 'offered');
const playing = (...seats: Seat[]) => () => seats.every(s => s.session.client?.latest);
const ids = (seat: Seat) => seat.room!.players.map(p => p.id);
const bots = (seat: Seat) => ids(seat).filter(id => id >= BOT);
/** One point more and the near side wins; the players play it. Only before the first rally: an even score keeps the server where it stands. */
const nearEnd = (match: MatchRoom, ranked = false) => { (match.doubles ?? match.match).flow.rules.score.near = ranked ? 20 : 10; };

describe('D09-01 · một mình tìm trận', () => {
  it.each([['singles', false], ['doubles', false], ['singles', true], ['doubles', true]] as const)('%s, xếp hạng %s: có trận sau 8–20 giây và đánh tới hết', async (format, ranked) => {
    const { table, seats: [a], setups } = server(1), size = format === 'singles' ? 2 : 4;
    await search(table, format, ranked, a);
    const from = table.now; await table.until(offered(a), latest + 1);
    const waited = (table.now - from) / 1000;
    expect(waited).toBeGreaterThan(soonest - .3); expect(waited).toBeLessThan(latest + .3);
    expect(a.state.offer).toMatchObject({ format, of: size, ready: 0, accepted: false });
    a.session.accept(); await table.until(playing(a), 12);
    // Every bot answers by itself, one after the other; the last one starts the match.
    expect(a.of('offer').map(m => m.offer.ready)).toEqual(Array.from({ length: size }, (_, n) => n));
    expect(a.of('offer').some(m => m.offer.opponentAccepted)).toBe(size > 2);
    expect(ids(a)).toHaveLength(size); expect(new Set(bots(a)).size).toBe(size - 1); expect(a.room!.players[0].id).toBe(1);
    expect(setups[0].aimAssist).toBe(ranked ? 'normal' : undefined);
    nearEnd(table.match, ranked);
    await table.until(() => a.room?.state === 'over', 400);
    expect(table.records).toHaveLength(1);
    const [record] = table.records;
    expect(record).toMatchObject({ v: 2, kind: ranked ? 'ranked' : 'quick', end: 'score' });
    expect(record.players.map(p => p.id).sort()).toEqual([...ids(a)].sort()); expect(Math.max(...record.players.map(p => p.score))).toBeGreaterThanOrEqual(11);
    if (format === 'singles') expect(record.players.some(p => p.id === record.winner)).toBe(true);
  }, 120_000);

  it('sức của bot đi vào trận, còn hỗ trợ ngắm của người chơi giữ nguyên', async () => {
    const { table, seats: [a], setups } = server(1, { skills: [900] });
    await search(table, 'singles', false, a); await table.until(offered(a), 21); a.session.accept(); await table.until(playing(a), 12);
    expect(botLevels.slice(0, 2)).toContain(setups[0].bots!.far); expect(setups[0].bots!.near).toBeUndefined(); expect(setups[0].aimAssist).toBeUndefined();
  });
});

describe('D09-02 · người thật trước bot', () => {
  it('A và B chênh 800 điểm gặp nhau khi hạn chờ của người đầu tiên tới', async () => {
    const { table, seats: [a, b] } = server(2, { skills: [1100, 1900] });
    await search(table, 'singles', false, a, b); await table.until(offered(a, b), latest + 1);
    a.session.accept(); b.session.accept(); await table.until(playing(a, b), 5);
    expect(ids(a).sort()).toEqual([1, 2]);
  });
  it('ba người tìm đôi ở cùng một trận, chỉ một ghế là bot; người đến sau vẫn được ghép với bot', async () => {
    const { table, seats: [c, d, e, f] } = server(4, { skills: [1100, 1900, 1500, 1500] });
    await search(table, 'doubles', false, c, d, e); await table.until(offered(c, d, e), latest + 1);
    for (const s of [c, d, e]) s.session.accept();
    await table.until(playing(c, d, e), 12);
    expect(ids(c).slice(0, 3).sort()).toEqual([1, 2, 3]); expect(bots(c)).toHaveLength(1); expect(table.matches).toHaveLength(1);
    await search(table, 'singles', false, f); await table.until(offered(f), latest + 1);
  });
  it('hai người lẻ tìm đôi được chung đội; người vào đúng lúc hạn chờ tới vẫn được chọn trước bot', async () => {
    const { table, seats: [a, b, c, d] } = server(4, { limits: { botWaitMs: [10_000, 10_000], botAcceptMs: [2000, 2000] } });
    await search(table, 'doubles', true, a, b); await table.until(offered(a, b), 11);
    a.session.accept(); b.session.accept(); await table.until(playing(a, b), 12);
    expect(a.state.side).toBe(b.state.side); expect(bots(a)).toHaveLength(2);
    await search(table, 'singles', false, c); await table.run(9.7); expect(c.state.status).toBe('queued');
    d.session.quick({ ...CHOICE, format: 'singles', ranked: false }); await table.run(.6);
    expect(offered(c, d)()).toBe(true); expect(c.state.offer!.id).toBe(d.state.offer!.id);
  });
  it('xếp hạng: chênh điểm quá mức thì mỗi người gặp bot riêng; ping cao hoặc chưa đo thì không có trận', async () => {
    const { table, seats: [a, b, c, d] } = server(4, { skills: [1000, 1900, 1500, 1500], pings: [40, 40, 170, null] });
    await search(table, 'doubles', true, a, b, c, d); await table.until(offered(a, b), latest + 1);
    expect(a.state.offer!.id).not.toBe(b.state.offer!.id);
    await table.run(20); expect([c.state.status, d.state.status]).toEqual(['queued', 'queued']); expect(c.state.search!.slow).toMatchObject({ pingMs: 170 });
  });
});

describe('D09-03 · hai người bạn', () => {
  it.each([false, true])('xếp hạng %s: chung đội, gặp hai bot khác nhau', async ranked => {
    const { table, seats: [a, b] } = server(2);
    await party(table, a, b); a.session.search(ranked); await table.until(offered(a, b), latest + 1);
    a.session.accept(); b.session.accept(); await table.until(playing(a, b), 12);
    expect([a.state.side, b.state.side]).toEqual(['near', 'near']); expect(new Set(bots(a)).size).toBe(2); expect(a.room!.players.filter(p => p.id >= BOT).every(p => p.side === 'far')).toBe(true);
  });
  it('B mất mạng khi bot đang nhận: không có trận ma, bot rảnh lại và tìm lại được', async () => {
    const { table, seats: [a, b] } = server(2, { accounts: ACCOUNTS.slice(4, 6) });
    await party(table, a, b); a.session.search(true); await table.until(offered(a, b), latest + 1);
    a.session.accept(); b.session.accept(); await table.run(.1); b.lose();
    await table.run(lobbyConfig.offerMs / 1000 + 1);
    expect(table.matches).toHaveLength(0); expect(table.records).toHaveLength(0); expect(table.lobby.stats).toMatchObject({ offers: 0, queue: 0, rooms: 1 });
    b.online = true; await table.until(() => b.room?.state === 'waiting' && b.room.players.every(p => p.connected), 20);
    b.session.setReady(true); await table.run(.2); a.session.search(true); await table.until(offered(a, b), latest + 1);
    a.session.accept(); b.session.accept(); await table.until(playing(a, b), 12);
    expect(bots(a)).toHaveLength(2);
  });
});

describe('mất kết nối và từ chối với bot', () => {
  it('từ chối thì hết lượt tìm; mất mạng khi đang nhận hoặc đang tải không để lại trận nào, bot rảnh lại', async () => {
    const { table, seats: [a, b, c, d] } = server(4, { accounts: ACCOUNTS.slice(5, 6), limits: { botWaitMs: [100, 100], botLoadMs: [4000, 4000] } });
    await search(table, 'singles', false, a); await table.until(offered(a), 2); a.session.leave(); await table.run(.3);
    expect(table.lobby.stats).toMatchObject({ queue: 0, offers: 0, rooms: 0 });
    await search(table, 'singles', true, b); await table.until(offered(b), 2); b.session.accept(); await table.run(.1); b.lose(); await table.run(6);
    expect(table.lobby.stats).toMatchObject({ queue: 0, offers: 0, rooms: 0 });
    await search(table, 'singles', true, c); await table.until(offered(c), 2); c.session.accept(); await table.until(() => c.room?.state === 'loading', 6); c.lose();
    await table.run(lobbyConfig.graceMs / 1000 + 1);
    expect(table.lobby.stats).toMatchObject({ rooms: 0 }); expect(table.matches).toHaveLength(0); expect(table.records).toHaveLength(0);
    // The only bot has been let go each time.
    await search(table, 'singles', true, d); await table.until(offered(d), 2); d.session.accept(); await table.until(playing(d), 12);
  });
  it('bỏ trận với bot thì thua như với người thật', async () => {
    const { table, seats: [a] } = server(1, { limits: { botWaitMs: [100, 100] } });
    await search(table, 'singles', true, a); await table.until(offered(a), 2); a.session.accept(); await table.until(playing(a), 12); await table.run(3);
    const [bot] = bots(a); a.session.leave(); await table.run(.3);
    expect(table.records).toMatchObject([{ end: 'left', won: 'far', winner: bot, gone: 1 }]); expect(table.lobby.stats.rooms).toBe(0);
  });
  it('máy chủ đứng một lúc thì bot không trả lời dồn, người chơi không mất đề nghị', async () => {
    const { table, seats: [a] } = server(1, { limits: { botWaitMs: [100, 100], botAcceptMs: [4000, 4000] } });
    await search(table, 'singles', false, a); await table.until(offered(a), 2);
    table.now += 60_000; await table.run(1);
    expect(a.state.offer).toMatchObject({ ready: 0 }); await table.run(3.5); expect(a.state.offer).toMatchObject({ ready: 1 });
  });
});

describe('D09-08 · đấu lại, hết chỗ và tắt bot', () => {
  async function finished(botRematch: number, ranked = false) {
    const all = server(1, { limits: { botWaitMs: [100, 100], botRematch } }), { table, seats: [a] } = all;
    await search(table, 'singles', ranked, a); await table.until(offered(a), 2); a.session.accept(); await table.until(playing(a), 12);
    nearEnd(table.match, ranked); await table.until(() => a.room?.state === 'over', 400);
    return { ...all, a };
  }
  it('bot đồng ý: trận mới có ID mới và đổi phía sân, thắng thua ghi đúng người', async () => {
    const { table, a } = await finished(1), first = table.records[0];
    a.session.rematch(); await table.until(() => a.room?.state === 'playing' && playing(a)(), 20);
    expect(a.state.side).toBe('far'); expect(ids(a)[1]).toBe(1); expect(table.matches).toHaveLength(2);
    // The player who plays by itself reads its side from the new match.
    nearEnd(table.match); await table.until(() => a.room?.state === 'over', 400);
    const second = table.records[1];
    expect(second.match).not.toBe(first.match); expect(second.players.map(p => p.id)).toEqual([...first.players.map(p => p.id)].reverse());
    expect(second.winner).toBe(second.players.find(p => p.side === second.won)!.id);
  }, 120_000);
  it('bot muốn đánh lại trước thì người chơi thấy lời mời', async () => {
    const { table, a } = await finished(1);
    await table.run(6.2); expect(a.room).toMatchObject({ state: 'over' }); expect(a.room!.players.map(p => p.rematch)).toEqual([false, true]);
  }, 60_000);
  it.each([false, true])('bot không muốn thì rời phòng sau 2–6 giây (xếp hạng %s)', async ranked => {
    const { table, a } = await finished(ranked ? 1 : 0, ranked), from = table.now;
    await table.until(() => a.of('closed').length > 0, 7);
    expect(table.now - from).toBeGreaterThan(1900); expect(a.of('closed')).toEqual([{ type: 'closed', reason: 'left', side: 'far' }]); expect(table.lobby.stats.rooms).toBe(0);
  }, 60_000);
  it('hết bot rảnh hoặc chỉ còn một phòng trống thì chờ tiếp, và có trận ngay khi có chỗ', async () => {
    const { table, seats: [a, b] } = server(2, { accounts: ACCOUNTS.slice(5, 6), limits: { botWaitMs: [100, 100] } });
    await search(table, 'singles', true, a); await table.until(offered(a), 2); a.session.accept(); await table.until(playing(a), 12);
    await search(table, 'singles', true, b); await table.run(10); expect(b.state.status).toBe('queued');
    a.session.leave(); await table.until(offered(b), 1);
    const small = server(1, { limits: { roomCap: 1, botWaitMs: [100, 100] } });
    await search(small.table, 'singles', false, small.seats[0]); await small.table.run(10); expect(small.seats[0].state.status).toBe('queued'); expect(small.seats[0].state.problem).toBeNull();
  });
  it('khi tắt thì không ai được ghép với bot', async () => {
    const { table, seats: [a] } = server(1, { accounts: null });
    await search(table, 'singles', false, a); await table.run(60); expect(a.state.status).toBe('queued');
  });
  it('phòng riêng vẫn thêm "Máy" có ghi rõ', async () => {
    const { table, seats: [a] } = server(1);
    a.session.create({ format: 'doubles', points: 11, ...CHOICE }); await table.until(() => a.room !== null, 5); a.session.setBot('s2', 'easy'); await table.run(.2);
    expect(a.room!.players[1]).toMatchObject({ id: 0, name: 'Máy', bot: 'easy' });
  });
});

describe('D09-05 · tin gửi về máy người chơi', () => {
  /** Where every value stands and of what type it is, in the order the client gets it. */
  function shape(value: unknown, at = ''): string[] {
    if (Array.isArray(value)) return [...new Set(value.flatMap(v => shape(v, at + '[]')))];
    if (value && typeof value === 'object') return [at + '{' + Object.keys(value).join() + '}', ...Object.entries(value).flatMap(([k, v]) => shape(v, `${at}.${k}`))];
    return [at + ':' + (value === null ? 'null' : typeof value)];
  }
  /** What one player is told from the search until after the result. */
  async function told(format: RoomFormat, ranked: boolean, people: number): Promise<{ all: LobbyMessage[]; texts: string; replay: string }> {
    const { table, seats } = server(people, { limits: { botWaitMs: [3000, 3000], botRematch: 1 } }), [a] = seats;
    await search(table, format, ranked, ...seats); await table.until(offered(...seats), 6);
    for (const s of seats) { s.session.accept(); await table.run(.4); }
    await table.until(playing(...seats), 15); nearEnd(table.match, ranked);
    await table.until(() => a.room?.state === 'over', 500);
    const replay = table.match.replay();
    if (!ranked) { for (const s of seats.slice(1)) s.session.rematch(); await table.run(6.5); a.session.rematch(); await table.until(() => a.room?.state === 'playing' && playing(a)(), 20); }
    return { all: a.got, texts: JSON.stringify(a.got), replay };
  }
  it.each([['singles', false], ['singles', true], ['doubles', false], ['doubles', true]] as const)('%s, xếp hạng %s: cùng loại tin và cùng các trường như trận toàn người thật', async (format, ranked) => {
    const people = await told(format, ranked, format === 'singles' ? 2 : 4), alone = await told(format, ranked, 1);
    for (const { texts } of [people, alone]) expect(texts).not.toMatch(/"bot"|"id":0\b|Máy|strength|level|standIn/);
    // Whoever played may watch the recording.
    const seatsOf = (replay: string) => { const { head } = JSON.parse(replay); return head.seats.map((s: object) => Object.keys(s).join()); };
    expect(alone.replay).not.toMatch(/bot|strength|reaction|Máy/i); expect(seatsOf(alone.replay)).toEqual(seatsOf(people.replay));
    // Snapshots depend on what happens to be in the air, so for them only the fields count.
    const kinds = (all: LobbyMessage[]) => new Set(all.filter(m => m.type !== 'snapshot').flatMap(m => shape(m, m.type)));
    const fields = (all: LobbyMessage[]) => new Set(all.filter(m => m.type === 'snapshot').flatMap(m => Object.keys(m.snapshot)));
    const [a, b] = [people.all, alone.all].map(kinds);
    // A person may leave more traces, for example while loading twice; a bot must leave none of its own.
    expect([...b].filter(k => !a.has(k))).toEqual([]);
    expect([...fields(alone.all)].filter(k => !fields(people.all).has(k))).toEqual([]);
    expect([...new Set(alone.all.map(m => m.type))].sort()).toEqual([...new Set(people.all.map(m => m.type))].sort());
  }, 240_000);
});
