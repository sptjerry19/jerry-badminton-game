import { Channels, type ChannelOptions } from '../../server/game/Channels';
import { Clubs } from '../../server/game/Clubs';
import { Profiles } from '../../server/game/Profiles';
import { Ranked } from '../../server/game/Ranked';
import { Wallet } from '../../server/game/Wallet';
import { MatchHistory } from '../../server/MatchHistory';
import type { ClubList, MyClub } from '../../src/clubs/ClubApi';
import { GameServer } from './gameServer';
import { member } from './rankedServer';

/** The real match server with clubs and channels; everybody signs in with their own id as the token. */
export async function clubServer({ common = 'off', operators = [] }: { common?: ChannelOptions['common']; operators?: number[] } = {}) {
  const game = new GameServer(operators), { store, api } = game, now = () => game.now;
  new Profiles(store, api, { ranked: new Ranked(store, { now }), wallet: new Wallet(store, api, { now }), history: new MatchHistory(null) });
  const clubs = new Clubs(store, api), channels = new Channels(store, api, { clubs, common, operators, clock: now, log: (event, detail) => game.logged.push([event, detail]) });
  await game.start({ authenticate: async token => ({ user: member(Number(token)) }) });
  const call = (id: number, method: string, path: string, body: object = {}) => game.call(String(id), method, path, body);
  const mine = async (id: number): Promise<MyClub> => (await call(id, 'GET', '/clubs/mine')).body;
  const find = async (id: number, search = ''): Promise<ClubList> => (await call(id, 'GET', '/clubs?search=' + encodeURIComponent(search))).body;
  /** A club of `owner` with members, let in one after the other. */
  const found = async (name: string, owner: number, ...members: number[]): Promise<number> => {
    const club: number = (await call(owner, 'POST', '/clubs', { name })).body.club.id;
    for (const id of members) { await call(id, 'PUT', `/clubs/${club}/request`); await call(owner, 'PUT', `/clubs/${club}/members/${id}`); }
    return club;
  };
  const rows = (sql: string, ...values: number[]) => store.sql(sql).all(...values).map(row => ({ ...row }));
  return { game, store, clubs, channels, call, mine, find, found, rows, close: () => game.close() };
}
export type ClubServer = Awaited<ReturnType<typeof clubServer>>;
