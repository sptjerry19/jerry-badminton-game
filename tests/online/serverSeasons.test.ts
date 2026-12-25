import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seasonConfig } from '../../server/game/Seasons';
import type { RatedMatch, SeasonList } from '../../src/operator/OperatorApi';
import { OnlineTable, Seat } from './onlineTable';
import { START } from './gameServer';
import { changes, match, member, rate } from './rankedServer';
import { OPERATOR, seasonServer, type SeasonServer } from './seasonServer';

const NOON = START + 3600_000, DAY = 86_400_000;
let t: SeasonServer;
beforeEach(async () => { t = await seasonServer(); });
afterEach(() => t.stop());

const board = async (season: number, format = 'singles') => { const { rows, me, placement } = (await t.call(1, 'GET', `/ranking?season=${season}&format=${format}`)).body; return { rows: rows.map((r: { place: number; id: number; value: number }) => [r.place, r.id, r.value]), me, placement }; };
const results = () => t.rows('SELECT season, format, place, account, name, rating, played, coins FROM season_results ORDER BY season, format, place');
const mails = () => t.rows('SELECT account, key, coins FROM gifts ORDER BY account, key');
const undo = (id: string, note: unknown = 'kiểm thử') => t.call(OPERATOR, 'POST', `/operator/matches/${id}/undo`, { note });
/** Account 1 above 2 above 3 in singles, all with placement done; 4 is still in it. */
const table = () => { rate(t.store, 1, 'singles', 1600); rate(t.store, 2, 'singles', 1550); rate(t.store, 3, 'singles', 1400); rate(t.store, 4, 'singles', 1900, { played: 4 }); };

