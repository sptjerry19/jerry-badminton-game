import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { historyConfig, MatchHistory } from '../../server/MatchHistory';
import { serverConfig, startMatchServer, type MatchServer, type MatchServerOptions } from '../../server/MatchServer';
import type { MatchResult } from '../../src/net/MatchResult';
import type { HistoryPage } from '../../src/online/history';
import { doubles } from './gameServer';
import { OnlineTable, privateMatch } from './onlineTable';

const A = { id: 1, name: 'Ánh', avatar: 'https://a/1.png' }, B = { id: 2, name: 'Bình\n"B"', avatar: null }, C = { id: 3, name: 'Chi', avatar: null };
const BOTH = [A, B];
/** The record of the case: A beats B 11–7, 9 hits, 155 and 141 km/h, 180 s. */
const sample = (change: Partial<MatchResult> = {}): MatchResult => ({
  v: 2, match: 'm1', kind: 'quick', points: 11, court: 'jerry-outdoor', end: 'score', won: 'near', winner: 1, gone: null,
  players: [{ id: 1, seat: 's1', side: 'near', character: 'kai', score: 11, smashKmh: 155 }, { id: 2, seat: 's2', side: 'far', character: 'mai', score: 7, smashKmh: 141 }],
  longestRally: 9, seconds: 180, startedAt: '2026-12-24T10:00:00.000Z', endedAt: '2026-12-24T10:03:00.000Z', ...change,
});
const cancelled = (match: string) => { const r = sample({ match, end: 'service', won: null, winner: null }); r.players[0].score = r.players[1].score = 8; r.players[1].smashKmh = 300; return r; };

let dir: string, file: string, logged: [string, Record<string, unknown>][];
const open = (path: string | null = file) => new MatchHistory(path, (event, detail) => logged.push([event, detail]));
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'jb-history-')); file = join(dir, 'matches.jsonl'); logged = []; });
afterEach(() => rmSync(dir, { recursive: true }));

