import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameStore } from '../../server/game/GameStore';
import { matchOutcome, type MatchResult } from '../../src/net/MatchResult';
import { doubles, singles, START, USERS } from './gameServer';

const { a: A, b: B, c: C } = USERS;
let dir: string, file: string, now: number, logged: [string, Record<string, unknown>][], opened: GameStore[];
const open = (path: string | null = file) => {
  const store = new GameStore(path, { now: () => now, log: (event, detail) => logged.push([event, detail]) });
  opened.push(store);
  return store;
};
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'jb-store-')); file = join(dir, 'data', 'game.db'); now = START; logged = []; opened = []; });
afterEach(() => { for (const store of opened) store.close(); rmSync(dir, { recursive: true }); });

const COINS = ['CREATE TABLE coins (id INTEGER PRIMARY KEY, match TEXT NOT NULL, account INTEGER NOT NULL REFERENCES members(id), amount INTEGER NOT NULL, UNIQUE(match, account))'];
/** Pays 10 to every winner. */
const pay = (store: GameStore, name = 'coins') => {
  store.migrate('coins', COINS);
  store.onMatch(name, result => { for (const id of matchOutcome(result).won) store.sql('INSERT INTO coins(match, account, amount) VALUES (?, ?, 10)').run(result.match, id); });
};
/** Leave room for a few more pages only, as on a full disk; `big` then fails and SQLite rolls back by itself. */
const fill = (store: GameStore) => { store.migrate('big', ['CREATE TABLE big (data BLOB)']); store.sql(`PRAGMA max_page_count = ${store.sql('PRAGMA page_count').get()!.page_count + 4}`).get(); };
const big = (store: GameStore) => store.sql('INSERT INTO big VALUES (zeroblob(1000000))').run();
const rows = (store: GameStore) => store.sql<{ match: string; account: number }>('SELECT match, account FROM coins ORDER BY id').all().map(r => [r.match, r.account]);

describe('tệp', () => {
  it('giữ dữ liệu qua khởi động lại, ghi bền, có khóa ngoại, và chỉ chủ tệp đọc được', () => {
    const first = open();
    pay(first); first.finish(singles(), [A, B]); first.close();
    const again = open();
    expect(rows(again)).toEqual([['m1', 1]]);
    const pragma = (name: string) => Object.values(again.sql(`PRAGMA ${name}`).get()!)[0];
    expect([pragma('journal_mode'), pragma('synchronous'), pragma('foreign_keys'), pragma('busy_timeout')]).toEqual(['wal', 2, 1, 2000]);
    expect(statSync(file).mode & 0o077).toBe(0);
    expect(() => again.sql('INSERT INTO coins(match, account, amount) VALUES (?, ?, 1)').run('x', 99)).toThrow(/FOREIGN KEY/);
  });
  it('sao lưu ra tệp mở lại được', () => {
    const store = open();
    pay(store); store.finish(singles(), [A, B]);
    store.backup(join(dir, 'copy.db'));
    expect(rows(open(join(dir, 'copy.db')))).toEqual([['m1', 1]]);
  });
});

describe('migrate', () => {
  it('chạy mỗi bước một lần, và chỉ các bước mới khi thêm bước', () => {
    const steps = ['CREATE TABLE t (n INTEGER)', 'INSERT INTO t VALUES (1)'];
    const first = open(); first.migrate('x', steps); first.migrate('x', steps); first.close();
    const next = open(); next.migrate('x', [...steps, 'INSERT INTO t VALUES (2)']); next.migrate('y', ['INSERT INTO t VALUES (3)']);
    expect(next.sql('SELECT n FROM t').all().map(r => r.n)).toEqual([1, 2, 3]);
  });
  it('một bước lỗi thì không bước nào của tính năng được giữ', () => {
    const store = open();
    expect(() => store.migrate('x', ['CREATE TABLE t (n INTEGER)', 'nonsense'])).toThrow(/syntax/);
    store.migrate('x', ['CREATE TABLE t (n INTEGER)']);
    expect(store.sql('SELECT n FROM t').all()).toEqual([]);
  });
  it('dữ liệu của bản mới hơn thì từ chối mở, nói rõ tính năng nào', () => {
    open().migrate('ranking', ['CREATE TABLE t (n INTEGER)', 'CREATE TABLE u (n INTEGER)']);
    expect(() => open().migrate('ranking', ['CREATE TABLE t (n INTEGER)'])).toThrow(/2 steps of "ranking".*knows 1/);
  });
});

