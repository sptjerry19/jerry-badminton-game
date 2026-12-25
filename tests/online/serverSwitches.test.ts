import { afterEach, describe, expect, it } from 'vitest';
import { startMatchServer, type MatchServer } from '../../server/MatchServer';
import { askService, serviceProblem } from '../../src/online/service';
import { problemText } from '../../src/online/texts';
import { OnlineTable, privateMatch, Seat, waitingRoom } from './onlineTable';

const CHOICE = { court: 'jerry-outdoor', character: 'kai' } as const;

describe('D08-04 · tắt riêng từng phần', () => {
  it('tắt chat: máy chủ từ chối trong phòng và trong trận, ghép trận vẫn tới sân', async () => {
    const table = new OnlineTable({ chat: false }), a = new Seat(table, 1), b = new Seat(table, 2);
    for (const seat of [a, b]) seat.session.quick(CHOICE);
    await table.until(() => a.state.status === 'offered' && b.state.status === 'offered', 5);
    expect(a.state.service).toEqual(['chat']);
    a.session.accept(); b.session.accept();
    await table.until(() => Boolean(a.session.client?.latest && b.session.client?.latest), 10);
    a.session.chat('gg'); await table.run(.2);
    expect(a.of('error').map(m => m.code)).toEqual(['chat-off']);
    expect([...a.heard, ...b.heard]).toEqual([]);
    // The refusal does not disturb the match.
    expect(a.state).toMatchObject({ status: 'room', room: { state: 'playing' } });

    const { a: host, b: guest } = await waitingRoom(new OnlineTable({ chat: false }));
    host.session.chat('nice'); await host.table.run(.2);
    expect(host.of('error').map(m => m.code)).toEqual(['chat-off']); expect(guest.of('chat')).toEqual([]);
  }, 30_000);

  it('ROOM_CHAT tắt riêng chữ tự do, QUICK_CHAT tắt riêng bốn câu', async () => {
    for (const [limits, off, passes] of [[{ text: false }, 'text', 'nice'], [{ chat: false }, 'chat', 'chào']] as const) {
      const { a, b } = await waitingRoom(new OnlineTable(limits));
      expect(a.state.service).toEqual([off]);
      a.session.say('chào'); a.session.chat('nice'); await a.table.run(.2);
      expect(a.of('error').map(m => m.code)).toEqual([off + '-off']); expect(b.of('chat').map(m => 'text' in m ? m.text : m.phrase)).toEqual([passes]);
    }
    expect(problemText('text-off')).not.toBe(problemText('chat-off'));
  });

  it('tắt ghép trận: từ chối với lý do riêng, phòng riêng và chat vẫn dùng được', async () => {
    const table = new OnlineTable({ matchmaking: false }), { a, b } = await privateMatch(table);
    a.session.chat('nice'); await table.run(.2);
    expect(b.heard).toMatchObject([{ phrase: 'nice', name: 'Tên 1', mine: false }]);

    const c = new Seat(table, 3);
    c.session.quick(CHOICE); await table.until(() => c.state.problem !== null, 5);
    expect(c.state).toMatchObject({ status: 'lobby', busy: false, problem: 'matchmaking-off', service: ['matchmaking'] });
    expect(table.lobby.stats.queue).toBe(0);
    c.session.create({ points: 11, ...CHOICE }); await table.until(() => c.room !== null, 5);
  }, 30_000);

  it('tắt toàn bộ: không ai vào được, không hỏi Jbam, thử lại sau khi bật thì được', async () => {
    let asked = 0;
    const authenticate = async (token: string) => { asked++; return { user: { id: Number(token.slice(5)), name: 'x', avatar: null } }; };
    const table = new OnlineTable({ online: false }, { authenticate }), a = new Seat(table, 1);
    a.session.create({ points: 11, ...CHOICE });
    await table.until(() => a.state.status === 'failed', 5);
    expect(a.state.problem).toBe('online-off'); expect(asked).toBe(0); expect(a.wires).toHaveLength(1);
    // Restarted with online play switched on again.
    table.lobby = new OnlineTable({}, { now: () => table.now }).lobby;
    a.session.retry(); await table.until(() => a.room !== null, 5);
    expect(a.state.service).toEqual([]);
  });

  it('mất chỗ vì máy chủ khởi động lại ở trạng thái tắt: báo ngay, không chờ hết giờ nối lại', async () => {
    const table = new OnlineTable(), { a } = await waitingRoom(table);
    table.lobby = new OnlineTable({ online: false }, { now: () => table.now }).lobby;
    a.wire.cut(); await table.run(3);
    expect(a.state).toMatchObject({ status: 'failed', problem: 'online-off', room: null });
  });

  it('tắt online: người còn chạy bản cũ được báo tải lại, không nhận mã lỗi mà bản đó chưa biết', () => {
    const table = new OnlineTable({ online: false }), got: { code?: string }[] = [];
    const client = table.lobby.open({ send: text => { got.push(JSON.parse(text)); }, close: () => {}, buffered: 0 });
    table.lobby.receive(client, JSON.stringify({ type: 'hello', v: 3, token: 'user-1' }));
    expect(got.map(m => m.code)).toEqual(['version']);
  });

  it('mặc định mọi thứ đều bật, và lời chào không có thêm trường nào', async () => {
    const table = new OnlineTable(), a = new Seat(table, 1);
    a.session.connect(); await table.run(.2);
    expect(table.lobby.off).toEqual([]); expect(a.of('welcome')).toEqual([{ type: 'welcome', user: { id: 1, name: 'Tên 1', avatar: null }, seated: false }]);
  });
});