describe('F06-01 chốt mùa', () => {
  it('F06-01 chốt S1 hai lần: một bảng đã khóa, một thư 100 xu cho A, S2 ghi 0/5; trận cuối S1 gửi lại và một trận ở S2 không làm lẫn hai mùa', async () => {
    t.game.now = NOON - 1000; table();
    const last = match('last', [1], [2], { startedAt: new Date(NOON - 200_000).toISOString(), endedAt: new Date(NOON - 1000).toISOString() });
    expect(t.finish(last)).toBe(true);
    const before = await board(1);
    // The last second of S1 is 11:59:59; S2 begins at 12:00:00.
    t.game.now = NOON;
    const first = await t.close(1, 'S2'), again = await t.close(1, 'S3');
    expect([first.done, again.done]).toEqual([true, false]);
    expect(again.seasons).toEqual(first.seasons);
    expect(first.seasons.map(({ id, label, starts, ends, open }) => ({ id, label, starts, ends, open }))).toEqual([{ id: 2, label: 'S2', starts: NOON, ends: null, open: true }, { id: 1, label: 'Mùa 1', starts: START, ends: NOON, open: false }]);
    const locked = results();
    expect(locked.map(r => [r.place, r.account, r.name, r.rating, r.played, r.coins])).toEqual([[1, 1, 'Người 1', 1614, 6, 100], [2, 2, 'Người 2', 1536, 6, 60], [3, 3, 'Người 3', 1400, 5, 60]]);
    expect(mails().filter(m => m.account === 1)).toEqual([{ account: 1, key: 'season:1:singles', coins: 100 }]);
    expect((await board(2)).placement).toEqual({ played: 0, of: 5 });

    // The record of the last match again, and one of S1 that nobody had counted.
    expect(t.finish(last)).toBe(false);
    expect(t.finish({ ...last, match: 'late' })).toBe(true);
    expect(t.game.logged).toContainEqual(['ranked-outside-season', { match: 'late' }]);
    t.game.now = NOON + 60_000;
    expect(t.play('s2-1', [1], [2])).toBe(true);
    expect((await board(2)).placement).toEqual({ played: 1, of: 5 });
    expect(results()).toEqual(locked);
    expect((await board(1)).rows).toEqual(before.rows);
    expect(mails()).toHaveLength(3);
    // 1614 and 1536 went half the way back to 1500; only the match of S2 came on top.
    expect(changes(t.store).filter(c => c.season === 2).map(c => [c.match, c.account, c.before])).toEqual([['s2-1', 1, 1557], ['s2-1', 2, 1518]]);
  });
  it('F06-01 thư thưởng ghi hạng và số xu; chốt lại không thêm thư, bảng vận hành đếm thư', async () => {
    table(); await t.close(1, 'S2');
    const first = () => t.rows("SELECT title, text, coins, until FROM gifts WHERE account = 1");
    expect(first()).toMatchObject([{ title: 'Thưởng Mùa 1', text: expect.stringContaining('hạng 1'), coins: 100, until: t.game.now + seasonConfig.mailDays * DAY }]);
    expect((await t.close(1, 'S2')).seasons[1]).toMatchObject({ rewards: 3, coins: 220, places: { singles: 3, doubles: 0 } });
    expect(first()).toHaveLength(1);
  });
  it('người còn phân hạng không có hạng, không có thưởng, nhưng vẫn mang điểm sang mùa mới; đơn và đôi tính riêng', async () => {
    table(); rate(t.store, 1, 'doubles', 1300); await t.close(1, 'S2');
    expect(results().map(r => `${r.format} ${r.place} ${r.account}`)).toEqual(['doubles 1 1', 'singles 1 1', 'singles 2 2', 'singles 3 3']);
    expect(mails().map(m => m.account + ' ' + m.key).sort()).toEqual(['1 season:1:doubles', '1 season:1:singles', '2 season:1:singles', '3 season:1:singles']);
    expect([t.ranked.rating(4, 'singles'), t.ranked.rating(4, 'doubles'), t.ranked.rating(1, 'doubles'), t.ranked.rating(3, 'singles')]).toEqual([{ rating: 1700, played: 0 }, { rating: 1500, played: 0 }, { rating: 1400, played: 0 }, { rating: 1450, played: 0 }]);
  });
  it('bằng điểm thì ai đạt trước đứng trên, như bảng công khai', async () => {
    rate(t.store, 1, 'singles', 1500, { reached: START + 5 }); rate(t.store, 2, 'singles', 1500, { reached: START + 1 }); rate(t.store, 3, 'singles', 1500, { reached: START + 5 });
    const { rows } = await board(1); await t.close(1, 'S2');
    expect(results().map(r => [r.place, r.account, r.rating])).toEqual(rows);
    expect(rows.map((r: number[]) => r[1])).toEqual([2, 1, 3]);
  });
  it('còn trận chưa tính được thì chưa chốt, và không có gì thay đổi', async () => {
    table(); let broken = true;
    t.store.onMatch('later', () => { if (broken) throw new Error('disk'); });
    t.play('stuck', [1], [2]);
    expect(await t.call(OPERATOR, 'POST', '/operator/seasons/1/close', { next: 'S2' })).toEqual({ status: 409, body: { error: 'matches-waiting' } });
    expect((await t.call(OPERATOR, 'GET', '/operator/seasons')).body).toMatchObject({ waiting: 1, seasons: [{ id: 1, open: true }] });
    expect([results(), mails()]).toEqual([[], []]);
    broken = false;
    expect((await t.close(1, 'S2')).done).toBe(true);
    expect(results()[0]).toMatchObject({ account: 1, played: 6 });
  });
  it('lỗi giữa chừng: không khóa, không thư, không mùa mới; chốt lại thì đủ', async () => {
    table(); const spy = vi.spyOn(t.gifts, 'send'); let sent = 0;
    spy.mockImplementation(() => { if (++sent === 2) throw new Error('disk'); return true; });
    expect((await t.call(OPERATOR, 'POST', '/operator/seasons/1/close', { next: 'S2' })).status).toBe(500);
    spy.mockRestore();
    expect([results(), mails(), t.ranked.seasons().map(s => s.state)]).toEqual([[], [], ['open']]);
    expect((await t.close(1, 'S2')).done).toBe(true);
    expect(mails()).toHaveLength(3);
  });
  it('không gì sửa được bảng đã khóa: dòng kết quả, điểm của mùa cũ, thêm hạng', async () => {
    table(); await t.close(1, 'S2');
    for (const sql of ['UPDATE season_results SET rating = 1', 'DELETE FROM season_results', "INSERT INTO season_results VALUES (1, 'singles', 9, 4, 'x', 1, 1, 0)", 'UPDATE ratings SET rating = 1 WHERE season = 1',
      'DELETE FROM ratings WHERE season = 1', "INSERT INTO ratings VALUES (1, 'doubles', 4, 1, 1, 1)"]) expect(() => t.store.sql(sql).run(), sql).toThrow(/closed|append-only/);
  });
  it('tên mùa mới bắt buộc, có giới hạn; mùa không có là 404', async () => {
    for (const next of [undefined, '', '   ', 7, 'x'.repeat(41)]) expect((await t.call(OPERATOR, 'POST', '/operator/seasons/1/close', { next })).body).toEqual({ error: 'bad-request' });
    for (const id of ['2', '0', 'x', '-1']) expect((await t.call(OPERATOR, 'POST', `/operator/seasons/${id}/close`, { next: 'S2' })).status).toBe(404);
    expect(t.ranked.seasons()).toHaveLength(1);
  });
  it('mức thưởng: mọi hạng đều có, không hạng dưới nào hơn hạng trên', () => {
    expect(seasonConfig.rewards.at(-1)!.to).toBe(Infinity);
    expect(seasonConfig.rewards[0]).toEqual({ to: 1, coins: 100 });
    for (const [n, r] of seasonConfig.rewards.entries()) if (n) expect(r.to > seasonConfig.rewards[n - 1].to && r.coins <= seasonConfig.rewards[n - 1].coins).toBe(true);
  });
});

