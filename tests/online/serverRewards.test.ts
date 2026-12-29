import { createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportConfig, RewardReporter } from '../../server/RewardReporter';
import type { MatchResult } from '../../src/net/MatchResult';

const KEY = 'test key';
const result = (match: string, change: Partial<MatchResult> = {}): MatchResult => ({
  v: 2, match, kind: 'quick', points: 11, court: 'jerry-outdoor', end: 'score', won: 'near', winner: 1, gone: null,
  players: [{ id: 1, seat: 's1', side: 'near', character: 'kai', score: 11, smashKmh: 155 }, { id: 2, seat: 's2', side: 'far', character: 'mai', score: 7, smashKmh: 141 }],
  longestRally: 9, seconds: 180, startedAt: '2026-12-24T10:00:00.000Z', endedAt: '2026-12-24T10:03:00.000Z', ...change,
});

let dir: string, file: string, logged: [string, Record<string, unknown>][];
/** Jbam, reduced to what the reporter sees: `status` answers every report but those in `broken`, which have their own; 0 is no connection. */
function jbam(status = 200) {
  const got: { url: string; match: string; signed: boolean }[] = [], bodies: MatchResult[] = [];
  const broken: Record<string, number> = {};
  const service = { status, broken, got, bodies, request: vi.fn(async (url: string, init: RequestInit) => {
    const body = String(init.body), signature = new Headers(init.headers).get('x-badminton-signature');
    const { match } = JSON.parse(body), status = broken[match] ?? service.status;
    if (!status) throw new TypeError('fetch failed');
    bodies.push(JSON.parse(body)); got.push({ url, match, signed: signature === createHmac('sha256', KEY).update(body).digest('hex') });
    return new Response('{}', { status });
  }) };
  return service;
}
const reporter = (service: ReturnType<typeof jbam>, path: string | null = file, v2 = false) =>
  new RewardReporter({ v2, apiUrl: 'http://api/api/', key: KEY, file: path, request: service.request as never, log: (event, detail) => logged.push([event, detail]) });
const settle = () => vi.advanceTimersByTimeAsync(0);
beforeEach(() => { vi.useFakeTimers(); dir = mkdtempSync(join(tmpdir(), 'jb-rewards-')); file = join(dir, 'data', 'rewards.json'); logged = []; });
afterEach(() => { vi.useRealTimers(); rmSync(dir, { recursive: true }); });