describe('D08-04 · hỏi trạng thái dịch vụ', () => {
  let server: MatchServer | undefined;
  afterEach(async () => { await server?.close(); server = undefined; });
  const ask = (port: number) => askService((url, init) => fetch(`http://127.0.0.1:${port}${url}`, init));
  const start = async (limits: object) => (server = await startMatchServer({ port: 0, host: '127.0.0.1', limits,
    authenticate: async () => ({ error: 'auth' }), createMatch: () => new Promise(() => {}) })).port;

  it('không cần đăng nhập, cùng địa chỉ với socket; máy chủ ngừng thì là "down"', async () => {
    const port = await start({ matchmaking: false, chat: false });
    expect(await ask(port)).toEqual(['matchmaking', 'chat']);
    expect((await fetch(`http://127.0.0.1:${port}/badminton/ws`, { method: 'POST' })).status).toBe(404);
    await server!.close();
    expect(await ask(port)).toBe('down');
  });

  it.each([
    ['proxy báo máy chủ ngừng', 502, '{"ok":false}', 'down'], ['trang khác chen vào', 200, '<html>', 'down'],
    // A match server from before the switches has none, so everything is on.
    ['máy chủ bản cũ', 404, '{"ok":false}', []], ['trả lời thiếu', 200, '{"ok":true}', []],
  ])('%s', async (_, status, body, expected) => { expect(await askService(async () => new Response(body, { status }))).toEqual(expected); });

  it.each([
    ['tài khoản ngừng', 502, 'account-down'], ['tài khoản lỗi', 500, 'account-down'], ['tài khoản trả lời, chưa đăng nhập', 401, ['chat']],
  ])('D02-04: máy chủ trận còn chạy, %s', async (_, status, expected) => {
    const asked: string[] = [];
    const service = await askService(async url => { asked.push(String(url)); return String(url) === '/api/me' ? new Response('', { status }) : new Response('{"off":["chat"]}'); });
    expect(service).toEqual(expected); expect(asked).toEqual(['/badminton/ws', '/api/me']);
    expect(await askService(async url => { if (String(url) === '/api/me') throw new TypeError('no network'); return new Response('{}'); })).toBe('account-down');
  });

  it('mỗi trạng thái có một câu riêng, và luôn nói rõ vẫn đấu máy được khi không chơi online được', () => {
    expect(serviceProblem([], true)).toBeNull(); expect(serviceProblem(['chat'], true)).toBeNull();
    expect(serviceProblem(['matchmaking'])).toBeNull(); expect(serviceProblem(['matchmaking'], true)).toBe('matchmaking-off');
    expect(serviceProblem(['ranked'], true)).toBeNull(); expect(serviceProblem(['ranked'], true, true)).toBe('ranked-off'); expect(serviceProblem(['matchmaking', 'ranked'], true, true)).toBe('matchmaking-off');
    expect(serviceProblem(['online', 'matchmaking'], true)).toBe('online-off'); expect(serviceProblem('down')).toBe('lost'); expect(serviceProblem('account-down')).toBe('auth-unavailable');
    for (const problem of ['online-off', 'lost', 'auth-unavailable'] as const) expect(problemText(problem)).toContain('đấu máy');
  });
});