describe('D06-06 · lịch sử khi lưu kết quả lặp', () => {
  it('gửi hai lần rồi khởi động lại: mỗi người một trận cùng mã, đúng số liệu, thành tích chỉ tăng một lần', () => {
    const first = open();
    first.add(sample(), BOTH); first.add(structuredClone(sample()), BOTH);
    const again = open();
    again.add(sample(), BOTH);
    const shared = { match: 'm1', end: 'score', longestRally: 9, seconds: 180, endedAt: '2026-12-24T10:03:00.000Z' };
    for (const history of [first, again, open()]) {
      expect(history.page(1)).toEqual({ more: false, summary: { played: 1, won: 1, streak: 1, smashKmh: 155 },
        matches: [{ ...shared, outcome: 'won', opponent: { id: 2, name: B.name }, score: [11, 7], smashKmh: 155 }] });
      expect(history.page(2)).toEqual({ more: false, summary: { played: 1, won: 0, streak: 0, smashKmh: 141 },
        matches: [{ ...shared, outcome: 'lost', opponent: { id: 1, name: 'Ánh' }, score: [7, 11], smashKmh: 141 }] });
    }
    expect(readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(1);
    expect(logged).toEqual([]);
  });

  it('cùng mã nhưng khác nội dung: giữ bản đầu, từ chối bản sau và ghi log không có tên', () => {
    const history = open();
    history.add(sample(), BOTH); history.add(sample({ won: 'far', winner: 2 }), BOTH);
    for (const h of [history, open()]) expect(h.page(2).summary).toMatchObject({ played: 1, won: 0 });
    expect(logged).toEqual([['history-conflict', { match: 'm1' }]]);
  });
});

it('D06-05: trận hủy do dịch vụ có trong lịch sử nhưng không đổi trận, thắng, chuỗi, thành tích hay ước lượng trình độ', () => {
  const history = open();
  history.add(sample(), BOTH); history.add(sample({ match: 'm2' }), BOTH);
  const before = [1, 2].map(id => [history.page(id).summary, history.skill(id)]);
  history.add(cancelled('m3'), BOTH);
  for (const h of [history, open()]) {
    expect([1, 2].map(id => [h.page(id).summary, h.skill(id)])).toEqual(before);
    for (const id of [1, 2]) expect(h.page(id).matches[0]).toMatchObject({ match: 'm3', outcome: 'cancelled', end: 'service', score: [8, 8] });
  }
  // The streak goes on across it.
  history.add(sample({ match: 'm4' }), BOTH);
  expect(history.page(1).summary).toMatchObject({ played: 3, won: 3, streak: 3 });
  history.add(sample({ match: 'm5', end: 'left', won: 'far', winner: 2, gone: 1 }), BOTH);
  expect(history.page(1).summary).toMatchObject({ played: 4, won: 3, streak: 0 });
  expect(history.page(2).summary).toMatchObject({ played: 4, won: 1, streak: 1 });
});

it('trận thật từ sảnh: bản ghi đọc lại được sau khi khởi động lại, có tên đối thủ', async () => {
  const history = open();
  for (const fault of [false, true]) {
    const table = new OnlineTable({}, { record: (result, players) => history.add(result, players) }), { a, match } = await privateMatch(table);
    await table.until(() => match.score.near + match.score.far >= 3, 120);
    if (fault) match.step = () => { throw new Error('boom'); }; else a.session.leave();
    await table.run(.2);
  }
  const { summary, matches } = open().page(2);
  expect(summary).toMatchObject({ played: 1, won: 1, streak: 1 });
  expect(matches).toMatchObject([{ outcome: 'cancelled', end: 'service', opponent: { id: 1, name: 'Tên 1' } }, { outcome: 'won', end: 'left', opponent: { id: 1, name: 'Tên 1' } }]);
  expect(logged).toEqual([]);
}, 30_000);

describe('tệp lưu', () => {
  it('dòng cuối bị cắt ngang không làm mất trận trước, trận sau, hay dính vào nhau', () => {
    open().add(sample(), BOTH);
    const line = readFileSync(file, 'utf8').trim();
    // Cut inside a two-byte letter.
    const torn = Buffer.from(line.replaceAll('m1', 'm2'));
    appendFileSync(file, Buffer.concat([Buffer.from('\n'), torn.subarray(0, torn.indexOf(Buffer.from('Á')) + 1)]));
    const history = open();
    expect(logged).toEqual([['history-damaged', { lines: 1 }]]);
    history.add(sample({ match: 'm3' }), BOTH);
    expect(open().page(1).matches.map(m => m.match)).toEqual(['m3', 'm1']);
  });

  it('bỏ qua dòng hỏng ở giữa, nhận cả dòng cuối thiếu dấu xuống dòng', () => {
    const line = (r: MatchResult) => JSON.stringify({ result: r, players: BOTH });
    writeFileSync(file, [line(sample()), 'null', '{"result":{"match":"x"}}', line(sample({ match: 'bad', winner: 9 })), '\0\0', line(sample({ match: 'm2' }))].join('\n'));
    expect(open().page(1).matches.map(m => m.match)).toEqual(['m2', 'm1']);
    expect(logged).toEqual([['history-damaged', { lines: 4 }]]);
  });

  it('không ghi được thì vẫn giữ trong bộ nhớ, và ghi bù khi ghi lại được', () => {
    // The folder of the file is a file, for now.
    const folder = join(dir, 'data'), path = join(folder, 'matches.jsonl'), history = open(path);
    writeFileSync(folder, '');
    history.add(sample(), BOTH);
    expect(history.page(1).summary.played).toBe(1);
    expect(logged).toEqual([['history-write-failed', { unsaved: 1, matches: ['m1'], error: expect.any(String) }]]);
    rmSync(folder);
    history.add(sample({ match: 'm2' }), BOTH);
    expect(open(path).page(1).matches.map(m => m.match)).toEqual(['m2', 'm1']);
  });

  it('flush ghi bù trước khi tắt máy chủ, không cần chờ trận sau', () => {
    const folder = join(dir, 'data'), path = join(folder, 'm.jsonl'), history = open(path);
    writeFileSync(folder, '');
    history.add(sample(), BOTH);
    rmSync(folder);
    history.flush(); history.flush();
    expect(open(path).size).toBe(1);
    expect(readFileSync(path, 'utf8').trim().split('\n')).toHaveLength(1);
  });

  it('không có tệp thì chỉ giữ trong bộ nhớ', () => {
    const history = open(null);
    history.add(sample(), BOTH);
    expect(history.page(2).matches).toHaveLength(1); expect(open(null).size).toBe(0);
  });
});

describe('D08-03 · lỗi lưu và quay lại bản dịch vụ trước', () => {
  /** A beats B 11–9. */
  const close = (match = 'm119') => { const r = sample({ match }); r.players[1].score = 9; return r; };
  const line = (entry: object) => '\n' + JSON.stringify(entry);

  it('bước 1: cảnh báo có mã của từng trận chưa lưu; ghi được nhưng mất phản hồi rồi ghi lại vẫn là một kết quả 11–9', () => {
    const folder = join(dir, 'data'), path = join(folder, 'm.jsonl'), history = open(path);
    writeFileSync(folder, '');
    history.add(close(), BOTH); history.add(sample({ match: 'm2' }), BOTH);
    expect(logged.map(([event, { matches }]) => [event, matches])).toEqual([['history-write-failed', ['m119']], ['history-write-failed', ['m119', 'm2']]]);
    expect(JSON.stringify(logged)).not.toMatch(/Ánh|Bình/);
    // The first line did reach the disk; only the answer was lost.
    rmSync(folder); mkdirSync(folder); writeFileSync(path, line({ result: close(), players: BOTH.map(({ id, name }) => ({ id, name })) }));
    history.add(close(), BOTH); history.flush(); history.flush();
    for (const h of [history, open(path)]) {
      expect(h.page(1).matches.map(m => [m.match, m.score])).toEqual([['m2', [11, 7]], ['m119', [11, 9]]]);
      expect(h.page(2).summary).toMatchObject({ played: 2, won: 0 });
    }
    expect(logged).toHaveLength(2);
  });

  it('bước 1: cảnh báo có giới hạn, nhưng mã của trận nào cũng được ghi ít nhất một lần', () => {
    const history = open(join(file, 'never')), ids = Array.from({ length: historyConfig.loggedIds + 5 }, (_, n) => 'n' + n);
    writeFileSync(file, '');
    for (const match of ids) history.add(sample({ match }), BOTH);
    const lists = logged.map(([, d]) => d.matches as string[]);
    expect(Math.max(...lists.map(l => l.length))).toBe(historyConfig.loggedIds);
    expect(new Set(lists.flat())).toEqual(new Set(ids));
    expect(logged.at(-1)![1].unsaved).toBe(ids.length);
  });

  it('bước 2: trường lạ của bản khác không cản đọc, và dòng cũ giữ nguyên từng byte khi bản này ghi thêm', () => {
    const newer = { v: 9, extra: 1, result: { ...close(), v: 2, mood: 'x', players: close().players.map(p => ({ ...p, stamina: 3 })) }, players: BOTH.map(p => ({ ...p, rank: 7 })) };
    // This one has an ending only a later version knows.
    const before = line(newer) + line({ result: { ...sample({ match: 'later' }), end: 'draw', winner: null }, players: BOTH });
    writeFileSync(file, before);
    const history = open();
    expect(history.page(1)).toEqual((() => { const h = open(null); h.add(close(), BOTH); return h.page(1); })());
    expect(logged).toEqual([['history-damaged', { lines: 1 }]]);
    history.add(close(), BOTH); history.add(sample({ match: 'new' }), BOTH);
    const after = readFileSync(file, 'utf8');
    expect(after.startsWith(before)).toBe(true); expect(after.trim().split('\n')).toHaveLength(3);
    expect(open().page(2).matches.map(m => [m.match, m.score])).toEqual([['new', [7, 11]], ['m119', [9, 11]]]);
  });

  it('bước 2: dòng bản này ghi ra đủ mọi trường mà cách đọc yêu cầu', () => {
    open().add(close(), BOTH);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ result: close(), players: [{ id: 1, name: A.name }, { id: 2, name: B.name }] });
  });
});

