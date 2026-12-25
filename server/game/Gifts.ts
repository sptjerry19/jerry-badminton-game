import type { GameStore } from './GameStore';

/** A mail with what it brings. `until`: when nobody needs it any more; milliseconds since 1970. */
export interface Gift { readonly title: string; readonly text: string; readonly coins?: number; readonly until: number }

const TABLE = `CREATE TABLE gifts (account INTEGER NOT NULL REFERENCES members(id), key TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL,
  coins INTEGER NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, key)) STRICT, WITHOUT ROWID;`;

/**
 * Mails and coins from seasons, tournaments and friendlies. Inbox and coins belong to Jbam, so here they are only written down, in the
 * transaction that earned them.
 * shortcut: nothing passes them on, because Jbam has no way to take them; build that before a feature that uses this goes into `main.ts`.
 */
export class Gifts {
  private readonly now: () => number;
  constructor(private readonly store: GameStore, { now = Date.now }: { now?(): number } = {}) {
    this.now = now;
    store.migrate('gifts', [TABLE]);
  }
  /** Once for each `key` of an account, such as `season:1:singles`; false when that one is there already, so a task that runs again doubles nothing. The account must be in `members`. */
  send(account: number, key: string, { title, text, coins = 0, until }: Gift): boolean {
    return this.store.sql('INSERT INTO gifts (account, key, title, text, coins, at, until) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').run(account, key, title, text, coins, this.now(), until).changes > 0;
  }
}
