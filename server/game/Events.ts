import type { EventList, GameEvent } from '../../src/rewards/RewardApi';
import { ApiError, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import type { Wallet } from './Wallet';

/** Calendar tunables. */
export const eventConfig = { /** Events shown at a time. */ shown: 20, /** How long an event stays in the calendar after its end. */ keepDays: 7, title: 80, text: 500, maxCoins: 1000, /** Longest event. */ days: 366 };
const DAY = 86_400_000;
const TABLES = `
  CREATE TABLE events (id TEXT PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL, coins INTEGER NOT NULL) STRICT;
  CREATE TABLE event_entries (event TEXT NOT NULL REFERENCES events(id), account INTEGER NOT NULL REFERENCES members(id), at INTEGER NOT NULL, PRIMARY KEY (event, account)) STRICT, WITHOUT ROWID;`;

/** The calendar. Its one effect: whoever joins while an event is open gets its coins, once. */
export class Events {
  constructor(private readonly store: GameStore, api: GameApi, private readonly wallet: Wallet) {
    store.migrate('events', [TABLES]);
    api.route('GET', '/events', ({ user, now }) => this.list(user.id, now))
      .route('POST', '/events/:id/entry', ({ user, params, now }) => { this.join(user.id, params.id, now); return this.list(user.id, now); })
      .route('PUT', '/events/:id', ({ user, params, body, now }) => {
        if (!api.operator(user)) throw new ApiError(404, 'not-found');
        this.schedule(params.id, body as unknown as Omit<GameEvent, 'id'>);
        return this.list(user.id, now);
      });
  }
  /** Put an event into the calendar, or change it. Entries and coins already given stay. Throws `ApiError` 400 for values that are not valid. */
  schedule(id: string, { title, text, starts, ends, coins }: Omit<GameEvent, 'id'>): void {
    const { days, maxCoins } = eventConfig, line = (value: unknown, max: number) => typeof value === 'string' && value.trim() !== '' && value.length <= max;
    if (!/^[a-z0-9-]{1,40}$/.test(id) || !line(title, eventConfig.title) || !line(text, eventConfig.text) || ![starts, ends, coins].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 8.64e15)
      || ends <= starts || ends - starts > days * DAY || coins > maxCoins) throw new ApiError(400, 'bad-request');
    this.store.sql(`INSERT INTO events (id, title, text, starts, ends, coins) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET title = excluded.title, text = excluded.text, starts = excluded.starts, ends = excluded.ends, coins = excluded.coins`).run(id, title, text, starts, ends, coins);
  }
  private list(account: number, now: number): EventList {
    const rows = this.store.sql<GameEvent & { joined: number }>(`SELECT id, title, text, starts, ends, coins, EXISTS (SELECT 1 FROM event_entries WHERE event = events.id AND account = ?) AS joined
      FROM events WHERE ends > ? ORDER BY ends <= ?, starts, id LIMIT ?`).all(account, now - eventConfig.keepDays * DAY, now, eventConfig.shown);
    return { now, events: rows.map(row => ({ ...row, joined: row.joined > 0 })) };
  }
  private join(account: number, id: string, now: number): void {
    this.store.transaction(() => {
      const event = this.store.sql<GameEvent>('SELECT * FROM events WHERE id = ?').get(id);
      if (!event) throw new ApiError(404, 'not-found');
      if (now < event.starts) throw new ApiError(409, 'event-not-open');
      if (now >= event.ends) throw new ApiError(409, 'event-over');
      const fresh = this.store.sql('INSERT INTO event_entries (event, account, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').run(id, account, now).changes > 0;
      if (fresh && event.coins) this.wallet.grant(account, 'event:' + id, { coins: event.coins });
    });
  }
}