it('dòng v1 đã có trên đĩa vẫn đọc được, đủ bên thắng và chỗ đứng', () => {
  // Literally what the server wrote before v2.
  const old = '{"result":{"v":1,"match":"7b0c0f3e-0d9c-4a55-9a60-0a4a5c1f2d11","kind":"private","points":11,"court":"jerry-outdoor","end":"left","winner":2,"gone":1,"players":[{"id":1,"side":"near","character":"kai","score":4,"smashKmh":148.2},{"id":2,"side":"far","character":"mai","score":6,"smashKmh":0}],"longestRally":12,"seconds":95.5,"startedAt":"2026-12-20T10:00:00.000Z","endedAt":"2026-12-20T10:01:40.000Z"},"players":[{"id":1,"name":"Ánh"},{"id":2,"name":"Bình"}]}';
  const cut = old.replace('7b0c', '7b0d').replace('"end":"left","winner":2,"gone":1', '"end":"service","winner":null,"gone":null');
  writeFileSync(file, '\n' + old + '\n' + cut);
  const history = open(), [first, second] = [...history.finished()].map(e => e.result);
  expect(logged).toEqual([]);
  expect(first).toMatchObject({ v: 1, won: 'far', winner: 2, players: [{ id: 1, seat: 's1' }, { id: 2, seat: 's2' }] });
  expect(second).toMatchObject({ won: null, winner: null });
  expect(history.page(2)).toMatchObject({ summary: { played: 1, won: 1, streak: 1 }, matches: [{ outcome: 'cancelled' }, { outcome: 'won', end: 'left', opponent: { id: 1, name: 'Ánh' }, score: [6, 4] }] });
});

