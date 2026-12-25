import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tournamentConfig } from '../../src/tournaments/TournamentApi';
import { MINUTE, OPERATOR, ticket, tournamentServer, type TournamentServer } from './tournamentServer';

let t: TournamentServer;
afterEach(() => t.close());
const DISPUTE = tournamentConfig.disputeMinutes * MINUTE;
const error = (status: number, code: string) => ({ status, body: { error: code } });
const past = (ms: number) => { t.game.now += ms; t.tournaments.tick(); };
const lock = (id: number, by = OPERATOR, body: object = {}) => t.call(by, 'PUT', `/tournaments/${id}/lock`, body);
const report = (id: number, no: number, name: string, near: number[], far: number[], change = {}) => t.report(`tournament:${id}:${no}`, name, near, far, change);
/** Singles between accounts 1 to n, seeded in that order; the first matches are open. */
const running = async (n: number, change: object = {}) => {
  const id = await t.create({ places: Math.max(n, 4), ...change });
  await t.enter(id, ...Array.from({ length: n }, (_, i) => i + 1));
  expect((await lock(id)).status).toBe(200);
  past(60 * MINUTE);
  return id;
};
/** Four pairs: 1+2, 3+4, 5+6, 7+8, with seeds 1 to 4. The semi-finals are 1–4 and 2–3. */
const pairs = async (change: object = {}) => {
  const id = await t.create({ format: 'doubles', places: 4, ...change });
  for (const [n, name] of ['Đội A', 'Đội B', 'Đội C', 'Đội D'].entries()) {
    await t.found(name, n * 2 + 1, n * 2 + 2);
    expect((await t.call(n * 2 + 1, 'POST', `/tournaments/${id}/entries`, { club: true, people: [n * 2 + 1, n * 2 + 2] })).status).toBe(200);
  }
  await lock(id); past(60 * MINUTE);
  return id;
};
const match = async (id: number, no: number, viewer = OPERATOR) => (await t.page(id, viewer)).matches[no - 1];
const coins = (...ids: number[]) => ids.map(id => t.wallet.balance(id).coins);

