import { afterEach, describe, expect, it, vi } from 'vitest';
import { channelConfig, Channels } from '../../server/game/Channels';
import type { ChannelPage } from '../../src/clubs/ClubApi';
import { clubServer, type ClubServer } from './clubServer';

let t: ClubServer, sent = 0;
afterEach(() => t.close());
const missing = { status: 404, body: { error: 'not-found' } };
const say = (id: number, channel: number | string, text: unknown, client: unknown = 'client-' + ++sent) => { t.game.now += 5000; return t.call(id, 'POST', `/channels/${channel}/messages`, { text, client }); };
const read = async (id: number, channel: number | string, after?: number): Promise<ChannelPage> => (await t.call(id, 'GET', `/channels/${channel}/messages${after === undefined ? '' : '?after=' + after}`)).body;
const texts = async (id: number, channel: number | string) => (await read(id, channel)).messages.map(m => m.text);
const report = (id: number, channel: number | string, message: number, body: object = { reason: 'spam' }) => t.call(id, 'POST', `/channels/${channel}/messages/${message}/reports`, body);

describe('G03 kênh câu lạc bộ', () => {
  it('thành viên nói và nghe theo thứ tự; người ngoài nhận 404 khi đọc lẫn gửi', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2);
    await say(1, club, 'chào'); await say(2, club, '  <b>chào</b>\u0007\n lại ');
    const page = await read(2, club);
    expect(page).toEqual({ hidden: [], silencedUntil: null, club: { role: 'member', waiting: null }, messages: [{ id: 1, author: { id: 1, name: 'Người 1', avatar: null }, text: 'chào', at: expect.any(Number) }, { id: 2, author: { id: 2, name: 'Người 2', avatar: null }, text: '<b>chào</b> lại', at: expect.any(Number) }] });
    expect((await read(1, club, 1)).messages.map(m => m.id)).toEqual([2]);
    for (const channel of [club, 999, 'common', 'abc', '0']) {
      expect(await t.call(3, 'GET', `/channels/${channel}/messages`)).toEqual(missing);
      expect(await say(3, channel, 'cho vào')).toEqual(missing);
      expect(await report(3, channel, 1)).toEqual(missing);
    }
  });
  it('gửi lại cùng mã không thành hai tin, kể cả cùng lúc; mã của người khác không vướng', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2);
    const answers = await Promise.all([1, 2, 3].map(() => t.call(1, 'POST', `/channels/${club}/messages`, { text: 'một lần', client: 'cung-mot-ma' })));
    expect(answers.map(a => a.status)).toEqual([200, 200, 200]);
    await say(2, club, 'của tôi', 'cung-mot-ma');
    expect(await texts(1, club)).toEqual(['một lần', 'của tôi']);
  });
  it('mã đã dùng ở kênh khác thì báo 409, không giả vờ đã gửi', async () => {
    t = await clubServer({ common: 'on' });
    const club = await t.found('Đội A', 1);
    await say(1, club, 'riêng', 'cung-mot-ma');
    expect(await say(1, 'common', 'riêng', 'cung-mot-ma')).toEqual({ status: 409, body: { error: 'client-used' } });
    expect(await texts(1, 'common')).toEqual([]);
  });
  it('câu trả lời của kênh cho biết vai trò và, với người được duyệt, ai đang chờ', async () => {
    t = await clubServer({ common: 'on' });
    const club = await t.found('Đội A', 1, 2);
    expect([(await read(1, club)).club, (await read(2, club)).club, (await read(1, 'common')).club]).toEqual([{ role: 'owner', waiting: [] }, { role: 'member', waiting: null }, null]);
    await t.call(3, 'PUT', `/clubs/${club}/request`); await t.call(1, 'PUT', `/clubs/${club}/members/2/role`, { role: 'manager' });
    expect([(await read(1, club)).club, (await read(2, club)).club]).toEqual([{ role: 'owner', waiting: [3] }, { role: 'manager', waiting: [3] }]);
    // One goes and another comes between two answers.
    await t.call(3, 'DELETE', `/clubs/${club}/request`); await t.call(4, 'PUT', `/clubs/${club}/request`);
    expect((await read(1, club)).club).toEqual({ role: 'owner', waiting: [4] });
    await t.call(1, 'PUT', `/clubs/${club}/owner`, { account: 2 });
    expect([(await read(1, club)).club, (await read(2, club)).club]).toEqual([{ role: 'member', waiting: null }, { role: 'owner', waiting: [4] }]);
  });
  it('1–200 ký tự, mã hợp lệ, giới hạn nhịp gửi tính chung hai kênh', async () => {
    t = await clubServer({ common: 'on' });
    const club = await t.found('Đội A', 1);
    for (const text of ['', '  \n', '\u200b', 'x'.repeat(201), 7, null]) expect((await say(1, club, text)).status).toBe(400);
    for (const client of ['', 'ngắn', 'x'.repeat(65), 7, undefined]) expect((await t.call(1, 'POST', `/channels/${club}/messages`, { text: 'a', client })).status).toBe(400);
    expect((await say(1, club, 'x'.repeat(200))).status).toBe(200);
    t.game.now += 60_000;
    const quick = (n: number) => t.call(1, 'POST', `/channels/${n % 2 ? club : 'common'}/messages`, { text: 'nhanh ' + n, client: 'nhanh-tay-' + n });
    for (let n = 0; n < channelConfig.rateCount; n++) expect((await quick(n)).status).toBe(200);
    expect(await quick(99)).toEqual({ status: 429, body: { error: 'chat-too-fast' } });
    // A repeated one is an answer, not a new message.
    expect((await quick(0)).status).toBe(200);
    t.game.now += channelConfig.rateMs;
    expect((await quick(99)).status).toBe(200);
  });
  it('vào sau thì chỉ thấy từ lúc vào; rời hay bị đưa ra thì lần hỏi sau không còn gì; vào lại không thấy tin cũ', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2);
    await say(1, club, 'trước');
    await t.call(3, 'PUT', `/clubs/${club}/request`); await t.call(1, 'PUT', `/clubs/${club}/members/3`);
    expect(await texts(3, club)).toEqual([]);
    await say(2, club, 'sau');
    expect(await texts(3, club)).toEqual(['sau']);
    expect(await report(3, club, 1)).toEqual(missing);
    await t.call(3, 'DELETE', `/clubs/${club}/members/3`);
    await t.call(1, 'DELETE', `/clubs/${club}/members/2`);
    for (const id of [2, 3]) { expect(await t.call(id, 'GET', `/channels/${club}/messages?after=0`)).toEqual(missing); expect(await say(id, club, 'còn đây')).toEqual(missing); }
    await say(1, club, 'riêng');
    await t.call(3, 'PUT', `/clubs/${club}/request`); await t.call(1, 'PUT', `/clubs/${club}/members/3`);
    expect(await texts(3, club)).toEqual([]);
  });
  it('giải tán thì kênh chết và tin bị xóa', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2);
    await say(1, club, 'cuối');
    await t.call(1, 'DELETE', `/clubs/${club}`, { name: 'Đội A' });
    for (const id of [1, 2]) expect(await t.call(id, 'GET', `/channels/${club}/messages`)).toEqual(missing);
    expect(t.rows('SELECT * FROM channel_messages')).toEqual([]);
    expect(await texts(1, await t.found('Đội A', 1))).toEqual([]);
  });
  it('chỉ giữ một số tin gần nhất của mỗi kênh', async () => {
    t = await clubServer({ common: 'on' });
    const club = await t.found('Đội A', 1), kept = channelConfig.history;
    channelConfig.history = 3;
    try {
      await say(1, 'common', 'kênh kia');
      for (let n = 0; n < 5; n++) await say(1, club, 'tin ' + n);
      expect(await texts(1, club)).toEqual(['tin 2', 'tin 3', 'tin 4']);
      expect(await texts(1, 'common')).toEqual(['kênh kia']);
    } finally { channelConfig.history = kept; }
  });
});

