import type { GameStore } from './GameStore';

/** A mail with what it brings. `until`: when nobody needs it any more; milliseconds since 1970. */
export interface Gift { readonly title: string; readonly text: string; readonly coins?: number; readonly until: number }
/** A gift that still has to be passed on. */
export interface WaitingGift extends Required<Gift> { readonly account: number; readonly key: string; readonly at: number }

/** `sent`: when Jbam took it; `refused`: when Jbam said it never will; `tries`: failures, so one that always fails goes to the back. */
const TABLE = `CREATE TABLE gifts (account INTEGER NOT NULL REFERENCES members(id), key TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL,
  coins INTEGER NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, sent INTEGER, refused INTEGER, tries INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, key)) STRICT, WITHOUT ROWID;
  CREATE TABLE gift_source (code TEXT NOT NULL) STRICT;
  INSERT INTO gift_source VALUES (lower(hex(randomblob(4))));`;
/** A notice without coins that is past its time is no use to anybody; coins wait however long it takes. */
const DUE = 'sent IS NULL AND refused IS NULL AND (coins > 0 OR until > ?)';

/**
 * Mails and coins from seasons, tournaments and friendlies. Inbox and coins belong to Jbam, so here they are an outbox: written in the
 * transaction that earns them, and passed on by `GiftReporter` when that is switched on.
 */
export class Gifts {
  /** Part of every gift's id for Jbam: numbers of seasons and tournaments begin again in a new database, and Jbam would take its gifts for paid. A restored copy keeps it. */
  readonly source: string;
  private readonly now: () => number;
  constructor(private readonly store: GameStore, { now = Date.now }: { now?(): number } = {}) {
    this.now = now;
    store.migrate('gifts', [TABLE]);
    this.source = store.sql<{ code: string }>('SELECT code FROM gift_source').get()!.code;
  }
  /** Once for each `key` of an account, such as `season:1:singles`; false when that one is there already, so a task that runs again doubles nothing. The account must be in `members`. */
  send(account: number, key: string, { title, text, coins = 0, until }: Gift): boolean {
    return this.store.sql('INSERT INTO gifts (account, key, title, text, coins, at, until) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(account, key, title, text, coins, this.now(), until).changes > 0;
  }
  /** The one to pass on now: the fewest failures, then the oldest. */
  next(): WaitingGift | undefined {
    return this.store.sql<WaitingGift>(`SELECT account, key, title, text, coins, at, until FROM gifts WHERE ${DUE} ORDER BY tries, at, account, key LIMIT 1`).get(this.now());
  }
  /** What became of an attempt. */
  mark({ account, key }: Pick<WaitingGift, 'account' | 'key'>, outcome: 'sent' | 'refused' | 'failed'): void {
    const set = outcome === 'failed' ? 'tries = tries + 1, sent = ?1' : `${outcome} = ?1`;
    this.store.sql(`UPDATE gifts SET ${set} WHERE account = ?2 AND key = ?3`).run(outcome === 'failed' ? null : this.now(), account, key);
  }
  /** For the operator. */
  counts(): { waiting: number; refused: number } {
    return { ...this.store.sql<{ waiting: number; refused: number }>(`SELECT count(*) FILTER (WHERE ${DUE}) AS waiting, count(refused) AS refused FROM gifts`).get(this.now())! };
  }
}