describe('G04-01 đăng ký và chốt danh sách', () => {
  it('G04-01 A tự đăng ký rồi thì câu lạc bộ không đăng ký lại được; B có một suất ghi câu lạc bộ', async () => {
    t = await tournamentServer();
    const id = await t.create({ places: 6 });
    await t.found('Đội X', 10, 1, 2);
    await t.enter(id, 1);
    expect(await t.call(10, 'POST', `/tournaments/${id}/entries`, { club: true, people: [1] })).toEqual(error(409, 'already-entered'));
    expect((await t.call(10, 'POST', `/tournaments/${id}/entries`, { club: true, people: [2] })).status).toBe(200);
    expect(await t.call(10, 'POST', `/tournaments/${id}/entries`, { club: true, people: [2] })).toEqual(error(409, 'already-entered'));
    expect(await t.call(2, 'POST', `/tournaments/${id}/entries`, { people: [2] })).toEqual(error(409, 'already-entered'));
    expect((await t.page(id)).entries.map(e => [e.people.map(p => p.id), e.club])).toEqual([[[1], null], [[2], 'Đội X']]);
    // Told by mail, because somebody else did it.
    expect((await t.call(2, 'GET', '/mail')).body.mails).toMatchObject([{ title: 'Bạn có tên trong Giải Thử' }]);
    expect((await t.call(1, 'GET', '/mail')).body.mails).toEqual([]);
  });
  it('G04-01 đủ 6 người thì chốt: C không vào được, A không đổi được, hạt giống giữ nguyên', async () => {
    t = await tournamentServer();
    const id = await t.create({ places: 6 });
    await t.enter(id, 1, 2, 3, 4, 5, 6);
    expect(await t.call(7, 'POST', `/tournaments/${id}/entries`, { people: [7] })).toEqual(error(409, 'tournament-full'));
    const own = (await t.page(id, 1)).me.entry!, order = (await t.page(id)).entries.map(e => e.id).reverse();
    expect((await lock(id, OPERATOR, { seeds: order })).status).toBe(200);
    const before = (await t.page(id)).entries;
    expect(before.map(e => [e.seed, e.people[0].id])).toEqual([[1, 6], [2, 5], [3, 4], [4, 3], [5, 2], [6, 1]]);
    expect(await t.call(7, 'POST', `/tournaments/${id}/entries`, { people: [7] })).toEqual(error(409, 'locked'));
    expect(await t.call(1, 'DELETE', `/tournaments/${id}/entries/${own}`)).toEqual(error(409, 'locked'));
    expect(await t.call(1, 'PUT', `/tournaments/${id}/entries/${own}`, { people: [1] })).toEqual(error(409, 'locked'));
    expect(await lock(id, OPERATOR, { seeds: [...order].reverse() })).toEqual(error(409, 'locked'));
    expect((await t.page(id)).entries).toEqual(before);
  });
  it('G04-01 cùng lúc: hai lần đăng ký một người và suất cuối cùng chỉ một lần được', async () => {
    t = await tournamentServer();
    const id = await t.create({ places: 4 });
    await t.found('Đội X', 10, 1);
    const two = await Promise.all([t.call(1, 'POST', `/tournaments/${id}/entries`, { people: [1] }), t.call(10, 'POST', `/tournaments/${id}/entries`, { club: true, people: [1] })]);
    expect(two.map(a => a.status).sort()).toEqual([200, 409]);
    await t.enter(id, 2, 3);
    const last = await Promise.all([4, 5, 6].map(one => t.call(one, 'POST', `/tournaments/${id}/entries`, { people: [one] })));
    expect(last.map(a => a.status).sort()).toEqual([200, 409, 409]);
    const locks = await Promise.all([lock(id), lock(id)]);
    expect(locks.map(a => a.status).sort()).toEqual([200, 409]);
    expect((await t.page(id)).matches).toHaveLength(3);
    // The database refuses a person twice even without the code.
    expect(() => t.store.sql('INSERT INTO tournament_people (tournament, account, entry, place) VALUES (?, 1, 2, 0)').run(id)).toThrow('UNIQUE');
  });
  it('rút trước khi chốt được, cả người do câu lạc bộ đăng ký; người khác thì không', async () => {
    t = await tournamentServer();
    const id = await t.create();
    await t.found('Đội X', 10, 1, 2);
    await t.call(10, 'POST', `/tournaments/${id}/entries`, { club: true, people: [1] });
    const { entry } = (await t.page(id, 1)).me;
    expect(await t.call(2, 'DELETE', `/tournaments/${id}/entries/${entry}`)).toEqual(error(403, 'not-allowed'));
    expect((await t.call(1, 'DELETE', `/tournaments/${id}/entries/${entry}`)).body.entries).toEqual([]);
    expect(await t.call(1, 'DELETE', `/tournaments/${id}/entries/${entry}`)).toEqual(error(404, 'not-found'));
    await t.enter(id, 1);
    expect((await t.page(id)).entries[0].club).toBeNull();
  });
  it('chỉ chủ hoặc quản lý đăng ký thay, chỉ cho người của câu lạc bộ mình; giải chọn ai được vào', async () => {
    t = await tournamentServer();
    const id = await t.create(), clubs = await t.create({ entrants: 'clubs' }), alone = await t.create({ entrants: 'people' });
    await t.found('Đội X', 10, 1, 2);
    const club = (by: number, who: number, at = id) => t.call(by, 'POST', `/tournaments/${at}/entries`, { club: true, people: [who] });
    expect(await club(1, 2)).toEqual(error(403, 'not-allowed'));
    expect(await club(3, 3)).toEqual(error(403, 'not-allowed'));
    expect(await club(10, 3)).toEqual(error(409, 'not-in-club'));
    expect(await t.call(1, 'POST', `/tournaments/${id}/entries`, { people: [2] })).toEqual(error(400, 'bad-request'));
    expect(await club(10, 1, alone)).toEqual(error(409, 'people-only'));
    expect(await t.call(1, 'POST', `/tournaments/${clubs}/entries`, { people: [1] })).toEqual(error(409, 'clubs-only'));
    for (const people of [[], [1, 2], ['1'], [1.5], null, [1, 1]]) expect(await t.call(1, 'POST', `/tournaments/${id}/entries`, { people })).toEqual(error(400, 'bad-request'));
    past(60 * MINUTE);
    expect(await t.call(1, 'POST', `/tournaments/${id}/entries`, { people: [1] })).toEqual(error(409, 'registration-over'));
  });
  it('người rời câu lạc bộ trước khi chốt: phải sửa suất trước; rời sau khi chốt: vẫn ở trong giải', async () => {
    t = await tournamentServer();
    const id = await t.create(), club = await t.found('Đội X', 10, 1, 2);
    await t.enter(id, 3, 4, 5);
    await t.call(10, 'POST', `/tournaments/${id}/entries`, { club: true, people: [1] });
    await t.call(1, 'DELETE', `/clubs/${club}/members/1`);
    expect(await lock(id)).toEqual(error(409, 'left-club'));
    const stale = (await t.page(id)).entries[3];
    expect(stale.left).toBe(true);
    expect((await t.call(10, 'PUT', `/tournaments/${id}/entries/${stale.id}`, { people: [2] })).status).toBe(200);
    expect((await lock(id)).status).toBe(200);
    await t.call(2, 'DELETE', `/clubs/${club}/members/2`);
    expect((await t.page(id)).entries[3]).toEqual({ id: stale.id, seed: 4, club: 'Đội X', people: [{ id: 2, name: 'Người 2' }] });
  });
  it('chưa đủ 4 suất hoặc danh sách hạt giống không khớp thì không chốt; người ngoài không chốt', async () => {
    t = await tournamentServer();
    const id = await t.create();
    await t.enter(id, 1, 2, 3);
    expect(await lock(id)).toEqual(error(409, 'too-few'));
    await t.enter(id, 4);
    const ids = (await t.page(id)).entries.map(e => e.id);
    for (const seeds of [ids.slice(1), [...ids, 999], [ids[0], ids[0], ids[1], ids[2]], 'x', [null]]) expect(await lock(id, OPERATOR, { seeds })).toEqual(error(409, 'entries-changed'));
    expect(await lock(id, 1)).toEqual(error(403, 'not-allowed'));
    expect((await lock(id, OPERATOR, { seeds: ids })).status).toBe(200);
  });
});

