import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { friendlyConfig, type FriendlyPage } from '../../src/clubs/FriendlyApi';
import { MINUTE, tournamentServer, type TournamentServer } from './tournamentServer';

let t: TournamentServer;
afterEach(() => t.close());
const error = (status: number, code: string) => ({ status, body: { error: code } });
const view = async (id: number): Promise<FriendlyPage> => (await t.call(id, 'GET', '/friendlies')).body;
const invite = (by: number, club: number, people: number[], change: object = {}) => t.call(by, 'POST', '/friendlies', { club, format: 'doubles', points: 21, people, ...change });
const accept = (by: number, id: number, people: number[]) => t.call(by, 'PUT', `/friendlies/${id}/team`, { people });
/** Clubs X (1 owner, 2, 3) and Y (11 owner, 12, 13). */
const clubs = async (options = {}) => { t = await tournamentServer(options); return [await t.found('Đội X', 1, 2, 3), await t.found('Đội Y', 11, 12, 13)]; };

describe('G03-04 giao hữu liên câu lạc bộ', () => {
  it('G03-04 X thắng Y 21–15: hai bên cùng kết quả, một thắng một thua, đếm một lần, không đụng tới hạng', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 't8-')), 'game.db'), [, y] = await clubs({ file });
    expect((await invite(1, y, [1, 2])).status).toBe(200);
    expect((await view(12)).open).toMatchObject([{ state: 'invited', host: false, rival: 'Đội X', others: [{ id: 1 }, { id: 2 }] }]);
    expect((await accept(11, 1, [12, 13])).status).toBe(200);
    const room = (await view(2)).open[0].room;
    expect(room).toBe('ROOM1');
    expect((await view(12)).open[0].room).toBe(room);
    expect((await view(3)).open[0]).not.toHaveProperty('room');
    expect([...t.reserved.values()]).toEqual([{ key: 'friendly:1', kind: 'club', format: 'doubles', points: 21, seats: { s1: 1, s2: 2, s3: 12, s4: 13 }, code: 'ROOM1' }]);
    const play = () => t.report('friendly:1', 'f1', [1, 2], [12, 13], { kind: 'club' });
    expect([play(), play()]).toEqual([true, false]);
    t.report('friendly:1', 'f2', [1, 2], [12, 13], { kind: 'club' });
    const check = async () => {
      const at = t.game.now, [x, other] = [await view(3), await view(13)];
      expect(x).toMatchObject({ open: [], record: { season: 'Mùa 1', won: 1, lost: 0 }, played: [{ rival: 'Đội Y', won: true, score: [21, 15], at }] });
      expect(other).toMatchObject({ open: [], record: { season: 'Mùa 1', won: 0, lost: 1 }, played: [{ rival: 'Đội X', won: false, score: [15, 21], at }] });
    };
    await check();
    for (const id of [1, 2, 12, 13]) expect(t.ranked.rating(id, 'doubles')).toEqual({ rating: 1500, played: 0 });
    expect(t.rows('SELECT * FROM rating_changes')).toEqual([]);
    const { now } = t.game;
    await t.close(); t = await tournamentServer({ file, now });
    expect(play()).toBe(false);
    await check();
  });
  it('sai người, sai loại, trận hỏng, chưa nhận lời: không tính', async () => {
    const [, y] = await clubs();
    await invite(1, y, [1, 2]);
    t.report('friendly:1', 'early', [1, 2], [12, 13], { kind: 'club' });
    await accept(11, 1, [12, 13]);
    t.report('friendly:1', 'people', [1, 3], [12, 13], { kind: 'club' }); t.report('friendly:1', 'kind', [1, 2], [12, 13], { kind: 'tournament' }); t.report('friendly:1', 'quick', [1, 2], [12, 13], { kind: 'private' });
    t.report('friendly:1', 'service', [1, 2], [12, 13], { kind: 'club', end: 'service', won: null }); t.report('friendly:9', 'none', [1, 2], [12, 13], { kind: 'club' });
    expect((await view(1)).record).toEqual({ season: 'Mùa 1', won: 0, lost: 0 });
    expect((await view(1)).open).toHaveLength(1);
    // The sides may stand the other way round.
    t.report('friendly:1', 'good', [12, 13], [1, 2], { kind: 'club' });
    expect((await view(1)).played).toMatchObject([{ won: false, score: [15, 21] }]);
  });
  it('chỉ chủ hoặc quản lý mời và nhận; đội là người của câu lạc bộ; một lời mời giữa hai bên', async () => {
    const [x, y] = await clubs();
    expect(await invite(2, y, [1, 2])).toEqual(error(403, 'not-allowed'));
    expect(await invite(50, y, [50, 51])).toEqual(error(404, 'not-found'));
    expect(await t.call(50, 'GET', '/friendlies')).toEqual(error(404, 'not-found'));
    expect(await invite(1, x, [1, 2])).toEqual(error(400, 'bad-request'));
    expect(await invite(1, 99, [1, 2])).toEqual(error(404, 'not-found'));
    expect(await invite(1, y, [1, 12])).toEqual(error(409, 'not-in-club'));
    for (const change of [{ people: [1] }, { people: [1, 1] }, { people: 'x' }, { format: 'x' }, { points: 15 }, { club: 'x' }]) expect((await invite(1, y, [1, 2], change)).status, JSON.stringify(change)).toBeGreaterThanOrEqual(400);
    const both = await Promise.all([invite(1, y, [1, 2]), invite(11, x, [11, 12])]);
    expect(both.map(a => a.status).sort()).toEqual([200, 409]);
    expect(both.find(a => a.status === 409)!.body.error).toBe('already-invited');
    const [host, guest] = both[0].status === 200 ? [1, 11] : [11, 1], { id } = (await view(host)).open[0];
    expect(await accept(host, id, [host, host + 1])).toEqual(error(409, 'not-for-you'));
    expect(await accept(guest + 1, id, [guest, guest + 1])).toEqual(error(403, 'not-allowed'));
    expect(await accept(guest, id, [guest, host])).toEqual(error(409, 'not-in-club'));
    expect((await accept(guest, id, [guest, guest + 2])).status).toBe(200);
    expect(await accept(guest, id, [guest, guest + 1])).toEqual(error(409, 'friendly-over'));
    // Named by somebody else, so told by mail; and the owner of the invited club is told of the invitation.
    expect((await t.call(guest + 2, 'GET', '/mail')).body.mails).toHaveLength(1);
    expect((await t.call(guest, 'GET', '/mail')).body.mails).toHaveLength(1);
  });
  it('lời mời hết hạn, bị từ chối, hoặc mất khi một câu lạc bộ giải tán', async () => {
    const [, y] = await clubs();
    const singles = { format: 'singles', points: 11 };
    await invite(1, y, [1], singles);
    t.game.now += friendlyConfig.inviteHours * 60 * MINUTE - 1;
    expect((await view(11)).open).toHaveLength(1);
    t.game.now += 1;
    expect((await view(11)).open).toEqual([]);
    expect(await accept(11, 1, [11])).toEqual(error(409, 'friendly-over'));
    await invite(1, y, [1], singles);
    expect(await t.call(13, 'DELETE', '/friendlies/2')).toEqual(error(403, 'not-allowed'));
    expect((await t.call(11, 'DELETE', '/friendlies/2')).body.open).toEqual([]);
    expect(await t.call(50, 'DELETE', '/friendlies/2')).toEqual(error(404, 'not-found'));
    await invite(1, y, [1], singles); await accept(11, 3, [11]); await view(1);
    expect((await t.call(11, 'DELETE', '/clubs/' + y, { name: 'Đội Y' })).status).toBe(200);
    expect((await view(1)).open).toEqual([]);
    expect(t.released).toContain('friendly:3');
  });
  it('người mời rời đi trước khi bên kia nhận: phải mời lại', async () => {
    const [x, y] = await clubs();
    await invite(1, y, [2, 3]);
    await t.call(2, 'DELETE', `/clubs/${x}/members/2`);
    expect(await accept(11, 1, [11, 12])).toEqual(error(409, 'team-changed'));
  });
  it('hủy khi đang đánh không xóa được trận thua', async () => {
    const [, y] = await clubs();
    await invite(1, y, [1, 2]); await accept(11, 1, [12, 13]);
    // The report says the match began a minute before it ended.
    await t.call(1, 'DELETE', '/friendlies/1');
    t.report('friendly:1', 'lost', [1, 2], [12, 13], { kind: 'club', won: 'far' });
    expect((await view(1)).record).toMatchObject({ won: 0, lost: 1 });
    await invite(1, y, [1, 2]); await accept(11, 2, [12, 13]); await t.call(1, 'DELETE', '/friendlies/2');
    t.game.now += 5 * MINUTE;
    t.report('friendly:2', 'after', [1, 2], [12, 13], { kind: 'club' });
    expect((await view(1)).record).toMatchObject({ won: 0, lost: 1 });
  });
});
