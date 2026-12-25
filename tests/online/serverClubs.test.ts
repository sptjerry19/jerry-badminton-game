import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Channels } from '../../server/game/Channels';
import { clubConfig } from '../../server/game/Clubs';
import { ApiError } from '../../server/game/GameApi';
import { clubServer, type ClubServer } from './clubServer';
import { tournamentServer, type TournamentServer } from './tournamentServer';

let t: ClubServer;
afterEach(() => t.close());
const missing = { status: 404, body: { error: 'not-found' } };
const names = async (id: number) => (await t.mine(id)).club?.members.map(m => [m.id, m.role]);

describe('G03 câu lạc bộ', () => {
  it('tạo, tìm, xin vào, duyệt; gửi lại từng bước không đổi gì', async () => {
    t = await clubServer();
    const made = await t.call(1, 'POST', '/clubs', { name: '  Cầu   Lông Đà Nẵng ' });
    expect(made).toMatchObject({ status: 200, body: { club: { id: 1, name: 'Cầu Lông Đà Nẵng', role: 'owner', members: [{ id: 1, name: 'Người 1', role: 'owner' }], requests: [] } } });
    expect((await t.call(1, 'POST', '/clubs', { name: 'Cầu Lông Đà Nẵng' })).body.club.id).toBe(1);
    expect((await t.find(2, 'LÔNG đà')).clubs).toEqual([{ id: 1, name: 'Cầu Lông Đà Nẵng', members: 1, requested: false }]);
    for (let n = 0; n < 2; n++) expect((await t.call(2, 'PUT', '/clubs/1/request')).status).toBe(200);
    expect(await t.mine(2)).toMatchObject({ club: null, requests: [{ id: 1, requested: true }] });
    expect((await t.mine(1)).club!.requests).toEqual([{ id: 2, name: 'Người 2', avatar: null }]);
    for (let n = 0; n < 2; n++) expect((await t.call(1, 'PUT', '/clubs/1/members/2')).status).toBe(200);
    expect(await names(2)).toEqual([[1, 'owner'], [2, 'member']]);
    expect((await t.mine(2)).club).not.toHaveProperty('requests');
    expect((await t.mine(1)).club!.requests).toEqual([]);
  });
  it('tên: không phân biệt hoa thường, giữ dấu, có giới hạn độ dài và ký tự', async () => {
    t = await clubServer();
    await t.found('Cầu Lông', 1);
    expect(await t.call(2, 'POST', '/clubs', { name: 'CẦU LÔNG' })).toEqual({ status: 409, body: { error: 'name-taken' } });
    // The same letters written with combining marks, and in full width.
    expect((await t.call(2, 'POST', '/clubs', { name: 'cầu lông'.normalize('NFD') })).body.error).toBe('name-taken');
    for (const name of ['ab', 'x'.repeat(31), '123', '<b>abc</b>', 'abc\u200bdef', 'abc\u202edef', 'Јerry club', 7, null, 'a'.repeat(5000)])
      expect(await t.call(2, 'POST', '/clubs', { name }), String(name).slice(0, 20)).toEqual({ status: 400, body: { error: 'bad-name' } });
    expect((await t.call(2, 'POST', '/clubs', { name: 'Cau Long' })).status).toBe(200);
  });
  it('tên không nhận chữ trông giống chữ khác; chữ Việt có dấu nào cũng được', async () => {
    t = await clubServer();
    for (const name of ['\u00d0ội A', '\u0189ội A', 'Hano\u0131', 'H\u0251noi', 'Jerry Cl\u1d1cb', 'abc\u01c3', 'Ha\u0301\u0301 Noi', 'Hà\u0307 Nội', 'Señor', 'Straße', '\u3164\u3164\u3164abc'])
      expect(await t.call(2, 'POST', '/clubs', { name }), name).toEqual({ status: 400, body: { error: 'bad-name' } });
    const good = ['Đội A', 'ĂẰẮẲẴẶ ÂẦẤẨẪẬ', 'ÀÁẢÃẠ ÈÉẺẼẸ', 'ÊỀẾỂỄỆ ÌÍỈĨỊ', 'ÒÓỎÕỌ ÔỒỐỔỖỘ', 'ƠỜỚỞỠỢ ÙÚỦŨỤ', 'ƯỪỨỬỮỰ ỲÝỶỸỴ', "K.O. & 'Smash-21'"];
    for (const [n, name] of good.entries()) for (const form of [name, name.normalize('NFD').toLowerCase()]) {
      const { status, body } = await t.call(10 + n, 'POST', '/clubs', { name: form });
      expect([status, body.club?.name ?? body.error], name).toEqual(form === name ? [200, name] : [409, 'in-club']);
    }
  });
  it('tìm không cần dấu, tên thì vẫn phân biệt dấu', async () => {
    t = await clubServer();
    await t.found('Đội Đà Nẵng', 1); await t.found('Doi Da Nang', 2);
    for (const search of ['doi da', 'ĐỘI ĐÀ', 'đôi da', 'nang'.normalize('NFD')]) expect((await t.find(3, search)).clubs.map(c => c.name).sort(), search).toEqual(['Doi Da Nang', 'Đội Đà Nẵng']);
    expect((await t.find(3, 'doix')).clubs).toEqual([]);
  });
  it('hai người tạo cùng tên cùng lúc: một câu lạc bộ', async () => {
    t = await clubServer();
    const answers = await Promise.all([1, 2, 3].map(id => t.call(id, 'POST', '/clubs', { name: 'Jerry' })));
    expect(answers.map(a => a.status).sort()).toEqual([200, 409, 409]);
  });
  it('mỗi người một câu lạc bộ: vào rồi thì các yêu cầu khác mất, duyệt cùng lúc ở hai nơi chỉ một nơi được', async () => {
    t = await clubServer();
    const [x, y] = [await t.found('Đội X', 1), await t.found('Đội Y', 2)];
    for (const club of [x, y]) await t.call(3, 'PUT', `/clubs/${club}/request`);
    const answers = await Promise.all([t.call(1, 'PUT', `/clubs/${x}/members/3`), t.call(2, 'PUT', `/clubs/${y}/members/3`)]);
    expect(answers.map(a => a.status).sort()).toEqual([200, 404]);
    expect(t.rows('SELECT account FROM club_members WHERE account = 3')).toHaveLength(1);
    expect(t.rows('SELECT * FROM club_requests')).toEqual([]);
    expect(await t.call(3, 'POST', '/clubs', { name: 'Đội Z' })).toEqual({ status: 409, body: { error: 'in-club' } });
    expect((await t.call(3, 'PUT', `/clubs/${(await t.mine(3)).club!.id === x ? y : x}/request`)).body.error).toBe('in-club');
  });
  it('giới hạn: yêu cầu của một người, của một câu lạc bộ, số thành viên', async () => {
    t = await clubServer();
    const kept = { ...clubConfig };
    Object.assign(clubConfig, { requestsPerAccount: 2, requestsPerClub: 2, members: 2 });
    try {
      const clubs = [await t.found('Đội A', 1), await t.found('Đội B', 2), await t.found('Đội C', 3)];
      const ask = (id: number, n: number) => t.call(id, 'PUT', `/clubs/${clubs[n]}/request`);
      expect([(await ask(4, 0)).status, (await ask(4, 1)).status, (await ask(4, 2)).body.error, (await ask(4, 1)).status]).toEqual([200, 200, 'too-many-requests', 200]);
      expect([(await ask(5, 0)).status, (await ask(6, 0)).body.error]).toEqual([200, 'requests-full']);
      expect((await t.call(4, 'DELETE', `/clubs/${clubs[1]}/request`)).status).toBe(200);
      expect((await t.mine(4)).requests.map(c => c.id)).toEqual([clubs[0]]);
      const both = await Promise.all([4, 5].map(id => t.call(1, 'PUT', `/clubs/${clubs[0]}/members/${id}`)));
      expect(both.map(a => a.body.error ?? 'ok').sort()).toEqual(['club-full', 'ok']);
    } finally { Object.assign(clubConfig, kept); }
  });
  it('vai trò: quản lý duyệt, từ chối, đưa thành viên ra; chỉ chủ đặt quản lý, chuyển quyền, giải tán', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2, 3, 4), at = `/clubs/${club}`, refused = { status: 403, body: { error: 'not-allowed' } };
    expect((await t.call(1, 'PUT', at + '/members/2/role', { role: 'manager' })).status).toBe(200);
    for (const id of [5, 6]) await t.call(id, 'PUT', at + '/request');
    // An ordinary member.
    for (const [method, path, body] of [['PUT', '/members/5'], ['DELETE', '/requests/5'], ['DELETE', '/members/4'], ['PUT', '/members/3/role', { role: 'manager' }], ['PUT', '/owner', { account: 3 }], ['DELETE', '', { name: 'Đội A' }]] as const)
      expect(await t.call(3, method, at + path, { ...body, role: (body as any)?.role ?? 'owner', user: 1 }), path).toEqual(refused);
    // A manager.
    expect((await t.call(2, 'PUT', at + '/members/5')).status).toBe(200);
    for (let n = 0; n < 2; n++) expect((await t.call(2, 'DELETE', at + '/requests/6')).status).toBe(200);
    expect((await t.call(2, 'DELETE', at + '/members/4')).status).toBe(200);
    for (const [method, path, body] of [['DELETE', '/members/1'], ['PUT', '/members/3/role', { role: 'manager' }], ['PUT', '/owner', { account: 2 }], ['DELETE', '', { name: 'Đội A' }]] as const) expect(await t.call(2, method, at + path, body), path).toEqual(refused);
    await t.call(1, 'PUT', at + '/members/3/role', { role: 'manager' });
    expect(await t.call(2, 'DELETE', at + '/members/3')).toEqual(refused);
    expect((await t.call(1, 'PUT', at + '/members/1/role', { role: 'member' })).status).toBe(409);
    for (const role of ['owner', '', 7]) expect((await t.call(1, 'PUT', at + '/members/3/role', { role })).status).toBe(400);
    expect(await names(1)).toEqual([[1, 'owner'], [2, 'manager'], [3, 'manager'], [5, 'member']]);
  });
  it('chuyển quyền: luôn đúng một chủ, gửi lại không đổi gì, chủ phải chuyển hoặc giải tán trước khi rời', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2, 3), at = `/clubs/${club}`;
    expect(await t.call(1, 'DELETE', at + '/members/1')).toEqual({ status: 409, body: { error: 'owner-stays' } });
    expect(await t.call(1, 'PUT', at + '/owner', { account: 9 })).toEqual(missing);
    const both = await Promise.all([t.call(1, 'PUT', at + '/owner', { account: 2 }), t.call(1, 'PUT', at + '/owner', { account: 3 })]);
    expect(both.map(a => a.status).sort()).toEqual([200, 403]);
    const heir = both[0].status === 200 ? 2 : 3;
    expect((await t.call(1, 'PUT', at + '/owner', { account: heir })).status).toBe(200);
    expect((await names(1))!.filter(([, role]) => role === 'owner')).toEqual([[heir, 'owner']]);
    expect((await t.call(1, 'DELETE', at + '/members/1')).status).toBe(200);
    expect((await t.mine(1)).club).toBeNull();
  });
  it('cơ sở dữ liệu tự giữ đúng một chủ là thành viên', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2);
    expect(() => t.store.sql('UPDATE clubs SET owner = NULL WHERE id = ?').run(club)).toThrow();
    expect(() => t.store.sql('UPDATE clubs SET owner = 9 WHERE id = ?').run(club)).toThrow();
    expect(() => t.store.sql('DELETE FROM club_members WHERE account = 1').run()).toThrow();
    expect((await names(1))![0]).toEqual([1, 'owner']);
  });
  it('giải tán cần đúng tên; sau đó không tìm được, không vào được, tên dùng lại không trả quyền cũ', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2), at = `/clubs/${club}`;
    await t.call(3, 'PUT', at + '/request');
    for (const name of [undefined, '', 'Đội B']) expect(await t.call(1, 'DELETE', at, { name })).toEqual({ status: 400, body: { error: 'name-differs' } });
    const [gone, late] = await Promise.all([t.call(1, 'DELETE', at, { name: 'Đội A' }), t.call(1, 'PUT', at + '/members/3')]);
    expect(gone.status).toBe(200); expect([200, 404]).toContain(late.status);
    expect((await t.find(3)).clubs).toEqual([]);
    for (const id of [1, 2, 3]) expect(await t.mine(id)).toEqual({ club: null, requests: [] });
    for (const [method, path] of [['PUT', '/request'], ['PUT', '/members/3'], ['PUT', '/owner'], ['DELETE', '']]) expect(await t.call(1, method, at + path, { name: 'Đội A', account: 2 })).toEqual(missing);
    expect(await t.found('Đội A', 4)).not.toBe(club);
    expect((await t.mine(2)).club).toBeNull();
  });
  it('một tính năng khác có thể cấm giải tán', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1);
    t.clubs.onDissolve(() => { throw new ApiError(409, 'club-in-tournament'); });
    expect(await t.call(1, 'DELETE', `/clubs/${club}`, { name: 'Đội A' })).toEqual({ status: 409, body: { error: 'club-in-tournament' } });
    expect(await names(1)).toEqual([[1, 'owner']]);
  });
  it('người ngoài nhận cùng một câu trả lời như với câu lạc bộ không tồn tại', async () => {
    t = await clubServer();
    const club = await t.found('Đội A', 1, 2);
    for (const id of [club, 999, 'abc', '1e0', '9'.repeat(30)]) for (const [method, path] of [['PUT', '/members/3'], ['DELETE', '/members/2'], ['DELETE', '/requests/2'], ['PUT', '/members/2/role'], ['PUT', '/owner'], ['DELETE', '']])
      expect(await t.call(3, method, `/clubs/${id}${path}`, { role: 'manager', account: 2, name: 'Đội A' }), `${method} ${id}${path}`).toEqual(missing);
    expect(JSON.stringify((await t.find(3)).clubs)).not.toMatch(/owner|Người/);
  });
  it('danh sách tìm được chia trang, không lặp', async () => {
    t = await clubServer();
    for (let id = 1; id <= clubConfig.page + 2; id++) await t.found('Đội ' + String.fromCharCode(64 + id), id);
    const [one, two] = [(await t.call(50, 'GET', '/clubs?page=1')).body, (await t.call(50, 'GET', '/clubs?page=2')).body];
    expect([one.pages, one.clubs.length, two.clubs.length]).toEqual([2, clubConfig.page, 2]);
    expect(new Set([...one.clubs, ...two.clubs].map(c => c.id)).size).toBe(clubConfig.page + 2);
    expect((await t.call(50, 'GET', '/clubs?page=99')).body.page).toBe(2);
    expect((await t.call(50, 'GET', '/clubs?search=%25')).body.clubs).toEqual([]);
  });
});

