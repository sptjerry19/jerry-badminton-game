import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, apiConfig, GameApi } from '../../server/game/GameApi';
import { serverConfig } from '../../server/MatchServer';
import { GameServer, USERS } from './gameServer';

let game: GameServer;
beforeEach(() => { game = new GameServer([2]); });
afterEach(() => game.close());

describe('đường dẫn', () => {
  it('trao cho handler người gọi, tham số, truy vấn, thân và giờ máy chủ; trả JSON không lưu đệm', async () => {
    game.api.route('POST', '/clubs/:id/members/:member', call => ({ ...call, query: call.query.get('q') }));
    await game.start();
    const response = await game.fetch('a', '/clubs/c%20%C3%A1/members/7?q=x', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: '{"role":"officer"}' });
    expect([response.status, response.headers.get('cache-control'), response.headers.get('access-control-allow-origin')]).toEqual([200, 'no-store', null]);
    expect(await response.json()).toEqual({ user: { id: 1, name: 'Ánh', avatar: null }, token: 'a', params: { id: 'c á', member: '7' }, query: 'x', body: { role: 'officer' }, now: game.now });
    expect(game.store.member(1)).toEqual({ id: 1, name: 'Ánh' });
  });
  it('truy vấn bắt đầu từ dấu ? đầu tiên', async () => {
    game.api.route('GET', '/find', ({ query }) => ({ q: query.get('q') }));
    await game.start();
    expect((await game.call('a', 'GET', '/find?q=ai?thế')).body).toEqual({ q: 'ai?thế' });
  });
  it('phần cố định thắng tham số, không kể thứ tự đăng ký; không trả gì thì là {}', async () => {
    game.api.route('GET', '/clubs/:id', ({ params }) => params).route('GET', '/clubs/mine', async () => {});
    await game.start();
    expect((await game.call('a', 'GET', '/clubs/mine')).body).toEqual({});
    expect((await game.call('a', 'GET', '/clubs/9')).body).toEqual({ id: '9' });
  });
  it('404 cho đường lạ, 405 cho sai phương thức', async () => {
    game.api.route('GET', '/clubs/:id', () => ({})).route('PUT', '/clubs/:id', () => ({}));
    await game.start();
    for (const path of ['/club/1', '/clubs', '/clubs/', '/clubs/1/', '/clubs/%zz', '/clubs/' + 'x'.repeat(apiConfig.maxParam + 1)]) expect(await game.call('a', 'GET', path)).toEqual({ status: 404, body: { error: 'not-found' } });
    const wrong = await game.fetch('a', '/clubs/1', { method: 'DELETE' });
    expect([wrong.status, wrong.headers.get('allow'), await wrong.json()]).toEqual([405, 'GET, PUT', { error: 'method' }]);
  });
  it('mẫu sai hoặc đăng ký trùng làm máy chủ dừng ngay lúc khởi động', () => {
    for (const pattern of ['clubs', '/clubs/', '/clubs/(.*)', '/a/:id/b/:id', '/a/:club-id']) expect(() => game.api.route('GET', pattern, () => ({}))).toThrow(pattern);
    game.api.route('GET', '/clubs/:id', () => ({}));
    expect(() => game.api.route('GET', '/clubs/:other', () => ({}))).toThrow(/twice/);
  });
});

