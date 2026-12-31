import { Channels } from '../../server/game/Channels';
import { Clubs } from '../../server/game/Clubs';
import { Leaderboard } from '../../server/game/Leaderboard';
import { Gifts } from '../../server/game/Gifts';
import { Metrics } from '../../server/game/Metrics';
import { Profiles } from '../../server/game/Profiles';
import { Ranked } from '../../server/game/Ranked';
import { Seasons } from '../../server/game/Seasons';
import { Switches } from '../../server/game/Switches';
import { MatchHistory } from '../../server/MatchHistory';
import type { MatchResult } from '../../src/net/MatchResult';
import type { SeasonClosed } from '../../src/operator/OperatorApi';
import { GameServer } from './gameServer';
import { match, member } from './rankedServer';

/** The account in `OPERATOR_IDS` here. */
export const OPERATOR = 9;
/** The real match server with all that a season needs, as `server/main.ts` puts it together; everybody signs in with their own id as the token. */
export async function seasonServer({ ranked: allowed = true, file, bots }: { ranked?: boolean; file?: string; /** Accounts the server plays, with the rating they begin with. */ bots?: Record<number, number> } = {}) {
  const game = new GameServer([OPERATOR], file), { store, api } = game, now = () => game.now, history = new MatchHistory(null, undefined, id => bots?.[id] ?? null), isBot = (id: number) => bots?.[id] !== undefined;
  const gifts = new Gifts(store, { now }), ranked = new Ranked(store, { now, log: (event, detail) => { game.logged.push([event, detail]); }, bot: (id, format, match) => isBot(id) ? history.strength(id, format, match) : null }), switches = new Switches(store, api, { ranked: allowed });
  new Profiles(store, api, { ranked, history, isBot });
  new Leaderboard(store, api, { ranked, friends: async () => ({ ids: [], more: false }), server: 'Máy chủ X', open: () => switches.ranked });
  const clubs = new Clubs(store, api);
  new Channels(store, api, { clubs, operators: [OPERATOR], clock: now });
  const seasons = new Seasons(store, api, { ranked, gifts }), metrics = new Metrics(store, api, { history, log: (event, detail = {}) => { game.logged.push([event, detail]); }, ...(bots && { isBot }) });
  await game.start({ authenticate: async token => ({ user: member(Number(token)) }) });
  const call = (id: number, method: string, path: string, body: object = {}) => game.call(String(id), method, path, body);
  /** What the server does with every match that ended. */
  const finish = (result: MatchResult): boolean => {
    const players = result.players.filter(p => !p.bot).map(p => member(p.id));
    history.add(result, players);
    return store.finish(result, players);
  };
  /** A ranked match that ends now; `near` wins. */
  const play = (id: string, near: number[], far: number[], change: Partial<MatchResult> = {}) => { const at = new Date(game.now).toISOString(); return finish(match(id, near, far, { startedAt: at, endedAt: at, ...change })); };
  const close = async (id: number, next: string): Promise<SeasonClosed> => (await call(OPERATOR, 'POST', `/operator/seasons/${id}/close`, { next })).body;
  const rows = (sql: string, ...values: (number | string)[]) => store.sql(sql).all(...values).map(row => ({ ...row }));
  return { game, store, api, gifts, ranked, switches, seasons, metrics, history, call, finish, play, close, rows, stop: () => game.close() };
}
export type SeasonServer = Awaited<ReturnType<typeof seasonServer>>;
