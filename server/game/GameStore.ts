import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
// Node 22 prints one ExperimentalWarning for this per process, on stderr. Left alone, so that no other warning is lost.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { MatchResult } from '../../src/net/MatchResult';

/** Store tunables. */
export const gameStoreConfig = {
  /** How often the server tries matches again that could not be counted. */
  retryMs: 60_000,
};
/** An account as features see it: its id, and the name it had when last seen. */
export interface Member { readonly id: number; readonly name: string }
/** A prepared statement. Values go in for the `?` marks, in order. */
export interface Statement<Row> {
  get(...values: SQLInputValue[]): Row | undefined;
  all(...values: SQLInputValue[]): Row[];
  /** `changes`: rows written, so 0 tells that `ON CONFLICT DO NOTHING` found the row there already. */
  run(...values: SQLInputValue[]): { changes: number; lastInsertRowid: number };
}
/**
 * What a feature does with a finished match. Runs inside the transaction that stores the match, once per match, so it
 * may only read and write this store: nothing it sends elsewhere could be taken back. Must be synchronous. Throwing
 * undoes the match for every feature, and it is tried again later. Use `matchOutcome(result)` for who won or lost;
 * a cancelled match arrives here as well. `players` are the accounts, all stored as members; bots are left out.
 */
export type MatchHook = (result: MatchResult, match: { readonly players: readonly Member[]; /** Milliseconds since 1970. */ readonly endedAt: number }) => void;
interface Finished { readonly result: MatchResult; readonly players: readonly Member[] }
interface Options {
  log?(event: string, detail: Record<string, unknown>): void;
  /** Wall clock, in milliseconds since 1970. */
  now?(): number;
}

const CORE = [
  'CREATE TABLE members (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT',
  'CREATE TABLE matches (id TEXT PRIMARY KEY, ended_at INTEGER NOT NULL) STRICT',
];

/**
 * The one SQLite file of everything online play keeps besides the match history: coins, ratings, clubs and so on.
 * Features bring their own tables with `migrate` and may point foreign keys at `members(id)` and `matches(id)`.
 * shortcut: one process writes and every call blocks it for a moment, move to a database server with a second match server.
 */
export class GameStore {
  private readonly db: DatabaseSync;
  private readonly log: NonNullable<Options['log']>;
  private readonly now: () => number;
  private readonly statements = new Map<string, Statement<unknown>>();
  private readonly hooks = new Map<string, MatchHook>();
  /** Matches that could not be counted yet, oldest first. */
  private readonly waiting = new Map<string, Finished>();
  /** The transaction that is open. `failed` stays set when the outer code swallows an inner error. */
  private running: { failed: boolean; error?: unknown } | null = null;

  /** Open or create the file; without one everything is lost on restart. Throws when the file cannot be used. */
  constructor(file: string | null, { log = () => {}, now = Date.now }: Options = {}) {
    this.log = log; this.now = now;
    if (file) {
      mkdirSync(dirname(file), { recursive: true });
      // SQLite gives its side files the same rights.
      closeSync(openSync(file, 'a', 0o600));
    }
    this.db = new DatabaseSync(file ?? ':memory:');
    // Another process, such as a backup, may hold the file for a moment.
    this.db.exec('PRAGMA busy_timeout = 2000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;'
      + 'CREATE TABLE IF NOT EXISTS migrations (feature TEXT, step INTEGER, at INTEGER NOT NULL, PRIMARY KEY (feature, step)) STRICT');
    this.migrate('core', CORE);
  }

  /**
   * Bring the tables of one feature up to date: runs the steps this database has not seen, all or none. Steps are
   * numbered by their place, so only ever add new ones at the end. Throws when the database is from a newer version.
   */
  migrate(feature: string, steps: readonly string[]): void {
    this.transaction(() => {
      const { done } = this.sql<{ done: number }>('SELECT count(*) AS done FROM migrations WHERE feature = ?').get(feature)!;
      if (done > steps.length) throw new Error(`The database has ${done} steps of "${feature}" but this server knows ${steps.length}. Start a newer server, or restore a backup from before the update.`);
      steps.slice(done).forEach((step, n) => {
        this.db.exec(step);
        this.sql('INSERT INTO migrations (feature, step, at) VALUES (?, ?, ?)').run(feature, done + n + 1, this.now());
      });
    });
  }
  /** Prepare a statement, or take the one prepared before. Never build `text` from values: that is what the `?` marks are for. */
  sql<Row = Record<string, any>>(text: string): Statement<Row> {
    let statement = this.statements.get(text);
    if (!statement) {
      const own = this.db.prepare(text) as unknown as Statement<unknown>;
      this.statements.set(text, statement = {
        get: (...values) => { this.checkOpen(); return own.get(...values); },
        all: (...values) => { this.checkOpen(); return own.all(...values); },
        run: (...values) => { this.checkOpen(); return own.run(...values); },
      });
    }
    return statement as Statement<Row>;
  }
  /** A full disk or `OR ROLLBACK` makes SQLite end the transaction by itself. Code that caught that error would go on writing for good. */
  private checkOpen(): void { if (this.running && !this.db.isTransaction) throw new Error('SQLite has rolled this transaction back'); }
  /** Do several writes or none: any throw inside, also a caught one from a nested call, undoes them all. Nested calls join the outer one. */
  transaction<T>(work: () => T): T {
    const outer = !this.running;
    if (outer) { this.db.exec('BEGIN IMMEDIATE'); this.running = { failed: false }; }
    const running = this.running!;
    try {
      const value = work();
      if (value instanceof Promise) { value.catch(() => {}); throw new Error('A transaction must be synchronous'); }
      if (outer) { if (running.failed) throw running.error; this.db.exec('COMMIT'); }
      return value;
    } catch (error) {
      if (!running.failed) { running.failed = true; running.error = error; }
      throw error;
    } finally {
      if (outer) {
        this.running = null;
        // SQLite may have rolled back by itself, such as on a full disk.
        if (running.failed) try { this.db.exec('ROLLBACK'); } catch { /* Nothing is open any more. */ }
      }
    }
  }