describe('F04-05 · báo trận đã xong cho Jbam', () => {
  it('ký từng báo cáo, gửi một lần, và không gửi trận bị hủy', async () => {
    const service = jbam(), r = reporter(service);
    r.add(result('m1')); r.add(result('m2', { end: 'service', winner: null })); r.add(result('m3', { end: 'left', gone: 2 }));
    await settle();
    expect(service.got).toEqual(['m1', 'm3'].map(match => ({ url: 'http://api/api/badminton/match-reports', match, signed: true })));
    await vi.advanceTimersByTimeAsync(reportConfig.maxRetryMs);
    expect(service.got).toHaveLength(2);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual([]);
    expect(logged).toEqual([]);
  });

  it('gửi đúng dạng 1 mà Jbam đang nhận, và chưa gửi trận đôi', async () => {
    const service = jbam(), r = reporter(service), single = result('m1'), [near, far] = single.players;
    r.add(single); r.add(result('m2', { winner: null, players: [near, { ...far, id: 3 }, { ...near, id: 4 }, far] })); await settle();
    const player = { id: 1, side: 'near', character: 'kai', score: 11, smashKmh: 155 };
    expect(service.bodies).toEqual([{ v: 1, match: 'm1', kind: 'quick', points: 11, court: 'jerry-outdoor', end: 'score', winner: 1, gone: null,
      players: [player, { id: 2, side: 'far', character: 'mai', score: 7, smashKmh: 141 }], longestRally: 9, seconds: 180, startedAt: single.startedAt, endedAt: single.endedAt }]);
    expect(logged).toEqual([['report-left-out', { match: 'm2' }]]);
  });

  it('khi Jbam đọc được dạng 2 thì gửi nguyên bản ghi, cả trận đôi có Máy lẫn loại trận', async () => {
    const service = jbam(), r = reporter(service, file, true), single = result('m1', { kind: 'ranked' }), [near, far] = single.players;
    const doubles = result('m2', { kind: 'tournament', event: 'tournament:3:1', winner: null, players: [near, { ...near, id: 3, seat: 's2' }, { ...far, seat: 's3' }, { ...far, id: 0, seat: 's4', bot: true }] });
    r.add(single); r.add(doubles); r.add(result('m3', { end: 'service', winner: null, won: null })); await settle();
    expect(service.bodies).toEqual([single, doubles]);
    expect(logged).toEqual([]);
  });

  it('F02: trận đơn xếp hạng được báo là quick vì Jbam chỉ biết hai loại; bản chờ gửi vẫn ghi ranked', async () => {
    const service = jbam(0), r = reporter(service);
    r.add(result('m1', { kind: 'ranked', points: 21 })); await settle();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject([{ kind: 'ranked' }]);
    service.status = 200; await vi.advanceTimersByTimeAsync(reportConfig.retryMs);
    expect(service.bodies).toMatchObject([{ v: 1, match: 'm1', kind: 'quick', points: 21 }]);
  });

  it('Jbam lỗi thì thử lại thưa dần, lần lượt từng trận, cho tới khi nhận mỗi trận một lần', async () => {
    const service = jbam(0), r = reporter(service);
    r.add(result('m1')); await settle();
    r.add(result('m2')); await settle();
    service.status = 500; await vi.advanceTimersByTimeAsync(reportConfig.retryMs * 20);
    const tries = service.request.mock.calls.length;
    expect(tries).toBeGreaterThan(4); expect(tries).toBeLessThan(8);
    expect(new Set(service.got.map(({ match }) => match))).toEqual(new Set(['m1', 'm2']));
    service.status = 200; service.got.length = 0;
    await vi.advanceTimersByTimeAsync(reportConfig.maxRetryMs);
    expect(service.got.map(({ match }) => match).sort()).toEqual(['m1', 'm2']);
    expect(logged[0]).toEqual(['report-failed', { match: 'm1', waiting: 1, error: 'TypeError: fetch failed' }]);
  });

  it.each([400, 500, 0])('một trận mà Jbam luôn trả lỗi (%i) không chặn các trận khác, và vẫn được giữ để gửi lại', async status => {
    const service = jbam(), r = reporter(service), taken = () => service.got.map(({ match }) => match).filter(match => match !== 'bad');
    service.broken.bad = status;
    r.add(result('bad')); r.add(result('m1')); r.add(result('m2')); await settle();
    await vi.advanceTimersByTimeAsync(reportConfig.retryMs);
    expect(taken()).toEqual(['m1', 'm2']);
    // Alone it is tried ever more rarely; a new match does not wait for that.
    await vi.advanceTimersByTimeAsync(reportConfig.maxRetryMs * 4);
    r.add(result('m3')); await settle();
    expect(taken()).toEqual(['m1', 'm2', 'm3']);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject([{ match: 'bad' }]);
    delete service.broken.bad; service.got.length = 0;
    await vi.advanceTimersByTimeAsync(reportConfig.maxRetryMs);
    expect(service.got.map(({ match }) => match)).toEqual(['bad']);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual([]);
  });

  it('khởi động lại máy chủ trận thì gửi tiếp trận chưa được nhận', async () => {
    const down = jbam(0), before = reporter(down);
    before.add(result('m1')); await settle();
    before.close(); down.status = 200; await vi.advanceTimersByTimeAsync(reportConfig.maxRetryMs);
    expect(down.got).toEqual([]);
    const up = jbam(); reporter(up); await settle();
    expect(up.got).toMatchObject([{ match: 'm1', signed: true }]);
    const later = jbam(); reporter(later); await settle();
    expect(later.got).toEqual([]);
  });

  it('báo cáo bị Jbam chê sai dạng được bỏ qua và ghi log, không chặn trận sau', async () => {
    const service = jbam(422), r = reporter(service);
    r.add(result('m1')); await settle();
    service.status = 200; r.add(result('m2')); await settle();
    expect(service.got.map(({ match }) => match)).toEqual(['m1', 'm2']);
    expect(logged).toEqual([['report-refused', { match: 'm1' }]]);
  });

  it('sai khóa hoặc Jbam chưa có địa chỉ này thì vẫn giữ lại để gửi sau', async () => {
    const service = jbam(403), r = reporter(service, null);
    r.add(result('m1')); await settle();
    service.status = 404; await vi.advanceTimersByTimeAsync(reportConfig.retryMs);
    service.status = 200; await vi.advanceTimersByTimeAsync(reportConfig.retryMs * 2);
    expect(service.got).toHaveLength(3);
    expect(logged.map(([, detail]) => detail.error)).toEqual(['HTTP 403', 'HTTP 404']);
  });

  it('tệp chờ hỏng hoặc không ghi được không làm dừng máy chủ', async () => {
    writeFileSync(join(dir, 'data'), '');
    const service = jbam(), r = reporter(service);
    r.add(result('m1')); await settle();
    expect(service.got).toHaveLength(1);
    expect(logged.map(([event]) => event)).toContain('report-queue-failed');
    const broken = join(dir, 'broken.json'); writeFileSync(broken, '[{"match"');
    reporter(service, broken).add(result('m2')); await settle();
    expect(service.got.at(-1)!.match).toBe('m2');
  });
});
