import { describe, expect, it, vi } from 'vitest';
import { accessText, ChatThread } from '../../src/social/ChatThread';
import { JbamError } from '../../src/social/JbamClient';
import { SocialApi, parseServerTime } from '../../src/social/SocialApi';
import { inviteText, linkParts, safeMediaUrl } from '../../src/social/links';
import { deferred, settle, type ClientLike } from './fakes';

const ORIGIN = 'https://jbam.test';
const conversation = (extra = {}) => ({ id: 5, status: 'accepted', requested_by: 1, peer: { id: 2, name: 'Bình', avatar: null }, blocked: false, my_read_id: 0, peer_read_id: 0, unread: 0, ...extra });
const row = (id: number, user = 2, extra = {}) => ({ id, conversation_id: 5, user_id: user, client_message_id: 'c' + id, body: 'tin ' + id, created_at: '2026-12-23 01:02:03', media: [], ...extra });
/** A conversation on the server whose rows the test controls. */
function setup(rows: any[] = [row(1), row(2)], state = conversation()) {
  const sent: any[] = [];
  const client = {
    get: vi.fn(async (_path: string, query: any = {}) => {
      const all = rows.filter(r => (query.after === undefined || r.id > query.after) && (query.before === undefined || r.id < query.before));
      const page = query.after === undefined ? all.slice(-50) : all.slice(0, 50);
      return { data: page, has_more: all.length > 50, conversation: state };
    }),
    post: vi.fn(async (_path: string, body: any) => { sent.push(body); const saved = row(rows.length + 1, 1, body); rows.push(saved); return saved; }),
    put: vi.fn(async () => null),
    upload: vi.fn(async () => ({ id: 'media-1', mime: 'image/png', status: 'ready', url: null })),
  };
  let n = 0;
  const thread = new ChatThread(new SocialApi(client as unknown as ClientLike), 1, () => {}, () => 'uuid-' + ++n);
  return { thread, client, rows, sent };
}
const network = () => new JbamError('network', 'x');

describe('ChatThread', () => {
  it('opens, pages back without duplicates and marks the newest as read once', async () => {
    const { thread, client } = setup(Array.from({ length: 70 }, (_, i) => row(i + 1)));
    await thread.open(5);
    expect([thread.messages.length, thread.messages[0]!.id, thread.more]).toEqual([50, 21, true]);
    await thread.older();
    expect([thread.messages.length, thread.messages[0]!.id, thread.more]).toEqual([70, 1, false]);
    await thread.markRead(); await thread.markRead();
    expect(client.put.mock.calls).toEqual([['/conversations/5/read', { message_id: 70 }]]);
  });
  it('retries with the same UUID and the already uploaded picture', async () => {
    const { thread, client, sent } = setup();
    await thread.open(5);
    client.post.mockRejectedValueOnce(network());
    await thread.send('chào', new Blob(['x']) as File);
    expect(thread.outgoing).toMatchObject({ body: 'chào', state: 'failed' });
    await thread.retry();
    expect(client.upload).toHaveBeenCalledTimes(1);
    expect(client.post.mock.calls.map(call => call[1])).toEqual(Array(2).fill({ body: 'chào', client_message_id: 'uuid-1', media_ids: ['media-1'] }));
    expect([sent.length, thread.outgoing, thread.messages.at(-1)!.body]).toEqual([1, null, 'chào']);
  });
  it('settles a message whose answer was lost once it shows up in the thread', async () => {
    const { thread, client, rows } = setup();
    await thread.open(5);
    client.post.mockImplementationOnce(async (_p, body) => { rows.push(row(3, 1, body)); throw network(); });
    await thread.send('đã tới');
    await thread.sync();
    expect(thread.outgoing).toBeNull();
    expect(thread.messages.filter(m => m.body === 'đã tới')).toHaveLength(1);
  });
  it('hands the text back when a failed message is dropped', async () => {
    const { thread, client } = setup();
    await thread.open(5);
    client.post.mockRejectedValueOnce(network());
    await thread.send('giữ lại');
    expect(thread.discard()?.body).toBe('giữ lại');
    expect(thread.outgoing).toBeNull();
  });
  it('limits a stranger to one message until the other side accepts', async () => {
    const mine = setup([], conversation({ status: 'pending' }));
    await mine.thread.open(5);
    expect(mine.thread.access).toBe('first-message');
    await mine.thread.send('xin chào');
    expect(mine.thread.access).toBe('waiting');
    const theirs = setup([row(1)], conversation({ status: 'pending', requested_by: 2 }));
    await theirs.thread.open(5);
    expect(theirs.thread.access).toBe('must-accept');
    const blocked = setup([], conversation({ blocked: true }));
    await blocked.thread.open(5);
    expect(blocked.thread.access).toBe('blocked');
  });
  it('D07-02: tells only the one who blocked, and lets them take it back', async () => {
    const theirs = setup([row(1)], conversation({ blocked: true, blocked_by_me: false }));
    await theirs.thread.open(5);
    expect(accessText(theirs.thread.access, 'Bình')).toBe('Không thể gửi tin trong cuộc trò chuyện này.');
    const state = conversation({ blocked: true, blocked_by_me: true }), { thread, client } = setup([row(1)], state);
    await thread.open(5);
    expect(accessText(thread.access, 'Bình')).toContain('Bạn đã chặn Bình');
    client.post.mockImplementationOnce(async () => { Object.assign(state, { blocked: false, blocked_by_me: false }); return null as never; });
    await thread.unblock();
    expect(client.post).toHaveBeenCalledWith('/profiles/2/relationship', { action: 'unblock' });
    expect(thread.access).toBe('open');
  });
  it('ignores a conversation that answers after another was opened', async () => {
    const { thread, client } = setup(), slow = deferred<any>();
    client.get.mockImplementationOnce(() => slow.promise);
    const first = thread.open(4);
    await thread.open(5);
    slow.resolve({ data: [row(99)], has_more: false, conversation: conversation({ id: 4 }) });
    await first; await settle();
    expect(thread.conversation!.id).toBe(5);
    expect(thread.messages.map(m => m.id)).toEqual([1, 2]);
  });
  it('moves read marks from events without refetching', async () => {
    const { thread, client } = setup([row(1, 1)]);
    await thread.open(5);
    const calls = client.get.mock.calls.length;
    thread.event({ type: 'MessageRead', conversation_id: 5, message_id: 1, reader_id: 2 });
    expect(thread.conversation!.peerRead).toBe(1);
    expect(client.get.mock.calls.length).toBe(calls);
  });
});

