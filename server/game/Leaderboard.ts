import type { SQLInputValue } from 'node:sqlite';
import { publicRank, rankingConfig } from '../../src/ranking/Ranking';
import type { RankingBy, RankingPage, RankingRow } from '../../src/ranking/RankingApi';
import type { Friends } from '../JbamFriends';
import { academyConfig, type Academy } from './Academy';
import { ApiError, type Call, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import { profileConfig } from './Profiles';
import type { Ranked } from './Ranked';

/** Table tunables. */
export const leaderboardConfig = {
  /** Rows per page, and places shown at all; everybody sees their own place besides. */
  page: 10,
  top: 20,
  /** Newest seasons that can be chosen. */
  seasons: 12,
};
interface Options {
  ranked: Ranked; friends: Friends;
  /** Name of this server, shown above the table. */
  server: string;
  /** Whether ranked matches can be played now. */
  open(): boolean;
  /** Only when the table of lessons is switched on. */
  lessons?: Academy;
}

const shown = (part: string) => `coalesce((SELECT ${part} FROM profiles WHERE profiles.account = t.account), ?) = 'public'`;
/** Each table as rows of account, value and when it was reached. Who hides the part it shows is not in it. */
const SOURCES: Record<RankingBy, string> = {
  rating: 'SELECT account, rating AS value, reached FROM ratings WHERE season = ? AND format = ? AND played >= ?',
  smash: `SELECT account, kmh AS value, reached FROM smashes t WHERE season = ? AND format = ? AND ${shown('statistics')}`,
  lesson: `SELECT account, correct AS value, finished AS reached FROM (SELECT *, row_number() OVER (PARTITION BY account ORDER BY correct DESC, finished) AS n
    FROM lesson_sessions WHERE lesson = ? AND correct IS NOT NULL) t WHERE n = 1 AND ${shown('achievements')}`,
};
/** Who reached a value first stands above the others with it; the account id makes the order the same every time. */
const table = (by: RankingBy) => `WITH board AS (SELECT account, value, row_number() OVER (ORDER BY value DESC, reached, account) AS place
    FROM (${SOURCES[by]}) WHERE ? IS NULL OR account IN (SELECT j.value FROM json_each(?) j))
  SELECT place, account AS id, name, avatar, value FROM board JOIN members ON members.id = account LEFT JOIN profiles USING (account) WHERE place <= ? OR account = ? ORDER BY place`;

const bad = () => new ApiError(400, 'bad-request');
/** One of the allowed words, the first when none was sent. */
function pick<T extends string>(query: URLSearchParams, name: string, allowed: readonly T[]): T {
  const value = query.get(name) ?? allowed[0];
  if (!allowed.includes(value as T)) throw bad();
  return value as T;
}
/** A whole number from 1, or null when none was sent. */
function number(query: URLSearchParams, name: string): number | null {
  const value = query.get(name);
  if (value !== null && !/^[1-9]\d{0,8}$/.test(value)) throw bad();
  return value === null ? null : Number(value);
}

/**
 * The public tables, of this server's players only.
 * shortcut: each request sorts everybody in the season, keep the order in a table at some 10 000 players.
 */
export class Leaderboard {
  constructor(private readonly store: GameStore, api: GameApi, private readonly options: Options) {
    api.route('GET', '/ranking', call => this.page(call));
  }
  private async page({ user, token, query }: Call): Promise<RankingPage> {
    const { ranked, server, open, lessons } = this.options, { top, page: size } = leaderboardConfig;
    const by = pick(query, 'by', lessons ? ['rating', 'smash', 'lesson'] : ['rating', 'smash']), format = pick(query, 'format', ['singles', 'doubles']), who = pick(query, 'who', ['all', 'friends']);
    const asked = number(query, 'page') ?? 1, lesson = number(query, 'lesson') ?? 1, seasons = ranked.seasons().slice(0, leaderboardConfig.seasons);
    if (lesson > academyConfig.lessons) throw bad();
    const season = number(query, 'season') ?? (seasons.find(s => s.state === 'open') ?? seasons[0]).id;
    if (!seasons.some(s => s.id === season)) throw new ApiError(404, 'not-found');
    const friends = who === 'friends' ? await this.options.friends(user.id, token) : null, among = friends && JSON.stringify([user.id, ...friends.ids]);
    const { privacy } = profileConfig, values: SQLInputValue[] = by === 'lesson' ? [lesson, privacy.achievements] : [season, format, by === 'rating' ? rankingConfig.placementMatches : privacy.statistics];
    const all = this.store.sql<RankingRow>(table(by)).all(...values, among, among, top, user.id).map((row): RankingRow =>
      ({ ...row, ...(by === 'rating' && { tier: publicRank({ rating: row.value, played: rankingConfig.placementMatches })!.tier }) }));
    const rows = all.filter(row => row.place <= top), me = all.find(row => row.id === user.id) ?? null, played = by === 'rating' && !me ? ranked.rating(user.id, format, season).played : null;
    const hidden = by !== 'rating' && !me && this.hides(user.id, by === 'lesson' ? 'achievements' : 'statistics');
    // The table may have become shorter since the caller last looked.
    const pages = Math.max(1, Math.ceil(rows.length / size)), page = Math.min(asked, pages);
    return {
      server, open: open(), lessons: Boolean(lessons), seasons: seasons.map(({ id, label, state }) => ({ id, label, open: state === 'open' })), season,
      page, pages, rows: rows.slice((page - 1) * size, page * size), me,
      ...(played !== null && { placement: { played, of: rankingConfig.placementMatches } }), ...(hidden && { hidden }), ...(friends && { friends: { count: friends.ids.length, more: friends.more } }),
    };
  }
  private hides(account: number, part: 'achievements' | 'statistics'): boolean {
    return !this.store.sql(`SELECT 1 FROM (SELECT ? AS account) t WHERE ${shown(part)}`).get(account, profileConfig.privacy[part]);
  }
}