describe('transaction', () => {
  const table = () => { const store = open(null); store.migrate('t', ['CREATE TABLE t (n INTEGER)']); return store; };
  const add = (store: GameStore, n: number) => store.sql('INSERT INTO t VALUES (?)').run(n);
  const seen = (store: GameStore) => store.sql('SELECT n FROM t').all().map(r => r.n);

  it('trả giá trị của hàm; lỗi bất kỳ thì bỏ hết và vẫn dùng tiếp được', () => {
    const store = table();
    expect(store.transaction(() => { add(store, 1); return 'done'; })).toBe('done');
    expect(() => store.transaction(() => { add(store, 2); store.transaction(() => add(store, 3)); throw new Error('late'); })).toThrow('late');
    expect(seen(store)).toEqual([1]);
    store.transaction(() => add(store, 4)); expect(seen(store)).toEqual([1, 4]);
  });
  it('lỗi ở lượt lồng bên trong bỏ cả lượt ngoài, kể cả khi lượt ngoài nuốt lỗi', () => {
    const store = table();
    expect(() => store.transaction(() => { add(store, 1); try { store.transaction(() => { add(store, 2); throw new Error('inner'); }); } catch { /* Swallowed. */ } add(store, 3); })).toThrow('inner');
    expect(seen(store)).toEqual([]);
    store.transaction(() => add(store, 4)); expect(seen(store)).toEqual([4]);
  });
  it('SQLite tự đóng lượt ghi khi đầy đĩa: nuốt lỗi rồi ghi tiếp cũng không để lại gì', () => {
    const store = table();
    fill(store);
    expect(() => store.transaction(() => { add(store, 1); try { big(store); } catch { /* Swallowed. */ } add(store, 2); })).toThrow(/transaction/);
    expect(() => store.transaction(() => { add(store, 1); try { big(store); } catch { /* Swallowed. */ } })).toThrow();
    expect(seen(store)).toEqual([]);
    store.transaction(() => add(store, 4)); expect(seen(store)).toEqual([4]);
  });
  it('từ chối hàm bất đồng bộ, vì nó còn chạy sau khi lượt ghi đã đóng', () => {
    const store = table();
    expect(() => store.transaction(async () => { add(store, 1); throw new Error('unseen'); })).toThrow(/synchronous/);
    expect(seen(store)).toEqual([]);
  });
});

it('thành viên giữ tên thấy lần cuối', () => {
  const store = open(null);
  expect(store.member(1)).toBeNull();
  store.seen(A); store.seen({ id: 1, name: 'Ánh mới' });
  expect(store.member(1)).toEqual({ id: 1, name: 'Ánh mới' });
});

