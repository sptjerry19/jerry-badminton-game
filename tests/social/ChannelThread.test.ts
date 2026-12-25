import { describe, expect, it, vi } from 'vitest';
import { ChannelApi } from '../../src/social/ChannelApi';
import { ChannelThread } from '../../src/social/ChannelThread';
import { JbamError } from '../../src/social/JbamClient';
import { deferred, settle } from './fakes';

const row = (id: number, user = 2, extra = {}) => ({ id, body: 'tin ' + id, created_at: '2026-12-25T01:02:03.000000Z', hidden: false, reported: false, user: { id: user, name: 'Người ' + user, avatar: null }, ...extra });
/** The channel on a server whose rows the test controls. */
function setup(rows: any[] = [row(1), row(2)]) {
  const posted: any[] = [];
  const client = {
    get: vi.fn(async (_path: string): Promise<any> => [...rows]),
    post: vi.fn(async (path: string, body: any): Promise<any> => {
      if (path.endsWith('/report')) return null;
      const known = posted.findIndex(p => p.client_message_id === body.client_message_id);
      if (known >= 0) return rows.find(r => r.uuid === body.client_message_id);
      posted.push(body); const saved = row(rows.length + 1, 1, { body: body.body, uuid: body.client_message_id }); rows.push(saved); return saved;
    }),
    request: vi.fn(async (): Promise<any> => null),
  };
  let n = 0;
  const api = new ChannelApi(client as never), thread = new ChannelThread(api, () => {}, () => 'uuid-' + ++n);
  return { api, thread, client, rows, posted, bodies: () => thread.messages.map(m => m.body) };
}

describe('D07-06 · kênh chung', () => {
  it('D07-06: tin mới hiện đúng một lần, kể cả khi lượt tải cũ về sau tin vừa gửi', async () => {
    const t = setup(), late = deferred<any>();
    await t.thread.load();
    t.client.get.mockReturnValueOnce(late.promise);
    const poll = t.thread.load();
    expect(await t.thread.send('  chào  ')).toBeNull();
    late.resolve([row(1), row(2)]); await poll;
    expect(t.bodies()).toEqual(['tin 1', 'tin 2', 'chào']);
    await t.thread.load();
    expect(t.bodies()).toEqual(['tin 1', 'tin 2', 'chào']); expect(t.posted).toHaveLength(1);
  });
  it('gửi lại sau lỗi mạng dùng cùng mã nên không thành hai tin; sửa chữ thì là tin khác', async () => {
    const t = setup([]);
    t.client.post.mockRejectedValueOnce(new JbamError('network', 'x'));
    expect(await t.thread.send('một')).toContain('Không kết nối');
    await t.thread.send('một');
    t.client.post.mockRejectedValueOnce(new JbamError('network', 'x'));
    await t.thread.send('hai'); await t.thread.send('ba');
    expect(t.client.post.mock.calls.map(([, body]) => [body.client_message_id, body.body])).toEqual([['uuid-1', 'một'], ['uuid-1', 'một'], ['uuid-2', 'hai'], ['uuid-3', 'ba']]);
    expect(t.bodies()).toEqual(['một', 'ba']);
  });
  it('D07-05: quá nhanh thì báo số giây phải đợi', async () => {
    const t = setup();
    t.client.post.mockRejectedValueOnce(new JbamError('busy', 'x', 429, { retry_after: 7 }));
    expect(await t.thread.send('nhanh')).toBe('Bạn nhắn nhanh quá, đợi 7 giây.');
  });
  it('tin bị ẩn biến mất ở lượt tải sau; kênh bị tắt thì biết là đã đóng', async () => {
    const t = setup();
    await t.thread.load(); t.rows.shift(); await t.thread.load();
    expect(t.bodies()).toEqual(['tin 2']); expect(t.thread.closed).toBe(false);
    t.client.get.mockRejectedValueOnce(new JbamError('forbidden', 'x', 403)); await t.thread.load();
    expect(t.thread.closed).toBe(true);
  });
  it('báo cáo gửi mã tin và lý do, rồi đánh dấu đúng tin đó', async () => {
    const t = setup();
    await t.thread.load(); await t.thread.report(2, 'Spam');
    expect(t.client.post.mock.calls).toEqual([['/badminton/channel/messages/2/report', { reason: 'Spam' }]]);
    expect(t.thread.messages.map(m => m.reported)).toEqual([false, true]);
  });
  it('đọc hàng chờ duyệt và xử lý đúng một báo cáo', async () => {
    const t = setup();
    t.client.get.mockResolvedValueOnce([{ id: 9, reason: 'Spam', status: 'pending', created_at: null, reporter: { id: 3, name: 'C' }, message: row(2) }]);
    expect(await t.api.reports()).toMatchObject([{ id: 9, reason: 'Spam', reporter: 'C', message: { id: 2, author: { id: 2 }, body: 'tin 2' } }]);
    await t.api.review(9, 'reviewed', true);
    expect(t.client.request.mock.calls).toEqual([['PATCH', '/badminton/channel/reports/9', { body: { status: 'reviewed', hide: true } }]]);
    t.client.get.mockResolvedValueOnce({ access: true, reviewer: false, pending: 0, max_length: 300 });
    expect(await t.api.status()).toEqual({ access: true, reviewer: false, pending: 0, maxLength: 300 });
  });
  it('đóng rồi thì câu trả lời đến muộn không làm gì', async () => {
    const t = setup(), late = deferred<any>();
    t.client.get.mockReturnValueOnce(late.promise);
    void t.thread.load(); t.thread.dispose(); late.resolve([row(1)]); await settle();
    expect(t.thread.messages).toEqual([]);
  });
});
