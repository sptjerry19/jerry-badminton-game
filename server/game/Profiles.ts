import { matchOutcome, type MatchResult } from '../../src/net/MatchResult';
import type { HistoryMatch } from '../../src/online/history';
import { publicRank, rankingConfig, type RankedFormat } from '../../src/ranking/Ranking';
import { PROFILE_PARTS, type AchievementId, type OnlineProfilePage, type Placement, type Privacy, type ProfileMatches, type ProfilePerson, type ProfileStatistics, type Title } from '../../src/ranking/RankingApi';
import { avatarUrl } from '../JbamAuth';
import type { User } from '../Lobby';
import type { MatchHistory } from '../MatchHistory';
import { ApiError, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import type { Ranked } from './Ranked';

/** Profile tunables. */
export const profileConfig = {
  /** Matches per page of the history. */
  matches: 10,
  /** For who never chose. A match names other people too, so the history is not shown unasked. */
  privacy: { history: 'private', achievements: 'public', statistics: 'public' } as Privacy,
  achievements: {
    'first-win': s => s.won >= 1,
    'ten-matches': s => s.played >= 10,
    'streak-5': s => s.bestStreak >= 5,
    'smash-200': s => s.smashKmh >= 200,
  } as Record<AchievementId, (statistics: ProfileStatistics) => boolean>,
  /** The others tell a number of the statistics, so they are hidden along with those. */
  achievementsWithoutNumbers: ['first-win'] as AchievementId[],
  /** Stands for somebody who hides their history, in the history of somebody else. */
  hiddenName: 'Người chơi ẩn tên',
};
interface Options { ranked: Ranked; history: Pick<MatchHistory, 'page' | 'finished'>; /** Tournaments an account has won. */ titles?(account: number): Title[]; /** Whether the server plays this account. It is in no table and shows no numbers; that looks like somebody who hides them. */ isBot?(account: number): boolean }

/**
 * `appearances`: every finished match of an account; `won` is null when it says nothing about the player, because it was
 * cancelled or had a bot in it. `smashes`: fastest smash per season and format, whole km/h as it is shown, so equal
 * numbers are equal places. `profiles`: null means never chosen.
 */
const TABLES = `
  CREATE TABLE appearances (account INTEGER NOT NULL REFERENCES members(id), match TEXT NOT NULL, at INTEGER NOT NULL,
    won INTEGER, smash INTEGER NOT NULL, PRIMARY KEY (account, match)) STRICT, WITHOUT ROWID;
  CREATE TABLE smashes (season INTEGER NOT NULL REFERENCES seasons(id), format TEXT NOT NULL, account INTEGER NOT NULL REFERENCES members(id),
    kmh INTEGER NOT NULL, reached INTEGER NOT NULL, PRIMARY KEY (season, format, account)) STRICT, WITHOUT ROWID;
  CREATE TABLE profiles (account INTEGER PRIMARY KEY REFERENCES members(id), avatar TEXT, history TEXT, achievements TEXT, statistics TEXT) STRICT;`;
const missing = () => new ApiError(404, 'not-found');

/** What members see of each other: picture, public ranks, and what each of them agreed to show. */
export class Profiles {
  private readonly ranked: Ranked;
  private readonly history: Options['history'];
  private readonly titles: NonNullable<Options['titles']>;
  private readonly isBot: NonNullable<Options['isBot']>;
  constructor(private readonly store: GameStore, api: GameApi, { ranked, history, titles = () => [], isBot = () => false }: Options) {
    this.ranked = ranked; this.history = history; this.titles = titles; this.isBot = isBot;
    store.migrate('profiles', [TABLES]);
    this.takeOver();
    store.onMatch('profiles', (result, { players, endedAt }) => this.count(result, players.map(p => p.id), endedAt));
    api.route('GET', '/profiles/:id', ({ user, params }) => { this.remember(user); return this.page(this.find(params.id), user.id); })
      .route('GET', '/profiles/:id/matches', ({ user, params, query }) => {
        const { id } = this.find(params.id), own = id === user.id, privacy = this.privacy(id);
        if (!own && privacy.history === 'private') throw missing();
        return this.matches(id, user.id, own || privacy.statistics === 'public', query.get('before') ?? undefined);
      })
      .route('PUT', '/profile/privacy', ({ user, body }) => {
        // Only what is sent changes: another device may have changed the rest since this one loaded it.
        const sent = PROFILE_PARTS.filter(part => body[part] !== undefined);
        if (!sent.length || !sent.every(part => body[part] === 'public' || body[part] === 'private')) throw new ApiError(400, 'bad-request');
        store.sql(`INSERT INTO profiles (account, history, achievements, statistics) VALUES (?, ?, ?, ?)
          ON CONFLICT DO UPDATE SET history = coalesce(excluded.history, history), achievements = coalesce(excluded.achievements, achievements),
            statistics = coalesce(excluded.statistics, statistics)`).run(user.id, ...PROFILE_PARTS.map(part => (body[part] ?? null) as string | null));
        return this.privacy(user.id);
      });
  }
  /** Keep the picture Jbam gave for a signed-in member. Does nothing for somebody the store has not seen. */
  remember({ id, avatar }: Pick<User, 'id' | 'avatar'>): void {
    this.store.sql(`INSERT INTO profiles (account, avatar) SELECT id, ? FROM members WHERE id = ?
      ON CONFLICT DO UPDATE SET avatar = excluded.avatar WHERE avatar IS NOT excluded.avatar`).run(avatarUrl(avatar), id);
  }
  privacy(account: number): Privacy {
    const row = this.store.sql<Partial<Privacy>>('SELECT history, achievements, statistics FROM profiles WHERE account = ?').get(account);
    return Object.fromEntries(PROFILE_PARTS.map(part => [part, row?.[part] ?? profileConfig.privacy[part]])) as Privacy;
  }

  private find(text: string): { id: number; name: string } {
    const member = /^[1-9]\d{0,15}$/.test(text) && Number.isSafeInteger(Number(text)) ? this.store.member(Number(text)) : null;
    if (!member) throw missing();
    return member;
  }
  /** Built up from nothing, so that a part is in the answer only because the viewer may see it. */
  private page({ id, name }: { id: number; name: string }, viewer: number): OnlineProfilePage {
    const own = id === viewer, privacy = this.privacy(id), shown = (part: keyof Privacy) => own || privacy[part] === 'public';
    const statistics = this.statistics(id), singles = this.ranked.rating(id, 'singles'), doubles = this.ranked.rating(id, 'doubles');
    const placement = (format: RankedFormat): Placement | null => {
      const rank = format === 'singles' ? singles : doubles;
      return publicRank(rank) ? null : { played: rank.played, of: rankingConfig.placementMatches };
    };
    const avatar = this.store.sql<{ avatar: string | null }>('SELECT avatar FROM profiles WHERE account = ?').get(id)?.avatar ?? null;
    return {
      id, name, avatar, season: this.ranked.season()?.label ?? null,
      ranks: { singles: publicRank(singles), doubles: publicRank(doubles) },
      hidden: PROFILE_PARTS.filter(part => !shown(part)),
      ...(shown('history') && { history: this.matches(id, viewer, shown('statistics')) }),
      ...(shown('achievements') && { achievements: (Object.keys(profileConfig.achievements) as AchievementId[])
        .filter(key => profileConfig.achievements[key](statistics) && (shown('statistics') || profileConfig.achievementsWithoutNumbers.includes(key))), titles: this.titles(id) }),
      ...(shown('statistics') && { statistics }),
      ...(own && { own: { privacy, placement: { singles: placement('singles'), doubles: placement('doubles') } } }),
    };
  }
  private statistics(account: number): ProfileStatistics {
    const total: ProfileStatistics = { played: 0, won: 0, streak: 0, bestStreak: 0, smashKmh: 0 };
    for (const { won, smash } of this.store.sql<{ won: number; smash: number }>('SELECT won, smash FROM appearances WHERE account = ? AND won IS NOT NULL ORDER BY at, match').all(account)) {
      total.played++; total.won += won; total.streak = won ? total.streak + 1 : 0;
      total.bestStreak = Math.max(total.bestStreak, total.streak); total.smashKmh = Math.max(total.smashKmh, smash);
    }
    return total;
  }
  /**
   * One page of the match history. A match the store could not count yet is left out, so nobody sees a result without its
   * consequences. Without `speeds` the smashes are 0, as in a match without one: they are statistics too.
   * Anybody but the owner sees only the names of those who show their own history, and their own name.
   */
  private matches(account: number, viewer: number, speeds: boolean, before?: string): ProfileMatches {
    const limit = profileConfig.matches, matches: HistoryMatch[] = [];
    for (let more = true; more && matches.length <= limit;) {
      const page = this.history.page(account, { before, limit });
      matches.push(...page.matches.filter(m => this.store.sql('SELECT 1 FROM appearances WHERE account = ? AND match = ?').get(account, m.match)));
      ({ more } = page); before = page.matches.at(-1)?.match;
    }
    const seen = (person: ProfilePerson): ProfilePerson => !person.id || viewer === account || person.id === viewer || this.privacy(person.id).history === 'public' ? person : { name: profileConfig.hiddenName };
    return { matches: matches.slice(0, limit).map(m => ({ ...m, ...(!speeds && { smashKmh: 0 }), ...(m.opponent && { opponent: seen(m.opponent) }), ...(m.partner && { partner: seen(m.partner) }), ...(m.opponents && { opponents: m.opponents.map(seen) }) })), more: matches.length > limit };
  }

  private count(result: MatchResult, accounts: readonly number[], at: number): void {
    const { won, cancelled } = matchOutcome(result), counts = !cancelled && !result.players.some(p => p.bot), season = this.ranked.seasonAt(at);
    for (const account of accounts) {
      const smash = counts ? Math.round(result.players.find(p => p.id === account)!.smashKmh) : 0;
      this.store.sql('INSERT INTO appearances (account, match, at, won, smash) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(account, result.match, at, counts ? Number(won.includes(account)) : null, smash);
      if (this.isBot(account)) {
        this.store.sql("INSERT INTO profiles (account, statistics) VALUES (?, 'private') ON CONFLICT DO UPDATE SET statistics = excluded.statistics WHERE statistics IS NULL").run(account);
        continue;
      }
      if (smash && season) this.store.sql(`INSERT INTO smashes (season, format, account, kmh, reached) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT DO UPDATE SET kmh = excluded.kmh, reached = excluded.reached WHERE excluded.kmh > kmh`).run(season.id, result.players.length === 2 ? 'singles' : 'doubles', account, smash, at);
    }
  }
  /** Matches from before these tables were made belong to the profile as well. They are in no season. */
  private takeOver(): void {
    const { at } = this.store.sql<{ at: number }>("SELECT at FROM migrations WHERE feature = 'profiles' AND step = 1").get()!;
    this.store.transaction(() => {
      for (const { result, players } of this.history.finished()) {
        const endedAt = Date.parse(result.endedAt);
        if (endedAt >= at) continue;
        for (const player of players) if (!this.store.member(player.id)) this.store.seen(player);
        this.count(result, players.map(p => p.id), endedAt);
      }
    });
  }
}