describe('finish', () => {
  it('trận mới gọi mọi hook một lần; cùng mã lần nữa không đổi gì, cả sau khi khởi động lại', () => {
    const store = open(), calls: unknown[] = [];
    pay(store); store.onMatch('watch', (result, detail) => calls.push([result.match, detail]));
    expect(store.finish(singles(), [A, B])).toBe(true);
    expect(store.finish(singles({ won: 'far', winner: 2 }), [A, B])).toBe(false);
    store.close();
    const again = open(); pay(again);
    expect(again.finish(singles(), [A, B])).toBe(false);
    expect(rows(again)).toEqual([['m1', 1]]);
    expect(calls).toEqual([['m1', { players: [{ id: 1, name: 'Ánh' }, { id: 2, name: 'Bình' }], endedAt: START + 240_000 }]]);
    expect(logged).toEqual([]);
  });
  it('trận đôi có bot: bot không tới hook như một tài khoản', () => {
    const store = open(null), seen: number[][] = [];
    pay(store); store.onMatch('watch', (_, { players }) => seen.push(players.map(p => p.id)));
    store.finish(doubles(), [A, B, C, { id: 0, name: 'Máy' }]);
    expect(rows(store)).toEqual([['d1', 1], ['d1', 2]]); expect(seen).toEqual([[1, 2, 3]]); expect(store.member(0)).toBeNull();
  });
  it('một hook lỗi thì không phần nào được ghi; thử lại sau thì đủ và đúng một lần', () => {
    const store = open(null);
    let broken = true;
    pay(store); store.onMatch('quests', () => { if (broken) throw new Error('Ánh 1'); });
    expect(store.finish(singles(), [A, B])).toBe(false);
    expect(rows(store)).toEqual([]); expect(store.member(1)).toBeNull();
    store.retry();
    // Once per match, and nothing about who played.
    expect(logged).toEqual([['match-not-counted', { match: 'm1', hook: 'quests', error: 'Error' }]]);
    broken = false;
    store.retry(); store.retry();
    expect(rows(store)).toEqual([['m1', 1]]);
  });
  it('đĩa đầy và hook nuốt lỗi: thử lại bao nhiêu lần cũng không cộng dồn', () => {
    const store = open(null);
    let full = true;
    store.migrate('balance', ['CREATE TABLE balance (account INTEGER PRIMARY KEY, coins INTEGER NOT NULL)', 'INSERT INTO balance VALUES (1, 0)']);
    fill(store);
    store.onMatch('coins', () => { if (full) try { big(store); } catch { /* Swallowed. */ } store.sql('UPDATE balance SET coins = coins + 10').run(); });
    const coins = () => store.sql('SELECT coins FROM balance').get()!.coins;
    expect(store.finish(singles(), [A, B])).toBe(false); store.retry(); store.retry();
    expect(coins()).toBe(0);
    full = false; store.retry(); store.retry();
    expect(coins()).toBe(10);
  });
  it('hook bất đồng bộ bị từ chối ngay khi đăng ký; hook thường mà trả Promise thì không được gọi lại', async () => {
    const store = open(null), wait = async () => { await null; ran++; };
    let ran = 0;
    expect(() => store.onMatch('late', async () => { await wait(); })).toThrow(/"late".*synchronous/);
    store.onMatch('hidden', () => wait() as unknown as void);
    expect(store.finish(singles(), [A, B])).toBe(false); store.retry(); store.retry();
    await wait();
    expect(ran).toBe(2);
    expect(store.sql('SELECT * FROM matches').all()).toEqual([]);
  });
  it('trận sau kéo trận đang chờ theo, trận cũ trước; một trận hỏng mãi không chặn trận khác', () => {
    const store = open(null), broken = new Set(['m1', 'm2']);
    pay(store); store.onMatch('quests', ({ match }) => { if (broken.has(match)) throw new Error('x'); });
    for (const match of ['m1', 'm2']) store.finish(singles({ match }), [A, B]);
    broken.delete('m1');
    expect(store.finish(singles({ match: 'm3' }), [A, B])).toBe(true);
    expect(rows(store)).toEqual([['m1', 1], ['m3', 1]]);
    expect(store.retry()).toBe(1);
    broken.clear(); expect(store.retry()).toBe(0);
    expect(rows(store)).toHaveLength(3);
  });
  it('không bao giờ ném lỗi cho sảnh, cả khi tệp đã đóng', () => {
    const store = open(null);
    store.onMatch('broken', () => { throw new Error('x'); });
    expect(store.finish(singles(), [A, B])).toBe(false);
    store.close();
    expect(store.finish(singles({ match: 'm2' }), [A, B])).toBe(false);
    expect(logged.map(([event, { match }]) => [event, match])).toEqual([['match-not-counted', 'm1'], ['match-not-counted', 'm2']]);
  });
});

it('trận chờ được tính muộn không trả lại tên cũ', () => {
  const store = open(null);
  let broken = true;
  store.onMatch('x', () => { if (broken) throw new Error('x'); });
  store.finish(singles(), [A, B]); store.seen({ id: 1, name: 'Ánh mới' });
  broken = false; store.retry();
  expect([store.member(1)!.name, store.member(2)!.name]).toEqual(['Ánh mới', 'Bình']);
});

it('khởi động: tính bù trận kết thúc sau khi tạo cơ sở dữ liệu, trận cũ hơn không được gì', () => {
  const at = (match: string, ms: number): { result: MatchResult; players: { id: number; name: string }[] } => ({ result: singles({ match, endedAt: new Date(START + ms).toISOString() }), players: [A, B] });
  const entries = [at('old', -1), at('known', 1000), at('missed', 2000)];
  const first = open(); pay(first); first.finish(entries[1].result, [A, B]); first.close();
  now += 3600_000;
  const again = open(); pay(again); again.catchUp(entries); again.catchUp(entries);
  expect(rows(again)).toEqual([['known', 1], ['missed', 1]]);
  // A name seen since then stays, also when a waiting match goes through late.
  const named = open(null); named.seen({ id: 1, name: 'Ánh mới' }); named.catchUp([at('x', 7200_000)]);
  expect([named.member(1)!.name, named.member(2)!.name]).toEqual(['Ánh mới', 'Bình']);
  // A database made later knows none of them.
  const late = open(null); pay(late); late.catchUp(entries);
  expect(rows(late)).toEqual([]);
});