describe('G04-02 nhánh đơn sáu người', () => {
  it('G04-02 năm kết quả lần lượt: mỗi trận một người đi tiếp, 1 và 2 chỉ gặp ở chung kết', async () => {
    t = await tournamentServer();
    const id = await running(6);
    let view = await t.page(id);
    expect(view.matches.map(m => [m.no, m.round, m.sides])).toEqual([
      [1, 1, [{ seed: 4 }, { seed: 5 }]], [2, 1, [{ seed: 3 }, { seed: 6 }]], [3, 2, [{ seed: 1 }, { winnerOf: 1 }]], [4, 2, [{ seed: 2 }, { winnerOf: 2 }]], [5, 3, [{ winnerOf: 3 }, { winnerOf: 4 }]],
    ]);
    expect(t.rows('SELECT no FROM tournament_matches')).toHaveLength(5);
    await t.win(id, 1, 5); await t.win(id, 2, 3);
    view = await t.page(id);
    expect(t.seeds(view, 3)).toEqual([1, 5]); expect(t.seeds(view, 4)).toEqual([2, 3]);
    past(DISPUTE);
    await t.win(id, 3, 1); await t.win(id, 4, 2); past(DISPUTE);
    expect(t.seeds(await t.page(id), 5)).toEqual([1, 2]);
    await t.win(id, 5, 2); past(DISPUTE);
    view = await t.page(id);
    expect([view.state, view.champion]).toEqual(['finished', 2]);
    expect(view.matches.map(m => m.winner)).toEqual([5, 3, 1, 2, 2]);
    expect(t.rows('SELECT match FROM tournament_matches WHERE match IS NOT NULL')).toHaveLength(5);
  });
  it('phòng: đúng người, đúng ghế, đúng luật; chỉ hai bên nhận mã; mở lại máy chủ thì có lại phòng', async () => {
    t = await tournamentServer({ file: join(mkdtempSync(join(tmpdir(), 't8-')), 'game.db') });
    const id = await running(6, { points: 11 });
    expect(t.reserved.size).toBe(0);
    await t.checkIn(id, 1);
    const room = (await match(id, 1, 4)).own!.room;
    expect(room).toBe('ROOM1');
    expect((await match(id, 1, 5)).own!.room).toBe(room);
    expect((await match(id, 1, 3)).own).toBeUndefined();
    expect((await match(id, 1)).own).not.toHaveProperty('room');
    expect([...t.reserved.values()]).toEqual([{ key: `tournament:${id}:1`, kind: 'tournament', format: 'singles', points: 11, seats: { s1: 4, s2: 5 }, code: 'ROOM1' }]);
    t.lobby.full = true; expect((await match(id, 1, 4)).own!.room).toBeNull();
  });
  it('kết quả sai người, sai loại, sai khóa, có máy hoặc trận chưa mở không đổi gì', async () => {
    t = await tournamentServer();
    const id = await running(6);
    // Nobody has checked in, so there is no room this could come from.
    report(id, 1, 'early', [4], [5]);
    await t.checkIn(id, 1);
    report(id, 1, 'wrong-people', [4], [6]); report(id, 1, 'bot', [4], [0]); report(id, 1, 'kind', [4], [5], { kind: 'quick' }); report(id, 1, 'club', [4], [5], { kind: 'club' });
    for (const key of [`tournament:${id}:9`, 'tournament:77:1', 'friendly:1', `tournament:${id}:1:1`, '']) t.report(key, 'key-' + key, [4], [5]);
    report(id, 1, 'service', [4], [5], { end: 'service', won: null });
    expect((await match(id, 1))).toMatchObject({ state: 'playing', winner: null });
    // After the service failure the same room is played again.
    report(id, 1, 'good', [5], [4], { won: 'near' });
    expect((await match(id, 1))).toMatchObject({ state: 'done', winner: 5, how: 'score', score: [15, 21] });
    report(id, 1, 'second', [4], [5]);
    expect((await match(id, 1)).winner).toBe(5);
    expect(t.game.logged.filter(([event]) => event === 'match-not-counted')).toEqual([]);
  });
});

