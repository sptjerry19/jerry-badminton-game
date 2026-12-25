import { describe, expect, it } from 'vitest';
import { gameApi, gameDown, gameErrorText } from '../../src/online/gameApi';
import { JbamClient, JbamError } from '../../src/social/JbamClient';
import { SessionVault } from '../../src/social/SessionVault';

const setup = (answer: () => Response | Promise<Response>) => {
  const sent: { url: string; init: RequestInit }[] = [], store = new Map([['bm_token', 'e30.eyJzdWIiOjF9.x']]);
  const vault = new SessionVault(() => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } }));
  const fetch = (async (url: string, init: RequestInit) => { sent.push({ url, init }); return answer(); }) as typeof globalThis.fetch;
  return { api: gameApi(new JbamClient({ vault, base: '/badminton', fetch })), sent };
};
const failed = async (status: number, body: string) => setup(() => new Response(body, { status })).api.get('/me').then(() => null, (error: unknown) => error);

describe('gameApi', () => {
  it('gọi dưới /badminton/api bằng token đang đăng nhập; lượt ghi luôn có thân JSON', async () => {
    const { api, sent } = setup(() => Response.json({ ok: 1 }));
    expect(await api.get('/ranking', { page: 2, before: undefined })).toEqual({ ok: 1 });
    await api.post('/clubs', { name: 'Á' }); await api.put('/me'); await api.delete('/clubs/1');
    expect(sent.map(({ url, init }) => [init.method, url, init.body])).toEqual([['GET', '/badminton/api/ranking?page=2', undefined], ['POST', '/badminton/api/clubs', '{"name":"Á"}'],
      ['PUT', '/badminton/api/me', '{}'], ['DELETE', '/badminton/api/clubs/1', '{}']]);
    for (const { init } of sent) expect(init.headers).toMatchObject({ Authorization: 'Bearer e30.eyJzdWIiOjF9.x' });
    expect(sent[3].init.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });
  it('mã lỗi của máy chủ thành câu tiếng Việt; tính năng thêm hoặc thay câu của mình', async () => {
    const own = { 'club-full': 'Câu lạc bộ đã đủ người.' };
    expect(gameErrorText(await failed(409, '{"error":"club-full"}'), own)).toBe('Câu lạc bộ đã đủ người.');
    expect(gameErrorText(await failed(429, '{"error":"rate-limited"}'), own)).toBe('Bạn thao tác hơi nhanh. Chờ một chút rồi thử lại.');
    expect(gameErrorText(await failed(404, '{"error":"not-found"}'), { 'not-found': 'Không có câu lạc bộ này.' })).toBe('Không có câu lạc bộ này.');
    // A code nobody described still says something, and never the code itself.
    for (const code of ['new-code', 'constructor', '__proto__']) expect(gameErrorText(await failed(409, `{"error":"${code}"}`))).toBe('Không thực hiện được lúc này. Hãy thử lại.');
    expect(gameErrorText(new TypeError('x'))).toBe('Không thực hiện được lúc này. Hãy thử lại.');
  });
  it('phân biệt máy chủ không trả lời với lời từ chối của nó', async () => {
    const lost = await setup(() => { throw new TypeError('offline'); }).api.get('/me').catch((e: unknown) => e);
    for (const error of [lost, await failed(502, '<html>Bad Gateway'), await failed(500, '')]) {
      expect(gameDown(error)).toBe(true); expect(gameErrorText(error)).toMatch(/^Không kết nối được máy chủ/);
    }
    for (const error of [await failed(500, '{"error":"server"}'), await failed(503, '{"error":"auth-unavailable"}'), await failed(409, '{"error":"x"}'), new JbamError('stale', 'x'), new Error('x')]) expect(gameDown(error)).toBe(false);
  });
});
