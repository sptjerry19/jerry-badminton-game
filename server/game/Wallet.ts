import { matchOutcome, type MatchResult } from '../../src/net/MatchResult';
import type { PurchaseAnswer, WalletState } from '../../src/wardrobe/Wallet';
import { clothingSlots, forSale, presetLimits, repairOutfit, wardrobeCatalog, wardrobeItem, wardrobeSlots, wearable, type Outfit, type WardrobeCatalog } from '../../src/wardrobe/WardrobeCatalog';
import type { SavedOutfit } from '../../src/wardrobe/WardrobeStore';
import { ApiError, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';

/** Wallet tunables. The rewards are trial values (F04-05). */
export const walletConfig = {
  /** What each person who stayed to the end gets for a match of any kind with people on both sides. */
  match: { xp: 50, coins: 20 },
  /** Points both sides must have made together. Low, so that a rival who gives up early on seldom costs the other the reward. */
  minPoints: 5,
  /** So many matches pay per account and UTC day, all kinds together: friends who queue at the same time meet in quick matches too. A trial value. */
  perDay: 30,
  /** In these kinds the players choose each other, so friends could play for coins only: they pay this often, within `perDay`. */
  chosenKinds: ['private', 'club'] as readonly MatchResult['kind'][],
  chosenPerDay: 10,
};
/** Coins and XP that a source gives. */
export interface Amount { readonly coins?: number; readonly xp?: number }
interface Options {
  catalog?: WardrobeCatalog;
  /** Wall clock, in milliseconds since 1970. */
  now?(): number;
}
interface Row { outfit: string | null; presets: string }

const TABLES = `
  CREATE TABLE ledger (id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES members(id), source TEXT NOT NULL,
    coins INTEGER NOT NULL, xp INTEGER NOT NULL, kind TEXT, at INTEGER NOT NULL, UNIQUE (account, source)) STRICT;
  CREATE TRIGGER ledger_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
  CREATE TRIGGER ledger_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
  CREATE TABLE purchases (ticket TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES members(id), item TEXT NOT NULL,
    price INTEGER NOT NULL, at INTEGER NOT NULL, UNIQUE (account, item)) STRICT;
  CREATE TABLE wardrobes (account INTEGER PRIMARY KEY REFERENCES members(id), outfit TEXT, presets TEXT NOT NULL DEFAULT '[]') STRICT;`;
const DAY_MS = 86_400_000;
const isAmount = (value: number) => Number.isSafeInteger(value) && value >= 0;
const bad = () => new ApiError(400, 'bad-request');
/** Ticket of a given item; a bought one has the UUID of its client. */
const gift = (account: number, source: string, item: string) => `${source}:${account}:${item}`;

/**
 * Coins, XP, bought items and outfits of the members. The balance is the sum of the ledger, whose rows are never changed.
 * All methods are synchronous and may be called inside `store.transaction`, which then also covers what they write.
 */
export class Wallet {
  private readonly catalog: WardrobeCatalog;
  private readonly now: () => number;
  constructor(private readonly store: GameStore, api: GameApi, { catalog = wardrobeCatalog, now = Date.now }: Options = {}) {
    this.catalog = catalog; this.now = now;
    store.migrate('wallet', [TABLES]);
    store.onMatch('wallet', (result, { players, endedAt }) => this.reward(result, players.map(p => p.id), endedAt));
    api.route('GET', '/wallet', ({ user }) => this.state(user.id))
      .route('POST', '/wallet/purchases', ({ user, body, now }): PurchaseAnswer => ({ purchase: this.buy(user.id, body, now), wallet: this.state(user.id) }))
      .route('PUT', '/wallet/outfit', ({ user, body }) => { this.wear(user.id, body.outfit); return this.state(user.id); })
      .route('POST', '/wallet/adopt', ({ user, body }) => { this.adopt(user.id, body.outfit); return this.state(user.id); })
      .route('POST', '/wallet/presets', ({ user, body }) => { this.savePreset(user.id, body.label, body.outfit); return this.state(user.id); });
  }

  balance(account: number): { coins: number; xp: number } {
    return { ...this.store.sql<{ coins: number; xp: number }>('SELECT coalesce(sum(coins), 0) AS coins, coalesce(sum(xp), 0) AS xp FROM ledger WHERE account = ?').get(account)! };
  }
  /**
   * Add coins and XP once for each `source`, such as `quest:<id>:<day>` or `mail:<id>`. False when this source has paid already.
   * Throws when it paid other amounts or was a `spend`: two features share a name, or the amount changed, so give each amount its own source.
   * The account must be in `members`, or SQLite refuses the row. Whoever called the API or played is; for anybody else call
   * `store.seen({ id, name })` first, or keep the gift in a table of your own and grant it when the member collects it.
   * Inside a match hook a throw keeps the match from counting for every feature, again on each retry. So a hook may only grant
   * under a source with the match in its name; anything whose amount may change is counted there and granted when it is claimed (see `Quests`).
   */
  grant(account: number, source: string, { coins = 0, xp = 0 }: Amount): boolean {
    if (!isAmount(coins) || !isAmount(xp)) throw new Error('A grant must be whole numbers from 0');
    return this.write(account, source, coins, xp, this.now());
  }
  /** Take coins once for each `source`, with the rules of `grant`. False when it was paid already; throws `ApiError` 409 `not-enough-coins`, which undoes the transaction around it. */
  spend(account: number, source: string, coins: number): boolean {
    if (!isAmount(coins)) throw new Error('A price must be a whole number from 0');
    return this.write(account, source, -coins, 0, this.now());
  }
  /** Whether this source has given or taken something already. */
  paid(account: number, source: string): boolean { return this.store.sql('SELECT 1 FROM ledger WHERE account = ? AND source = ?').get(account, source) !== undefined; }
  /** The one rule for a valid match: whether this one earned the account its reward. In a match hook, only for hooks registered after the wallet's. */
  counted(account: number, match: string): boolean { return this.paid(account, 'match:' + match); }
  /**
   * Give an item of the catalogue for nothing, also a retired one. False when the member can wear it already, so sending it again is safe.
   * `source` as in `grant`; one source may give several items. Throws for an item the catalogue does not have, and as `grant` does for an unknown account.
   */
  giveItem(account: number, source: string, id: string): boolean {
    const item = this.catalog.items.find(i => i.id === id);
    if (!item) throw new Error(`No item "${id}" in the catalogue`);
    if (wearable(item, this.owned(account))) return false;
    return this.store.sql('INSERT INTO purchases (ticket, account, item, price, at) VALUES (?, ?, ?, 0, ?)').run(gift(account, source, id), account, id, this.now()).changes > 0;
  }
  /** Whether the member can wear this item without `source`, so that `source` gives, or gave, nothing. */
  hadItem(account: number, source: string, id: string): boolean {
    const item = this.catalog.items.find(i => i.id === id);
    return wearable(item, this.owned(account)) && !this.store.sql('SELECT 1 FROM purchases WHERE ticket = ?').get(gift(account, source, id));
  }
  /** Whether the catalogue has this item. */
  hasItem(id: string): boolean { return this.catalog.items.some(i => i.id === id); }
  /** What the member sees of all this. */
  state(account: number): WalletState {
    const owned = this.owned(account), row = this.row(account), presets: SavedOutfit[] = JSON.parse(row?.presets ?? '[]');
    const repair = (outfit: unknown) => repairOutfit(outfit, owned, this.catalog).outfit;
    return { catalog: this.catalog.version, ...this.balance(account), owned, outfit: repair(row?.outfit && JSON.parse(row.outfit)), chosen: Boolean(row?.outfit),
      presets: presets.map(preset => ({ ...preset, outfit: repair(preset.outfit) })) };
  }
  /** What the account wears, valid in the present catalogue; the default outfit for who never chose one. */
  outfit(account: number): Outfit { return this.state(account).outfit; }

  /** Sell an item. `ticket` is a UUID the client made for one confirmation: sent again it returns the first purchase, whatever has changed since. */
  buy(account: number, { ticket, item: id, catalog }: Readonly<Record<string, unknown>>, now = this.now()): PurchaseAnswer['purchase'] {
    if (typeof ticket !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ticket) || typeof id !== 'string' || typeof catalog !== 'number') throw bad();
    return this.store.transaction(() => {
      const known = this.store.sql<PurchaseAnswer['purchase'] & { account: number }>('SELECT ticket, account, item, price, at FROM purchases WHERE ticket = ?').get(ticket);
      if (known) {
        if (known.account !== account || known.item !== id) throw new ApiError(409, 'ticket-used');
        return { ticket, item: known.item, price: known.price, at: known.at };
      }
      if (this.owned(account).includes(id)) throw new ApiError(409, 'owned');
      if (catalog !== this.catalog.version) throw new ApiError(409, 'catalog-changed');
      const item = this.catalog.items.find(i => i.id === id);
      if (!forSale(item)) throw new ApiError(409, 'not-for-sale');
      this.write(account, 'purchase:' + ticket, -item.price, 0, now);
      this.store.sql('INSERT INTO purchases (ticket, account, item, price, at) VALUES (?, ?, ?, ?, ?)').run(ticket, account, id, item.price, now);
      return { ticket, item: id, price: item.price, at: now };
    });
  }
  /** Save the outfit the member chose. */
  wear(account: number, value: unknown): void {
    const outfit = JSON.stringify(this.allowed(account, value));
    this.store.sql('INSERT INTO wardrobes (account, outfit) VALUES (?, ?) ON CONFLICT DO UPDATE SET outfit = excluded.outfit').run(account, outfit);
  }
  /**
   * Take over the outfit from before the member had one here: what the account wore with the old client, or its guest's.
   * Free and owned items stay, any other becomes the default of its slot. Does nothing once an outfit is chosen.
   * Decision for the owner: items bought with the old purse of the client are not carried over, because only the client
   * says so. To honour them, let the client send its list and insert it into `purchases` with price 0 here.
   */
  adopt(account: number, value: unknown): void {
    if (!value || typeof value !== 'object') throw bad();
    const outfit = JSON.stringify(repairOutfit(value, this.owned(account), this.catalog).outfit);
    this.store.sql('INSERT INTO wardrobes (account, outfit) VALUES (?, ?) ON CONFLICT DO UPDATE SET outfit = excluded.outfit WHERE outfit IS NULL').run(account, outfit);
  }
  /** Keep an outfit under a new name. */
  savePreset(account: number, name: unknown, value: unknown): void {
    const label = typeof name === 'string' ? name.trim() : '';
    this.store.transaction(() => {
      const presets: SavedOutfit[] = JSON.parse(this.row(account)?.presets ?? '[]');
      if (!label || label.length > presetLimits.label || presets.some(p => p.label.toLowerCase() === label.toLowerCase())) throw new ApiError(409, 'preset-name');
      if (presets.length >= presetLimits.count) throw new ApiError(409, 'presets-full');
      const preset: SavedOutfit = { id: 'preset-' + (presets.length + 1), label, outfit: this.allowed(account, value) };
      this.store.sql('INSERT INTO wardrobes (account, presets) VALUES (?, ?) ON CONFLICT DO UPDATE SET presets = excluded.presets').run(account, JSON.stringify([...presets, preset]));
    });
  }

  private reward(result: MatchResult, accounts: number[], endedAt: number): void {
    const { match: { coins, xp }, minPoints, perDay, chosenKinds, chosenPerDay } = walletConfig, day = endedAt - endedAt % DAY_MS;
    // Everybody has the points of their side.
    const points = result.players.reduce((sum, p) => sum + p.score, 0) / (result.players.length / 2);
    // Against bots alone one person would earn without an opponent.
    const sides = new Set(result.players.filter(p => !p.bot).map(p => p.side));
    if (matchOutcome(result).cancelled || points < minPoints || sides.size < 2) return;
    for (const account of accounts) {
      if (account === result.gone) continue;
      const { paid, chosen } = this.store.sql<{ paid: number; chosen: number }>(`SELECT count(*) AS paid, count(*) FILTER (WHERE kind IN (${chosenKinds.map(() => '?').join()})) AS chosen
        FROM ledger WHERE account = ? AND at >= ? AND at < ? AND kind IS NOT NULL`).get(...chosenKinds, account, day, day + DAY_MS)!;
      if (paid >= perDay || (chosenKinds.includes(result.kind) && chosen >= chosenPerDay)) continue;
      this.write(account, 'match:' + result.match, coins, xp, endedAt, result.kind);
    }
  }
  /** The only way into the ledger. `kind`: of the match that is paid for. */
  private write(account: number, source: string, coins: number, xp: number, at: number, kind: string | null = null): boolean {
    return this.store.transaction(() => {
      const paid = this.store.sql<{ coins: number; xp: number }>('SELECT coins, xp FROM ledger WHERE account = ? AND source = ?').get(account, source);
      if (paid && (paid.coins !== coins || paid.xp !== xp)) throw new Error(`Ledger source "${source}" was used before with other amounts`);
      if (paid) return false;
      if (coins < 0 && this.balance(account).coins + coins < 0) throw new ApiError(409, 'not-enough-coins');
      this.store.sql('INSERT INTO ledger (account, source, coins, xp, kind, at) VALUES (?, ?, ?, ?, ?, ?)').run(account, source, coins, xp, kind, at);
      return true;
    });
  }
  private owned(account: number): string[] {
    return this.store.sql<{ item: string }>('SELECT item FROM purchases WHERE account = ? ORDER BY at, rowid').all(account).map(row => row.item);
  }
  private row(account: number): Row | undefined { return this.store.sql<Row>('SELECT outfit, presets FROM wardrobes WHERE account = ?').get(account); }
  /** The slots of a sent outfit, refused unless the account may wear each item. A page from before the accessories sends the clothing only; the rest stays as worn. */
  private allowed(account: number, value: unknown): Outfit {
    const given = (value ?? {}) as Record<string, unknown>, owned = this.owned(account);
    if (!clothingSlots.every(slot => given[slot] !== undefined)) throw bad();
    const sent: Record<string, unknown> = { ...this.outfit(account), ...given };
    if (!wardrobeSlots.every(slot => typeof sent[slot] === 'string')) throw bad();
    if (!wardrobeSlots.every(slot => wearable(wardrobeItem(slot, sent[slot], this.catalog), owned))) throw new ApiError(409, 'not-owned');
    return Object.fromEntries(wardrobeSlots.map(slot => [slot, sent[slot]])) as Outfit;
  }
}