describe('G04-03 giải đôi tám cặp', () => {
  it('G04-03 không trùng người, 7 trận, mỗi cặp giữ nguyên hai người và câu lạc bộ', async () => {
    t = await tournamentServer();
    const id = await t.create({ format: 'doubles', places: 8 });
    for (let n = 0; n < 8; n++) await t.found('Đội ' + 'ABCDEFGH'[n], n * 2 + 1, n * 2 + 2);
    for (let n = 0; n < 8; n++) expect((await t.call(n * 2 + 1, 'POST', `/tournaments/${id}/entries`, { club: true, people: [n * 2 + 1, n * 2 + 2] })).status).toBe(200);
    const eighth = (await t.page(id)).entries[7];
    // Person 2 moves to the last club, but stays in the first pair.
    await t.call(2, 'DELETE', '/clubs/1/members/2'); await t.call(2, 'PUT', '/clubs/8/request'); await t.call(15, 'PUT', '/clubs/8/members/2');
    expect(await t.call(15, 'PUT', `/tournaments/${id}/entries/${eighth.id}`, { people: [15, 2] })).toEqual(error(409, 'already-entered'));
    expect((await t.page(id)).entries[7]).toEqual(eighth);
    await t.call(2, 'DELETE', '/clubs/8/members/2'); await t.call(2, 'PUT', '/clubs/1/request'); await t.call(1, 'PUT', '/clubs/1/members/2');
    expect((await lock(id)).status).toBe(200); past(60 * MINUTE);
    let view = await t.page(id);
    expect(new Set(view.entries.flatMap(e => e.people.map(p => p.id))).size).toBe(16);
    expect(view.matches.filter(m => m.round === 1)).toHaveLength(4);
    for (const [no, winner] of [[1, 1], [2, 5], [3, 2], [4, 6]]) await t.win(id, no, winner);
    past(DISPUTE);
    for (const [no, winner] of [[5, 5], [6, 2]]) await t.win(id, no, winner);
    past(DISPUTE); await t.win(id, 7, 5); past(DISPUTE);
    view = await t.page(id);
    expect(view.matches).toHaveLength(7);
    expect(view.champion).toBe(5);
    expect(view.entries.find(e => e.seed === 5)).toMatchObject({ club: 'Đội E', people: [{ id: 9 }, { id: 10 }] });
    expect(t.rows('SELECT account FROM tournament_titles ORDER BY account')).toEqual([{ account: 9 }, { account: 10 }]);
  });
  it('tự đăng ký đôi: chỉ với bạn bè hoặc người cùng câu lạc bộ; người kia được báo và rút được', async () => {
    t = await tournamentServer({ friends: { 1: [2, 77] } });
    const id = await t.create({ format: 'doubles' });
    for (const one of [1, 2, 3, 4]) await t.call(one, 'GET', '/tournaments');
    const pair = (by: number, ...people: number[]) => t.call(by, 'POST', `/tournaments/${id}/entries`, { people });
    expect(await pair(1, 1, 3)).toEqual(error(409, 'not-your-partner'));
    expect(await pair(1, 1, 77)).toEqual(error(409, 'not-your-partner'));
    expect((await t.call(1, 'GET', '/tournaments/partners')).body.people).toEqual([{ id: 2, name: 'Người 2' }]);
    expect((await pair(1, 1, 2)).status).toBe(200);
    expect((await t.call(2, 'GET', '/mail')).body.unread).toBe(1);
    expect((await t.call(2, 'DELETE', `/tournaments/${id}/entries/${(await t.page(id, 2)).me.entry}`)).status).toBe(200);
    expect((await t.call(1, 'GET', '/mail')).body.mails[0].title).toContain('đã rút');
    await t.found('Đội X', 3, 4);
    expect((await pair(3, 3, 4)).body.entries).toMatchObject([{ club: null }]);
  });
});