describe('F06-02 hoàn tác trận xếp hạng', () => {
  it('F06-02 1516 và 1484 về 1500; lịch sử còn R1 và bù trừ với ai, lúc nào, vì sao, trước và sau; lặp lại không bù lần hai', async () => {
    for (const id of [1, 2]) rate(t.store, id, 'singles', 1500);
    t.play('r1', [1], [2]); const original = changes(t.store);
    t.game.now += 3600_000; const at = t.game.now;
    const { status, body } = await undo('r1');
    expect(status).toBe(200);
    expect(body).toMatchObject({ match: 'r1', format: 'singles', season: 'Mùa 1', closed: false, later: 0, done: true, undone: { by: 'Người 9', at, note: 'kiểm thử' } });
    expect(body.players).toEqual([{ id: 1, name: 'Người 1', before: 1500, change: 16, after: 1516, rating: 1500, undone: { before: 1516, change: -16, after: 1500 } },
      { id: 2, name: 'Người 2', before: 1500, change: -16, after: 1484, rating: 1500, undone: { before: 1484, change: 16, after: 1500 } }]);
    expect([t.ranked.rating(1, 'singles'), t.ranked.rating(2, 'singles')]).toEqual([{ rating: 1500, played: 5 }, { rating: 1500, played: 5 }]);
    const ledger = changes(t.store);
    expect(ledger.slice(0, 2)).toEqual(original);
    expect(ledger.slice(2).map(({ account, before, change, after, reason, at }) => ({ account, before, change, after, reason, at }))).toEqual([{ account: 1, before: 1516, change: -16, after: 1500, reason: 'undo', at }, { account: 2, before: 1484, change: 16, after: 1500, reason: 'undo', at }]);

    t.game.now += 60_000;
    const again = (await undo('r1', 'lần nữa')).body;
    expect(again).toEqual({ ...body, done: false });
    expect(changes(t.store)).toEqual(ledger);
    expect((await t.call(OPERATOR, 'GET', '/operator/matches/r1')).body.undone).toEqual(body.undone);
  });
  it('F06-02 bảng xếp hạng theo điểm gốc, kể cả ai đạt mức điểm trước', async () => {
    rate(t.store, 1, 'singles', 1500); rate(t.store, 2, 'singles', 1500, { reached: START + 1 });
    t.play('a', [1], [3]); t.play('b', [2], [4]);
    const before = await board(1);
    t.game.now += 1000; t.play('r1', [2], [1]); await undo('r1');
    expect((await board(1)).rows).toEqual(before.rows);
  });
  it('có trận sau đó: chỉ lấy lại phần của trận này và nói có bao nhiêu trận đã tính trên điểm cũ', async () => {
    t.play('r1', [1], [2]); t.play('r2', [1], [3]); t.play('r3', [2], [4]); t.play('far', [5], [6]);
    const now = t.ranked.rating(1, 'singles').rating, r2 = changes(t.store).filter(c => c.match === 'r2');
    expect((await t.call(OPERATOR, 'GET', '/operator/matches/r1')).body).toMatchObject({ later: 2, undone: null });
    expect((await undo('r1')).body).toMatchObject({ later: 2, done: true });
    // Won in placement, where a match counts twice.
    expect(t.ranked.rating(1, 'singles')).toEqual({ rating: now - 32, played: 1 });
    expect(changes(t.store).filter(c => c.match === 'r2')).toEqual(r2);
    t.play('r4', [1], [2]);
    expect((await t.call(OPERATOR, 'GET', '/operator/matches/r1')).body.later).toBe(2);
  });
  it('trận đôi: bốn người, mỗi người một dòng bù; hai yêu cầu cùng lúc chỉ bù một lần', async () => {
    t.play('d1', [1, 2], [3, 4]);
    const answers = await Promise.all([undo('d1'), undo('d1')]);
    expect(answers.map(a => a.body.done).sort()).toEqual([false, true]);
    expect(changes(t.store).filter(c => c.reason === 'undo')).toHaveLength(4);
    for (const id of [1, 2, 3, 4]) expect(t.ranked.rating(id, 'doubles')).toEqual({ rating: 1500, played: 0 });
  });
  it('mùa đã chốt thì từ chối; trận không tính điểm hay không có là 404; ghi chú bắt buộc và có giới hạn', async () => {
    t.play('r1', [1], [2]); t.play('q', [1], [2], { kind: 'quick' });
    for (const note of [null, '', '  ', 5, 'x'.repeat(201)]) expect((await undo('r1', note)).body).toEqual({ error: 'bad-request' });
    for (const id of ['q', 'none']) expect((await undo(id)).status).toBe(404);
    await t.close(1, 'S2');
    expect(await undo('r1')).toEqual({ status: 409, body: { error: 'season-closed' } });
    expect((await t.call(OPERATOR, 'GET', '/operator/matches/r1')).body as RatedMatch).toMatchObject({ closed: true, undone: null });
    expect(changes(t.store)).toHaveLength(2);
  });
});