describe('D07-06 kênh chung và báo cáo', () => {
  it('tắt thì không ai thấy; bật cho nhóm thử thì chỉ nhóm và người vận hành', async () => {
    t = await clubServer({ operators: [9] });
    for (const id of [1, 9]) expect(await t.call(id, 'GET', '/channels/common/messages')).toEqual(missing);
    expect((await t.call(1, 'GET', '/channels')).body).toEqual({ common: false, reviews: false });
    expect((await t.call(9, 'GET', '/channels')).body).toEqual({ common: false, reviews: true });
    await t.close();
    t = await clubServer({ common: [1, 2], operators: [9] });
    await say(1, 'common', 'thử');
    for (const id of [1, 2, 9]) expect(await texts(id, 'common')).toEqual(['thử']);
    expect((await t.call(3, 'GET', '/channels')).body).toEqual({ common: false, reviews: false });
    expect([await t.call(3, 'GET', '/channels/common/messages'), await say(3, 'common', 'a'), await report(3, 'common', 1)]).toEqual([missing, missing, missing]);
    expect(() => new Channels(t.store, t.game.api, { clubs: t.clubs, common: [], operators: [] })).toThrow('COMMON_CHAT');
  });
  it('mỗi người báo cáo một tin một lần, giữ nguyên nội dung; hàng đợi chỉ người vận hành thấy', async () => {
    t = await clubServer({ common: 'on', operators: [9] });
    const club = await t.found('Đội A', 1, 2);
    await say(1, club, 'nói xấu');
    const note = 'xem giúp\u0007';
    for (let n = 0; n < 2; n++) expect((await report(2, club, 1, { reason: 'abuse', note })).status).toBe(200);
    for (const body of [{}, { reason: 'khác' }, { reason: 'spam', note: 'x'.repeat(201) }, { reason: 'spam', note: 7 }]) expect((await report(2, club, 1, body)).status).toBe(400);
    expect((await report(1, club, 1)).body).toEqual({ error: 'own-message' });
    await t.call(1, 'DELETE', `/clubs/${club}`, { name: 'Đội A' });
    for (const id of [1, 2]) { expect(await t.call(id, 'GET', '/reports')).toEqual(missing); expect(await t.call(id, 'PUT', '/reports/1', { action: 'none' })).toEqual(missing); }
    expect((await t.call(9, 'GET', '/reports?state=new')).body).toEqual({ page: 1, pages: 1, reports: [{ id: 1, message: 1, reporter: { id: 2, name: 'Người 2', avatar: null }, author: { id: 1, name: 'Người 1', avatar: null },
      text: 'nói xấu', sentAt: expect.any(Number), club: 'Đội A', reason: 'abuse', note: 'xem giúp', at: expect.any(Number), silencedUntil: null, resolved: null }] });
  });
  it('ẩn tin: tin mất với mọi người, xử lý lần hai không đổi gì', async () => {
    t = await clubServer({ common: 'on', operators: [8, 9] });
    await say(1, 'common', 'bậy'); await say(1, 'common', 'thường'); await report(2, 'common', 1); await report(3, 'common', 1, { reason: 'content' });
    for (const body of [{}, { action: 'ban' }, { action: 'silence' }, { action: 'silence', hours: 9999 }]) expect((await t.call(9, 'PUT', '/reports/1', body)).status).toBe(400);
    const answers = await Promise.all([t.call(9, 'PUT', '/reports/1', { action: 'hide' }), t.call(8, 'PUT', '/reports/1', { action: 'silence', hours: 24 })]);
    expect(answers[0].body).toEqual(answers[1].body);
    const first = answers[0].body.resolved;
    expect(t.rows('SELECT resolver, action FROM channel_reports WHERE id = 1')).toEqual([{ resolver: first.by === 'Người 9' ? 9 : 8, action: first.action }]);
    if (first.action === 'hide') expect(await read(2, 'common')).toMatchObject({ hidden: [1], messages: [{ id: 2 }] });
    expect((await t.call(9, 'GET', '/reports')).body.reports.map((r: any) => r.id)).toEqual([2]);
    expect((await t.call(9, 'GET', '/reports?state=resolved')).body.reports.map((r: any) => [r.id, r.resolved.at])).toEqual([[1, t.game.now]]);
    expect(await t.call(9, 'PUT', '/reports/77', { action: 'none' })).toEqual(missing);
  });
  it('cấm nhắn: hết giờ thì nói lại được, tính cho cả kênh câu lạc bộ, đọc vẫn được', async () => {
    t = await clubServer({ common: 'on', operators: [9] });
    const club = await t.found('Đội A', 1);
    await say(1, 'common', 'bậy'); await report(2, 'common', 1);
    await t.call(9, 'PUT', '/reports/1', { action: 'silence', hours: 1 });
    const until = t.game.now + 3600_000;
    for (const channel of [club, 'common']) expect(await say(1, channel, 'nữa')).toEqual({ status: 403, body: { error: 'silenced' } });
    expect(await read(1, 'common')).toMatchObject({ silencedUntil: until, messages: [{ id: 1 }] });
    expect((await read(2, 'common')).silencedUntil).toBeNull();
    t.game.now = until;
    expect((await say(1, 'common', 'xin lỗi')).status).toBe(200);
  });
  it('người vận hành không tự xử lý báo cáo về mình khi còn người khác; một mình thì được', async () => {
    t = await clubServer({ common: 'on', operators: [8, 9] });
    await say(9, 'common', 'của tôi'); await report(1, 'common', 1);
    const own = { status: 403, body: { error: 'own-report' } };
    expect(await t.call(9, 'PUT', '/reports/1', { action: 'none' })).toEqual(own);
    expect((await t.call(8, 'PUT', '/reports/1', { action: 'silence', hours: 1 })).status).toBe(200);
    // Nobody ends their own silence either; the answer to a settled report is no decision.
    expect(await t.call(9, 'DELETE', '/silences/9')).toEqual(own);
    expect((await t.call(9, 'PUT', '/reports/1', { action: 'none' })).body.resolved.action).toBe('silence');
    await t.close();
    t = await clubServer({ common: 'on', operators: [9] });
    await say(9, 'common', 'của tôi'); await report(1, 'common', 1);
    expect((await t.call(9, 'PUT', '/reports/1', { action: 'none' })).status).toBe(200);
  });
  it('bỏ cấm nhắn; báo cáo nêu giờ hết cấm thật, không phải giờ của lần cấm ngắn hơn', async () => {
    t = await clubServer({ common: 'on', operators: [9] });
    await say(1, 'common', 'một'); await say(1, 'common', 'hai'); await report(2, 'common', 1); await report(2, 'common', 2);
    const until = t.game.now + 168 * 3600_000;
    expect((await t.call(9, 'PUT', '/reports/1', { action: 'silence', hours: 168 })).body.silencedUntil).toBe(until);
    expect((await t.call(9, 'PUT', '/reports/2', { action: 'silence', hours: 1 })).body.silencedUntil).toBe(until);
    expect(await t.call(1, 'DELETE', '/silences/1')).toEqual(missing);
    for (const id of ['abc', '0']) expect(await t.call(9, 'DELETE', '/silences/' + id)).toEqual(missing);
    for (let n = 0; n < 2; n++) expect((await t.call(9, 'DELETE', '/silences/1')).status).toBe(200);
    expect((await t.call(9, 'GET', '/reports?state=resolved')).body.reports.map((r: any) => r.silencedUntil)).toEqual([null, null]);
    expect(t.rows('SELECT account, lifter, lifted FROM channel_silences')).toEqual([{ account: 1, lifter: 9, lifted: t.game.now }]);
    expect(t.game.logged.filter(([event]) => event === 'silence-lifted')).toEqual([['silence-lifted', { operator: 9, account: 1, at: t.game.now }]]);
    expect((await say(1, 'common', 'ba')).status).toBe(200);
    // A new silence is not cut short by the one that was ended.
    await report(2, 'common', 3);
    expect((await t.call(9, 'PUT', '/reports/3', { action: 'silence', hours: 1 })).body.silencedUntil).toBe(t.game.now + 3600_000);
  });
  it('báo cáo đã xử lý mất sau hạn; báo cáo đang chờ thì không bao giờ', async () => {
    t = await clubServer({ common: 'on', operators: [9] });
    await say(1, 'common', 'một'); await say(1, 'common', 'hai'); await report(2, 'common', 1); await report(2, 'common', 2);
    await t.call(9, 'PUT', '/reports/1', { action: 'none' });
    const ids = () => t.rows('SELECT id FROM channel_reports ORDER BY id').map(r => r.id);
    t.channels.sweep(t.game.now + channelConfig.resolvedMs); expect(ids()).toEqual([1, 2]);
    t.channels.sweep(t.game.now + channelConfig.resolvedMs + 1); expect(ids()).toEqual([2]);
    t.channels.sweep(t.game.now + 10 * channelConfig.resolvedMs); expect(ids()).toEqual([2]);
  });
  it('cơ sở dữ liệu bận lúc dọn: máy chủ không dừng, ghi một dòng, lần sau dọn được', async () => {
    t = await clubServer({ common: 'on', operators: [9] });
    await say(1, 'common', 'bí mật'); await report(2, 'common', 1); await t.call(9, 'PUT', '/reports/1', { action: 'none' });
    const late = t.game.now + 2 * channelConfig.resolvedMs, busy = vi.spyOn(t.store, 'sql').mockImplementation(() => { throw Object.assign(new Error('database is locked'), { code: 'ERR_SQLITE_ERROR' }); });
    try { expect(() => t.channels.sweep(late)).not.toThrow(); } finally { busy.mockRestore(); }
    expect(t.game.logged.filter(([event]) => event === 'reports-not-swept')).toEqual([['reports-not-swept', { error: 'ERR_SQLITE_ERROR' }]]);
    t.channels.sweep(late); expect(t.rows('SELECT * FROM channel_reports')).toEqual([]);
  });
  it('báo cáo quá nhiều thì phải đợi', async () => {
    t = await clubServer({ common: 'on' });
    for (let n = 1; n <= channelConfig.reportCount + 1; n++) await say(1, 'common', 'tin ' + n);
    for (let n = 1; n <= channelConfig.reportCount; n++) expect((await report(2, 'common', n)).status).toBe(200);
    expect((await report(2, 'common', channelConfig.reportCount + 1)).body).toEqual({ error: 'reports-too-fast' });
  });
});
