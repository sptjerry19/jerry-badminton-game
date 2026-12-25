import { friendlyConfig, type FriendlyPage, type FriendlyPerson } from '../../src/clubs/FriendlyApi';
import type { MatchResult } from '../../src/net/MatchResult';
import type { RankedFormat } from '../../src/ranking/Ranking';
import type { Clubs } from './Clubs';
import { eventOf, readTeam, roomCode, teamOutcome, type EventRooms } from './EventRooms';
import { ApiError, type Call, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import type { Gifts } from './Gifts';
import type { Ranked } from './Ranked';

interface Options {
  clubs: Clubs; ranked: Pick<Ranked, 'season' | 'seasonAt'>; gifts: Pick<Gifts, 'send'>; rooms: EventRooms;
  log?(event: string, detail: Record<string, unknown>): void;
  /** Wall clock, in milliseconds since 1970. */
  now?(): number;
}
interface Row { id: number; home: number; away: number; format: RankedFormat; points: 11 | 21; state: 'invited' | 'agreed' | 'played' | 'over'; until: number; ended: number | null; winner: 0 | 1 | null; near: number | null; far: number | null }

/**
 * One row for both clubs, so they cannot disagree about a result. `home` sent the invitation. `winner`: 0 for home. `over`: declined,
 * called off or run out. Two clubs have one open friendly at a time, whoever invited.
 */
const TABLES = `
  CREATE TABLE friendlies (id INTEGER PRIMARY KEY AUTOINCREMENT, home INTEGER NOT NULL REFERENCES clubs(id), away INTEGER NOT NULL REFERENCES clubs(id), format TEXT NOT NULL, points INTEGER NOT NULL,
    state TEXT NOT NULL DEFAULT 'invited' CHECK (state IN ('invited', 'agreed', 'played', 'over')), until INTEGER NOT NULL, ended INTEGER, season INTEGER REFERENCES seasons(id),
    winner INTEGER, near INTEGER, far INTEGER, match TEXT UNIQUE, CHECK (home <> away), CHECK ((state = 'played') = (winner IS NOT NULL))) STRICT;
  CREATE UNIQUE INDEX friendlies_open ON friendlies (min(home, away), max(home, away)) WHERE state IN ('invited', 'agreed');
  CREATE INDEX friendlies_home ON friendlies (home, state, ended);
  CREATE INDEX friendlies_away ON friendlies (away, state, ended);
  CREATE TABLE friendly_people (friendly INTEGER NOT NULL REFERENCES friendlies(id), account INTEGER NOT NULL REFERENCES members(id), away INTEGER NOT NULL, place INTEGER NOT NULL,
    PRIMARY KEY (friendly, account)) STRICT, WITHOUT ROWID;`;
const COLUMNS = 'id, home, away, format, points, state, until, ended, winner, near, far', HOUR = 3_600_000;
const key = (id: number) => 'friendly:' + id;
const refuse = (code: string) => new ApiError(409, code);

/** Friendly matches between two clubs. They count in the clubs' own table and nowhere else, never for the rank. */
export class Friendlies {
  private readonly now: () => number;
  private readonly log: NonNullable<Options['log']>;
  constructor(private readonly store: GameStore, api: GameApi, private readonly options: Options) {
    const { clubs, now = Date.now, log = () => {} } = options;
    this.now = now; this.log = log;
    store.migrate('friendlies', [TABLES]);
    store.onMatch('friendlies', (result, { endedAt }) => this.count(result, endedAt));
    clubs.onDissolve(club => {
      for (const row of store.sql<Row>(`SELECT ${COLUMNS} FROM friendlies WHERE state IN ('invited', 'agreed') AND ? IN (home, away)`).all(club)) this.end(row, this.now());
    });
    /** A change answers with the caller's page as it is afterwards. */
    const change = (work: (call: Call, club: number, now: number) => void) => (call: Call): FriendlyPage => {
      store.transaction(() => {
        const club = this.clubOf(call.user.id), at = this.now();
        this.expire(at);
        work(call, club, at);
      });
      return this.page(call.user.id);
    };
    api.route('GET', '/friendlies', ({ user }) => { this.expire(this.now()); return this.page(user.id); })
      .route('POST', '/friendlies', change(({ user, body }, club, at) => this.invite(user.id, club, body, at)))
      .route('PUT', '/friendlies/:id/team', change(({ user, params, body }, club) => this.accept(user.id, club, params.id, body.people)))
      .route('DELETE', '/friendlies/:id', change(({ user, params }, club, at) => {
        const row = this.find(params.id, club);
        this.needLeader(club, user.id);
        if (row.state === 'played') throw refuse('friendly-over');
        if (row.state !== 'over') this.end(row, at);
      }));
  }

  private clubOf(account: number): number { const own = this.options.clubs.of(account); if (!own) throw new ApiError(404, 'not-found'); return own.id; }
  private needLeader(club: number, account: number): void { if (this.options.clubs.role(club, account) === 'member') throw new ApiError(403, 'not-allowed'); }
  /** A friendly of this club; any other one is as missing as none. */
  private find(id: string, club: number): Row {
    const row = /^[1-9]\d{0,14}$/.test(id) ? this.store.sql<Row>(`SELECT ${COLUMNS} FROM friendlies WHERE id = ? AND ? IN (home, away)`).get(Number(id), club) : undefined;
    if (!row) throw new ApiError(404, 'not-found');
    return row;
  }
  private expire(now: number): void { this.store.sql("UPDATE friendlies SET state = 'over', ended = until WHERE state = 'invited' AND until <= ?").run(now); }
  private end({ id }: Row, now: number): void {
    this.store.sql("UPDATE friendlies SET state = 'over', ended = ? WHERE id = ?").run(now, id);
    this.options.rooms.release(key(id));
  }
  private team(id: number, away: 0 | 1): FriendlyPerson[] {
    return this.store.sql<FriendlyPerson>('SELECT account AS id, name FROM friendly_people JOIN members ON members.id = account WHERE friendly = ? AND away = ? ORDER BY place').all(id, away).map(row => ({ ...row }));
  }
  private setTeam(id: number, away: 0 | 1, club: number, people: readonly number[], by: number, text: string): void {
    if (people.some(account => !this.options.clubs.role(club, account))) throw refuse('not-in-club');
    people.forEach((account, place) => {
      if (!this.store.sql('INSERT INTO friendly_people (friendly, account, away, place) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').run(id, account, away, place).changes) throw refuse('team-changed');
      if (account !== by) this.tell(account, id, 'Bạn có tên trong một trận giao hữu', text);
    });
  }
  private tell(account: number, id: number, title: string, text: string): void { this.options.gifts.send(account, key(id), { title, text, until: this.now() + 30 * 24 * HOUR }); }

  private invite(by: number, home: number, { club: away, format, points, people: sent }: Call['body'], now: number): void {
    const { clubs } = this.options;
    if (format !== 'singles' && format !== 'doubles' || points !== 11 && points !== 21 || typeof away !== 'number' || away === home) throw new ApiError(400, 'bad-request');
    this.needLeader(home, by);
    const people = readTeam(sent, format), owner = clubs.people(away).find(p => p.role === 'owner');
    if (!people) throw new ApiError(400, 'bad-request');
    if (!owner) throw new ApiError(404, 'not-found');
    if (this.store.sql<{ n: number }>("SELECT count(*) AS n FROM friendlies WHERE state IN ('invited', 'agreed') AND home = ?").get(home)!.n >= friendlyConfig.open) throw refuse('too-many-friendlies');
    const { changes, lastInsertRowid } = this.store.sql('INSERT INTO friendlies (home, away, format, points, until) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(home, away, format, points, now + friendlyConfig.inviteHours * HOUR);
    if (!changes) throw refuse('already-invited');
    const id = Number(lastInsertRowid);
    this.setTeam(id, 0, home, people, by, `Câu lạc bộ của bạn mời ${clubs.name(away)} đấu giao hữu và chọn bạn. Khi họ nhận lời, bạn vào phòng từ mục Câu lạc bộ.`);
    this.tell(owner.id, id, 'Lời mời đấu giao hữu', `${clubs.name(home)} mời câu lạc bộ của bạn đấu giao hữu. Hãy trả lời trong mục Câu lạc bộ trong ${friendlyConfig.inviteHours} giờ.`);
  }
  private accept(by: number, club: number, id: string, sent: unknown): void {
    const row = this.find(id, club), { clubs } = this.options, people = readTeam(sent, row.format);
    this.needLeader(club, by);
    if (row.state !== 'invited') throw refuse('friendly-over');
    if (row.away !== club) throw refuse('not-for-you');
    if (!people) throw new ApiError(400, 'bad-request');
    if (this.team(row.id, 0).some(p => !clubs.role(row.home, p.id))) throw refuse('team-changed');
    this.setTeam(row.id, 1, club, people, by, `Câu lạc bộ của bạn nhận lời đấu giao hữu với ${clubs.name(row.home)} và chọn bạn. Vào phòng từ mục Câu lạc bộ.`);
    this.store.sql("UPDATE friendlies SET state = 'agreed' WHERE id = ?").run(row.id);
  }
  /** The match hook. Must not throw: that would keep the match from counting for everything else. */
  private count(result: MatchResult, at: number): void {
    const id = /^friendly:([1-9]\d{0,14})$/.exec(eventOf(result) ?? '')?.[1];
    if (!id) return;
    const row = result.kind === 'club' ? this.store.sql<Row>(`SELECT ${COLUMNS} FROM friendlies WHERE id = ?`).get(Number(id)) : undefined;
    // Called off while it was played, it still counts: nobody gets out of a lost match that way.
    const live = row && (row.state === 'agreed' || row.state === 'over' && row.ended! >= Date.parse(result.startedAt));
    const ids = (away: 0 | 1) => this.team(Number(id), away).map(p => p.id), outcome = live ? teamOutcome(result, [ids(0), ids(1)]) : null;
    if (!outcome) { this.log('friendly-result-unused', { match: result.match, friendly: Number(id), end: result.end }); return; }
    this.store.sql("UPDATE friendlies SET state = 'played', ended = ?, season = ?, winner = ?, near = ?, far = ?, match = ? WHERE id = ?")
      .run(at, this.options.ranked.seasonAt(at)?.id ?? null, outcome.winner, ...outcome.score, result.match, row!.id);
  }

  private page(account: number): FriendlyPage {
    const club = this.clubOf(account), { clubs, ranked, rooms } = this.options, season = ranked.season();
    const sides = (row: Row) => { const host = row.home === club, own = host ? 0 : 1; return { host, own, rival: clubs.name(host ? row.away : row.home)!, team: this.team(row.id, own), others: this.team(row.id, host ? 1 : 0) }; };
    const open = this.store.sql<Row>(`SELECT ${COLUMNS} FROM friendlies WHERE state IN ('invited', 'agreed') AND ? IN (home, away) ORDER BY id DESC`).all(club).map(row => {
      const { id, format, points } = row, state = row.state as 'invited' | 'agreed', { host, rival, team, others } = sides(row), teams = [host ? team : others, host ? others : team].map(side => side.map(p => p.id));
      return { id, format, points, state, host, rival, team, others, until: state === 'invited' ? row.until : null,
        ...(state === 'agreed' && team.some(p => p.id === account) && { room: roomCode(rooms, { key: key(id), kind: 'club', format, points, teams: [teams[0], teams[1]] }, this.log) }) };
    });
    const total = this.store.sql<{ won: number; lost: number }>(`SELECT count(*) FILTER (WHERE winner = (away = ?1)) AS won, count(*) FILTER (WHERE winner <> (away = ?1)) AS lost
      FROM friendlies WHERE state = 'played' AND season = ?2 AND ?1 IN (home, away)`).get(club, season?.id ?? 0)!;
    const played = this.store.sql<Row>(`SELECT ${COLUMNS} FROM friendlies WHERE state = 'played' AND season = ?2 AND ?1 IN (home, away) ORDER BY ended DESC, id DESC LIMIT ?3`).all(club, season?.id ?? 0, friendlyConfig.played).map(row => {
      const { own, rival, team, others } = sides(row), score: [number, number] = [row.near!, row.far!];
      return { id: row.id, format: row.format, rival, team, others, won: row.winner === own, score: own ? [score[1], score[0]] as [number, number] : score, at: row.ended! };
    });
    return { now: this.now(), club, manage: clubs.role(club, account) !== 'member', open, record: { season: season?.label ?? null, ...total }, played };
  }
}
