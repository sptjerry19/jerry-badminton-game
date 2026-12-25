import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameStore } from '../../server/game/GameStore';
import { Gifts } from '../../server/game/Gifts';
import { giftConfig, GiftReporter } from '../../server/GiftReporter';
import { reportConfig } from '../../server/RewardReporter';

let now = 1000, store: GameStore, gifts: Gifts, sender: GiftReporter | undefined;
let answers: Record<string, number>, got: { url: string; id: string; signed: boolean }[];
const logged: string[] = [];
const request = async (url: unknown, init?: RequestInit) => {
  const body = String(init!.body), sent = (JSON.parse(body) as { id: string }).id;
  // Every id begins with the code of its database.
  expect(sent.startsWith(gifts.source + ':')).toBe(true);
  const id = sent.slice(gifts.source.length + 1);
  got.push({ url: String(url), id, signed: new Headers(init!.headers).get('x-badminton-signature') === createHmac('sha256', 'secret').update(body).digest('hex') });
  return new Response('{}', { status: answers[id] ?? 200 });
};
const start = () => sender = new GiftReporter({ apiUrl: 'http://api/api/', key: 'secret', gifts, request: request as typeof fetch, log: event => { logged.push(event); } });
const send = (account: number, key: string, coins = 100, until = 1e12) => { now++; return gifts.send(account, key, { title: 'Thưởng', text: 'Chúc mừng', coins, until }); };
const run = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const ids = () => got.map(g => g.id);

beforeEach(() => {
  vi.useFakeTimers();
  now = 1000; answers = {}; got = []; logged.length = 0;
  store = new GameStore(null); gifts = new Gifts(store, { now: () => now });
  for (const id of [1, 2, 3]) store.seen({ id, name: 'x' });
});
afterEach(() => { sender?.close(); store.close(); vi.useRealTimers(); });

describe('F06-01 chuyển phần thưởng cho Jbam', () => {
  it('F06-01 ký như báo cáo trận, mỗi phần một mã cố định, gửi xong không gửi lại, kể cả sau khi khởi động lại', async () => {
    send(1, 'season:1:singles'); send(2, 'season:1:singles'); start(); await run();
    expect(got).toEqual(['1:season:1:singles', '2:season:1:singles'].map(id => ({ url: 'http://api/api/badminton/gifts', id, signed: true })));
    sender!.close(); start(); await run(giftConfig.pollMs);
    expect(got).toHaveLength(2);
    // One earned later goes out at the next look.
    send(3, 'tournament:1:won'); await run(giftConfig.pollMs);
    expect(ids().at(-1)).toBe('3:tournament:1:won');
    expect(gifts.counts()).toEqual({ waiting: 0, refused: 0 });
  });
  it('Jbam ngừng: giữ lại, thử lại chậm dần; phần luôn lỗi xếp xuống cuối, phần bị từ chối không chặn ai', async () => {
    send(1, 'a'); send(2, 'b'); send(3, 'c');
    answers = { '1:a': 500, '2:b': 422 };
    start(); await run();
    expect(ids()).toEqual(['1:a']);
    await run(reportConfig.retryMs);
    expect(ids()).toEqual(['1:a', '2:b', '3:c', '1:a']);
    expect(gifts.counts()).toEqual({ waiting: 1, refused: 1 });
    expect(logged).toContain('gift-refused');
    await run(reportConfig.retryMs);
    expect(ids()).toHaveLength(5);
    // Twice as long after the second failure in a row.
    await run(reportConfig.retryMs);
    expect(ids()).toHaveLength(5);
    answers = {}; await run(reportConfig.retryMs);
    expect(ids().at(-1)).toBe('1:a');
    expect(gifts.counts()).toEqual({ waiting: 0, refused: 1 });
  });
  it('cơ sở dữ liệu làm lại từ đầu có mã khác, mở lại cùng cơ sở dữ liệu thì giữ mã', () => {
    const fresh = new GameStore(null);
    try { expect(gifts.source).toMatch(/^[0-9a-f]{8}$/); expect(new Gifts(fresh).source).not.toBe(gifts.source); expect(new Gifts(store).source).toBe(gifts.source); } finally { fresh.close(); }
  });
  it('thư không có xu đã quá hạn thì thôi; phần có xu vẫn gửi', async () => {
    send(1, 'note', 0, 10); send(2, 'coins', 5, 10); start(); await run();
    expect(ids()).toEqual(['2:coins']);
    expect(gifts.counts().waiting).toBe(0);
  });
});