describe('G04-04 điểm danh', () => {
  it('G04-04 trước hạn chưa phân thắng, đúng hạn đội đủ người đi tiếp một lần, không có tỷ số', async () => {
    t = await tournamentServer({ now: Date.UTC(2026, 11, 25, 8, 50) });
    const id = await pairs();
    // Seed 1 is complete, of seed 4 only one is there.
    await t.checkIn(id, 1, 1, 2, 7);
    expect((await match(id, 1)).deadline).toBe(Date.UTC(2026, 11, 25, 10));
    t.game.now = Date.UTC(2026, 11, 25, 9, 59, 59); t.tournaments.tick();
    expect(await match(id, 1)).toMatchObject({ state: 'check-in', winner: null });
    past(1000); t.tournaments.tick(); t.tournaments.tick();
    expect(await match(id, 1)).toMatchObject({ state: 'done', winner: 1, how: 'absent', score: null });
    expect((await t.page(id)).log!.filter(row => row.what === 'absent' && row.no === 1)).toHaveLength(1);
    expect(t.rows('SELECT id FROM matches')).toEqual([]);
    // Too late: a clear answer, nothing changes, and the log knows when.
    past(MINUTE);
    for (let n = 0; n < 2; n++) expect(await t.call(8, 'PUT', `/tournaments/${id}/matches/1/presence`)).toEqual(error(409, 'too-late'));
    expect(await match(id, 1)).toMatchObject({ state: 'done', winner: 1 });
    expect((await t.page(id)).log!.filter(row => row.what === 'late')).toMatchObject([{ no: 1, by: 'Người 8', at: Date.UTC(2026, 11, 25, 10, 1) }]);
    expect(t.seeds(await t.page(id), 3)).toEqual([1, null]);
  });
  it('G04-04 đúng 10:00 thì đã trễ, kể cả khi chưa có gì chạy lúc đó', async () => {
    t = await tournamentServer();
    const id = await running(4);
    await t.checkIn(id, 1, 1);
    t.game.now += 10 * MINUTE;
    expect(await t.call(4, 'PUT', `/tournaments/${id}/matches/1/presence`)).toEqual(error(409, 'too-late'));
    expect((await match(id, 1)).winner).toBe(1);
  });
  it('hai bên cùng vắng: không ai đi tiếp, bên kia ở vòng sau vào thẳng; cả nhánh vắng thì giải không có vô địch', async () => {
    t = await tournamentServer();
    let id = await running(4);
    await t.checkIn(id, 1, 1, 4); report(id, 1, 'semi', [1], [4]);
    past(10 * MINUTE);
    expect(await match(id, 2)).toMatchObject({ state: 'done', winner: null, how: 'both-absent' });
    expect((await match(id, 3)).sides).toEqual([{ seed: 1 }, { none: true }]);
    past(DISPUTE); past(DISPUTE);
    expect(await match(id, 3)).toMatchObject({ winner: 1, how: 'no-rival', score: null });
    expect((await t.page(id)).champion).toBe(1);
    id = await running(4);
    for (let n = 0; n < 4; n++) past(10 * MINUTE);
    expect(await t.page(id)).toMatchObject({ state: 'finished', champion: null });
    expect(coins(1, 2, 3, 4)).toEqual([120, 0, 0, 20]);
  });
  it('điểm danh: không phải trận của mình, chưa biết đối thủ, làm lại; giải chưa bắt đầu', async () => {
    t = await tournamentServer();
    const early = await t.create();
    await t.enter(early, 1, 2, 3, 4); await lock(early);
    const at = (id: number, one: number, no: number) => t.call(one, 'PUT', `/tournaments/${id}/matches/${no}/presence`);
    expect(await at(early, 1, 1)).toEqual(error(409, 'match-not-open'));
    past(60 * MINUTE);
    const id = early;
    expect(await at(id, 2, 1)).toEqual(error(403, 'not-your-match'));
    expect(await at(id, 1, 3)).toEqual(error(409, 'match-not-open'));
    expect(await at(id, 1, 9)).toEqual(error(404, 'not-found'));
    for (let n = 0; n < 2; n++) expect((await at(id, 1, 1)).status).toBe(200);
    expect((await match(id, 1, 4)).own!.present).toEqual([1]);
    expect((await match(id, 1, 2)).own).toBeUndefined();
  });
});

