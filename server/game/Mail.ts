import type { MailPage, MailRow } from '../../src/rewards/RewardApi';
import { ApiError, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import type { Wallet } from './Wallet';

/** Inbox tunables. */
export const mailConfig = { /** Mails in an inbox. More only while each brings a gift that is not collected. */ max: 100, page: 20, title: 80, text: 1000, /** Longest time a mail stays. */ days: 366 };
/** What a mail says and brings. `item`: id in the wardrobe catalogue. `until`: when it leaves the inbox, with what was not collected; milliseconds since 1970. */
export interface Letter { readonly title: string; readonly text: string; readonly coins?: number; readonly xp?: number; readonly item?: string; readonly until: number }
interface Row extends Omit<MailRow, 'read' | 'claimed' | 'had'> { readAt: number | null; claimedAt: number | null }

const TABLES = `
  CREATE TABLE mails (id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES members(id), key TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL,
    coins INTEGER NOT NULL, xp INTEGER NOT NULL, item TEXT, sent_at INTEGER NOT NULL, until INTEGER NOT NULL, read_at INTEGER, claimed_at INTEGER, UNIQUE (account, key)) STRICT;
  CREATE INDEX mails_inbox ON mails (account, until);`;
const COLUMNS = 'id, title, text, coins, xp, item, sent_at AS sentAt, until, read_at AS readAt, claimed_at AS claimedAt';
/** Something is still to be collected. */
const GIFT = '(claimed_at IS NULL AND (coins > 0 OR xp > 0 OR item IS NOT NULL))';
const amount = (value: number) => Number.isSafeInteger(value) && value >= 0;

/** Mail from the system to one account. Players cannot write any. */
export class Mail {
  private readonly now: () => number;
  constructor(private readonly store: GameStore, api: GameApi, private readonly wallet: Wallet, { now = Date.now }: { now?(): number } = {}) {
    this.now = now;
    store.migrate('mail', [TABLES]);
    api.route('GET', '/mail', ({ user, query, now }) => {
      const before = query.get('before') || null;
      if (before !== null && !/^\d{1,15}$/.test(before)) throw new ApiError(400, 'bad-request');
      return this.page(user.id, now, before === null ? undefined : Number(before));
    })
      .route('PUT', '/mail/:id/read', ({ user, params, now }) => { this.mark(this.find(user.id, params.id, now).id, now); return this.page(user.id, now); })
      .route('POST', '/mail/:id/claim', ({ user, params, now }) => { this.claim(user.id, params.id, now); return this.page(user.id, now, Number(params.id) + 1); });
  }
  /**
   * Put a mail into an inbox, once for each `key` of an account, such as `season:S1`. False when that key was sent before, also
   * when the mail is gone since or `until` has passed, so a task that runs again doubles nothing. True means the mail is in the
   * inbox. Throws for a new mail that could not be collected. The account must be in `members`; see `Wallet.grant`.
   * A full inbox lets go of its oldest mails that have no gift to collect, never of a gift.
   */
  send(account: number, key: string, { title, text, coins = 0, xp = 0, item, until }: Letter): boolean {
    const now = this.now();
    if (this.store.sql('SELECT 1 FROM mails WHERE account = ? AND key = ?').get(account, key)) return false;
    if (!key || key.length > 100 || !title || title.length > mailConfig.title || text.length > mailConfig.text || !amount(coins) || !amount(xp)
      || (item !== undefined && !this.wallet.hasItem(item)) || !Number.isSafeInteger(until) || until <= now || until > now + mailConfig.days * 86_400_000) throw new Error('Bad mail');
    return this.store.transaction(() => {
      const fresh = this.store.sql('INSERT INTO mails (account, key, title, text, coins, xp, item, sent_at, until) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
        .run(account, key, title, text, coins, xp, item ?? null, now, until).changes > 0;
      // The rows stay, because their keys keep a second sending away.
      if (fresh) this.store.sql(`UPDATE mails SET until = ?1 WHERE id IN (SELECT id FROM mails WHERE account = ?2 AND until > ?1 AND key <> ?3 AND NOT ${GIFT}
        ORDER BY id LIMIT max(0, (SELECT count(*) FROM mails WHERE account = ?2 AND until > ?1) - ?4))`).run(now, account, key, mailConfig.max);
      return fresh;
    });
  }
  private page(account: number, now: number, before = Number.MAX_SAFE_INTEGER): MailPage {
    const rows = this.store.sql<Row>(`SELECT ${COLUMNS} FROM mails WHERE account = ? AND until > ? AND id < ? ORDER BY id DESC LIMIT ?`).all(account, now, before, mailConfig.page + 1);
    const { unread } = this.store.sql<{ unread: number }>('SELECT count(*) AS unread FROM mails WHERE account = ? AND until > ? AND read_at IS NULL').get(account, now)!;
    return { now, more: rows.length > mailConfig.page, unread, mails: rows.slice(0, mailConfig.page).map(({ readAt, claimedAt, ...mail }) => ({ ...mail, read: readAt !== null, claimed: claimedAt !== null,
      had: mail.item !== null && this.wallet.hadItem(account, 'mail:' + mail.id, mail.item) })) };
  }
  /** Somebody else's mail gets the same answer as none. */
  private find(account: number, id: string, now: number): Row {
    const row = /^\d{1,15}$/.test(id) ? this.store.sql<Row>(`SELECT ${COLUMNS} FROM mails WHERE account = ? AND id = ?`).get(account, Number(id)) : undefined;
    if (!row) throw new ApiError(404, 'not-found');
    if (row.until <= now) throw new ApiError(409, 'mail-over');
    return row;
  }
  private mark(id: number, now: number): void { this.store.sql('UPDATE mails SET read_at = ? WHERE id = ? AND read_at IS NULL').run(now, id); }
  private claim(account: number, id: string, now: number): void {
    this.store.transaction(() => {
      const mail = this.find(account, id, now), source = 'mail:' + mail.id;
      if (mail.claimedAt !== null) throw new ApiError(409, 'claimed');
      if (!mail.coins && !mail.xp && !mail.item) throw new ApiError(409, 'nothing-to-claim');
      this.wallet.grant(account, source, mail);
      // Decision for the owner: an item the member has already is worth nothing here, no coins instead. The mail says so (`had`).
      if (mail.item) this.wallet.giveItem(account, source, mail.item);
      this.mark(mail.id, now);
      this.store.sql('UPDATE mails SET claimed_at = ? WHERE id = ?').run(now, mail.id);
    });
  }
}