describe('F06-04 công tắc xếp hạng, phần của máy chủ', () => {
  const set = (open: unknown, id = OPERATOR) => t.call(id, 'PUT', '/operator/switches/ranked', { open });
  it('F06-04 tắt và mở lại: bảng xếp hạng theo ngay, hàng đợi được báo đúng một lần mỗi lần đổi, ghi ai và lúc nào', async () => {
    const heard: boolean[] = []; t.switches.onChange(open => heard.push(open));
    expect([t.switches.ranked, (await t.call(1, 'GET', '/ranking')).body.open]).toEqual([true, true]);
    expect((await set(false)).body).toEqual({ open: false, locked: false, changed: { by: 'Người 9', at: START } });
    await set(false);
    expect([t.switches.ranked, (await t.call(1, 'GET', '/ranking')).body.open]).toEqual([false, false]);
    // A casual match still counts, and leaves the rating alone.
    expect(t.play('q', [1], [2], { kind: 'quick' })).toBe(true);
    expect(changes(t.store)).toEqual([]);
    t.game.now += 1000; await set(true);
    expect([heard, t.switches.ranked]).toEqual([[false, true], true]);
    expect((await set('off')).status).toBe(400);
  });
  it('F06-04 cặp đánh đơn và đội đôi đang chờ được báo và rời hàng, không mất điểm; đấu thường vẫn có kết quả; mở lại không xếp lại ai', async () => {
    const table = new OnlineTable({}, { rankedOpen: () => t.switches.ranked, record: (result, users) => { table.records.push(result); t.store.finish(result, users.map(u => member(u.id))); }, date: () => START + table.now });
    const CHOICE = { court: 'jerry-outdoor', character: 'kai' } as const;
    // Too far apart to be matched, so both singles stay in the queue.
    const [a, b, c, d] = [1, 2, 3, 4].map(id => Object.assign(new Seat(table, id), { ping: id === 2 ? 900 : 40 }));
    c.session.create({ format: 'doubles', points: 11, ...CHOICE }); await table.until(() => c.room !== null, 5);
    d.session.join(c.room!.code, 'mai'); await table.until(() => d.room !== null, 5);
    d.session.setReady(true); await table.run(.1); c.session.search(true);
    for (const seat of [a, b]) seat.session.quick({ ...CHOICE, ranked: true });
    await table.run(.3);
    expect([a, b, c, d].map(s => s.state.status)).toEqual(['queued', 'queued', 'room', 'room']);
    expect(c.room!.state).toBe('searching');

    await set(false); await table.run(1);
    for (const s of [a, b]) expect(s.state).toMatchObject({ status: 'lobby', problem: 'ranked-off', search: null });
    for (const s of [c, d]) expect(s.state).toMatchObject({ status: 'room', room: { state: 'waiting', stopped: { reason: 'ranked-off' } } });
    a.session.quick({ ...CHOICE, ranked: true }); d.session.setReady(true); await table.run(.1); c.session.search(true); await table.run(.3);
    expect(table.lobby.stats).toMatchObject({ queue: 0, offers: 0 }); expect(table.matches).toEqual([]);
    expect(c.state.problem).toBe('ranked-off');

    for (const seat of [a, b]) seat.session.quick(CHOICE);
    await table.until(() => a.state.status === 'offered' && b.state.status === 'offered', 30);
    a.session.accept(); b.session.accept();
    await table.until(() => table.records.length === 1, 900);
    expect(table.records[0]).toMatchObject({ kind: 'quick', end: 'score' });
    expect(changes(t.store)).toEqual([]);

    await set(true); await table.run(1);
    expect(table.lobby.stats).toMatchObject({ queue: 0, offers: 0 });
    a.session.leave(); await table.run(.2); a.session.quick({ ...CHOICE, ranked: true }); await table.run(.2);
    expect(a.state.status).toBe('queued');
  }, 60_000);
});

describe('quyền', () => {
  it('mọi đường của người vận hành là 404 với người khác, và không đổi gì', async () => {
    t.play('r1', [1], [2]);
    for (const [method, path, body] of [['GET', '/operator/seasons'], ['POST', '/operator/seasons/1/close', { next: 'S2' }], ['GET', '/operator/matches/r1'], ['POST', '/operator/matches/r1/undo', { note: 'x' }],
      ['GET', '/operator/switches'], ['PUT', '/operator/switches/ranked', { open: false }], ['GET', '/operator/metrics']] as [string, string, object?][])
      expect(await t.call(1, method, path, body), path).toEqual({ status: 404, body: { error: 'not-found' } });
    expect((await t.call(OPERATOR, 'GET', '/operator/seasons')).body as SeasonList).toMatchObject({ seasons: [{ open: true }] });
    expect([t.switches.ranked, changes(t.store).length]).toEqual([true, 2]);
    expect(member(1).id).toBe(1);
  });
});