describe('G04-05 khiếu nại', () => {
  /** The semi-final 1–4 has just gone to seed 1, and seed 2 waits in the final. */
  const semi = async () => {
    const id = await running(4);
    await t.win(id, 2, 2); past(DISPUTE);
    await t.win(id, 1, 1);
    return id;
  };
  const dispute = (id: number, by: number, no = 1, reason = 'Mạng rớt ở điểm cuối') => t.call(by, 'PUT', `/tournaments/${id}/matches/${no}/dispute`, { reason });
  const decide = (id: number, by: number, winner: number, no = 1, reason = 'Đã xem lại trận') => t.call(by, 'PUT', `/tournaments/${id}/matches/${no}/result`, { winner, reason });
  it('G04-05 chung kết bị giữ dù hai bên đã điểm danh, chưa cấp thưởng; sửa thành Y thắng thì Y vào chung kết', async () => {
    t = await tournamentServer();
    const id = await semi();
    expect((await dispute(id, 4)).status).toBe(200);
    await t.checkIn(id, 3);
    for (let n = 0; n < 3; n++) past(DISPUTE * 3);
    expect(await match(id, 1)).toMatchObject({ dispute: 'open', winner: 1 });
    expect(await match(id, 3)).toMatchObject({ state: 'check-in', held: true, deadline: null, winner: null });
    expect(t.reserved.has(`tournament:${id}:3`)).toBe(false);
    report(id, 3, 'too-soon', [1], [2]);
    expect((await match(id, 3)).winner).toBeNull();
    // The matches themselves pay as any other; the tournament has not.
    expect(t.rows("SELECT account FROM ledger WHERE source LIKE 'tournament:%'")).toEqual([]);
    expect(await decide(id, 4, 4)).toEqual(error(403, 'not-allowed'));
    expect((await decide(id, OPERATOR, 4)).status).toBe(200);
    const view = await t.page(id);
    expect(t.seeds(view, 3)).toEqual([4, 2]);
    expect(view.matches[0]).toMatchObject({ winner: 4, how: 'decision', dispute: 'closed' });
    expect(view.log!.filter(row => row.no === 1).slice(-2)).toMatchObject([
      { what: 'dispute', by: 'Người 4', reason: 'Mạng rớt ở điểm cuối' },
      { what: 'decision', by: 'Người 99', reason: 'Đã xem lại trận', at: t.game.now, before: 1, after: 4 },
    ]);
    // The former winner is out, the new one gets the whole time to check in.
    expect(await t.call(1, 'PUT', `/tournaments/${id}/matches/3/presence`)).toEqual(error(403, 'not-your-match'));
    past(0);
    expect((await match(id, 3)).deadline).toBe(t.game.now + 10 * MINUTE);
    await t.win(id, 3, 4); past(DISPUTE);
    expect((await t.page(id)).champion).toBe(4);
  });
  it('G04-05 giữ nguyên kết quả: chung kết đi tiếp, không khiếu nại lần hai', async () => {
    t = await tournamentServer();
    const id = await semi();
    await dispute(id, 4);
    expect((await dispute(id, 4)).status).toBe(200);
    expect(await dispute(id, 1)).toEqual(error(409, 'already-disputed'));
    expect((await decide(id, OPERATOR, 1)).status).toBe(200);
    expect(await match(id, 1)).toMatchObject({ winner: 1, how: 'score', dispute: 'closed' });
    expect(await dispute(id, 4)).toEqual(error(409, 'already-disputed'));
    expect(await decide(id, OPERATOR, 4)).toEqual(error(409, 'no-dispute'));
    await t.checkIn(id, 3);
    expect((await match(id, 3)).state).toBe('playing');
  });
  it('khiếu nại có hạn, chỉ của hai bên; trận sau đã bắt đầu thì không sửa được nữa', async () => {
    t = await tournamentServer();
    const id = await semi();
    expect(await dispute(id, 2)).toEqual(error(403, 'not-your-match'));
    expect(await dispute(id, 2, 3)).toEqual(error(409, 'match-not-over'));
    for (const reason of ['', '   ', 7, 'x'.repeat(tournamentConfig.reason + 1)]) expect(await dispute(id, 4, 1, reason as string)).toEqual(error(400, 'bad-reason'));
    // Both are there, but the loser still has time to object.
    await t.checkIn(id, 3); past(DISPUTE - 1);
    expect((await match(id, 3)).state).toBe('check-in');
    past(1);
    expect((await match(id, 3)).state).toBe('playing');
    expect(await dispute(id, 4)).toEqual(error(409, 'next-started'));
    expect(await decide(id, OPERATOR, 4)).toEqual(error(409, 'next-started'));
  });
  it('hết hạn khiếu nại đúng lúc, khi trận sau chưa bắt đầu', async () => {
    t = await tournamentServer();
    const id = await semi();
    past(DISPUTE);
    expect(await dispute(id, 4)).toEqual(error(409, 'dispute-over'));
    expect(await decide(id, OPERATOR, 4)).toEqual(error(409, 'no-dispute'));
  });
  it('khiếu nại chung kết giữ phần thưởng; người trong trận không tự xử', async () => {
    t = await tournamentServer();
    const id = await t.create({ places: 4 });
    await t.enter(id, OPERATOR, 1, 2, 3); await lock(id); past(60 * MINUTE);
    await t.win(id, 1, 1); await t.win(id, 2, 2); past(DISPUTE); await t.win(id, 3, 1);
    await dispute(id, 1, 3);
    for (let n = 0; n < 3; n++) past(DISPUTE * 2);
    expect((await t.page(id)).state).toBe('running');
    expect(t.rows('SELECT * FROM tournament_titles')).toEqual([]);
    expect(await decide(id, OPERATOR, 1, 3)).toEqual(error(403, 'own-match'));
    expect(await decide(id, 98, 3, 3)).toEqual(error(400, 'bad-request'));
    expect((await decide(id, 98, 2, 3)).status).toBe(200);
    expect(await t.page(id)).toMatchObject({ state: 'finished', champion: 2 });
    expect(t.rows('SELECT account FROM tournament_titles')).toEqual([{ account: 1 }]);
  });
  it('trận đã vào phòng mà không ai chơi: ban tổ chức xử, phòng đóng, kết quả muộn không tính', async () => {
    t = await tournamentServer();
    const id = await running(4);
    expect(await decide(id, OPERATOR, 1)).toEqual(error(409, 'match-not-over'));
    await t.checkIn(id, 1); await match(id, 1, 1);
    expect((await decide(id, OPERATOR, 4)).status).toBe(200);
    expect(t.released).toEqual([`tournament:${id}:1`]);
    report(id, 1, 'late', [1], [4]);
    expect(await match(id, 1)).toMatchObject({ winner: 4, how: 'decision', score: null });
    // Both sides may object to that, too.
    expect((await dispute(id, 1)).status).toBe(200);
  });
  it('lý do và nhật ký chỉ hai bên và ban tổ chức thấy', async () => {
    t = await tournamentServer();
    const id = await semi();
    await dispute(id, 4);
    for (const viewer of [1, 4, OPERATOR]) {
      const view = await t.page(id, viewer);
      expect(view.matches[0].own!.complaint).toMatchObject({ by: 'Người 4', reason: 'Mạng rớt ở điểm cuối' });
      expect(view.log!.some(row => row.reason === 'Mạng rớt ở điểm cuối')).toBe(true);
    }
    for (const viewer of [2, 3, 50]) {
      const view = await t.page(id, viewer);
      expect(view.matches[0]).toMatchObject({ dispute: 'open' });
      expect(JSON.stringify(view)).not.toContain('Mạng rớt');
    }
    // A side sees its own matches in the log, the organiser everything.
    expect((await t.page(id, 4)).log!.every(row => row.no === 1)).toBe(true);
    expect((await t.page(id)).log!.map(row => row.what)).toEqual(expect.arrayContaining(['created', 'locked', 'result']));
    expect((await t.page(id, 50)).log).toBeUndefined();
  });
});

