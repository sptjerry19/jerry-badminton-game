import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MatchHistory } from '../../server/MatchHistory';
import { startMatchServer, type MatchServer } from '../../server/MatchServer';
import { ReplayStore, replayStoreConfig } from '../../server/ReplayStore';
import type { MatchResult } from '../../src/net/MatchResult';
import type { HistoryPage } from '../../src/online/history';
import { readReplay } from '../../src/replay/Replay';
import { OnlineTable, privateMatch } from './onlineTable';

const A = { id: 1, name: 'Ánh', avatar: 'https://a/1.png' }, B = { id: 2, name: 'Bình', avatar: null }, C = { id: 3, name: 'Chi', avatar: null };
const HOUR = 3600_000, NOON = Date.UTC(2026, 11, 24, 12), DAY = 24 * HOUR;
const R = '11111111-2222-4333-8444-555555555555', OTHER = '99999999-2222-4333-8444-555555555555';
/** A match that ended so that its recording expires at 12:00 UTC. */
const result = (match = R, endedAt = NOON - replayStoreConfig.keepDays * DAY): MatchResult => ({
  v: 2, match, kind: 'quick', points: 11, court: 'jerry-outdoor', end: 'score', won: 'near', winner: 1, gone: null,
  players: [{ id: 1, seat: 's1', side: 'near', character: 'kai', score: 11, smashKmh: 155 }, { id: 2, seat: 's2', side: 'far', character: 'mai', score: 7, smashKmh: 141 }],
  longestRally: 9, seconds: 180, startedAt: new Date(endedAt - HOUR).toISOString(), endedAt: new Date(endedAt).toISOString(),
});

let dir: string, now: number, logged: [string, Record<string, unknown>][];
const open = (path = dir) => new ReplayStore(path, { now: () => now, log: (event, detail) => logged.push([event, detail]) });
beforeEach(() => { dir = join(mkdtempSync(join(tmpdir(), 'jb-replays-')), 'replays'); now = NOON - 60_000; logged = []; });
afterEach(() => rmSync(join(dir, '..'), { recursive: true }));

describe('G02-03 · quyền xem và hạn lưu', () => {
  let server: MatchServer | undefined;
  const start = async (replays: ReplayStore, history = new MatchHistory(null)) => {
    history.add(result(), [A, B]); history.add({ ...result(OTHER), winner: 3, players: [{ ...result().players[0], id: 3 }, result().players[1]] }, [C, B]);
    server = await startMatchServer({ port: 0, host: '127.0.0.1', history, replays, origins: ['https://jbam.test'], createMatch: () => new Promise(() => {}),
      authenticate: async t => t === 'down' ? { error: 'auth-unavailable' } : t in users ? { user: users[t as keyof typeof users] } : { error: 'auth' } });
  };
  const users = { a: A, b: B, c: C };
  const ask = (token: string | null, match = R, init: RequestInit = {}) => fetch(`http://127.0.0.1:${server!.port}/badminton/replays?match=${encodeURIComponent(match)}`,
    { ...init, headers: { ...(token !== null && { authorization: 'Bearer ' + token }), ...init.headers } });
  const listed = async (token: string) => (await (await fetch(`http://127.0.0.1:${server!.port}/badminton/matches`, { headers: { authorization: 'Bearer ' + token } })).json() as HistoryPage).matches.map(m => m.replay);
  afterEach(async () => { await server?.close(); server = undefined; });

  it('11:59 người chơi xem được, người ngoài không nhận nội dung; 12:00 hết hạn và không trả dữ liệu', async () => {
    const replays = open();
    now = Date.parse(result().endedAt); replays.add(R, '{"v":1,"secret":"content"}'); await replays.flush();
    now = NOON - 60_000;
    await start(replays);
    for (const token of ['a', 'b']) {
      const response = await ask(token);
      expect([response.status, response.headers.get('cache-control'), response.headers.get('access-control-allow-origin')]).toEqual([200, 'no-store', null]);
      expect(await response.json()).toEqual({ v: 1, secret: 'content' });
    }
    // An outsider learns nothing, not even that there is such a match.
    const outsider = await ask('c'), unknown = await ask('c', '00000000-0000-4000-8000-000000000000');
    expect([outsider.status, unknown.status]).toEqual([404, 404]); expect(await outsider.text()).toBe(await unknown.text());
    expect(await listed('a')).toEqual([new Date(NOON).toISOString()]);
    expect(await listed('b')).toEqual([undefined, new Date(NOON).toISOString()]);
    now = NOON;
    const late = await ask('a');
    expect(late.status).toBe(410); expect(await late.text()).not.toContain('content');
    expect((await ask('c')).status).toBe(404);
    expect(await listed('a')).toEqual([undefined]);
    // The file goes as well, and the match itself stays in the history.
    replays.sweep(); await replays.flush();
    expect(readdirSync(dir)).toEqual([]); expect((await ask('a')).status).toBe(410);
  });

  it('từ chối đúng mã lỗi, và mã trận không dẫn ra khỏi thư mục', async () => {
    const replays = open();
    writeFileSync(join(dir, '..', 'matches.jsonl'), 'x');
    await start(replays);
    expect([(await ask(null)).status, (await ask('wrong')).status, (await ask('down')).status]).toEqual([401, 401, 503]);
    expect((await ask('a', R, { method: 'DELETE' })).status).toBe(405);
    expect((await ask('a', R, { headers: { origin: 'https://evil.test' } })).status).toBe(403);
    // Never recorded, or lost.
    expect((await ask('a')).status).toBe(404);
    for (const id of ['../matches.jsonl', '', '..', R + '/..', R.toUpperCase()]) expect((await ask('a', id)).status).toBe(404);
  });
});

