import { other } from '../../src/game/types';
import type { MatchResult } from '../../src/net/MatchResult';
import { newRank, rankingConfig, rateMatch, type FormatRank, type PlayerRank, type RankedFormat } from '../../src/ranking/Ranking';
import type { GameStore } from './GameStore';

/** Season tunables. The rules of rating are in `rankingConfig`. */
export const rankedConfig = {
  /** Label of the season that a new database opens by itself. It has no end until somebody sets one. */
  firstSeason: 'Mùa 1',
};
/** Times are milliseconds since 1970 by the server's clock. A season holds from `starts` up to, but without, `ends`. */
export interface Season { readonly id: number; readonly label: string; readonly starts: number; /** Null while not fixed. */ readonly ends: number | null; readonly state: 'open' | 'closed' }
interface Options {
  log?(event: string, detail: Record<string, unknown>): void;
  /** Wall clock, in milliseconds since 1970. */
  now?(): number;
  /** How strong a bot account was before this match, null for a person. People gain and lose against it as against anybody, but it has no rating itself, so it is in no table and gets no reward. */
  bot?(account: number, format: RankedFormat, match: string): number | null;
}

/**
 * `ratings` is what the ledger `rating_changes` adds up to, kept for the tables; `reached` is when the rating last changed.
 * A match can be rated once per account; rows with another `reason`, such as a correction, are outside that rule.
 */
const TABLES = `
  CREATE TABLE seasons (id INTEGER PRIMARY KEY, label TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER, state TEXT NOT NULL CHECK (state IN ('open', 'closed'))) STRICT;
  CREATE UNIQUE INDEX one_open_season ON seasons (state) WHERE state = 'open';
  CREATE TABLE ratings (season INTEGER NOT NULL REFERENCES seasons(id), format TEXT NOT NULL, account INTEGER NOT NULL REFERENCES members(id),
    rating INTEGER NOT NULL, played INTEGER NOT NULL, reached INTEGER NOT NULL, PRIMARY KEY (season, format, account)) STRICT, WITHOUT ROWID;
  CREATE TABLE rating_changes (id INTEGER PRIMARY KEY, match TEXT NOT NULL REFERENCES matches(id), account INTEGER NOT NULL REFERENCES members(id),
    season INTEGER NOT NULL REFERENCES seasons(id), format TEXT NOT NULL, before INTEGER NOT NULL, change INTEGER NOT NULL, after INTEGER NOT NULL,
    won INTEGER, reason TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
  CREATE UNIQUE INDEX rated_once ON rating_changes (match, account) WHERE reason IN ('score', 'left', 'timeout');
  CREATE TRIGGER rating_changes_update BEFORE UPDATE ON rating_changes BEGIN SELECT RAISE(ABORT, 'rating_changes is append-only'); END;
  CREATE TRIGGER rating_changes_delete BEFORE DELETE ON rating_changes BEGIN SELECT RAISE(ABORT, 'rating_changes is append-only'); END;`;

/** Seasons, and the rating of each member per season and format. Only finished ranked matches change it. */
export class Ranked {
  private readonly bot: NonNullable<Options['bot']>;
  constructor(private readonly store: GameStore, { log = () => {}, now = Date.now, bot = () => null }: Options = {}) {
    this.bot = bot;
    store.migrate('ranked', [TABLES]);
    store.transaction(() => {
      // Not "none open": between two seasons there is none, also after a restart.
      if (!this.seasons().length) store.sql("INSERT INTO seasons (label, starts, state) VALUES (?, ?, 'open')").run(rankedConfig.firstSeason, now());
    });
    store.onMatch('ranked', (result, { endedAt }) => {
      if (result.kind !== 'ranked' || result.won === null || result.players.some(p => p.bot)) return;
      const season = this.seasonAt(endedAt);
      // The table of a closed season is final.
      if (season) this.score(result, season.id, endedAt); else log('ranked-outside-season', { match: result.match });
    });
  }
  /** Every season, newest first. */
  seasons(): Season[] { return this.store.sql<Season>('SELECT id, label, starts, ends, state FROM seasons ORDER BY starts DESC, id DESC').all(); }
  /** The open season; null between two. */
  season(): Season | null { return this.seasons().find(s => s.state === 'open') ?? null; }
  /** The season that a match ending at this time counts for; null when there is none or it is closed. */
  seasonAt(at: number): Season | null {
    const season = this.season();
    return season && season.starts <= at && (season.ends === null || at < season.ends) ? season : null;
  }
  /** Rating and matches in a season, by default the open one. Hidden until placement is finished: only `publicRank()` of it may leave the server. */
  rating(account: number, format: RankedFormat, season = this.season()?.id ?? 0): FormatRank {
    const row = this.store.sql<FormatRank>('SELECT rating, played FROM ratings WHERE season = ? AND format = ? AND account = ?').get(season, format, account);
    return row ? { ...row } : newRank()[format];
  }

  private score({ match, end, won, players }: MatchResult, season: number, at: number): void {
    const format: RankedFormat = players.length === rankingConfig.queues.singles.teamSize * 2 ? 'singles' : 'doubles', winner = won!, bots = new Map(players.map(p => [p.id, this.bot(p.id, format, match)]));
    const side = (of: typeof winner) => players.filter(p => p.side === of), rank = (id: number): PlayerRank => {
      const strength = bots.get(id) ?? null;
      return { ...newRank(), [format]: strength === null ? this.rating(id, format, season) : { rating: Math.round(strength), played: rankingConfig.placementMatches } };
    };
    const teams = { near: side('near').map(p => rank(p.id)), far: side('far').map(p => rank(p.id)) };
    const { change, ranks } = rateMatch(format, teams, end === 'left' || end === 'timeout' ? { end, gone: other(winner) } : { end: 'score', winner });
    for (const own of ['near', 'far'] as const) side(own).forEach(({ id }, n) => {
      if (bots.get(id) !== null) return;
      const before = teams[own][n][format].rating, { rating: after, played } = ranks[own][n][format];
      this.store.sql('INSERT INTO rating_changes (match, account, season, format, before, change, after, won, reason, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(match, id, season, format, before, change[own][n], after, Number(own === winner), end, at);
      // A match counted late must not make somebody have been there earlier.
      this.store.sql(`INSERT INTO ratings (season, format, account, rating, played, reached) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET
        rating = excluded.rating, played = excluded.played, reached = iif(excluded.rating = rating, reached, max(reached, excluded.reached))`).run(season, format, id, after, played, at);
    });
  }
}
