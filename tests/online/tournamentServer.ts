import { Clubs } from '../../server/game/Clubs';
import type { ReservedRoom } from '../../server/game/EventRooms';
import { Friendlies } from '../../server/game/Friendlies';
import { Gifts } from '../../server/game/Gifts';
import { Profiles } from '../../server/game/Profiles';
import { Ranked } from '../../server/game/Ranked';
import { Tournaments } from '../../server/game/Tournaments';
import { MatchHistory } from '../../server/MatchHistory';
import type { MatchResult } from '../../src/net/MatchResult';
import type { TournamentPage } from '../../src/tournaments/TournamentApi';
import { GameServer, START } from './gameServer';
import { match, member } from './rankedServer';

export const MINUTE = 60_000, OPERATOR = 99;
let tickets = 0;
/** A ticket as the client makes one. */
export const ticket = () => `00000000-0000-4000-8000-${String(++tickets).padStart(12, '0')}`;

/** The real match server with tournaments, friendlies and what they need. The lobby is a stand-in that only keeps the reserved rooms. */
export async function tournamentServer({ file = null, now: at = START, friends = {} }: { file?: string | null; now?: number; friends?: Record<number, number[]> } = {}) {
  const game = new GameServer([OPERATOR, 98], file), { store, api } = game, now = () => game.now;
  game.now = at;
  const reserved = new Map<string, ReservedRoom & { code: string }>(), released: string[] = [];
  const lobby = { full: false };
  const rooms = {
    reserve(room: ReservedRoom) { if (lobby.full) throw new Error('full'); if (!reserved.has(room.key)) reserved.set(room.key, { ...room, code: 'ROOM' + (reserved.size + 1) }); return reserved.get(room.key)!.code; },
    release(key: string) { released.push(key); reserved.delete(key); },
  };
  const log = (event: string, detail: Record<string, unknown> = {}) => { game.logged.push([event, detail]); };
  const gifts = new Gifts(store, { now }), ranked = new Ranked(store, { now });
  new Profiles(store, api, { ranked, history: new MatchHistory(null), titles: id => tournaments.titles(id) });
  const clubs = new Clubs(store, api);
  const tournaments = new Tournaments(store, api, { clubs, gifts, rooms, friends: async id => ({ ids: friends[id] ?? [], more: false }), log, now });
  const friendlies = new Friendlies(store, api, { clubs, ranked, gifts, rooms, log, now });
  await game.start({ authenticate: async token => ({ user: member(Number(token)) }) });
  // The monotonic clock goes on, so the rate limit is not what is tested.
  const call = (id: number, method: string, path: string, body: object = {}) => { game.drift += 500; return game.call(String(id), method, path, body); };
  const found = async (name: string, owner: number, ...members: number[]): Promise<number> => {
    const club: number = (await call(owner, 'POST', '/clubs', { name })).body.club.id;
    for (const id of members) { await call(id, 'PUT', `/clubs/${club}/request`); await call(owner, 'PUT', `/clubs/${club}/members/${id}`); }
    return club;
  };
  /** A tournament of the operator; registration ends in an hour. */
  const create = async (change: object = {}, by = OPERATOR): Promise<number> => {
    const { status, body } = await call(by, 'POST', '/tournaments', { ticket: ticket(), name: 'Giải Thử', format: 'singles', points: 21, places: 8, entrants: 'all', closes: game.now + 60 * MINUTE, checkInMinutes: 10, prize: 100, ...change });
    if (status !== 200) throw new Error(JSON.stringify(body));
    return body.id;
  };
  const page = async (id: number, viewer = OPERATOR): Promise<TournamentPage> => (await call(viewer, 'GET', '/tournaments/' + id)).body;
  /** Singles entries, each by the player; their seeds are their places in the list. */
  const enter = async (id: number, ...people: number[]) => { for (const one of people) { const { status, body } = await call(one, 'POST', `/tournaments/${id}/entries`, { people: [one] }); if (status !== 200) throw new Error(JSON.stringify(body)); } };
  const people = (view: TournamentPage, seed: number) => view.entries.find(e => e.seed === seed)!.people.map(p => p.id);
  /** The seeds of a match, once both are known. */
  const seeds = (view: TournamentPage, no: number) => view.matches[no - 1].sides.map(side => 'seed' in side ? side.seed : null) as [number, number];
  /** Everybody of both sides checks in, and the match may begin. */
  const checkIn = async (id: number, no: number, ...only: number[]) => {
    const view = await page(id), all = only.length ? only : seeds(view, no).flatMap(seed => people(view, seed));
    for (const one of all) await call(one, 'PUT', `/tournaments/${id}/matches/${no}/presence`);
  };
  /** A match the lobby reports; `event` as in the reserved room. */
  const report = (key: string, name: string, near: number[], far: number[], change: Partial<MatchResult> = {}) => {
    const result = { ...match(name, near, far, { kind: 'tournament', ...change }), startedAt: new Date(game.now - MINUTE).toISOString(), endedAt: new Date(game.now).toISOString(), event: key };
    return store.finish(result as MatchResult, [...near, ...far].filter(Boolean).map(member));
  };
  let played = 0;
  /** Check in, play and wait for the end of the dispute time: seed `winner` goes on. */
  const win = async (id: number, no: number, winner: number) => {
    await checkIn(id, no);
    const view = await page(id), [a, b] = seeds(view, no);
    report(`tournament:${id}:${no}`, `win-${id}-${no}-${++played}`, people(view, a), people(view, b), { won: winner === a ? 'near' : 'far' });
  };
  /** Mails for an account, the newest first. */
  const mails = (id: number) => rows('SELECT title, coins FROM gifts WHERE account = ? ORDER BY at DESC, key DESC', id);
  const rows = (sql: string, ...values: (number | string)[]) => store.sql(sql).all(...values).map(row => ({ ...row }));
  return { game, store, mails, ranked, clubs, tournaments, friendlies, reserved, released, lobby, call, found, create, page, enter, people, seeds, checkIn, report, win, rows, close: () => game.close() };
}
export type TournamentServer = Awaited<ReturnType<typeof tournamentServer>>;
