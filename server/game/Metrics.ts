import { randomUUID } from 'node:crypto';
import { matchOutcome, type MatchResult } from '../../src/net/MatchResult';
import { DEVICES, METRIC_KINDS, type MetricKind, type MetricPage, type MetricRow, type MetricSource } from '../../src/operator/OperatorApi';
import type { MatchHistory } from '../MatchHistory';
import { ApiError, type Call, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';

/** Tunables of the operator's numbers. */
export const metricsConfig = {
  /** How long a number is kept, and at most how many of each kind; then the oldest go. */
  keepDays: 180,
  max: 10_000,
  /** Newest sources named for each number. A shorter time window leads to the others. */
  sources: 20,
  /** Suspicious: so many ranked wins in a row against the same opponent on one UTC day. Told once for each such row. A trial value. */
  streak: 5,
  /** Highest frame rate that is believed. */
  maxFps: 1000,
  /** Lines of the server's log that count as a server error. */
  errorEvents: ['api-failed', 'match-not-counted', 'room-failed', 'match-failed', 'record-failed', 'request-failed', 'history-write-failed', 'uncaught'] as readonly string[],
};
/** Told only to operators, and only by a server with bot accounts. The page gets their names from here, so that nothing in it tells players of them. */
const BOT_KINDS = { 'queue-match': 'Trận do tìm trận ghép', 'bot-match': 'Trong đó có bot' } as const;
type Kind = MetricKind | keyof typeof BOT_KINDS;
/** Something that happened. `id` is unique within its kind and names the source, such as the match; see `MetricSource`. */
export interface Metric {
  readonly id: string; readonly kind: Kind;
  /** Milliseconds since 1970. */
  readonly at: number;
  /** Seconds for `wait`, frames per second for `fps`; the other kinds only count. */
  readonly value?: number;
  /** By default the season that `at` falls into. */
  readonly season?: number | null;
  readonly detail?: string;
}
type Log = (event: string, detail?: Record<string, unknown>) => void;

const TABLES = `
  CREATE TABLE metrics (kind TEXT NOT NULL, id TEXT NOT NULL, season INTEGER REFERENCES seasons(id), at INTEGER NOT NULL, value REAL, detail TEXT, PRIMARY KEY (kind, id)) STRICT, WITHOUT ROWID;
  CREATE INDEX metrics_time ON metrics (kind, at);`;
const DAY = 86_400_000;
const MEASURED: readonly Kind[] = ['wait', 'fps'];
const SCORED = "IN ('score', 'left', 'timeout')";
const seasonAt = (at: string) => `(SELECT s.id FROM seasons s WHERE s.starts <= ${at} AND (s.ends IS NULL OR ${at} < s.ends) ORDER BY s.id DESC LIMIT 1)`;
const missing = () => new ApiError(404, 'not-found');
const bad = () => new ApiError(400, 'bad-request');

/** Numbers about how the server runs, each with where it comes from. Made after `Ranked` and `Channels`, whose tables it reads. */
export class Metrics {
  private readonly log: Log;
  constructor(private readonly store: GameStore, private readonly api: GameApi, private readonly options: { history: Pick<MatchHistory, 'endedAt'>; log?: Log; /** Whether the server plays this account; absent without bot accounts. */ isBot?(account: number): boolean }) {
    this.log = options.log ?? (() => {});
    store.migrate('metrics', [TABLES]);
    store.onMatch('metrics', (result, { endedAt }) => {
      if (result.gone !== null) this.record({ id: result.match, kind: 'abandoned', at: endedAt, detail: result.kind });
      if (result.kind === 'ranked') this.watch(result, endedAt);
      const { isBot } = options;
      if (isBot && (result.kind === 'quick' || result.kind === 'ranked')) {
        this.record({ id: result.match, kind: 'queue-match', at: endedAt, detail: result.kind });
        if (result.players.some(p => isBot(p.id))) this.record({ id: result.match, kind: 'bot-match', at: endedAt, detail: result.kind });
      }
    });
    api.route('GET', '/operator/metrics', call => this.page(call))
      .route('POST', '/metrics/frames', call => this.frames(call));
  }
  /** Note something once: false when this id is known, or when it could not be noted. Never throws, because what is measured must go on. */
  record({ id, kind, at, value, season, detail }: Metric): boolean {
    try {
      if (!id || id.length > 200 || (value !== undefined) !== MEASURED.includes(kind) || value !== undefined && !(Number.isFinite(value) && value >= 0)) throw new Error('Bad metric');
      const of = season === undefined ? this.store.sql<{ id: number | null }>(`SELECT ${seasonAt('t.at')} AS id FROM (SELECT ? AS at) t`).get(at)!.id : season;
      const fresh = this.store.sql('INSERT INTO metrics (kind, id, season, at, value, detail) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(kind, id, of, at, value ?? null, detail ?? null).changes > 0;
      if (fresh) this.trim(kind);
      return fresh;
    } catch (error) {
      this.log('metric-failed', { kind, error: String(error) });
      return false;
    }
  }
  /** Take in the reports of the channels, and drop what is past its time. Call it now and then; reading the numbers does it too. */
  sweep(now = Date.now()): void {
    const from = now - metricsConfig.keepDays * DAY;
    this.store.transaction(() => {
      this.store.sql('DELETE FROM metrics WHERE at < ?').run(from);
      this.store.sql(`INSERT INTO metrics (kind, id, season, at, detail) SELECT 'complaint', CAST(r.id AS TEXT), ${seasonAt('r.at')}, r.at, r.reason FROM channel_reports r WHERE r.at >= ? ON CONFLICT DO NOTHING`).run(from);
      this.trim('complaint');
    });
  }
  private trim(kind: Kind): void {
    this.store.sql('DELETE FROM metrics WHERE kind = ? AND at < (SELECT at FROM metrics WHERE kind = ? ORDER BY at DESC LIMIT 1 OFFSET ?)').run(kind, kind, metricsConfig.max - 1);
  }

  /** The rule for suspicious ratings, for each winner against each loser of a match that was just rated. */
  private watch(result: MatchResult, at: number): void {
    const { streak } = metricsConfig, { won, lost } = matchOutcome(result), day = at - at % DAY;
    const long = won.some(winner => lost.some(loser => {
      const rows = this.store.sql<{ match: string; won: number }>(`SELECT a.match, a.won FROM rating_changes a JOIN rating_changes b ON b.match = a.match AND b.account = ? AND b.won <> a.won AND b.reason ${SCORED}
        WHERE a.account = ? AND a.at >= ? AND a.at < ? AND a.reason ${SCORED} ORDER BY a.id DESC LIMIT ?`).all(loser, winner, day, day + DAY, streak + 1);
      // Not when this match was not rated, nor again while the row goes on.
      return rows[0]?.match === result.match && rows.length >= streak && rows.slice(0, streak).every(r => r.won) && !rows[streak]?.won;
    }));
    if (long) this.record({ id: result.match, kind: 'suspicious', at, detail: `${streak} trận thắng liền trước cùng đối thủ` });
  }
  private frames({ user, body: { match, fps, device }, now }: Call): void {
    if (typeof match !== 'string' || match.length > 100 || typeof fps !== 'number' || !(fps >= 1 && fps <= metricsConfig.maxFps) || !DEVICES.some(d => d === device)) throw bad();
    // Only for a match the caller played, once: that also bounds how much anybody can send.
    if (this.options.history.endedAt(match, user.id) === null) throw missing();
    this.record({ id: `${match}:${user.id}`, kind: 'fps', at: now, value: Math.round(fps * 10) / 10, detail: device as string });
  }
  private page({ user, query, now }: Call): MetricPage {
    if (!this.api.operator(user)) throw missing();
    const [season, minutes] = ['season', 'minutes'].map(name => {
      const value = query.get(name);
      if (value !== null && !/^[1-9]\d{0,8}$/.test(value)) throw bad();
      return value === null ? null : Number(value);
    });
    this.sweep(now);
    const from = minutes === null ? 0 : now - minutes * 60_000, where = 'FROM metrics WHERE kind = ? AND at >= ? AND (? IS NULL OR season = ?)';
    const kinds: readonly Kind[] = [...METRIC_KINDS, ...(this.options.isBot ? Object.keys(BOT_KINDS) as (keyof typeof BOT_KINDS)[] : [])];
    return { days: metricsConfig.keepDays, rows: kinds.map((kind): MetricRow => {
      const values = [kind, from, season, season], { count } = this.store.sql<{ count: number }>(`SELECT count(*) AS count ${where}`).get(...values)!;
      // The one in the middle, or both.
      const median = MEASURED.includes(kind) ? this.store.sql<{ median: number | null }>(`SELECT avg(value) AS median FROM (SELECT value ${where} ORDER BY value LIMIT ? OFFSET ?)`).get(...values, 2 - count % 2, Math.max(0, Math.ceil(count / 2) - 1))!.median : null;
      const sources = this.store.sql<MetricSource>(`SELECT id, at, value, detail ${where} ORDER BY at DESC, id DESC LIMIT ?`).all(...values, metricsConfig.sources).map(row => ({ ...row }));
      return { kind, ...(kind in BOT_KINDS && { label: BOT_KINDS[kind as keyof typeof BOT_KINDS] }), count, median, sources };
    }) };
  }
}

/** The server's log, with errors and queue waits counted as well. Such a line gets a `source`, the id under which an operator sees it. */
export function watched(print: Log, metrics: () => Metrics | undefined, now: () => number = Date.now): Log {
  return (event, detail = {}) => {
    // A search that became a match; `ms` is how long it waited.
    if (event === 'waited' && typeof detail.ms === 'number') {
      const source = randomUUID();
      print(event, { source, ...detail });
      metrics()?.record({ id: source, kind: 'wait', at: now(), value: detail.ms / 1000 });
      return;
    }
    if (!metricsConfig.errorEvents.includes(event)) return print(event, detail);
    const source = randomUUID();
    print(event, { source, ...detail });
    metrics()?.record({ id: source, kind: 'server-error', at: now(), detail: event });
  };
}