describe('người gọi', () => {
  beforeEach(() => { game.api.route('GET', '/me', ({ user }) => ({ id: user.id })).route('POST', '/me', ({ user }) => ({ id: user.id })); });

  it('chỉ token quyết định tài khoản; thiếu, sai hay Jbam không trả lời thì đúng mã', async () => {
    await game.start();
    expect((await game.call('a', 'POST', '/me?user=2', { user: 2, id: 2 })).body).toEqual({ id: 1 });
    const seen = await Promise.all([null, 'wrong', 'a b', 'down'].map(token => game.call(token, 'GET', '/me')));
    expect(seen.map(r => [r.status, r.body.error])).toEqual([[401, 'auth'], [401, 'auth'], [401, 'auth'], [503, 'auth-unavailable']]);
  });
  it('từ chối Origin lạ và thân không phải JSON', async () => {
    await game.start({ origins: ['https://jbam.test'] });
    const post = async (headers: Record<string, string>, body = '{}') => { const r = await game.fetch('a', '/me', { method: 'POST', headers, body }); return [r.status, (await r.json()).error]; };
    const json = { 'content-type': 'application/json' };
    expect(await post({ ...json, origin: 'https://evil.test' })).toEqual([403, 'origin']);
    expect(await post({ ...json, origin: 'https://jbam.test' })).toEqual([200, undefined]);
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'application/jsonx']) expect(await post({ 'content-type': type })).toEqual([415, 'json-only']);
    for (const body of ['', '{', '[]', 'null', '"x"', '1']) expect(await post(json, body)).toEqual([400, 'bad-request']);
  });
  it('nhớ token đúng trong thời gian ngắn, không bao giờ nhớ token bị từ chối, và có giới hạn số token', async () => {
    let known = false;
    await game.start({ authenticate: async token => { game.asked++; return token === 'late' && !known ? { error: 'auth' } : { user: { id: token === 'late' ? 5000 : Number(token.slice(1)) + 1, name: 'x', avatar: null } }; } });
    const status = async (token: string) => (await game.call(token, 'GET', '/me')).status;
    expect([await status('late'), await status('late')]).toEqual([401, 401]); expect(game.asked).toBe(2);
    known = true;
    expect([await status('late'), await status('late')]).toEqual([200, 200]); expect(game.asked).toBe(3);
    game.now += serverConfig.tokenMs - 1; await status('late'); expect(game.asked).toBe(3);
    game.now += 1; await status('late'); expect(game.asked).toBe(4);
    for (let n = 0; n < serverConfig.maxTokens; n++) await status('t' + n);
    const before = game.asked;
    await status('late'); expect(game.asked).toBe(before + 1);
    await status('t' + (serverConfig.maxTokens - 1)); expect(game.asked).toBe(before + 1);
  }, 30_000);
  it('chỉ hỏi Jbam một số lượt cùng lúc', async () => {
    const waiting: (() => void)[] = [];
    await game.start({ authenticate: token => new Promise(resolve => waiting.push(() => resolve({ user: { id: Number(token), name: 'x', avatar: null } }))) });
    const held = Array.from({ length: serverConfig.maxPendingHistory }, (_, n) => game.fetch(String(n + 1), '/me', { headers: { 'x-forwarded-for': '198.51.100.' + n } }));
    await expect.poll(() => waiting.length).toBe(serverConfig.maxPendingHistory);
    expect(await game.call('99', 'GET', '/me')).toEqual({ status: 503, body: { error: 'busy' } });
    for (const go of waiting) go();
    expect((await Promise.all(held)).every(r => r.status === 200)).toBe(true);
  });
  it('giới hạn số lượt mỗi tài khoản, không ảnh hưởng tài khoản khác', async () => {
    await game.start();
    for (let n = 0; n < apiConfig.rateCount; n++) expect((await game.call('a', 'GET', '/me')).status).toBe(200);
    const refused = await game.fetch('a', '/me');
    expect([refused.status, refused.headers.get('retry-after'), await refused.json()]).toEqual([429, String(apiConfig.rateMs / 1000), { error: 'rate-limited' }]);
    expect((await game.call('b', 'GET', '/me')).status).toBe(200);
    game.now += apiConfig.rateMs;
    expect((await game.call('a', 'GET', '/me')).status).toBe(200);
  });
  it('chỉnh giờ máy chủ lùi một tiếng không khóa ai', async () => {
    await game.start();
    for (let n = 0; n < apiConfig.rateCount; n++) await game.call('a', 'GET', '/me');
    game.now -= 3600_000; game.drift += 3600_000 + apiConfig.rateMs;
    expect((await game.call('a', 'GET', '/me')).status).toBe(200);
  });
  it('nhiều lượt cùng token cùng lúc chỉ hỏi Jbam một lần, kể cả khi bị từ chối', async () => {
    let arrived = 0, go = () => {};
    await game.start({ api: { handle: (...call) => { arrived++; return game.api.handle(...call); } },
      authenticate: async token => { game.asked++; await new Promise<void>(done => go = done); return token === 'a' ? { user: USERS.a } : { error: 'auth' }; } });
    for (const [n, [token, status]] of ([['a', 200], ['wrong', 401]] as const).entries()) {
      const many = Array.from({ length: 20 }, () => game.call(token, 'GET', '/me'));
      await expect.poll(() => arrived).toBe(20 * (n + 1));
      go();
      expect((await Promise.all(many)).map(r => r.status)).toEqual(Array(20).fill(status));
      expect(game.asked).toBe(n + 1);
    }
  });
  describe('token rác', () => {
    const limit = serverConfig.maxFailedChecks;
    const from = async (address: string | null, token: string) => (await game.fetch(token, '/me', { headers: address ? { 'x-forwarded-for': address } : {} })).status;
    const spam = async (address: string | null) => { const seen: number[] = []; for (let n = 0; n <= limit; n++) seen.push(await from(address, 'bad' + n)); return seen; };

    it('quá nhiều token sai từ một địa chỉ thì chỉ địa chỉ đó phải chờ, và token đã nhớ vẫn dùng được', async () => {
      await game.start();
      expect(await from('203.0.113.7', 'a')).toBe(200);
      expect(await spam('203.0.113.7')).toEqual([...Array(limit).fill(401), 429]);
      // Whatever the caller wrote in front does not count; the last entry is the one our proxy added.
      expect(await from('198.51.100.1, 203.0.113.7', 'b')).toBe(429); expect(await from('203.0.113.7, 198.51.100.1', 'b')).toBe(200);
      expect(await from('203.0.113.7', 'a')).toBe(200);
      const asked = game.asked; await from('203.0.113.7', 'more'); expect(game.asked).toBe(asked);
      game.now += serverConfig.failedMs; expect(await from('203.0.113.7', 'c')).toBe(200);
    });
    it('không có proxy thì dùng địa chỉ của socket', async () => { await game.start(); expect((await spam(null)).at(-1)).toBe(429); });
    it('proxy không biết khách là ai thì không gộp mọi người thành một địa chỉ', async () => {
      await game.start();
      for (const address of ['172.18.0.5', '10.0.0.2', '192.168.1.4', 'fd00::5']) expect(await spam(address)).toEqual(Array(limit + 1).fill(401));
      expect(await from('172.18.0.5', 'b')).toBe(200);
    });
    it('token đúng và lúc Jbam hỏng không bị tính là sai; token rác còn đang hỏi không chiếm hết chỗ', async () => {
      const waiting: (() => void)[] = [];
      let slow = false;
      await game.start({ authenticate: async token => { if (slow && token.startsWith('bad')) await new Promise<void>(go => waiting.push(go)); return token.startsWith('down') ? { error: 'auth-unavailable' } : token.startsWith('bad') ? { error: 'auth' } : { user: { id: Number(token), name: 'x', avatar: null } }; } });
      for (let n = 1; n <= limit * 2; n++) { expect(await from('203.0.113.7', String(n))).toBe(200); expect(await from('203.0.113.7', 'down' + n)).toBe(503); }
      slow = true;
      const held = Array.from({ length: 40 }, (_, n) => from('203.0.113.7', 'bad' + n));
      await expect.poll(() => waiting.length).toBe(limit);
      expect(await from('198.51.100.1', '900')).toBe(200);
      for (const go of waiting) go();
      expect((await Promise.all(held)).filter(s => s === 401)).toHaveLength(limit);
    });
  });
  it('người vận hành là tài khoản được liệt kê', () => {
    expect([1, 2].map(id => game.api.operator({ id }))).toEqual([false, true]);
    expect(new GameApi({ store: game.store }).operator({ id: 0 })).toBe(false);
  });
});