  /** Remember an account and its present name. `GameApi` and `finish` do this for everybody they hand to a feature. */
  seen({ id, name }: Member): void {
    this.sql('INSERT INTO members (id, name) VALUES (?, ?) ON CONFLICT DO UPDATE SET name = excluded.name WHERE name <> excluded.name').run(id, name);
  }
  /** An account that has played or called the API since this database was made, else null. */
  member(id: number): Member | null { return this.sql<Member>('SELECT id, name FROM members WHERE id = ?').get(id) ?? null; }

  /** Take part in every match counted from now on, after the hooks registered before. `name` shows up in the log when the hook fails. Throws for an async function. */
  onMatch(name: string, hook: MatchHook): void {
    if (this.hooks.has(name)) throw new Error(`Match hook "${name}" is registered twice`);
    // What follows its first `await` would run outside the transaction, again on every retry.
    if (hook.constructor.name === 'AsyncFunction') throw new Error(`Match hook "${name}" must be synchronous`);
    this.hooks.set(name, hook);
  }
  /**
   * Count a finished match: true when it was new and every hook went through. A match counted before changes nothing.
   * After a failure nothing of it is stored and it waits for the next match or `retry()`. Never throws.
   */
  finish(result: MatchResult, players: readonly Member[]): boolean {
    this.retry();
    return this.count({ result, players }, true);
  }
  /** Try the waiting matches again. Returns how many still wait. Never throws. */
  retry(): number { for (const match of [...this.waiting.values()]) this.count(match); return this.waiting.size; }
  /**
   * Count what the match history knows and this database missed. Matches from before the database was made earn nothing. Call it once every hook is registered.
   * shortcut: goes by the wall clock, so a match that failed just after the database was made is missed if the clock was then ahead and has been set back since; keep a list of failed matches in a file if that ever happens.
   */
  catchUp(finished: Iterable<Finished>): void {
    const { at } = this.sql<{ at: number }>("SELECT at FROM migrations WHERE feature = 'core' AND step = 1").get()!;
    for (const match of finished) if (Date.parse(match.result.endedAt) >= at) this.count(match);
  }
  /** `rename`: the names are the present ones. Those of a match counted late may be old, and only serve for accounts not seen before. */
  private count(match: Finished, rename = false): boolean {
    const { result } = match;
    let hook: string | undefined;
    try {
      const fresh = this.transaction(() => {
        const endedAt = Date.parse(result.endedAt), players = match.players.filter(p => p.id > 0).map(({ id, name }) => ({ id, name }));
        if (!this.sql('INSERT INTO matches (id, ended_at) VALUES (?, ?) ON CONFLICT DO NOTHING').run(result.match, endedAt).changes) return false;
        for (const player of players) if (rename || !this.member(player.id)) this.seen(player);
        for (const [name, run] of this.hooks) {
          hook = name;
          this.transaction(() => {
            const value: unknown = run(result, { players, endedAt });
            // An async function in disguise: never run it again.
            if (value instanceof Promise) this.hooks.set(name, () => { throw new Error(`Match hook "${name}" must be synchronous`); });
            return value;
          });
        }
        hook = undefined;
        return true;
      });
      this.waiting.delete(result.match);
      return fresh;
    } catch (error) {
      // Once per match. Not the message: a feature may have put a name into it.
      if (!this.waiting.has(result.match)) this.log('match-not-counted', { match: result.match, ...(hook && { hook }), error: (error as NodeJS.ErrnoException)?.code ?? (error as Error)?.name });
      this.waiting.set(result.match, match);
      return false;
    }
  }

  /** Write a consistent copy to a new file while the server runs. */
  backup(path: string): void { this.sql('VACUUM INTO ?').run(path); }
  close(): void { if (this.db.isOpen) this.db.close(); }
}