describe('message content', () => {
  it('reads server times as UTC', () => {
    expect(parseServerTime('2026-12-23 01:02:03')).toBe(Date.UTC(2026, 11, 23, 1, 2, 3));
    expect(parseServerTime('2026-12-23T01:02:03.000000Z')).toBe(Date.UTC(2026, 11, 23, 1, 2, 3));
    expect(parseServerTime(null)).toBeNull();
  });
  it('recognises only this site’s room links as invites', () => {
    expect(linkParts(inviteText(ORIGIN, 'ABC234'), ORIGIN)).toContainEqual({ type: 'invite', code: 'ABC234' });
    const invites = (text: string) => linkParts(text, ORIGIN).filter(part => part.type === 'invite');
    for (const url of ['https://evil.test/badminton/?room=ABC234', 'http://jbam.test/badminton/?room=ABC234', 'https://jbam.test/badminton/?room=ABC10O',
      'https://jbam.test/other/?room=ABC234', 'https://a@jbam.test/badminton/?room=ABC234', 'https://jbam.test/badminton/?room=ABC234&x=1', 'https://jbam.test.evil.vn/badminton/?room=ABC234'])
      expect(invites('vào ' + url)).toEqual([]);
  });
  it('links http(s) only and keeps the text around it', () => {
    expect(linkParts('xem https://a.vn/x?y=1, nhé', ORIGIN)).toEqual([{ type: 'text', text: 'xem ' }, { type: 'link', text: 'https://a.vn/x?y=1', url: 'https://a.vn/x?y=1' }, { type: 'text', text: ', nhé' }]);
    expect(linkParts('javascript:alert(1) <b>data:text/html,x</b>', ORIGIN)).toEqual([{ type: 'text', text: 'javascript:alert(1) <b>data:text/html,x</b>' }]);
  });
  it('allows only web addresses for pictures', () => {
    expect(safeMediaUrl('/api/social-media/1', ORIGIN)).toBe('https://jbam.test/api/social-media/1');
    expect(safeMediaUrl('https://i.pravatar.cc/150?u=1', ORIGIN)).toBe('https://i.pravatar.cc/150?u=1');
    for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:image/svg+xml,<svg>', 'blob:https://x/1', 'file:///c:/x', '', null, 5]) expect(safeMediaUrl(bad, ORIGIN)).toBeNull();
  });
});