describe('thân và lỗi', () => {
  it('thân quá 16 KB bị từ chối, có hay không có content-length, và handler không chạy', async () => {
    let ran = 0;
    game.api.route('PUT', '/note', ({ body }) => { ran++; return { size: String(body.text).length }; });
    await game.start();
    const room = apiConfig.maxBodyBytes - '{"text":""}'.length;
    expect((await game.call('a', 'PUT', '/note', { text: 'x'.repeat(room) })).body).toEqual({ size: room });
    expect(await game.call('a', 'PUT', '/note', { text: 'x'.repeat(room + 1) })).toEqual({ status: 413, body: { error: 'too-large' } });
    const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"text":"' + 'x'.repeat(room) + '..."}')); c.close(); } });
    const chunked = await game.fetch('a', '/note', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: stream, duplex: 'half' } as RequestInit);
    expect(chunked.status).toBe(413); expect(ran).toBe(1);
  });
  it('ApiError ra đúng mã; lỗi khác là 500 không lộ gì, với một dòng log không có đường dẫn thật hay token', async () => {
    game.api.route('GET', '/clubs/:id', ({ params }) => { throw params.id === 'gone' ? new ApiError(409, 'club-gone') : new Error('secret table'); });
    await game.start();
    expect(await game.call('a', 'GET', '/clubs/gone')).toEqual({ status: 409, body: { error: 'club-gone' } });
    expect(game.logged).toEqual([]);
    expect(await game.call('a', 'GET', '/clubs/private-7')).toEqual({ status: 500, body: { error: 'server' } });
    expect(game.logged).toEqual([['api-failed', { route: 'GET /clubs/:id', error: 'Error: secret table' }]]);
    expect((await game.call('a', 'GET', '/clubs/gone')).status).toBe(409);
  });
  it('ApiError có mã số hay header không hợp lệ thành 500, máy chủ vẫn sống', async () => {
    game.api.route('GET', '/status', () => { throw new ApiError(42, 'x'); }).route('GET', '/header', () => { throw new ApiError(409, 'x', { 'retry-after': 'a\nb' }); }).route('GET', '/data', () => ({ n: 1n }));
    await game.start();
    for (const path of ['/status', '/header', '/data']) expect(await game.call('a', 'GET', path)).toEqual({ status: 500, body: { error: 'server' } });
    expect(game.logged.map(([event, { route }]) => [event, route])).toEqual(['/status', '/header', '/data'].map(path => ['api-failed', 'GET ' + path]));
  });
  it('không có api thì không có đường nào', async () => {
    await game.start({ api: undefined });
    expect((await game.call('a', 'GET', '/me')).status).toBe(404);
  });
});