describe('kho bản ghi', () => {
  it('đọc lại sau khi khởi động lại, không ghi đè bản đã có, bỏ qua tệp lạ', async () => {
    const first = open();
    first.add(R, 'one'); await first.flush(); first.add(R, 'two'); await first.flush();
    writeFileSync(join(dir, 'note.txt'), 'x');
    const again = open();
    expect(again.has(R)).toBe(true); expect(gunzipSync((await again.read(R))!).toString()).toBe('one');
    again.add(R, 'three'); await again.flush();
    expect(gunzipSync((await open().read(R))!).toString()).toBe('one');
    expect(existsSync(join(dir, 'note.txt'))).toBe(true);
    expect(await again.read(OTHER)).toBeNull();
  });
  it('giữ có hạn: quá hạn thì xóa tệp khi mở lại, quá số lượng thì bỏ bản cũ nhất', async () => {
    now = Date.now();
    const store = open(), ids = Array.from({ length: replayStoreConfig.maxFiles + 2 }, (_, n) => R.slice(0, -4) + String(n).padStart(4, '0'));
    for (const id of ids) store.add(id, 'x');
    await store.flush();
    expect(readdirSync(dir)).toHaveLength(replayStoreConfig.maxFiles);
    expect([store.has(ids[0]!), store.has(ids[1]!), store.has(ids[2]!), store.has(ids.at(-1)!)]).toEqual([false, false, true, true]);
    now += replayStoreConfig.keepDays * DAY + HOUR;
    const late = open(); await late.flush();
    expect(readdirSync(dir)).toEqual([]);
  }, 30_000);
  it('dọn phần ghi dở khi mở lại', async () => {
    const first = open(); first.add(R, 'one'); await first.flush();
    writeFileSync(join(dir, OTHER + '.json.gz.part'), 'cut');
    const again = open(); await again.flush();
    expect(readdirSync(dir)).toEqual([R + '.json.gz']);
  });
  it('đĩa lỗi thì chỉ ghi log, không ném ra trận đấu', async () => {
    const file = join(dir, '..', 'file'); writeFileSync(file, '');
    const store = open(join(file, 'replays'));
    store.add(R, 'x'); await store.flush();
    expect(store.has(R)).toBe(false); expect(logged.map(([event]) => event)).toContain('replay-write-failed');
    expect(readFileSync(file, 'utf8')).toBe('');
  });
});

it('trận chưa ai đánh quả nào thì không để lại bản ghi', async () => {
  const kept: (string | undefined)[] = [], table = new OnlineTable({}, { record: (_r, _players, text) => kept.push(text) });
  const { a } = await privateMatch(table);
  a.session.leave(); await table.run(.2);
  expect(kept).toEqual([undefined]);
});

it('G02-01, G02-03: trận online thật để lại bản ghi đúng tỷ số, không chứa chat, mã phòng, tài khoản hay ảnh', async () => {
  const kept: { result: MatchResult; text: string }[] = [];
  const table = new OnlineTable({}, { record: (r, _players, text) => kept.push({ result: r, text: text! }) });
  const { a, b, match } = await privateMatch(table), code = a.room!.code;
  // The match server knows phrases only; text that got onto the wire anyway goes nowhere.
  a.session.chat('gg'); a.wire.send(JSON.stringify({ type: 'chat', phrase: 'QA-PRIVATE-712' }));
  await table.until(() => match.score.near + match.score.far >= 4, 120);
  expect(b.heard.length).toBeGreaterThan(0);
  // In the very tick that brought the point.
  a.session.leave(); await table.run(.2);
  expect(kept).toHaveLength(1);
  const { result: record, text } = kept[0]!, replay = readReplay(JSON.parse(text));
  expect(replay.score).toEqual(Object.fromEntries(record.players.map(p => [p.side, p.score])));
  expect(replay.head).toMatchObject({ match: record.match, points: 11, court: 'jerry-outdoor', seats: [
    { id: 's1', side: 'near', character: record.players.find(p => p.side === 'near')!.character, name: 'Tên 1' }, { id: 's2', side: 'far', name: 'Tên 2' }] });
  expect(Object.keys(replay.head.seats[0]!).sort()).toEqual(['character', 'id', 'name', 'side', 'team']);
  expect(replay.longest?.hits).toBe(record.longestRally);
  expect(text).not.toMatch(/QA-PRIVATE-712|chat|phrase|"gg"|user-|avatar|account/); expect(text).not.toContain(code);
}, 60_000);