describe('trận đôi', () => {
  const FOUR = [A, B, C, { id: 0, name: 'x' }], bot = { id: 0, name: 'Máy' };

  it('mỗi người thấy đồng đội và hai đối thủ; bot không phải tài khoản; đọc lại từ tệp vẫn vậy', () => {
    const first = open();
    first.add(doubles(), FOUR);
    for (const history of [first, open()]) {
      expect(history.page(1)).toEqual({ more: false, summary: { played: 1, won: 1, streak: 1, smashKmh: 150 }, matches: [{ match: 'd1', outcome: 'won', end: 'score',
        partner: { id: 2, name: B.name }, opponents: [{ id: 3, name: 'Chi' }, bot], score: [11, 8], longestRally: 9, smashKmh: 150, seconds: 180, endedAt: doubles().endedAt }] });
      expect(history.page(3)).toMatchObject({ summary: { played: 1, won: 0, smashKmh: 170 }, matches: [{ outcome: 'lost', partner: bot, opponents: [{ id: 1, name: 'Ánh' }, { id: 2, name: B.name }], score: [8, 11] }] });
      expect(history.page(0)).toMatchObject({ summary: { played: 0 }, matches: [] }); expect(history.skill(0)).toBeNull();
      expect(history.endedAt('d1', 3)).toBe(doubles().endedAt); expect(history.endedAt('d1', 0)).toBeNull();
    }
    expect(logged).toEqual([]);
  });
  it('đồng đội rời trận: người ở lại thua nhưng không bị ghi là đã rời', () => {
    const history = open(null);
    history.add(doubles({ end: 'left', won: 'far', gone: 2 }), FOUR);
    const [one, two, three] = [1, 2, 3].map(id => history.page(id).matches[0]);
    expect(one).toMatchObject({ outcome: 'lost', partnerLeft: true }); expect(two).not.toHaveProperty('partnerLeft'); expect(three).toMatchObject({ outcome: 'won' }); expect(three).not.toHaveProperty('partnerLeft');
  });
  it('ước lượng trình độ theo trung bình đội, bot tính như người mới, cả đội đổi như nhau', () => {
    const history = open(null), { startSkill, skillStep } = historyConfig;
    history.add(sample(), BOTH);
    const [a, b] = [1, 2].map(id => history.skill(id)!);
    history.add(doubles({ won: 'far' }), FOUR);
    // 1 and 2 are as strong together as two new players.
    expect(history.skill(1)! - a).toBeCloseTo(-skillStep / 2); expect(history.skill(2)! - b).toBeCloseTo(-skillStep / 2);
    expect(history.skill(3)).toBeCloseTo(startSkill + skillStep / 2);
  });
  it('dòng bốn người không hợp lệ thì bỏ qua', () => {
    const seats = doubles().players, line = (change: Partial<MatchResult>) => JSON.stringify({ result: doubles(change), players: BOTH });
    writeFileSync(file, [line({ players: seats.slice(0, 3) }), line({ players: seats.map(p => ({ ...p, side: 'near' as const })) }), line({ players: seats.map(p => ({ ...p, seat: 's1' as const })) }),
      line({ players: seats.map(p => p.bot ? { ...p, id: 9 } : p) }), line({ players: seats.map(p => p.id === 3 ? { ...p, id: 1 } : p) }), line({ won: null }), line({ end: 'service' })].join('\n'));
    expect(open().size).toBe(0); expect(logged).toEqual([['history-damaged', { lines: 7 }]]);
  });
});

it('ước lượng trình độ: Elo từ các trận được tính', () => {
  const history = open(), { startSkill, skillStep } = historyConfig;
  history.add(cancelled('m0'), BOTH);
  expect(history.skill(1)).toBeNull();
  history.add(sample(), BOTH);
  expect([history.skill(1), history.skill(2), history.skill(3)]).toEqual([startSkill + skillStep / 2, startSkill - skillStep / 2, null]);
  // An upset moves more than an expected win.
  history.add(sample({ match: 'm2' }), BOTH);
  const expected = history.skill(1)! - startSkill - skillStep / 2;
  expect(expected).toBeGreaterThan(0); expect(expected).toBeLessThan(skillStep / 2);
  expect(history.skill(1)! + history.skill(2)!).toBeCloseTo(2 * startSkill);
});

