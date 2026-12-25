import { CLUB_NAME, type ClubList, type ClubMember, type ClubPerson, type ClubRole, type ClubRow, type MyClub } from '../../src/clubs/ClubApi';
import { ApiError, type Call, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';

/** Club tunables. An account is in one club at a time; the database allows no second one. */
export const clubConfig = {
  members: 50,
  /** Clubs an account can ask at the same time, and accounts that can wait at one club. */
  requestsPerAccount: 5, requestsPerClub: 50,
  /** Clubs per page of the search. */
  page: 10,
};

/**
 * The owner is a column, so there is never a second one, and `clubs` points back at `club_members`, so the owner is always
 * a member. A dissolved club keeps its row, for records that name it, but has no owner, no members and no `key`: its name is
 * free again, and its id is never given to another club, so nothing granted to the old one comes back. `plain`: the name as
 * it is searched, without accents.
 */
const TABLES = `
  CREATE TABLE clubs (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, key TEXT UNIQUE, plain TEXT NOT NULL, owner INTEGER, made INTEGER NOT NULL, dissolved INTEGER,
    CHECK ((dissolved IS NULL) = (owner IS NOT NULL) AND (dissolved IS NULL) = (key IS NOT NULL)),
    FOREIGN KEY (id, owner) REFERENCES club_members (club, account) DEFERRABLE INITIALLY DEFERRED) STRICT;
  CREATE TABLE club_members (account INTEGER PRIMARY KEY REFERENCES members(id), club INTEGER NOT NULL REFERENCES clubs(id),
    manager INTEGER NOT NULL DEFAULT 0, joined INTEGER NOT NULL, UNIQUE (club, account)) STRICT;
  CREATE TABLE club_requests (club INTEGER NOT NULL REFERENCES clubs(id), account INTEGER NOT NULL REFERENCES members(id), at INTEGER NOT NULL,
    PRIMARY KEY (club, account)) STRICT, WITHOUT ROWID;
  CREATE INDEX club_requests_account ON club_requests (account);`;
const ROLE = `CASE WHEN clubs.owner = club_members.account THEN 'owner' WHEN manager THEN 'manager' ELSE 'member' END AS role`;
const ROW = 'id, name, (SELECT count(*) FROM club_members WHERE club = id) AS members, EXISTS (SELECT 1 FROM club_requests WHERE club = id AND account = ?) AS requested';

const missing = () => new ApiError(404, 'not-found');
/** An id as sent in a path or body, or null. */
const readId = (value: unknown): number | null => /^[1-9]\d{0,15}$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
/** An id that must exist somewhere, so a malformed one is as missing as an unknown one. */
const idOf = (value: unknown): number => { const id = readId(value); if (id === null) throw missing(); return id; };
const tidy = (text: string) => text.normalize('NFKC').replace(/\s+/g, ' ').trim();
/** What makes two names the same. */
const keyOf = (name: string) => name.toLowerCase();
/** For the search only: "doi" finds "Đội". */
const plainOf = (text: string) => keyOf(tidy(text)).normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
/** Vietnamese letters and those of English, each one character. Other alphabets, also Latin ones, have letters that look like these. */
const NAME = /^[a-zàáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ0-9 .&'-]+$/;
function readName(raw: unknown): string {
  const name = typeof raw === 'string' && raw.length <= CLUB_NAME.max * 4 ? tidy(raw) : '';
  if (name.length < CLUB_NAME.min || name.length > CLUB_NAME.max || !NAME.test(keyOf(name)) || !/\p{L}/u.test(name)) throw new ApiError(400, 'bad-name');
  return name;
}

/** Clubs: finding, asking to join, roles and the end of a club. Every rule is checked in the transaction that writes. */
export class Clubs {
  private readonly joined: ((club: number, account: number) => void)[] = [];
  private readonly dissolving: ((club: number) => void)[] = [];
  constructor(private readonly store: GameStore, api: GameApi) {
    store.migrate('clubs', [TABLES]);
    /** A change answers with the caller's club as it is afterwards. */
    const change = (work: (call: Call) => void) => (call: Call): MyClub => store.transaction(() => { work(call); return this.mine(call.user.id); });
    api.route('GET', '/clubs', ({ user, query }) => this.list(user.id, query))
      .route('GET', '/clubs/mine', ({ user }) => this.mine(user.id))
      .route('POST', '/clubs', change(({ user, body, now }) => this.create(user.id, readName(body.name), now)))
      .route('PUT', '/clubs/:id/request', change(({ user, params, now }) => this.request(idOf(params.id), user.id, now)))
      .route('DELETE', '/clubs/:id/request', change(({ user, params }) => { this.dropRequest(idOf(params.id), user.id); }))
      .route('PUT', '/clubs/:id/members/:account', change(({ user, params, now }) => this.approve(idOf(params.id), user.id, idOf(params.account), now)))
      .route('DELETE', '/clubs/:id/requests/:account', change(({ user, params }) => {
        const club = idOf(params.id);
        this.need(club, user.id, 'owner', 'manager');
        this.dropRequest(club, idOf(params.account));
      }))
      .route('DELETE', '/clubs/:id/members/:account', change(({ user, params }) => this.remove(idOf(params.id), user.id, idOf(params.account))))
      .route('PUT', '/clubs/:id/members/:account/role', change(({ user, params, body }) => this.appoint(idOf(params.id), user.id, idOf(params.account), body.role)))
      .route('PUT', '/clubs/:id/owner', change(({ user, params, body }) => this.transfer(idOf(params.id), user.id, body.account)))
      .route('DELETE', '/clubs/:id', change(({ user, params, body, now }) => this.dissolve(idOf(params.id), user.id, body.name, now)));
  }

  /** What an account is in a club, or null for anybody else and for a club that is gone. */
  role(club: number, account: number): ClubRole | null {
    return this.store.sql<{ role: ClubRole }>(`SELECT ${ROLE} FROM club_members JOIN clubs ON clubs.id = club WHERE club = ? AND account = ?`).get(club, account)?.role ?? null;
  }
  /** The club an account is in. */
  of(account: number): { id: number; name: string; role: ClubRole } | null {
    const row = this.store.sql<{ id: number; name: string; role: ClubRole }>(`SELECT clubs.id, name, ${ROLE} FROM club_members JOIN clubs ON clubs.id = club WHERE account = ?`).get(account);
    return row ? { ...row } : null;
  }
  /** Name of a club, also of a dissolved one; null when there never was one. */
  name(club: number): string | null { return this.store.sql<{ name: string }>('SELECT name FROM clubs WHERE id = ?').get(club)?.name ?? null; }
  /** Everybody in a club, in the order they joined; none for a club that is gone. */
  people(club: number): { id: number; name: string; role: ClubRole }[] {
    return this.store.sql<{ id: number; name: string; role: ClubRole }>(`SELECT members.id, members.name, ${ROLE} FROM club_members JOIN clubs ON clubs.id = club JOIN members ON members.id = account WHERE club = ? ORDER BY joined, account`).all(club).map(row => ({ ...row }));
  }
  /** Accounts that wait to be let in, in the order of `requests` in `GET /clubs/mine`. Only for who may answer them. */
  waiting(club: number): number[] { return this.store.sql<{ account: number }>('SELECT account FROM club_requests WHERE club = ? ORDER BY at, account').all(club).map(row => row.account); }
  /** Called in the transaction that lets somebody in, also the founder. */
  onJoin(hook: (club: number, account: number) => void): void { this.joined.push(hook); }
  /**
   * The one place to forbid the end of a club, or to clear up after it. Called in the same transaction, while the members
   * are still there. Throw an `ApiError`, such as 409 `club-in-tournament`, and nothing happens to the club.
   */
  onDissolve(hook: (club: number) => void): void { this.dissolving.push(hook); }

  private list(account: number, query: URLSearchParams): ClubList {
    const { page: size, members: max } = clubConfig, search = plainOf((query.get('search') ?? '').slice(0, CLUB_NAME.max * 4)), match = 'dissolved IS NULL AND instr(plain, ?)';
    const { found } = this.store.sql<{ found: number }>(`SELECT count(*) AS found FROM clubs WHERE ${match}`).get(search)!;
    const pages = Math.max(1, Math.ceil(found / size)), page = Math.min(readId(query.get('page')) ?? 1, pages);
    return { max, page, pages, clubs: this.rows(match + ' ORDER BY key LIMIT ? OFFSET ?', account, search, size, (page - 1) * size) };
  }
  private mine(account: number): MyClub {
    const { store } = this, own = this.of(account);
    const requests = this.rows('id IN (SELECT club FROM club_requests WHERE account = ?) ORDER BY key', account, account);
    if (!own) return { club: null, requests };
    const members = store.sql<ClubMember>(`SELECT members.id, members.name, avatar, ${ROLE} FROM club_members JOIN clubs ON clubs.id = club JOIN members ON members.id = club_members.account
      LEFT JOIN profiles ON profiles.account = members.id WHERE club = ? ORDER BY clubs.owner = members.id DESC, manager DESC, joined, members.id`).all(own.id);
    const waiting = () => store.sql<ClubPerson>(`SELECT id, name, avatar FROM club_requests JOIN members ON members.id = club_requests.account
      LEFT JOIN profiles ON profiles.account = id WHERE club = ? ORDER BY at, id`).all(own.id);
    return { requests, club: { ...own, max: clubConfig.members, members, ...(own.role !== 'member' && { requests: waiting() }) } };
  }
  private rows(where: string, account: number, ...values: (string | number)[]): ClubRow[] {
    return this.store.sql<Omit<ClubRow, 'requested'> & { requested: number }>(`SELECT ${ROW} FROM clubs WHERE ${where}`).all(account, ...values).map(row => ({ ...row, requested: Boolean(row.requested) }));
  }

  /** The caller must be one of these. Who is not in the club learns nothing about it, not even that it is there. */
  private need(club: number, account: number, ...roles: ClubRole[]): ClubRole {
    const role = this.role(club, account);
    if (!role) throw missing();
    if (!roles.includes(role)) throw new ApiError(403, 'not-allowed');
    return role;
  }
  private create(account: number, name: string, now: number): void {
    const own = this.of(account);
    // The answer to the first try was lost.
    if (own?.role === 'owner' && own.name === name) return;
    if (own) throw new ApiError(409, 'in-club');
    const { changes, lastInsertRowid } = this.store.sql('INSERT INTO clubs (name, key, plain, owner, made) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(name, keyOf(name), plainOf(name), account, now);
    if (!changes) throw new ApiError(409, 'name-taken');
    this.join(Number(lastInsertRowid), account, now);
  }
  private request(club: number, account: number, now: number): void {
    const { store } = this, own = this.of(account);
    if (own?.id === club || store.sql('SELECT 1 FROM club_requests WHERE club = ? AND account = ?').get(club, account)) return;
    if (!store.sql('SELECT 1 FROM clubs WHERE id = ? AND dissolved IS NULL').get(club)) throw missing();
    if (own) throw new ApiError(409, 'in-club');
    const count = (column: 'club' | 'account', id: number) => store.sql<{ n: number }>(`SELECT count(*) AS n FROM club_requests WHERE ${column} = ?`).get(id)!.n;
    if (count('account', account) >= clubConfig.requestsPerAccount) throw new ApiError(409, 'too-many-requests');
    if (count('club', club) >= clubConfig.requestsPerClub) throw new ApiError(409, 'requests-full');
    store.sql('INSERT INTO club_requests (club, account, at) VALUES (?, ?, ?)').run(club, account, now);
  }
  private dropRequest(club: number, account: number): boolean { return this.store.sql('DELETE FROM club_requests WHERE club = ? AND account = ?').run(club, account).changes > 0; }
  private approve(club: number, by: number, account: number, now: number): void {
    this.need(club, by, 'owner', 'manager');
    if (this.role(club, account)) return;
    // Withdrawn, declined, or let in somewhere else.
    if (!this.dropRequest(club, account)) throw missing();
    if (this.store.sql<{ n: number }>('SELECT count(*) AS n FROM club_members WHERE club = ?').get(club)!.n >= clubConfig.members) throw new ApiError(409, 'club-full');
    this.join(club, account, now);
  }
  private join(club: number, account: number, now: number): void {
    this.store.sql('INSERT INTO club_members (account, club, joined) VALUES (?, ?, ?)').run(account, club, now);
    this.store.sql('DELETE FROM club_requests WHERE account = ?').run(account);
    for (const hook of this.joined) hook(club, account);
  }
  /** Leave, or put somebody out. */
  private remove(club: number, by: number, account: number): void {
    const role = this.need(club, by, 'owner', 'manager', 'member'), target = this.role(club, account);
    if (by === account) { if (role === 'owner') throw new ApiError(409, 'owner-stays'); }
    else if (role === 'member' || target === 'owner' || role === 'manager' && target === 'manager') throw new ApiError(403, 'not-allowed');
    this.store.sql('DELETE FROM club_members WHERE club = ? AND account = ?').run(club, account);
  }
  private appoint(club: number, by: number, account: number, role: unknown): void {
    this.need(club, by, 'owner');
    if (role !== 'manager' && role !== 'member') throw new ApiError(400, 'bad-request');
    if (account === by) throw new ApiError(409, 'owner-stays');
    if (!this.store.sql('UPDATE club_members SET manager = ? WHERE club = ? AND account = ?').run(Number(role === 'manager'), club, account).changes) throw missing();
  }
  /** The former owner stays as an ordinary member. */
  private transfer(club: number, by: number, account: unknown): void {
    const role = this.need(club, by, 'owner', 'manager', 'member'), heir = idOf(account), target = this.role(club, heir);
    // Sent twice: the first one has done it.
    if (target === 'owner') return;
    if (role !== 'owner') throw new ApiError(403, 'not-allowed');
    if (!target) throw missing();
    this.store.sql('UPDATE clubs SET owner = ? WHERE id = ?').run(heir, club);
    // The old owner's row was never a manager's; the new one's must not make them one again later.
    this.store.sql('UPDATE club_members SET manager = 0 WHERE account = ?').run(heir);
  }
  private dissolve(club: number, by: number, name: unknown, now: number): void {
    this.need(club, by, 'owner');
    if (name !== this.name(club)) throw new ApiError(400, 'name-differs');
    for (const hook of this.dissolving) hook(club);
    this.store.sql('DELETE FROM club_requests WHERE club = ?').run(club);
    this.store.sql('UPDATE clubs SET owner = NULL, key = NULL, dissolved = ? WHERE id = ?').run(now, club);
    this.store.sql('DELETE FROM club_members WHERE club = ?').run(club);
  }
}