describe('G04-06 vô địch và phần thưởng', () => {
  it('G04-06 hai sự kiện cùng mã, chạy lại sau khởi động lại: mỗi người thắng 100 xu và một huy hiệu, một lần', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 't8-')), 'game.db');
    t = await tournamentServer({ file });
    const id = await pairs();
    await t.win(id, 1, 1); await t.win(id, 2, 2); past(DISPUTE); await t.checkIn(id, 3);
    // Only what the tournament pays counts here, not the reward of each match.
    const paid = () => t.rows("SELECT account, coins FROM ledger WHERE source LIKE 'tournament:%' ORDER BY account");
    expect([report(id, 3, 'final', [1, 2], [3, 4]), report(id, 3, 'final', [1, 2], [3, 4])]).toEqual([true, false]);
    expect(paid()).toEqual([]);
    past(DISPUTE); t.tournaments.tick();
    const winners = [{ account: 1, coins: 100 }, { account: 2, coins: 100 }];
    expect(paid()).toEqual(winners);
    expect(await t.page(id)).toMatchObject({ state: 'finished', champion: 1 });
    const now = t.game.now;
    await t.close();
    t = await tournamentServer({ file, now });
    past(DISPUTE); t.tournaments.tick();
    report(id, 3, 'final', [1, 2], [3, 4]); report(id, 3, 'again', [3, 4], [1, 2]); past(DISPUTE);
    expect(paid()).toEqual(winners);
    for (const [one, titles] of [[1, 1], [2, 1], [3, 0], [4, 0]]) expect((await t.call(50, 'GET', '/profiles/' + one)).body.titles).toHaveLength(titles);
    expect((await t.call(1, 'GET', '/profiles/1')).body.titles).toEqual([{ tournament: id, name: 'Giải Thử', format: 'doubles', club: null }]);
    expect((await t.call(1, 'GET', '/mail')).body.mails.filter((m: { title: string }) => m.title.startsWith('Vô địch'))).toHaveLength(1);
    await t.call(1, 'PUT', '/profile/privacy', { achievements: 'private' });
    expect((await t.call(50, 'GET', '/profiles/1')).body).not.toHaveProperty('titles');
  });
  it('khởi động lại giữa chừng: nhánh, điểm danh và hạn còn nguyên', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 't8-')), 'game.db');
    t = await tournamentServer({ file });
    const id = await running(6);
    await t.win(id, 1, 5); await t.checkIn(id, 2, 3);
    const before = await t.page(id), { now } = t.game;
    await t.close();
    t = await tournamentServer({ file, now });
    expect(await t.page(id)).toEqual(before);
    past(10 * MINUTE);
    expect((await match(id, 2))).toMatchObject({ winner: 3, how: 'absent' });
  });
});

