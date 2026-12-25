import { Academy } from '../../server/game/Academy';
import type { GameStore } from '../../server/game/GameStore';
import { Leaderboard } from '../../server/game/Leaderboard';
import { Profiles } from '../../server/game/Profiles';
import { Ranked } from '../../server/game/Ranked';
import { Wallet } from '../../server/game/Wallet';
import type { Friends } from '../../server/JbamFriends';
import { MatchHistory } from '../../server/MatchHistory';
import type { MatchResult, MatchResultPlayer } from '../../src/net/MatchResult';
import type { RankedFormat } from '../../src/ranking/Ranking';
import { GameServer, START } from './gameServer';

/** Everybody here signs in with their own id as the token. */
export const member = (id: number) => ({ id, name: 'Người ' + id, avatar: `https://jbam.test/a/${id}.png` });
/** A finished match, `near` against `far`; one or two accounts on each side, 0 for a bot. */
export function match(id: string, near: number[], far: number[], change: Partial<MatchResult> & { smash?: number[]; minute?: number } = {}): MatchResult {
  const { smash = [], minute = 1, ...rest } = change, won = change.won === undefined ? 'near' as const : change.won, doubles = near.length > 1;
  const seats = doubles ? ['s1', 's2', 's3', 's4'] as const : ['s1', 's2'] as const;
  const players = [...near, ...far].map((account, n): MatchResultPlayer => {
    const side = n < near.length ? 'near' as const : 'far' as const;
    return { id: account, seat: seats[n], side, character: 'kai', score: side === won ? 21 : 15, smashKmh: smash[n] ?? 0, ...(!account && { bot: true as const }) };
  });
  const at = new Date(START + minute * 60_000).toISOString();
  return { v: 2, match: id, kind: 'ranked', points: 21, court: 'jerry-outdoor', end: 'score', won, winner: doubles || !won ? null : (won === 'near' ? near : far)[0], gone: null, players, longestRally: 9, seconds: 200, startedAt: at, endedAt: at, ...rest };
}
/** Put a member on the table without playing. */
export function rate(store: GameStore, account: number, format: RankedFormat, rating: number, { season = 1, played = 5, reached = START } = {}): void {
  store.seen(member(account));
  store.sql('INSERT INTO ratings (season, format, account, rating, played, reached) VALUES (?, ?, ?, ?, ?, ?)').run(season, format, account, rating, played, reached);
}
export const changes = (store: GameStore) => store.sql('SELECT match, account, season, format, before, change, after, won, reason, at FROM rating_changes ORDER BY id').all().map(row => ({ ...row }));

interface Options { friends?: Friends; lessons?: boolean; history?: MatchHistory }
/** The real match server with wallet, ranking, profiles and tables, as `server/main.ts` puts them together. */
export async function rankedServer({ friends = async () => ({ ids: [], more: false }), lessons = false, history = new MatchHistory(null) }: Options = {}) {
  const game = new GameServer(), { store, api } = game, now = () => game.now;
  const wallet = new Wallet(store, api, { now }), ranked = new Ranked(store, { now });
  const profiles = new Profiles(store, api, { ranked, wallet, history });
  new Leaderboard(store, api, { ranked, friends, server: 'Máy chủ X', open: () => true, lessons: lessons ? new Academy(store, api) : undefined });
  await game.start({ authenticate: async token => ({ user: member(Number(token)) }) });
  /** What the server does with every match that ended. */
  const play = (result: MatchResult): boolean => {
    const players = result.players.filter(p => !p.bot).map(p => member(p.id));
    history.add(result, players);
    const fresh = store.finish(result, players);
    for (const player of players) profiles.remember(player);
    return fresh;
  };
  return { game, store, wallet, ranked, profiles, history, play, close: () => game.close() };
}
export type RankedServer = Awaited<ReturnType<typeof rankedServer>>;
