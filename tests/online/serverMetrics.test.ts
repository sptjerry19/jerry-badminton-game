import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { watched } from '../../server/game/Metrics';
import { FrameSample } from '../../src/operator/FrameSample';
import type { MetricPage } from '../../src/operator/OperatorApi';
import { match } from './rankedServer';
import { OPERATOR, seasonServer, type SeasonServer } from './seasonServer';

let t: SeasonServer;
beforeEach(async () => { t = await seasonServer(); });
afterEach(() => t.stop());

const page = async (query = ''): Promise<MetricPage> => (await t.call(OPERATOR, 'GET', '/operator/metrics' + query)).body;
const row = (p: MetricPage, kind: string) => p.rows.find(r => r.kind === kind)!;
const counts = (p: MetricPage) => Object.fromEntries(p.rows.map(r => [r.kind, r.count]));

describe('F06-05 số liệu vận hành', () => {
  it('F06-05 2 bỏ trận, 1 báo cáo, 1 cảnh báo điểm, 1 lỗi máy chủ, ID lặp không đếm thêm; trung vị 20 giây và 45 FPS; lọc theo mùa', async () => {
    await t.close(1, 'Thử F06-05');
    const at = () => new Date(t.game.now).toISOString();
    const printed: [string, Record<string, unknown>][] = [];
    const log = watched((event, detail = {}) => { printed.push([event, detail]); }, () => t.metrics, () => t.game.now);

    // Two matches somebody walked out of; the first one comes in again.
    const quit = match('quit-1', [1], [2], { kind: 'quick', end: 'left', gone: 2, startedAt: at(), endedAt: at() });
    t.finish(quit); t.finish(quit);
    t.play('quit-2', [3], [4], { kind: 'quick', end: 'timeout', gone: 4 });
    expect(t.metrics.record({ id: 'quit-1', kind: 'abandoned', at: t.game.now })).toBe(false);
    // Five ranked wins over the same opponent on one day.
    for (let n = 1; n <= 5; n++) t.play('win-' + n, [5], [6]);
    // A complaint about a message.
    const club = (await t.call(1, 'POST', '/clubs', { name: 'Đội Thử' })).body.club.id;
    await t.call(2, 'PUT', `/clubs/${club}/request`); await t.call(1, 'PUT', `/clubs/${club}/members/2`);
    await t.call(1, 'POST', `/channels/${club}/messages`, { client: 'client-1', text: 'xin chào' });
    expect((await t.call(2, 'POST', `/channels/${club}/messages/1/reports`, { reason: 'spam' })).status).toBe(200);
    log('api-failed', { route: 'GET /x', error: 'disk' });
    for (const seconds of [10, 20, 30]) log('waited', { ms: seconds * 1000 });
    for (const [id, fps] of [[1, 30], [2, 45], [3, 60]]) {
      const own = id < 3 ? 'quit-1' : 'quit-2';
      expect((await t.call(id, 'POST', '/metrics/frames', { match: own, fps, device: 'phone' })).status).toBe(200);
      // Sent again: the same sample.
      await t.call(id, 'POST', '/metrics/frames', { match: own, fps: 1, device: 'phone' });
    }

    const trial = await page('?season=2&minutes=5');
    expect(counts(trial)).toEqual({ abandoned: 2, complaint: 1, suspicious: 1, 'server-error': 1, wait: 3, fps: 3 });
    expect([row(trial, 'wait').median, row(trial, 'fps').median]).toEqual([20, 45]);
    // Every number leads to where it comes from.
    expect(row(trial, 'abandoned').sources.map(s => s.id).sort()).toEqual(['quit-1', 'quit-2']);
    expect(row(trial, 'suspicious').sources[0].id).toBe('win-5');
    expect(row(trial, 'server-error').sources[0].id).toBe(printed.find(([event]) => event === 'api-failed')![1].source);
    expect(row(trial, 'wait').sources.map(s => s.id).sort()).toEqual(printed.filter(([event]) => event === 'waited').map(([, d]) => d.source).sort());

    const other = await page('?season=1&minutes=5');
    expect(Object.values(counts(other))).toEqual([0, 0, 0, 0, 0, 0]);
    expect([row(other, 'wait').median, row(other, 'fps').median]).toEqual([null, null]);
    t.game.now += 6 * 60_000;
    expect(Object.values(counts(await page('?season=2&minutes=5')))).toEqual([0, 0, 0, 0, 0, 0]);
    expect(counts(await page('?season=2')).wait).toBe(3);
  });

  it('F06-05 khung hình: lấy trung vị theo giây, gửi một lần, lỗi mạng không lọt ra ngoài', async () => {
    const sample = new FrameSample(), sent: unknown[] = [];
    const api = { post: async <T>(_: string, body?: object) => { sent.push(body); throw new Error('network'); return undefined as T; } };
    for (let second = 0; second < 12; second++) for (let n = 0; n < 45; n++) sample.frame(1 / 45);
    await sample.send(api, 'm1', 'desktop'); await sample.send(api, 'm1', 'desktop');
    expect(sent).toEqual([{ match: 'm1', fps: 45, device: 'desktop' }]);
    for (let n = 0; n < 900; n++) sample.frame(1 / 60);
    sample.reset();
    await sample.send(api, 'm2', 'desktop');
    expect(sent).toHaveLength(1);
  });
});