describe('G03 ca kiểm thử theo đặc tả', () => {
  const A = 1, B = 2, C = 3, NAME = 'Shuttle-17';
  /** These need friendlies, the channel or a restart, which `clubServer` does not give. `t` is what `afterEach` closes. */
  async function full(options: { file?: string; now?: number } = {}): Promise<TournamentServer> {
    const server = await tournamentServer(options);
    new Channels(server.store, server.game.api, { clubs: server.clubs, operators: [], clock: () => server.game.now });
    t = server as unknown as ClubServer;
    return server;
  }
  const club = async (s: TournamentServer, id: number) => (await s.call(id, 'GET', '/clubs/mine')).body;
  const roles = async (s: TournamentServer, id: number) => (await club(s, id)).club?.members.map((m: { id: number; role: string }) => [m.id, m.role]);
  const say = (s: TournamentServer, id: number, at: number, text: string) => { s.game.now += 5000; return s.call(id, 'POST', `/channels/${at}/messages`, { text, client: 'client-' + s.game.now }); };

  it('G03-01 A tạo, B tìm bằng tên và xin hai lần; A duyệt B rồi từ chối yêu cầu của C', async () => {
    t = await clubServer();
    const id: number = (await t.call(A, 'POST', '/clubs', { name: NAME })).body.club.id, at = `/clubs/${id}`;
    expect((await t.find(B, NAME)).clubs.map(c => c.id)).toEqual([id]);
    for (let n = 0; n < 2; n++) expect((await t.call(B, 'PUT', at + '/request')).status).toBe(200);
    expect(await names(A)).toEqual([[A, 'owner']]);
    expect((await t.mine(A)).club!.requests!.map(r => r.id)).toEqual([B]);
    expect(await t.call(B, 'GET', `/channels/${id}/messages`)).toEqual(missing);
    await t.call(A, 'PUT', `${at}/members/${B}`);
    await t.call(C, 'PUT', at + '/request');
    expect((await t.call(A, 'DELETE', `${at}/requests/${C}`)).status).toBe(200);
    expect(await names(A)).toEqual([[A, 'owner'], [B, 'member']]);
    expect((await t.mine(A)).club!.requests).toEqual([]);
    expect(await t.mine(C)).toEqual({ club: null, requests: [] });
  });
  it('G03-02 C không duyệt được, B duyệt được nhưng không tự chuyển chủ; A chuyển cho B, cả ba đăng nhập lại', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'g03-')), 'game.db');
    let s = await full({ file });
    const id = await s.found(NAME, A, B, C), at = `/clubs/${id}`;
    await s.call(A, 'PUT', `${at}/members/${B}/role`, { role: 'manager' });
    await s.call(4, 'PUT', at + '/request');
    expect((await s.call(C, 'PUT', at + '/members/4')).status).toBe(403);
    expect((await s.call(B, 'PUT', at + '/members/4')).status).toBe(200);
    expect((await s.call(B, 'PUT', at + '/owner', { account: C })).status).toBe(403);
    expect((await s.call(B, 'PUT', at + '/owner', { account: B })).status).toBe(403);
    expect((await roles(s, A))[0]).toEqual([A, 'owner']);
    expect((await s.call(A, 'PUT', at + '/owner', { account: B })).status).toBe(200);
    const { now } = s.game;
    await s.close(); s = await full({ file, now });
    for (const who of [A, B, C]) expect(await roles(s, who)).toEqual([[B, 'owner'], [A, 'member'], [C, 'member'], [4, 'member']]);
    expect([(await club(s, A)).club.role, (await club(s, C)).club.role]).toEqual(['member', 'member']);
    for (const [method, path, body] of [['PUT', '/owner', { account: A }], ['PUT', `/members/${C}/role`, { role: 'manager' }], ['DELETE', '', { name: NAME }]] as const)
      expect((await s.call(A, method, at + path, body)).status, path).toBe(403);
    expect(s.rows('SELECT owner FROM clubs WHERE id = ?', id)).toEqual([{ owner: B }]);
  });
  it('G03-05 hủy thì câu lạc bộ còn nguyên; giải tán thì hết nhận người, lời mời hết hiệu lực, kênh ngừng, câu lạc bộ khác không đổi', async () => {
    const s = await full();
    const id = await s.found(NAME, A, B), other = await s.found('Đội Y', 11, 12), third = await s.found('Đội Z', 21, 22), at = `/clubs/${id}`;
    await say(s, 11, other, 'của Y');
    // Cancelling sends nothing, so nothing may have changed: the panel's "Hủy" is checked in the browser run.
    expect((await s.call(C, 'GET', `/clubs?search=${NAME}`)).body.clubs).toHaveLength(1);
    expect(await roles(s, B)).toEqual([[A, 'owner'], [B, 'member']]);
    await say(s, A, id, 'tin thử');
    expect((await s.call(B, 'GET', `/channels/${id}/messages`)).body.messages.map((m: { text: string }) => m.text)).toEqual(['tin thử']);
    // What counts as an invitation today: a request to join, and a friendly asked of the club or by it.
    await s.call(C, 'PUT', at + '/request'); await s.call(C, 'PUT', `/clubs/${third}/request`);
    const invite = (by: number, to: number, people: number[]) => s.call(by, 'POST', '/friendlies', { club: to, format: 'singles', points: 21, people });
    expect([(await invite(11, id, [11])).status, (await invite(21, other, [21])).status]).toEqual([200, 200]);
    expect((await s.call(A, 'DELETE', at, { name: NAME })).status).toBe(200);
    expect((await s.call(C, 'GET', `/clubs?search=${NAME}`)).body.clubs).toEqual([]);
    expect(await club(s, B)).toEqual({ club: null, requests: [] });
    expect((await s.call(4, 'PUT', at + '/request')).status).toBe(404);
    expect((await s.call(A, 'PUT', `${at}/members/${C}`)).status).toBe(404);
    for (const who of [A, B]) {
      expect((await s.call(who, 'GET', `/channels/${id}/messages`)).status).toBe(404);
      expect((await say(s, who, id, 'còn không')).status).toBe(404);
    }
    expect((await s.call(A, 'GET', '/friendlies')).status).toBe(404);
    expect((await s.call(11, 'GET', '/friendlies')).body.open.map((f: { rival: string }) => f.rival)).toEqual(['Đội Z']);
    expect((await s.call(11, 'PUT', '/friendlies/1/team', { people: [11] })).body.error).toBe('friendly-over');
    expect((await club(s, C)).requests.map((r: { id: number }) => r.id)).toEqual([third]);
    expect(await roles(s, 11)).toEqual([[11, 'owner'], [12, 'member']]);
    expect((await s.call(12, 'GET', `/channels/${other}/messages`)).body.messages.map((m: { text: string }) => m.text)).toEqual(['của Y']);
  });
});
