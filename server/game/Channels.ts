import { COMMON_CHANNEL, REPORT_REASONS, SILENCE_HOURS, type ChannelMessage, type ChannelPage, type ChannelRights, type ClubRole, type Report, type ReportAction, type ReportList } from '../../src/clubs/ClubApi';
import { chatText } from '../../src/net/LobbyProtocol';
import { RateWindow } from '../RateWindow';
import type { User } from '../Lobby';
import type { Clubs } from './Clubs';
import { ApiError, type Call, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';

/** Channel tunables. */
export const channelConfig = {
  /** Newest messages kept of each channel; older ones are deleted. All of them fit into one answer. */
  history: 100,
  /** Messages per account in any window of this length, over all channels. */
  rateCount: 5, rateMs: 10_000,
  /** Reports per account in any window of this length. */
  reportCount: 10, reportMs: 600_000,
  /** Reports per page of the queue. */
  page: 20,
  /** How long a resolved report is kept. */
  resolvedMs: 180 * 24 * 3600_000,
};
export interface ChannelOptions {
  clubs: Pick<Clubs, 'role' | 'name' | 'waiting' | 'onJoin' | 'onDissolve'>;
  /** Who has the common channel: nobody, every member, or a test group of account ids. Operators belong to any group. */
  common: 'off' | 'on' | readonly number[];
  /** Everybody who answers reports. */
  operators: readonly number[];
  log?(event: string, detail: Record<string, unknown>): void;
  /** Milliseconds that only ever go up, for the rate limits. */
  clock?(): number;
}

/** The common channel in the tables; clubs count from 1. */
const COMMON = 0;
/**
 * `client`: the sender's own id of a message, so a repeated one is found. `channel_since`: newest message when somebody joined
 * their club, which they do not see. Reports copy what they are about, because the message and even the club may go.
 */
const TABLES = `
  CREATE TABLE channel_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, channel INTEGER NOT NULL, author INTEGER NOT NULL REFERENCES members(id),
    client TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, UNIQUE (author, client)) STRICT;
  CREATE INDEX channel_messages_order ON channel_messages (channel, id);
  CREATE TABLE channel_since (account INTEGER PRIMARY KEY REFERENCES members(id), message INTEGER NOT NULL) STRICT;
  CREATE TABLE channel_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, message INTEGER NOT NULL, reporter INTEGER NOT NULL REFERENCES members(id),
    channel INTEGER NOT NULL, club TEXT, author INTEGER NOT NULL REFERENCES members(id), author_name TEXT NOT NULL, text TEXT NOT NULL, sent INTEGER NOT NULL,
    reason TEXT NOT NULL, note TEXT, at INTEGER NOT NULL, action TEXT, hours INTEGER, resolver INTEGER REFERENCES members(id), resolved INTEGER, UNIQUE (reporter, message)) STRICT;
  CREATE INDEX channel_reports_queue ON channel_reports (resolved, id);
  CREATE TABLE channel_silences (account INTEGER PRIMARY KEY REFERENCES members(id), until INTEGER NOT NULL, lifter INTEGER REFERENCES members(id), lifted INTEGER) STRICT;`;

const missing = () => new ApiError(404, 'not-found');
const bad = () => new ApiError(400, 'bad-request');
const number = (value: string | null): number | null => value !== null && /^\d{1,15}$/.test(value) ? Number(value) : null;

/** What members write to their club and to everybody, and the reports about it. */
export class Channels {
  private readonly rate = new RateWindow(channelConfig.rateCount, channelConfig.rateMs);
  private readonly reportRate = new RateWindow(channelConfig.reportCount, channelConfig.reportMs);
  private readonly clock: () => number;
  constructor(private readonly store: GameStore, private readonly api: GameApi, private readonly options: ChannelOptions) {
    const { clubs, common, clock = () => performance.now() } = options;
    if (Array.isArray(common) && !common.length) throw new Error('COMMON_CHAT must be on, off or account ids separated by commas');
    this.clock = clock;
    store.migrate('channels', [TABLES]);
    clubs.onJoin((_, account) => store.sql(`INSERT INTO channel_since (account, message) SELECT ?, coalesce(max(id), 0) FROM channel_messages WHERE true
      ON CONFLICT DO UPDATE SET message = excluded.message`).run(account));
    clubs.onDissolve(club => store.sql('DELETE FROM channel_messages WHERE channel = ?').run(club));
    api.route('GET', '/channels', ({ user }): ChannelRights => ({ common: this.inGroup(user), reviews: api.operator(user) }))
      .route('GET', '/channels/:channel/messages', call => this.read(call))
      .route('POST', '/channels/:channel/messages', call => store.transaction(() => this.write(call)))
      .route('POST', '/channels/:channel/messages/:message/reports', call => store.transaction(() => this.report(call)))
      .route('GET', '/reports', call => this.queue(call))
      .route('PUT', '/reports/:id', call => store.transaction(() => this.resolve(call)))
      .route('DELETE', '/silences/:account', call => this.lift(call));
  }
  /** Delete resolved reports that are past their time. Waiting ones stay however old they are. Never throws: what a busy database refuses goes the next time. */
  sweep(now = Date.now()): void {
    try { this.store.sql('DELETE FROM channel_reports WHERE resolved < ?').run(now - channelConfig.resolvedMs); } catch (error) {
      this.options.log?.('reports-not-swept', { error: (error as NodeJS.ErrnoException)?.code ?? (error as Error)?.name });
    }
  }

  private inGroup(user: Pick<User, 'id'>): boolean {
    const { common } = this.options;
    return common === 'on' || common !== 'off' && (common.includes(user.id) || this.api.operator(user));
  }
  /** The channel in a path, and the newest message in it that the caller must not see. Throws the same 404 for one they are not in as for one that is not there. */
  private enter({ user, params }: Call): { channel: number; since: number; role: ClubRole | null } {
    if (params.channel === COMMON_CHANNEL) { if (this.inGroup(user)) return { channel: COMMON, since: 0, role: null }; throw missing(); }
    const channel = number(params.channel), role = channel ? this.options.clubs.role(channel, user.id) : null;
    if (!channel || !role) throw missing();
    return { channel, role, since: this.store.sql<{ message: number }>('SELECT message FROM channel_since WHERE account = ?').get(user.id)?.message ?? 0 };
  }
  private silencedUntil(account: number, now: number): number | null {
    return this.store.sql<{ until: number }>('SELECT until FROM channel_silences WHERE account = ? AND until > ?').get(account, now)?.until ?? null;
  }
  private read(call: Call): ChannelPage {
    const { channel, since, role } = this.enter(call), after = Math.max(since, number(call.query.get('after')) ?? 0);
    const rows = this.store.sql<{ id: number; author: number; name: string; avatar: string | null; text: string; at: number }>(`SELECT m.id, author, name, avatar, text, at FROM channel_messages m JOIN members ON members.id = author
      LEFT JOIN profiles ON profiles.account = author WHERE channel = ? AND m.id > ? AND NOT hidden ORDER BY m.id`).all(channel, after);
    return {
      messages: rows.map(({ id, author, name, avatar, text, at }): ChannelMessage => ({ id, author: { id: author, name, avatar }, text, at })),
      hidden: this.store.sql<{ id: number }>('SELECT id FROM channel_messages WHERE channel = ? AND id > ? AND hidden').all(channel, since).map(row => row.id),
      silencedUntil: this.silencedUntil(call.user.id, call.now),
      club: role && { role, waiting: role === 'member' ? null : this.options.clubs.waiting(channel) },
    };
  }
  private write(call: Call): void {
    const { user, body: { client }, now } = call, { store } = this, { channel } = this.enter(call), text = chatText(call.body.text);
    if (text === null || typeof client !== 'string' || !/^[\w-]{8,64}$/.test(client)) throw bad();
    // shortcut: an id is forgotten with its message, so one sent again after `history` newer ones is there twice, keep the ids longer if that ever happens.
    const sent = store.sql<{ channel: number }>('SELECT channel FROM channel_messages WHERE author = ? AND client = ?').get(user.id, client);
    if (sent) { if (sent.channel === channel) return; throw new ApiError(409, 'client-used'); }
    if (this.silencedUntil(user.id, now)) throw new ApiError(403, 'silenced');
    const wait = this.rate.take(user.id, this.clock());
    if (wait) throw new ApiError(429, 'chat-too-fast', { 'retry-after': String(Math.ceil(wait / 1000)) });
    store.sql('INSERT INTO channel_messages (channel, author, client, text, at) VALUES (?, ?, ?, ?, ?)').run(channel, user.id, client, text, now);
    store.sql('DELETE FROM channel_messages WHERE channel = ? AND id <= (SELECT id FROM channel_messages WHERE channel = ? ORDER BY id DESC LIMIT 1 OFFSET ?)').run(channel, channel, channelConfig.history);
  }

  private report(call: Call): void {
    const { user, params, body: { reason, note }, now } = call, { store } = this, { channel, since } = this.enter(call), id = number(params.message) ?? 0;
    const message = store.sql<{ author: number; name: string; text: string; at: number }>('SELECT author, name, text, at FROM channel_messages m JOIN members ON members.id = author WHERE m.id = ? AND channel = ? AND m.id > ? AND NOT hidden').get(id, channel, since);
    if (!message) throw missing();
    const said = note === undefined || note === '' ? null : chatText(note);
    if (!REPORT_REASONS.some(r => r === reason) || said === null && note !== undefined && note !== '') throw bad();
    if (message.author === user.id) throw new ApiError(400, 'own-message');
    if (store.sql('SELECT 1 FROM channel_reports WHERE reporter = ? AND message = ?').get(user.id, id)) return;
    if (this.reportRate.take(user.id, this.clock())) throw new ApiError(429, 'reports-too-fast');
    store.sql('INSERT INTO channel_reports (message, reporter, channel, club, author, author_name, text, sent, reason, note, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, user.id, channel, channel ? this.options.clubs.name(channel) : null, message.author, message.name, message.text, message.at, reason as string, said, now);
  }
  /** Nobody judges themself while another operator could. */
  private notOwn(user: Pick<User, 'id'>, account: number): void {
    if (account === user.id && this.options.operators.some(id => id !== user.id)) throw new ApiError(403, 'own-report');
  }
  private queue({ user, query, now }: Call): ReportList {
    if (!this.api.operator(user)) throw missing();
    const done = query.get('state') === 'resolved', where = `resolved IS ${done ? 'NOT ' : ''}NULL`, size = channelConfig.page;
    const { found } = this.store.sql<{ found: number }>(`SELECT count(*) AS found FROM channel_reports WHERE ${where}`).get()!;
    const pages = Math.max(1, Math.ceil(found / size)), page = Math.min(number(query.get('page')) || 1, pages);
    // What waits longest comes first; of the resolved ones, the last.
    return { page, pages, reports: this.reports(`${where} ORDER BY ${done ? 'resolved DESC, r.id DESC' : 'r.id'} LIMIT ? OFFSET ?`, now, size, (page - 1) * size) };
  }
  private resolve({ user, params, body: { action, hours }, now }: Call): Report {
    if (!this.api.operator(user)) throw missing();
    if (action !== 'none' && action !== 'hide' && action !== 'silence' || action === 'silence' && !SILENCE_HOURS.some(h => h === hours)) throw bad();
    const { store } = this, id = number(params.id) ?? 0, time = action === 'silence' ? hours as number : null;
    const waiting = store.sql<{ message: number; author: number }>('SELECT message, author FROM channel_reports WHERE id = ? AND resolved IS NULL').get(id);
    if (waiting) {
      const { message, author } = waiting;
      this.notOwn(user, author);
      store.sql('UPDATE channel_reports SET action = ?, hours = ?, resolver = ?, resolved = ? WHERE id = ?').run(action, time, user.id, now, id);
      if (action === 'hide') store.sql('UPDATE channel_messages SET hidden = 1 WHERE id = ?').run(message);
      if (time) store.sql('INSERT INTO channel_silences (account, until) VALUES (?, ?) ON CONFLICT DO UPDATE SET until = max(until, excluded.until), lifter = NULL, lifted = NULL').run(author, now + time * 3600_000);
    }
    const [report] = this.reports('r.id = ?', now, id);
    if (!report) throw missing();
    return report;
  }
  /** End a silence before its time. The log keeps who did, because the next silence of the account takes the place of this one. */
  private lift({ user, params, now }: Call): void {
    const account = number(params.account);
    if (!this.api.operator(user) || !account) throw missing();
    this.notOwn(user, account);
    if (this.store.sql('UPDATE channel_silences SET until = ?, lifter = ?, lifted = ? WHERE account = ? AND until > ?').run(now, user.id, now, account, now).changes) this.options.log?.('silence-lifted', { operator: user.id, account, at: now });
  }
  private reports(where: string, now: number, ...values: number[]): Report[] {
    return this.store.sql<Record<'id' | 'message' | 'reporter' | 'author' | 'sent' | 'at' | 'hours' | 'resolved', number> & Record<'reporter_name' | 'author_name' | 'text' | 'resolver_name', string> & { club: string | null; reason: Report['reason']; note: string | null; action: ReportAction | null }>(`
      SELECT r.*, a.name AS reporter_name, b.name AS resolver_name FROM channel_reports r JOIN members a ON a.id = reporter LEFT JOIN members b ON b.id = resolver WHERE ${where}`).all(...values).map(r => ({
      id: r.id, message: r.message, reporter: { id: r.reporter, name: r.reporter_name, avatar: null }, author: { id: r.author, name: r.author_name, avatar: null },
      text: r.text, sentAt: r.sent, club: r.club, reason: r.reason, note: r.note, at: r.at, silencedUntil: this.silencedUntil(r.author, now),
      resolved: r.action && { action: r.action, hours: r.hours, by: r.resolver_name, at: r.resolved },
    }));
  }
}
