import { chatText } from '../../src/net/LobbyProtocol';
import { SEASON_LABEL_MAX, type MatchUndone, type RatedMatch, type RatedPlayer, type SeasonClosed, type SeasonList, type SeasonRow } from '../../src/operator/OperatorApi';
import { newRank, rankingConfig, startSeason, type RankedFormat } from '../../src/ranking/Ranking';
import { ApiError, type Call, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import { mailConfig, type Mail } from './Mail';
import type { Ranked, Season } from './Ranked';

/** Season tunables. The rewards are trial values until the owner fixes them. */
export const seasonConfig = {
  /** Coins for a place in a final table, singles and doubles each: the first row that reaches as far as the place. Nobody in placement has one. */
  rewards: [{ to: 1, coins: 100 }, { to: 3, coins: 60 }, { to: 10, coins: 30 }, { to: Infinity, coins: 10 }],
  /**
   * How long a reward waits in the inbox: nearly as long as a mail may stay. Its end is written on the mail. A full inbox lets go of it
   * only after 100 newer gifts that were not collected either, and a season sends two at most.
   */
  mailDays: mailConfig.days - 1,
  /** Newest seasons an operator sees. */
  shown: 12,
};
const DAY = 86_400_000;
const FORMATS = ['singles', 'doubles'] as const;
const FORMAT_NAMES: Record<RankedFormat, string> = { singles: 'bảng đơn', doubles: 'bảng đôi' };
const SCORED = "reason IN ('score', 'left', 'timeout')";

/**
 * `season_results`: the final table as it was, names included. `rating_undos`: who took a match back, when and why; what it did to
 * each account are the rows of `rating_changes` with the reason `undo` and the same match. The triggers keep a closed season closed.
 */
const TABLES = `
  CREATE TABLE season_results (season INTEGER NOT NULL REFERENCES seasons(id), format TEXT NOT NULL, place INTEGER NOT NULL, account INTEGER NOT NULL REFERENCES members(id),
    name TEXT NOT NULL, rating INTEGER NOT NULL, played INTEGER NOT NULL, coins INTEGER NOT NULL, PRIMARY KEY (season, format, place), UNIQUE (season, format, account)) STRICT, WITHOUT ROWID;
  CREATE TABLE season_closings (season INTEGER PRIMARY KEY REFERENCES seasons(id), operator INTEGER NOT NULL REFERENCES members(id), at INTEGER NOT NULL) STRICT;
  CREATE TRIGGER season_results_insert BEFORE INSERT ON season_results WHEN (SELECT state FROM seasons WHERE id = NEW.season) = 'closed' BEGIN SELECT RAISE(ABORT, 'this season is closed'); END;
  CREATE TRIGGER season_results_update BEFORE UPDATE ON season_results BEGIN SELECT RAISE(ABORT, 'season_results is append-only'); END;
  CREATE TRIGGER season_results_delete BEFORE DELETE ON season_results BEGIN SELECT RAISE(ABORT, 'season_results is append-only'); END;
  CREATE TRIGGER ratings_insert BEFORE INSERT ON ratings WHEN (SELECT state FROM seasons WHERE id = NEW.season) = 'closed' BEGIN SELECT RAISE(ABORT, 'this season is closed'); END;
  CREATE TRIGGER ratings_update BEFORE UPDATE ON ratings WHEN (SELECT state FROM seasons WHERE id = OLD.season) = 'closed' BEGIN SELECT RAISE(ABORT, 'this season is closed'); END;
  CREATE TRIGGER ratings_delete BEFORE DELETE ON ratings WHEN (SELECT state FROM seasons WHERE id = OLD.season) = 'closed' BEGIN SELECT RAISE(ABORT, 'this season is closed'); END;
  CREATE TABLE rating_undos (match TEXT PRIMARY KEY REFERENCES matches(id), operator INTEGER NOT NULL REFERENCES members(id), note TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
  CREATE UNIQUE INDEX undone_once ON rating_changes (match, account) WHERE reason = 'undo';
  CREATE INDEX rating_changes_account ON rating_changes (account, id);`;

interface Place { place: number; account: number; name: string; rating: number; played: number; coins: number }
interface Change { id: number; account: number; name: string; season: number; format: RankedFormat; before: number; change: number; after: number; at: number }
const missing = () => new ApiError(404, 'not-found');
const bad = () => new ApiError(400, 'bad-request');

/** Ending a season with its rewards, and taking a rated match back. For operators only. */
export class Seasons {
  constructor(private readonly store: GameStore, api: GameApi, private readonly options: { ranked: Ranked; mail: Mail }) {
    store.migrate('seasons', [TABLES]);
    const only = <T extends object>(run: (call: Call) => T) => (call: Call): T => { if (!api.operator(call.user)) throw missing(); return run(call); };
    api.route('GET', '/operator/seasons', only(() => this.list()))
      .route('POST', '/operator/seasons/:id/close', only(({ user, params, body, now }): SeasonClosed => {
        const next = chatText(body.next);
        if (next === null || next.length > SEASON_LABEL_MAX) throw bad();
        const done = this.close(/^\d{1,9}$/.test(params.id) ? Number(params.id) : 0, next, user.id, now);
        return { ...this.list(), done };
      }))
      .route('GET', '/operator/matches/:match', only(({ params }) => this.match(params.match)))
      .route('POST', '/operator/matches/:match/undo', only(({ user, params, body, now }): MatchUndone => {
        const note = chatText(body.note);
        if (note === null) throw bad();
        const done = this.undo(params.match, note, user.id, now);
        return { ...this.match(params.match), done };
      }));
  }

  /**
   * End a season for good and begin the next one in the same moment: a match counts for the old one when it ended before `now`.
   * False when it was closed already; then nothing changes. Throws `ApiError` 409 `matches-waiting` while finished matches are not counted yet.
   * A match of the old season that turns up later still pays its coins and stays in the history, but is never rated; the log says `ranked-outside-season`.
   */
  close(id: number, next: string, operator: number, now: number): boolean {
    const { ranked, mail } = this.options, { store } = this;
    // Has transactions of its own.
    const waiting = store.retry();
    return store.transaction(() => {
      const season = ranked.seasons().find(s => s.id === id);
      if (!season) throw missing();
      if (season.state === 'closed') return false;
      if (waiting) throw new ApiError(409, 'matches-waiting');
      for (const format of FORMATS) for (const { place, account, name, rating, played, coins } of this.table(id, format)) {
        store.sql('INSERT INTO season_results (season, format, place, account, name, rating, played, coins) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, format, place, account, name, rating, played, coins);
        if (coins) mail.send(account, `season:${id}:${format}`, { title: 'Thưởng ' + season.label, coins, until: now + seasonConfig.mailDays * DAY,
          text: `Bạn đứng hạng ${place} ${FORMAT_NAMES[format]} của ${season.label} với ${rating} điểm. Hãy nhận quà trước khi thư hết hạn.` });
      }
      store.sql("UPDATE seasons SET state = 'closed', ends = ? WHERE id = ?").run(now, id);
      store.sql('INSERT INTO season_closings (season, operator, at) VALUES (?, ?, ?)').run(id, operator, now);
      const { lastInsertRowid: fresh } = store.sql("INSERT INTO seasons (label, starts, state) VALUES (?, ?, 'open')").run(next, now);
      for (const { account, format, rating, played } of store.sql<{ account: number; format: RankedFormat; rating: number; played: number }>('SELECT account, format, rating, played FROM ratings WHERE season = ?').all(id)) {
        const start = startSeason({ ...newRank(), [format]: { rating, played } })[format];
        store.sql('INSERT INTO ratings (season, format, account, rating, played, reached) VALUES (?, ?, ?, ?, ?, ?)').run(fresh, format, account, start.rating, start.played, now);
      }
      return true;
    });
  }
  /**
   * Take back what a rated match did, and nothing else: matches rated on top of it keep their changes. False when it was taken back
   * before; then nothing changes. The match no longer counts for placement. Coins, XP, history and statistics stay.
   */
  undo(match: string, note: string, operator: number, now: number): boolean {
    const { store } = this;
    return store.transaction(() => {
      const rows = this.changes(match);
      if (!rows.length) throw missing();
      if (store.sql('SELECT 1 FROM rating_undos WHERE match = ?').get(match)) return false;
      if (this.season(rows[0].season).state === 'closed') throw new ApiError(409, 'season-closed');
      store.sql('INSERT INTO rating_undos (match, operator, note, at) VALUES (?, ?, ?, ?)').run(match, operator, note, now);
      for (const { id, account, season, format, change } of rows) {
        const { rating } = this.options.ranked.rating(account, format, season), after = rating - change;
        // With nothing on top, the rating is again the one from before, reached when it was then: ties on the table depend on that.
        const reached = this.later([account], id, season, format) ? now : store.sql<{ at: number }>('SELECT at FROM rating_changes WHERE account = ? AND id < ? AND season = ? AND format = ? AND change <> 0 ORDER BY id DESC LIMIT 1').get(account, id, season, format)?.at ?? this.season(season).starts;
        store.sql("INSERT INTO rating_changes (match, account, season, format, before, change, after, reason, at) VALUES (?, ?, ?, ?, ?, ?, ?, 'undo', ?)").run(match, account, season, format, rating, 0 - change, after, now);
        store.sql('UPDATE ratings SET rating = ?, played = played - 1, reached = iif(rating = ?, reached, ?) WHERE season = ? AND format = ? AND account = ?').run(after, after, reached, season, format, account);
      }
      return true;
    });
  }

  /** The final table of a season, or what it would be now. In the order of the public one. */
  private table(season: number, format: RankedFormat): Place[] {
    return this.store.sql<Omit<Place, 'coins'>>(`SELECT row_number() OVER (ORDER BY rating DESC, reached, account) AS place, account, name, rating, played
      FROM ratings JOIN members ON members.id = account WHERE season = ? AND format = ? AND played >= ? ORDER BY place`).all(season, format, rankingConfig.placementMatches)
      .map(row => ({ ...row, coins: seasonConfig.rewards.find(r => row.place <= r.to)!.coins }));
  }
  private list(): SeasonList {
    const waiting = this.store.retry();
    return { waiting, seasons: this.options.ranked.seasons().slice(0, seasonConfig.shown).map((season): SeasonRow => {
      const { id, label, starts, ends } = season, open = season.state === 'open';
      const tables = FORMATS.map(format => open ? this.table(id, format) : this.store.sql<Place>('SELECT coins FROM season_results WHERE season = ? AND format = ?').all(id, format));
      const paid = tables.flat().filter(row => row.coins > 0);
      const { claimed } = this.store.sql<{ claimed: number }>(`SELECT count(claimed_at) AS claimed FROM season_results r JOIN mails m ON m.account = r.account AND m.key = 'season:' || r.season || ':' || r.format WHERE r.season = ?`).get(id)!;
      return { id, label, starts, ends, open, places: { singles: tables[0].length, doubles: tables[1].length }, rewards: paid.length, coins: paid.reduce((sum, row) => sum + row.coins, 0), claimed };
    }) };
  }
  private season(id: number): Season { return this.options.ranked.seasons().find(s => s.id === id)!; }
  /** What a match did to each account when it was rated. */
  private changes(match: string): Change[] {
    return this.store.sql<Change>(`SELECT c.id, account, name, season, format, before, change, after, at FROM rating_changes c JOIN members ON members.id = account WHERE match = ? AND ${SCORED} ORDER BY c.id`).all(match);
  }
  /** Matches of these accounts rated after a change, up to another one. */
  private later(accounts: number[], from: number, season: number, format: RankedFormat, to = Number.MAX_SAFE_INTEGER): number {
    return this.store.sql<{ later: number }>(`SELECT count(DISTINCT match) AS later FROM rating_changes WHERE account IN (SELECT value FROM json_each(?)) AND id > ? AND id < ? AND season = ? AND format = ? AND ${SCORED}`)
      .get(JSON.stringify(accounts), from, to, season, format)!.later;
  }
  private match(match: string): RatedMatch {
    const rows = this.changes(match);
    if (!rows.length) throw missing();
    const [{ season: id, format, at }] = rows, season = this.season(id);
    const back = this.store.sql<Pick<Change, 'id' | 'account' | 'before' | 'change' | 'after'>>("SELECT id, account, before, change, after FROM rating_changes WHERE match = ? AND reason = 'undo' ORDER BY id").all(match);
    const undone = this.store.sql<{ by: string; at: number; note: string }>('SELECT name AS by, at, note FROM rating_undos JOIN members ON members.id = operator WHERE match = ?').get(match);
    return {
      match, format, season: season.label, at, closed: season.state === 'closed',
      players: rows.map(({ account, name, before, change, after }): RatedPlayer => {
        const own = back.find(b => b.account === account);
        return { id: account, name, before, change, after, rating: this.options.ranked.rating(account, format, id).rating, undone: own ? { before: own.before, change: own.change, after: own.after } : null };
      }),
      later: this.later(rows.map(r => r.account), rows.at(-1)!.id, id, format, back[0]?.id), undone: undone ? { ...undone } : null,
    };
  }
}