describe('G04 tổ chức giải', () => {
  it('người vận hành tạo giải nào cũng được; chủ và quản lý chỉ tạo giải của câu lạc bộ mình, không có xu', async () => {
    t = await tournamentServer();
    const club = await t.found('Đội X', 1, 2, 3, 4, 5);
    await t.call(1, 'PUT', `/clubs/${club}/members/2/role`, { role: 'manager' });
    const make = (by: number, change: object = {}) => t.call(by, 'POST', '/tournaments', { ticket: ticket(), club: true, name: 'Giải nội bộ', format: 'singles', points: 11, places: 4, entrants: 'people', closes: t.game.now + MINUTE, checkInMinutes: 5, prize: 0, ...change });
    expect(await make(3)).toEqual(error(403, 'not-allowed'));
    expect(await make(50)).toEqual(error(403, 'not-allowed'));
    expect(await make(1, { club: false })).toEqual(error(403, 'not-allowed'));
    expect(await make(1, { prize: 10 })).toEqual(error(400, 'bad-request'));
    const { body } = await make(1), { id } = body;
    expect(body).toMatchObject({ club: 'Đội X', prize: 0, me: { organiser: true } });
    // Only its own people, and nobody by a club.
    expect(await t.call(6, 'POST', `/tournaments/${id}/entries`, { people: [6] })).toEqual(error(409, 'not-in-club'));
    await t.enter(id, 1, 3, 4, 5);
    expect((await t.page(id, 2)).me.organiser).toBe(true);
    expect((await t.page(id, 3)).me.organiser).toBe(false);
    await t.call(1, 'PUT', `/clubs/${club}/members/2/role`, { role: 'member' });
    expect(await lock(id, 2)).toEqual(error(403, 'not-allowed'));
    for (let n = 1; n < tournamentConfig.livePerClub; n++) expect((await make(1)).status).toBe(200);
    expect(await make(1)).toEqual(error(409, 'too-many-tournaments'));
  });
  it('gửi lại cùng một phiếu chỉ có một giải; giá trị sai bị từ chối', async () => {
    t = await tournamentServer();
    const body = { ticket: ticket(), name: '  Cúp   Mùa Đông ', format: 'doubles', points: 11, places: 16, entrants: 'clubs', closes: t.game.now + MINUTE, checkInMinutes: 5, prize: tournamentConfig.maxPrize };
    const answers = await Promise.all([1, 2].map(() => t.call(OPERATOR, 'POST', '/tournaments', body)));
    expect(answers.map(a => a.body.id)).toEqual([1, 1]);
    expect(answers[0].body.name).toBe('Cúp Mùa Đông');
    expect(await t.call(98, 'POST', '/tournaments', body)).toEqual(error(409, 'ticket-used'));
    for (const change of [{ ticket: 'x' }, { name: 'ab' }, { name: 'x'.repeat(51) }, { name: 7 }, { format: 'triples' }, { points: 15 }, { places: 3 }, { places: 17 }, { places: 4.5 }, { entrants: 'x' }, { closes: t.game.now },
      { closes: t.game.now + 400 * 24 * 60 * MINUTE }, { closes: 'x' }, { checkInMinutes: 7 }, { prize: -1 }, { prize: 1.5 }, { prize: tournamentConfig.maxPrize + 1 }])
      expect(await t.call(OPERATOR, 'POST', '/tournaments', { ...body, ticket: ticket(), ...change }), JSON.stringify(change)).toMatchObject({ status: 400 });
    expect((await t.call(1, 'GET', '/tournaments')).body).toMatchObject({ page: 1, pages: 1, tournaments: [{ id: 1, name: 'Cúp Mùa Đông', entered: 0, state: 'registration', mine: false }], host: { operator: false, club: null } });
    expect(await t.call(1, 'GET', '/tournaments/2')).toEqual(error(404, 'not-found'));
    expect(await t.call(1, 'GET', '/tournaments/x')).toEqual(error(404, 'not-found'));
  });
  it('hủy giải: có lý do, người dự được báo, phòng đóng, kết quả sau đó không tính', async () => {
    t = await tournamentServer();
    const id = await running(4);
    await t.checkIn(id, 1); await match(id, 1, 1);
    expect(await t.call(1, 'DELETE', '/tournaments/' + id, { reason: 'x' })).toEqual(error(403, 'not-allowed'));
    expect(await t.call(OPERATOR, 'DELETE', '/tournaments/' + id, {})).toEqual(error(400, 'bad-reason'));
    expect((await t.call(OPERATOR, 'DELETE', '/tournaments/' + id, { reason: 'Mất điện' })).body.state).toBe('cancelled');
    expect(t.released).toEqual([`tournament:${id}:1`]);
    expect((await t.call(3, 'GET', '/mail')).body.mails[0]).toMatchObject({ title: 'Giải Thử đã hủy' });
    report(id, 1, 'after', [1], [4]);
    past(DISPUTE * 5);
    expect((await match(id, 1)).winner).toBeNull();
    expect(await t.call(OPERATOR, 'DELETE', '/tournaments/' + id, { reason: 'Mất điện' })).toEqual(error(409, 'tournament-over'));
    expect(await lock(id)).toEqual(error(409, 'tournament-over'));
  });
  it('câu lạc bộ đang dự hoặc tổ chức giải thì không giải tán được; giải còn đăng ký thì suất mất theo', async () => {
    t = await tournamentServer();
    const id = await pairs(), open = await t.create({ format: 'doubles' });
    const dissolve = (owner: number, name: string, club: number) => t.call(owner, 'DELETE', '/clubs/' + club, { name });
    expect(await dissolve(7, 'Đội D', 4)).toEqual(error(409, 'club-in-tournament'));
    // Out of the bracket, but its name still stands in a tournament that runs.
    past(10 * MINUTE); expect((await t.page(id)).state).toBe('running');
    expect(await dissolve(7, 'Đội D', 4)).toEqual(error(409, 'club-in-tournament'));
    for (let n = 0; n < 4; n++) past(10 * MINUTE);
    expect((await t.page(id)).state).toBe('finished');
    await t.call(7, 'POST', `/tournaments/${open}/entries`, { club: true, people: [7, 8] });
    expect((await dissolve(7, 'Đội D', 4)).status).toBe(200);
    expect((await t.page(open)).entries).toEqual([]);
    expect((await t.page(id)).entries[3].club).toBe('Đội D');
    const own = (await t.call(5, 'POST', '/tournaments', { ticket: ticket(), club: true, name: 'Nội bộ', format: 'singles', points: 11, places: 4, entrants: 'people', closes: t.game.now + MINUTE, checkInMinutes: 5, prize: 0 })).body.id;
    expect((await dissolve(5, 'Đội C', 3)).status).toBe(200);
    expect((await t.page(own)).state).toBe('cancelled');
  });
});