describe('GET /badminton/matches', () => {
  let server: MatchServer | undefined, history: MatchHistory;
  const users = { a: A, b: B, c: C };
  const start = async (options: Partial<MatchServerOptions> = {}) => { server = await startMatchServer({ port: 0, host: '127.0.0.1', history,
    authenticate: async t => t === 'down' ? { error: 'auth-unavailable' } : t in users ? { user: users[t as keyof typeof users] } : { error: 'auth' },
    createMatch: () => new Promise(() => {}), ...options }); };
  const ask = (token: string | null, query = '', init: RequestInit = {}) => fetch(`http://127.0.0.1:${server!.port}/badminton/matches${query}`,
    { ...init, headers: { ...(token !== null && { authorization: 'Bearer ' + token }), ...init.headers } });
  const page = async (token: string, query = '') => await (await ask(token, query)).json() as HistoryPage;
  beforeEach(() => { history = open(null); });
  afterEach(async () => { await server?.close(); server = undefined; });

  it('chỉ trả trận của người gọi, không lưu đệm, không mở CORS, không lộ trình độ', async () => {
    history.add(sample(), BOTH); history.add(sample({ match: 'm2', players: [{ ...sample().players[0], id: 3 }, sample().players[1]], winner: 3 }), [C, B]);
    await start();
    const response = await ask('a'), text = await response.text();
    expect([response.status, response.headers.get('cache-control'), response.headers.get('access-control-allow-origin')]).toEqual([200, 'no-store', null]);
    expect(JSON.parse(text)).toEqual(history.page(1)); expect(text).not.toMatch(/skill|avatar|a\/1\.png/);
    expect((await page('a')).matches.map(m => m.match)).toEqual(['m1']);
    expect((await page('b')).matches.map(m => m.match)).toEqual(['m2', 'm1']);
    expect((await page('c')).matches.map(m => m.match)).toEqual(['m2']);
    // Another account's match is no way in.
    expect(await page('a', '?before=m2')).toMatchObject({ matches: [], more: false });
  });

  it('từ chối đúng mã lỗi', async () => {
    await start({ origins: ['https://jbam.test'] });
    expect([(await ask(null)).status, (await ask('wrong')).status, (await ask('a b')).status, (await ask('down')).status]).toEqual([401, 401, 401, 503]);
    for (const method of ['POST', 'DELETE', 'OPTIONS']) expect((await ask('a', '', { method })).status).toBe(405);
    expect((await ask('a')).status).toBe(200);
    expect((await ask('a', '', { headers: { origin: 'https://jbam.test' } })).status).toBe(200);
    expect((await ask('a', '', { headers: { origin: 'https://evil.test' } })).status).toBe(403);
  });

  it('chia trang và giới hạn số trận mỗi lần', async () => {
    const { pageSize, maxPageSize } = historyConfig, ids = Array.from({ length: maxPageSize + 5 }, (_, n) => 'n' + n);
    for (const match of ids) history.add(sample({ match }), BOTH);
    ids.reverse();
    await start();
    const got = async (query: string) => { const p = await page('a', query); return [p.matches.map(m => m.match), p.more]; };
    expect(await got('')).toEqual([ids.slice(0, pageSize), true]);
    expect(await got(`?limit=3&before=${ids[1]}`)).toEqual([ids.slice(2, 5), true]);
    expect(await got(`?limit=2&before=${ids.at(-3)}`)).toEqual([ids.slice(-2), false]);
    for (const limit of ['1000', 'Infinity']) expect(await got('?limit=' + limit)).toEqual([ids.slice(0, maxPageSize), true]);
    for (const limit of ['0', '-5', '1.9']) expect(await got('?limit=' + limit)).toEqual([[ids[0]], true]);
    for (const limit of ['', 'x']) expect(await got('?limit=' + limit)).toEqual([ids.slice(0, pageSize), true]);
    expect((await page('a', '?limit=1')).summary.played).toBe(ids.length);
  });

  it('chỉ hỏi Jbam một số lượt cùng lúc, và mở lại khi xong', async () => {
    const waiting: (() => void)[] = [];
    await start({ authenticate: () => new Promise((_, reject) => waiting.push(() => reject(new Error('down')))) });
    const held = Array.from({ length: serverConfig.maxPendingHistory }, (_, n) => ask('a' + n, '', { headers: { 'x-forwarded-for': '198.51.100.' + n } }));
    await expect.poll(() => waiting.length).toBe(serverConfig.maxPendingHistory);
    expect((await ask('a')).status).toBe(503); expect(waiting).toHaveLength(serverConfig.maxPendingHistory);
    for (const end of waiting.splice(0)) end();
    expect((await Promise.all(held)).every(r => r.status === 503)).toBe(true);
    const next = ask('a');
    await expect.poll(() => waiting.length).toBe(1);
    waiting[0](); await next;
  });
});
