import { chatText } from '../../src/net/LobbyProtocol';
import type { MatchResult } from '../../src/net/MatchResult';
import type { RankedFormat } from '../../src/ranking/Ranking';
import type { Title } from '../../src/ranking/RankingApi';
import { tournamentConfig, type ClubName, type Entrants, type How, type PartnerList, type Person, type Place, type TournamentEntry, type TournamentList, type TournamentLog, type TournamentMatch, type TournamentPage, type TournamentRow, type TournamentState } from '../../src/tournaments/TournamentApi';
import type { Friends } from '../JbamFriends';
import { bracket, standing, type BracketMatch } from './Bracket';
import type { Clubs } from './Clubs';
import { eventOf, readTeam, roomCode, teamOutcome, type EventRooms, type Team } from './EventRooms';
import { ApiError, type Call, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import type { Mail } from './Mail';
import type { Wallet } from './Wallet';

interface Options {
  clubs: Clubs; wallet: Pick<Wallet, 'grant'>; mail: Pick<Mail, 'send'>; rooms: EventRooms; friends: Friends;
  log?(event: string, detail: Record<string, unknown>): void;
  /** Wall clock, in milliseconds since 1970. */
  now?(): number;
}
interface Row { id: number; ticket: string; name: string; format: RankedFormat; points: 11 | 21; places: number; entrants: Entrants; club: number | null; maker: number; closes: number; checkIn: number; prize: number; state: TournamentState; champion: number | null }
interface Entry { id: number; seed: number | null; club: number | null; people: Person[] }
interface MatchRow { no: number; deadline: number | null; begun: number | null; winner: number | null; how: How | null; near: number | null; far: number | null; decided: number | null }
interface Dispute { no: number; account: number; by: string; reason: string; at: number; closed: number | null }
/** A tournament as it is now. `winners` holds the decided matches only. */
interface State { t: Row; entries: Entry[]; matches: BracketMatch[]; rows: Map<number, MatchRow>; winners: Map<number, number | null>; disputes: Map<number, Dispute>; present: { no: number; account: number }[] }

/**
 * `tournament_people` has one row per person and tournament: nobody is in it twice, whoever entered them. Seeds and `winner` are
 * places in the locked list. The sides of a match are not stored, see `standing`. `begun`: all were there and the room is open.
 */
const TABLES = `
  CREATE TABLE tournaments (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket TEXT NOT NULL UNIQUE, name TEXT NOT NULL, format TEXT NOT NULL, points INTEGER NOT NULL, places INTEGER NOT NULL,
    entrants TEXT NOT NULL, club INTEGER REFERENCES clubs(id), maker INTEGER NOT NULL REFERENCES members(id), closes INTEGER NOT NULL, check_in INTEGER NOT NULL, prize INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'registration' CHECK (state IN ('registration', 'locked', 'running', 'finished', 'cancelled')), champion INTEGER) STRICT;
  CREATE TABLE tournament_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, tournament INTEGER NOT NULL REFERENCES tournaments(id), club INTEGER REFERENCES clubs(id), seed INTEGER, UNIQUE (tournament, seed)) STRICT;
  CREATE TABLE tournament_people (tournament INTEGER NOT NULL REFERENCES tournaments(id), account INTEGER NOT NULL REFERENCES members(id), entry INTEGER NOT NULL REFERENCES tournament_entries(id),
    place INTEGER NOT NULL, PRIMARY KEY (tournament, account)) STRICT, WITHOUT ROWID;
  CREATE TABLE tournament_matches (tournament INTEGER NOT NULL REFERENCES tournaments(id), no INTEGER NOT NULL, deadline INTEGER, begun INTEGER, match TEXT, winner INTEGER, how TEXT,
    near INTEGER, far INTEGER, decided INTEGER, PRIMARY KEY (tournament, no), CHECK ((decided IS NULL) = (how IS NULL))) STRICT, WITHOUT ROWID;
  CREATE TABLE tournament_presence (tournament INTEGER NOT NULL, no INTEGER NOT NULL, account INTEGER NOT NULL REFERENCES members(id), at INTEGER NOT NULL, PRIMARY KEY (tournament, no, account),
    FOREIGN KEY (tournament, no) REFERENCES tournament_matches (tournament, no)) STRICT, WITHOUT ROWID;
  CREATE TABLE tournament_disputes (tournament INTEGER NOT NULL, no INTEGER NOT NULL, account INTEGER NOT NULL REFERENCES members(id), reason TEXT NOT NULL, at INTEGER NOT NULL, closed INTEGER,
    PRIMARY KEY (tournament, no), FOREIGN KEY (tournament, no) REFERENCES tournament_matches (tournament, no)) STRICT, WITHOUT ROWID;
  CREATE TABLE tournament_log (id INTEGER PRIMARY KEY, tournament INTEGER NOT NULL REFERENCES tournaments(id), no INTEGER, at INTEGER NOT NULL, account INTEGER REFERENCES members(id),
    what TEXT NOT NULL, reason TEXT, before INTEGER, after INTEGER) STRICT;
  CREATE INDEX tournament_log_order ON tournament_log (tournament, id);
  CREATE UNIQUE INDEX tournament_late_once ON tournament_log (tournament, no, account) WHERE what = 'late';
  CREATE TRIGGER tournament_log_update BEFORE UPDATE ON tournament_log BEGIN SELECT RAISE(ABORT, 'tournament_log is append-only'); END;
  CREATE TRIGGER tournament_log_delete BEFORE DELETE ON tournament_log BEGIN SELECT RAISE(ABORT, 'tournament_log is append-only'); END;
  CREATE TABLE tournament_titles (tournament INTEGER NOT NULL REFERENCES tournaments(id), account INTEGER NOT NULL REFERENCES members(id), at INTEGER NOT NULL, PRIMARY KEY (tournament, account)) STRICT, WITHOUT ROWID;`;
const COLUMNS = 'id, ticket, name, format, points, places, entrants, club, maker, closes, check_in AS checkIn, prize, state, champion';
const MINUTE = 60_000, DAY = 86_400_000, LIVE = "state IN ('registration', 'locked', 'running')";

const missing = () => new ApiError(404, 'not-found');
const bad = (code = 'bad-request') => new ApiError(400, code);
const refuse = (code: string) => new ApiError(409, code);
const forbidden = (code = 'not-allowed') => new ApiError(403, code);
const idOf = (text: string): number => { if (!/^[1-9]\d{0,14}$/.test(text)) throw missing(); return Number(text); };
const key = (id: number, no: number) => `tournament:${id}:${no}`;
function readReason(value: unknown): string {
  const reason = chatText(value);
  if (reason === null || reason.length > tournamentConfig.reason) throw bad('bad-reason');
  return reason;
}

/**
 * Tournaments with single elimination. Registration, then a locked list of seeds, then matches in reserved rooms whose results
 * come only from the match hook. What time decides (start, absence, next match, prize) is done by `tick`, from a timer and
 * before every read and change, so the answer never depends on when the timer ran.
 */
export class Tournaments {
  private readonly now: () => number;
  private readonly log: NonNullable<Options['log']>;
  constructor(private readonly store: GameStore, private readonly api: GameApi, private readonly options: Options) {
    const { clubs, now = Date.now, log = () => {} } = options;
    this.now = now; this.log = log;
    store.migrate('tournaments', [TABLES]);
    store.onMatch('tournaments', result => this.count(result));
    clubs.onDissolve(club => this.dissolve(club));
    /** `work` may return an error to answer with although what it wrote stays. */
    const change = (work: (call: Call, state: State, now: number) => ApiError | void) => (call: Call): TournamentPage => {
      const id = idOf(call.params.id);
      this.tick(id);
      const refused = store.transaction(() => work(call, this.load(id), this.now()));
      if (refused) throw refused;
      this.tick(id);
      return this.page(id, call.user.id);
    };
    const enter = (old: (call: Call) => number | null) => async (call: Call): Promise<TournamentPage> => {
      const friends = await this.friendsFor(call);
      return change(({ user, body }, state, at) => this.enter(state, user.id, body.club === true, body.people, friends, old(call), at))(call);
    };
    api.route('GET', '/tournaments', ({ user, query }) => { this.tick(); return this.list(user.id, query.get('page')); })
      .route('POST', '/tournaments', ({ user, body }) => this.page(store.transaction(() => this.create(user.id, body, this.now())), user.id))
      .route('GET', '/tournaments/partners', ({ user, token }) => this.partners(user.id, token))
      .route('GET', '/tournaments/:id', ({ user, params }) => { const id = idOf(params.id); this.tick(id); return this.page(id, user.id); })
      .route('DELETE', '/tournaments/:id', change(({ user, body }, state, at) => this.cancel(state, user.id, body.reason, at)))
      .route('POST', '/tournaments/:id/entries', enter(() => null))
      .route('PUT', '/tournaments/:id/entries/:entry', enter(({ params }) => idOf(params.entry)))
      .route('DELETE', '/tournaments/:id/entries/:entry', change(({ user, params }, state, at) => this.withdraw(state, user.id, idOf(params.entry), at)))
      .route('PUT', '/tournaments/:id/lock', change(({ user, body }, state, at) => this.lock(state, user.id, body.seeds, at)))
      .route('PUT', '/tournaments/:id/matches/:no/presence', change(({ user, params }, state, at) => this.checkIn(state, user.id, idOf(params.no), at)))
      .route('PUT', '/tournaments/:id/matches/:no/dispute', change(({ user, params, body }, state, at) => this.dispute(state, user.id, idOf(params.no), body.reason, at)))
      .route('PUT', '/tournaments/:id/matches/:no/result', change(({ user, params, body }, state, at) => this.judge(state, user.id, idOf(params.no), body.winner, body.reason, at)));
  }

  /** Tournaments an account has won, newest first. */
  titles(account: number): Title[] {
    return this.store.sql<Title>(`SELECT tournament, t.name, format, clubs.name AS club FROM tournament_titles JOIN tournaments t ON t.id = tournament LEFT JOIN clubs ON clubs.id = t.club
      WHERE account = ? ORDER BY at DESC, tournament DESC LIMIT 20`).all(account).map(row => ({ ...row }));
  }
  /**
   * Do what is due by now, in one tournament or in all. Safe to run at any time and any number of times. Never throws.
   * shortcut: the time to check in runs on while the server is down, and who could not reach it counts as absent; the organisers can
   * put that right after an objection. Move the deadlines at start-up if the server is ever down for longer during a tournament.
   */
  tick(only?: number): void {
    for (const { id } of this.store.sql<{ id: number }>("SELECT id FROM tournaments WHERE state IN ('locked', 'running') ORDER BY id").all()) if (only === undefined || id === only)
      try { this.store.transaction(() => this.advance(id, this.now())); } catch (error) { this.log('tournament-not-advanced', { tournament: id, error: String(error) }); }
  }

  private find(id: number): Row | undefined { return this.store.sql<Row>(`SELECT ${COLUMNS} FROM tournaments WHERE id = ?`).get(id); }
  private load(id: number): State {
    const { store } = this, t = this.find(id);
    if (!t) throw missing();
    const people = store.sql<Person & { entry: number }>('SELECT account AS id, name, entry FROM tournament_people JOIN members ON members.id = account WHERE tournament = ? ORDER BY place').all(id);
    const entries = store.sql<Omit<Entry, 'people'>>('SELECT id, seed, club FROM tournament_entries WHERE tournament = ? ORDER BY seed, id').all(id)
      .map(entry => ({ ...entry, people: people.filter(p => p.entry === entry.id).map(p => ({ id: p.id, name: p.name })) }));
    const rows = new Map(store.sql<MatchRow>('SELECT no, deadline, begun, winner, how, near, far, decided FROM tournament_matches WHERE tournament = ? ORDER BY no').all(id).map(row => [row.no, row]));
    return {
      t, entries, rows, matches: rows.size ? bracket(entries.length) : [],
      winners: new Map([...rows.values()].filter(row => row.decided !== null).map(row => [row.no, row.winner])),
      disputes: new Map(store.sql<Dispute>('SELECT no, account, name AS by, reason, at, closed FROM tournament_disputes JOIN members ON members.id = account WHERE tournament = ?').all(id).map(d => [d.no, d])),
      present: store.sql<{ no: number; account: number }>('SELECT no, account FROM tournament_presence WHERE tournament = ? ORDER BY at, account').all(id),
    };
  }
  private note(id: number, at: number, what: TournamentLog['what'], { no = null, by = null, reason = null, before = null, after = null }: { no?: number | null; by?: number | null; reason?: string | null; before?: number | null; after?: number | null } = {}): void {
    this.store.sql('INSERT INTO tournament_log (tournament, no, at, account, what, reason, before, after) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(id, no, at, by, what, reason, before, after);
  }
  /** `topic`: one mail about it per person and tournament. */
  private tell(t: Row, accounts: readonly number[], topic: string, title: string, text: string): void {
    for (const account of accounts) this.options.mail.send(account, `tournament:${t.id}:${topic}`, { title, text, until: this.now() + tournamentConfig.mailDays * DAY });
  }
  private organiser(t: Row, account: number): boolean { return this.api.operator({ id: account }) || t.club !== null && this.leads(t.club, account); }
  private leads(club: number, account: number): boolean { const role = this.options.clubs.role(club, account); return role === 'owner' || role === 'manager'; }
  private needOrganiser(t: Row, account: number): void { if (!this.organiser(t, account)) throw forbidden(); }
  private needOpen({ t }: State): void { if (t.state !== 'registration') throw refuse(t.state === 'finished' || t.state === 'cancelled' ? 'tournament-over' : 'locked'); }
  private needRunning({ t }: State): void { if (t.state !== 'running') throw refuse(t.state === 'finished' || t.state === 'cancelled' ? 'tournament-over' : 'match-not-open'); }

  // Registration.

  private create(account: number, body: Call['body'], now: number): number {
    const { store } = this, { places, checkInMinutes, maxPrize, days, livePerClub } = tournamentConfig, own = body.club === true ? this.options.clubs.of(account) : null;
    if (typeof body.ticket !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.ticket)) throw bad();
    const known = store.sql<Row>(`SELECT ${COLUMNS} FROM tournaments WHERE ticket = ?`).get(body.ticket);
    if (known) { if (known.maker !== account) throw refuse('ticket-used'); return known.id; }
    if (own ? own.role === 'member' : body.club === true || !this.api.operator({ id: account })) throw forbidden();
    const name = chatText(body.name)?.normalize('NFKC'), whole = (value: unknown, min: number, max: number) => Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
    if (!name || name.length < tournamentConfig.name.min || name.length > tournamentConfig.name.max) throw bad('bad-name');
    if (!whole(body.closes, now + 1, now + days * DAY)) throw bad('bad-closes');
    if (body.format !== 'singles' && body.format !== 'doubles' || body.points !== 11 && body.points !== 21 || !whole(body.places, places.min, places.max) || !['people', 'clubs', 'all'].includes(body.entrants as string)
      || !checkInMinutes.includes(body.checkInMinutes as number) || !whole(body.prize, 0, own ? 0 : maxPrize) || own && body.entrants !== 'people') throw bad();
    if (own && store.sql<{ n: number }>(`SELECT count(*) AS n FROM tournaments WHERE club = ? AND ${LIVE}`).get(own.id)!.n >= livePerClub) throw refuse('too-many-tournaments');
    const id = Number(store.sql('INSERT INTO tournaments (ticket, name, format, points, places, entrants, club, maker, closes, check_in, prize) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(body.ticket, name, body.format, body.points, body.places as number, body.entrants as string, own?.id ?? null, account, body.closes as number, body.checkInMinutes as number, body.prize as number).lastInsertRowid);
    this.note(id, now, 'created', { by: account });
    return id;
  }
  private mates(account: number): Person[] { const own = this.options.clubs.of(account); return own ? this.options.clubs.people(own.id).filter(p => p.id !== account).map(({ id, name }) => ({ id, name })) : []; }
  private async partners(account: number, token: string): Promise<PartnerList> {
    const mates = this.mates(account), list = await this.options.friends(account, token).catch(() => null);
    const friends = (list?.ids ?? []).filter(id => id !== account && !mates.some(p => p.id === id)).flatMap(id => this.store.member(id) ?? []).map(({ id, name }) => ({ id, name }));
    return { people: [...mates, ...friends], friends: list !== null };
  }
  /** Friends of the caller, asked only when the partner is nobody from their club. Before the transaction, which cannot wait for Jbam. */
  private async friendsFor({ user, token, body }: Call): Promise<readonly number[]> {
    const mates = this.mates(user.id).map(p => p.id), strangers = body.club !== true && Array.isArray(body.people) && body.people.length === 2 && body.people.some(id => id !== user.id && !mates.includes(id));
    return strangers ? (await this.options.friends(user.id, token)).ids : [];
  }
  /** Enter a person or a pair, or with `old` put other people into that entry. */
  private enter(state: State, by: number, asClub: boolean, sent: unknown, friends: readonly number[], old: number | null, now: number): void {
    const { t, entries } = state, { store } = this, { clubs } = this.options, entry = old === null ? null : entries.find(e => e.id === old);
    this.needOpen(state);
    if (now >= t.closes) throw refuse('registration-over');
    if (entry === undefined) throw missing();
    if (entry && !(entry.club === null ? entry.people.some(p => p.id === by) : this.leads(entry.club, by))) throw forbidden();
    const people = readTeam(sent, t.format), club = entry ? entry.club : asClub ? clubs.of(by)?.id ?? 0 : null;
    if (!people || club === null && !people.includes(by)) throw bad();
    if (club !== null && !this.leads(club, by)) throw forbidden();
    if (club !== null && t.entrants === 'people') throw refuse('people-only');
    if (club === null && t.entrants === 'clubs') throw refuse('clubs-only');
    const home = club ?? t.club;
    if (home !== null && people.some(id => !clubs.role(home, id))) throw refuse('not-in-club');
    const mates = this.mates(by).map(p => p.id);
    if (club === null && people.some(id => id !== by && !mates.includes(id) && !(friends.includes(id) && store.member(id)))) throw refuse('not-your-partner');
    if (!entry && entries.length >= t.places) throw refuse(entries.some(e => e.people.some(p => people.includes(p.id))) ? 'already-entered' : 'tournament-full');
    const id = entry?.id ?? Number(store.sql('INSERT INTO tournament_entries (tournament, club) VALUES (?, ?)').run(t.id, club).lastInsertRowid);
    if (entry) store.sql('DELETE FROM tournament_people WHERE entry = ? AND tournament = ?').run(id, t.id);
    people.forEach((account, place) => {
      if (!store.sql('INSERT INTO tournament_people (tournament, account, entry, place) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').run(t.id, account, id, place).changes) throw refuse('already-entered');
    });
    const who = club === null ? store.member(by)!.name : clubs.name(club);
    this.tell(t, people.filter(account => account !== by), 'entry:' + id, 'Bạn có tên trong ' + t.name, `${who} đã đăng ký cho bạn dự giải này. Nếu không muốn, hãy rút trong mục Giải đấu trước khi danh sách được chốt.`);
  }
  private withdraw(state: State, by: number, id: number, now: number): void {
    const { t } = state, entry = state.entries.find(e => e.id === id), names = entry?.people.map(p => p.name).join(' + ') ?? '';
    this.needOpen(state);
    if (!entry) throw missing();
    const own = entry.people.some(p => p.id === by) || entry.club !== null && this.leads(entry.club, by);
    if (!own) { this.needOrganiser(t, by); this.note(t.id, now, 'removed', { by, reason: names }); }
    this.drop(t, entry, by, `Suất ${names} đã rút khỏi giải theo yêu cầu của ${this.store.member(by)!.name}. Bạn có thể đăng ký lại khi danh sách chưa chốt.`);
  }
  private drop(t: Row, { id, people }: Entry, by: number | null, text: string): void {
    this.store.sql('DELETE FROM tournament_people WHERE entry = ? AND tournament = ?').run(id, t.id);
    this.store.sql('DELETE FROM tournament_entries WHERE id = ?').run(id);
    this.tell(t, people.map(p => p.id).filter(account => account !== by), 'out:' + id, 'Suất của bạn đã rút: ' + t.name, text);
  }
  /** Somebody in it is no longer in the club it plays for, or not in the club that holds the tournament. */
  private left({ club, people }: Entry, t: Row): boolean { const home = club ?? t.club; return home !== null && people.some(p => !this.options.clubs.role(home, p.id)); }
  /** Fix entries and seeds, once. `sent`: entry ids, best first; without it the order of registration. */
  private lock(state: State, by: number, sent: unknown, now: number): void {
    const { t, entries } = state, ids = entries.map(e => e.id), order = sent === undefined ? ids : sent;
    this.needOrganiser(t, by);
    this.needOpen(state);
    if (entries.length < tournamentConfig.places.min) throw refuse('too-few');
    if (!Array.isArray(order) || order.length !== ids.length || new Set(order).size !== ids.length || !order.every(id => ids.includes(id))) throw refuse('entries-changed');
    if (entries.some(e => this.left(e, t))) throw refuse('left-club');
    order.forEach((id, n) => this.store.sql('UPDATE tournament_entries SET seed = ? WHERE id = ?').run(n + 1, id));
    for (const { no } of bracket(ids.length)) this.store.sql('INSERT INTO tournament_matches (tournament, no) VALUES (?, ?)').run(t.id, no);
    this.store.sql("UPDATE tournaments SET state = 'locked' WHERE id = ?").run(t.id);
    this.note(t.id, now, 'locked', { by });
    this.tell(t, entries.flatMap(e => e.people.map(p => p.id)), 'locked', 'Đã chốt danh sách ' + t.name, 'Nhánh đấu và giờ điểm danh có trong mục Giải đấu. Điểm danh trễ là mất lượt, nên hãy vào sớm.');
  }
  private cancel({ t, entries, rows }: State, by: number | null, sent: unknown, now: number): void {
    if (by !== null) this.needOrganiser(t, by);
    if (t.state === 'finished' || t.state === 'cancelled') throw refuse('tournament-over');
    const reason = readReason(sent);
    this.store.sql("UPDATE tournaments SET state = 'cancelled' WHERE id = ?").run(t.id);
    this.note(t.id, now, 'cancelled', { by, reason });
    for (const { no, begun, decided } of rows.values()) if (begun !== null && decided === null) this.options.rooms.release(key(t.id, no));
    this.tell(t, entries.flatMap(e => e.people.map(p => p.id)), 'cancelled', t.name + ' đã hủy', 'Lý do: ' + reason);
  }
  /** Runs in the transaction that ends a club, while its members are still there. */
  private dissolve(club: number): void {
    const ids = this.store.sql<{ id: number; state: TournamentState }>(`SELECT id, state FROM tournaments WHERE ${LIVE} AND (club = ?1 OR EXISTS (SELECT 1 FROM tournament_entries WHERE tournament = tournaments.id AND club = ?1))`).all(club);
    if (ids.some(({ state }) => state !== 'registration')) throw refuse('club-in-tournament');
    for (const { id } of ids) {
      const state = this.load(id);
      if (state.t.club === club) this.cancel(state, null, 'Câu lạc bộ tổ chức đã giải tán.', this.now());
      else for (const entry of state.entries) if (entry.club === club) this.drop(state.t, entry, null, `${this.options.clubs.name(club)} đã giải tán nên suất này không còn. Bạn có thể tự đăng ký khi danh sách chưa chốt.`);
    }
  }

  // The bracket.

  /** Seeds on both sides of a match; null for nobody, undefined while open. */
  private sides({ matches, winners }: State, no: number): (number | null | undefined)[] { return matches[no - 1].sides.map(from => standing(from, winners)); }
  private team({ entries }: State, seed: number): Team { return entries.find(e => e.seed === seed)!.people.map(p => p.id); }
  /** The sides that are known, with this account in one of them. */
  private plays(state: State, no: number, account: number): boolean { return this.sides(state, no).some(seed => typeof seed === 'number' && this.team(state, seed).includes(account)); }
  private next({ matches }: State, no: number): number | null { return matches.find(m => m.sides.some(from => 'winnerOf' in from && from.winnerOf === no))?.no ?? null; }
  /** From when on the result of a match stands and the next one may go on; never while it is open or in dispute. */
  private settled({ rows, disputes }: State, no: number): number {
    const { decided } = rows.get(no)!, dispute = disputes.get(no);
    return decided === null ? Infinity : dispute ? dispute.closed ?? Infinity : decided + tournamentConfig.disputeMinutes * MINUTE;
  }
  private before({ matches }: State, no: number): number[] { return matches[no - 1].sides.flatMap(from => 'winnerOf' in from ? [from.winnerOf] : []); }

  private advance(id: number, now: number): void {
    const { store } = this, state = this.load(id), { t, matches, rows } = state;
    if (t.state === 'locked' && now >= t.closes) { store.sql("UPDATE tournaments SET state = 'running' WHERE id = ?").run(id); t.state = 'running'; }
    if (t.state !== 'running') return;
    // Each match comes after those it waits for, so one pass does everything that is due.
    for (const { no } of matches) {
      const row = rows.get(no)!;
      if (row.decided !== null || this.before(state, no).some(feeder => now < this.settled(state, feeder))) continue;
      const [a, b] = this.sides(state, no) as (number | null)[];
      if (a === null || b === null) { this.decide(state, no, { winner: a ?? b, how: 'no-rival' }, now); continue; }
      if (row.begun !== null) continue;
      const [near, far] = [a, b].map(seed => this.team(state, seed).every(account => state.present.some(p => p.no === no && p.account === account)));
      if (near && far) store.sql('UPDATE tournament_matches SET begun = ? WHERE tournament = ? AND no = ?').run(now, id, no);
      else if (row.deadline === null) store.sql('UPDATE tournament_matches SET deadline = ? WHERE tournament = ? AND no = ?').run(now + t.checkIn * MINUTE, id, no);
      else if (now >= row.deadline) this.decide(state, no, { winner: near ? a : far ? b : null, how: near || far ? 'absent' : 'both-absent' }, now);
    }
    if (now >= this.settled(state, matches.length)) this.finish(state, now);
  }
  /** Close an open match. The caller has checked that it is open. */
  private decide(state: State, no: number, { winner, how, score = [null, null], match = null }: { winner: number | null; how: How; score?: readonly [number | null, number | null]; match?: string | null }, now: number, by: number | null = null, reason: string | null = null): void {
    this.store.sql('UPDATE tournament_matches SET winner = ?, how = ?, near = ?, far = ?, match = ?, decided = ? WHERE tournament = ? AND no = ?').run(winner, how, ...score, match, now, state.t.id, no);
    state.winners.set(no, winner);
    Object.assign(state.rows.get(no)!, { winner, how, decided: now });
    this.note(state.t.id, now, how === 'score' || how === 'left' || how === 'timeout' ? 'result' : how, { no, by, reason, after: winner });
  }
  /** Publish the winner: a title and the prize for each person, once, by keys of the database. */
  private finish(state: State, now: number): void {
    const { t } = state, champion = state.winners.get(state.matches.length) ?? null;
    this.store.sql("UPDATE tournaments SET state = 'finished', champion = ? WHERE id = ?").run(champion, t.id);
    this.note(t.id, now, 'finished', { after: champion });
    if (champion === null) return;
    const team = this.team(state, champion);
    for (const account of team) {
      this.store.sql('INSERT INTO tournament_titles (tournament, account, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').run(t.id, account, now);
      if (t.prize) this.options.wallet.grant(account, 'tournament:' + t.id, { coins: t.prize });
    }
    this.tell(t, team, 'won', 'Vô địch ' + t.name, `Chúc mừng bạn! ${t.prize ? `${t.prize} xu đã vào ví và huy hiệu` : 'Huy hiệu'} vô địch đã có trong hồ sơ online.`);
  }
  /** The match hook. Must not throw: that would keep the match from counting for everything else. */
  private count(result: MatchResult): void {
    const at = /^tournament:([1-9]\d{0,14}):([1-9]\d?)$/.exec(eventOf(result) ?? '');
    if (at && (result.kind !== 'tournament' || !this.take(Number(at[1]), Number(at[2]), result))) this.log('tournament-result-unused', { match: result.match, event: at[0], end: result.end });
  }
  private take(id: number, no: number, result: MatchResult): boolean {
    if (this.find(id)?.state !== 'running') return false;
    const state = this.load(id), row = state.rows.get(no);
    if (!row || row.begun === null || row.decided !== null || result.end === 'service') return false;
    // Begun, so both sides are known.
    const seeds = this.sides(state, no) as number[], outcome = teamOutcome(result, [this.team(state, seeds[0]), this.team(state, seeds[1])]);
    if (!outcome) return false;
    this.decide(state, no, { winner: seeds[outcome.winner], how: result.end, score: outcome.score, match: result.match }, this.now());
    return true;
  }

  private checkIn(state: State, account: number, no: number, now: number): ApiError | void {
    const { t, rows } = state, row = rows.get(no);
    this.needRunning(state);
    if (!row) throw missing();
    if (this.sides(state, no).some(seed => typeof seed !== 'number')) throw refuse('match-not-open');
    if (!this.plays(state, no, account)) throw forbidden('not-your-match');
    if (row.how === 'absent' || row.how === 'both-absent') { this.note(t.id, now, 'late', { no, by: account }); return refuse('too-late'); }
    if (row.decided !== null) throw refuse('match-over');
    this.store.sql('INSERT INTO tournament_presence (tournament, no, account, at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').run(t.id, no, account, now);
  }
  private dispute(state: State, account: number, no: number, sent: unknown, now: number): void {
    const { t, rows, disputes } = state, reason = readReason(sent), row = rows.get(no), known = disputes.get(no);
    this.needRunning(state);
    if (!row) throw missing();
    if (!this.plays(state, no, account)) throw forbidden('not-your-match');
    if (row.decided === null) throw refuse('match-not-over');
    // The answer to the first try was lost.
    if (known?.account === account && known.closed === null) return;
    if (known) throw refuse('already-disputed');
    this.needNextOpen(state, no);
    if (now >= this.settled(state, no)) throw refuse('dispute-over');
    this.store.sql('INSERT INTO tournament_disputes (tournament, no, account, reason, at) VALUES (?, ?, ?, ?, ?)').run(t.id, no, account, reason, now);
    this.note(t.id, now, 'dispute', { no, by: account, reason });
  }
  /** People who have begun the next match must not find somebody else in their place. */
  private needNextOpen(state: State, no: number): void { const next = this.next(state, no); if (next !== null && state.rows.get(next)!.begun !== null) throw refuse('next-started'); }
  /** An organiser keeps or changes a disputed result, or decides a match that began and never ended. */
  private judge(state: State, by: number, no: number, winner: unknown, sent: unknown, now: number): void {
    const { t, rows, disputes } = state, row = rows.get(no);
    this.needOrganiser(t, by);
    this.needRunning(state);
    if (!row) throw missing();
    if (this.plays(state, no, by)) throw forbidden('own-match');
    if (row.decided === null && row.begun === null) throw refuse('match-not-over');
    if (row.decided !== null) { this.needNextOpen(state, no); if (disputes.get(no)?.closed !== null) throw refuse('no-dispute'); }
    if (typeof winner !== 'number' || !this.sides(state, no).includes(winner)) throw bad();
    const reason = readReason(sent);
    if (row.decided === null) { this.decide(state, no, { winner, how: 'decision' }, now, by, reason); this.options.rooms.release(key(t.id, no)); return; }
    if (winner !== row.winner) this.store.sql("UPDATE tournament_matches SET winner = ?, how = 'decision' WHERE tournament = ? AND no = ?").run(winner, t.id, no);
    this.store.sql('UPDATE tournament_disputes SET closed = ? WHERE tournament = ? AND no = ?').run(now, t.id, no);
    this.note(t.id, now, 'decision', { no, by, reason, before: row.winner, after: winner });
  }

  // What people see.

  private list(account: number, sent: string | null): TournamentList {
    const { store } = this, { page: size } = tournamentConfig, { found } = store.sql<{ found: number }>('SELECT count(*) AS found FROM tournaments').get()!;
    const pages = Math.max(1, Math.ceil(found / size)), page = Math.min(sent !== null && /^[1-9]\d{0,8}$/.test(sent) ? Number(sent) : 1, pages), own = this.options.clubs.of(account);
    const rows = store.sql<Omit<TournamentRow, 'mine'> & { mine: number }>(`SELECT t.id, t.name, format, points, places, closes, prize, state, clubs.name AS club, (SELECT count(*) FROM tournament_entries WHERE tournament = t.id) AS entered,
      EXISTS (SELECT 1 FROM tournament_people WHERE tournament = t.id AND account = ?) AS mine FROM tournaments t LEFT JOIN clubs ON clubs.id = t.club ORDER BY ${LIVE} DESC, t.id DESC LIMIT ? OFFSET ?`).all(account, size, (page - 1) * size);
    return { now: this.now(), page, pages, tournaments: rows.map(row => ({ ...row, mine: row.mine > 0 })), host: { operator: this.api.operator({ id: account }), club: own && own.role !== 'member' ? { id: own.id, name: own.name } : null } };
  }
  private page(id: number, viewer: number): TournamentPage {
    const state = this.load(id), { t, entries, matches } = state, { clubs } = this.options, now = this.now(), organiser = this.organiser(t, viewer), own = clubs.of(viewer);
    const entry = entries.find(e => e.people.some(p => p.id === viewer)), mine = matches.filter(({ no }) => this.plays(state, no, viewer)).map(m => m.no);
    const nameOf = (club: number | null) => club === null ? null : clubs.name(club);
    const { id: _, name, format, points, places, entrants, closes, prize, champion } = t;
    const log = this.store.sql<TournamentLog>(`SELECT at, name AS by, no, what, reason, before, after FROM tournament_log LEFT JOIN members ON members.id = account
      WHERE tournament = ?1 AND (?2 OR no IN (SELECT value FROM json_each(?3))) ORDER BY tournament_log.id DESC LIMIT ?4`);
    return {
      now, id, name, format, points, places, entrants, club: nameOf(t.club), closes, checkInMinutes: t.checkIn, prize, state: t.state, champion,
      entries: entries.map((e): TournamentEntry => ({ id: e.id, seed: e.seed, people: e.people, club: nameOf(e.club), ...(t.state === 'registration' && this.left(e, t) && { left: true as const }) })),
      matches: matches.map(m => this.match(state, m, viewer, organiser || mine.includes(m.no), now)),
      me: { organiser, entry: entry?.id ?? null, club: own && own.role !== 'member' && t.entrants !== 'people' && t.state === 'registration' ? { id: own.id, name: own.name } satisfies ClubName : null },
      ...((organiser || entry) && { log: log.all(id, Number(organiser), JSON.stringify(mine), tournamentConfig.log).map(row => ({ ...row })).reverse() }),
    };
  }
  private match(state: State, { no, round, sides: from }: BracketMatch, viewer: number, concerned: boolean, now: number): TournamentMatch {
    const { t, rows, disputes, present } = state, row = rows.get(no)!, dispute = disputes.get(no), seeds = this.sides(state, no), next = this.next(state, no);
    const place = (seed: number | null | undefined, n: number): Place => typeof seed === 'number' ? { seed } : seed === null ? { none: true } : from[n];
    const open = t.state === 'running' && seeds.every(seed => typeof seed === 'number'), playing = t.state === 'running' && row.begun !== null && row.decided === null;
    const free = t.state === 'running' && row.decided !== null && !dispute && (next === null || rows.get(next)!.begun === null) && now < this.settled(state, no);
    return {
      no, round, sides: [place(seeds[0], 0), place(seeds[1], 1)], state: row.decided !== null ? 'done' : playing ? 'playing' : open ? 'check-in' : 'waiting',
      deadline: row.deadline, held: this.before(state, no).some(feeder => disputes.get(feeder)?.closed === null), winner: row.winner, how: row.how, score: row.near === null || row.far === null ? null : [row.near, row.far],
      dispute: dispute ? dispute.closed === null ? 'open' : 'closed' : null,
      ...(concerned && { own: {
        present: present.filter(p => p.no === no).map(p => p.account), disputeUntil: free ? this.settled(state, no) : null, complaint: dispute ? { by: dispute.by, reason: dispute.reason, at: dispute.at } : null,
        ...(playing && this.plays(state, no, viewer) && { room: roomCode(this.options.rooms, { key: key(t.id, no), kind: 'tournament', format: t.format, points: t.points, teams: [this.team(state, seeds[0] as number), this.team(state, seeds[1] as number)] }, this.log) }),
      } }),
    };
  }
}
