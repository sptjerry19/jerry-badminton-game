import { createLocalRecordId } from '../core/localRecordId';
import { gameDown, gameErrorCode, type GameClient } from '../online/gameApi';
import { JbamError } from '../social/JbamClient';
import { accountProfileId } from '../social/ProgressSync';
import type { PurchaseAnswer, WalletState } from './Wallet';
import { repairOutfit, wardrobeCatalog, wardrobeSlots, type Outfit } from './WardrobeCatalog';
import { starter, type Wardrobe, type WardrobeAccess } from './WardrobeStore';

export interface AccountWardrobeDeps {
  api: GameClient;
  /** The member signed in now. */
  user(): number | null;
  /** What the member wore before the match server kept it, or their guest did; null without one, or while it is not known. */
  earlier(): Outfit | null;
  /** What this device showed for a member before the match server was first heard. */
  before(profileId: string): Outfit;
  /** Something that `open` returns has changed. */
  changed(): void;
  storage?: () => Pick<Storage, 'getItem' | 'setItem'>;
}
const PREFIX = 'badminton.wallet.', NOTE = 'badminton.wallet-note.';
const isState = (value: any): value is WalletState => Number.isSafeInteger(value?.coins) && Array.isArray(value.owned) && Array.isArray(value.presets)
  && value.presets.every((p: any) => typeof p?.id === 'string' && typeof p.label === 'string') && value.outfit instanceof Object;
/** An answer that is no wallet counts as none: what is known stays, and a purchase keeps its ticket. */
const checked = (value: unknown): WalletState => { if (isState(value)) return value; throw new JbamError('server', 'Máy chủ trả lời không đúng định dạng.'); };

/**
 * Coins, items and outfits of the signed-in member. The match server decides all of it; this device keeps the last answer,
 * to have something to wear without a connection, and never changes it by itself. Ids are those of `accountProfileId`.
 */
export class AccountWardrobe implements Wardrobe {
  private readonly known = new Map<string, WalletState>();
  /** Slots that lost their item when the earlier outfit was taken over, by profile. Also in storage until `told`. */
  private readonly notes = new Map<string, unknown>();
  /** Tickets of confirmed purchases without an answer. Sent again they cannot be charged twice. */
  private readonly tickets = new Map<string, string>();
  /** Profiles whose last call did not reach the server. */
  private readonly offline = new Set<string>();
  /** Changes when a write begins and ends, so what was asked meanwhile is asked again. */
  private turn = 0;
  private loading: { id: string; done: Promise<void> } | null = null;
  constructor(private readonly deps: AccountWardrobeDeps) {}

  open(id: string): WardrobeAccess {
    const state = this.read(id), note = this.note(id), purchased = state?.owned ?? [], dress = (outfit: unknown) => repairOutfit(outfit, purchased).outfit;
    return {
      purchased, equipped: !state ? this.deps.before(id) : dress(state.chosen ? state.outfit : this.deps.before(id)),
      presets: [starter(), ...(state?.presets ?? []).map(preset => ({ ...preset, outfit: dress(preset.outfit) }))],
      repaired: wardrobeSlots.filter(slot => note.includes(slot)), persisted: true, coins: state?.coins ?? null, ...(this.offline.has(id) && { warning: 'offline' as const }),
    };
  }
  /** Ask the match server for news, also of other devices. Never rejects. */
  refresh(): Promise<void> {
    const id = this.current;
    if (!id) return Promise.resolve();
    if (this.loading?.id === id) return this.loading.done;
    const loading = { id, done: this.load(id).finally(() => { if (this.loading === loading) this.loading = null; }) };
    this.loading = loading;
    return loading.done;
  }
  /** Call when the earlier outfit may have become known. */
  adopt(): Promise<void> {
    const id = this.current;
    return id && this.read(id)?.chosen === false && this.deps.earlier() ? this.refresh() : Promise.resolve();
  }
  async buy(id: string, item: string): Promise<WardrobeAccess> {
    const key = id + ' ' + item, ticket = this.tickets.get(key) ?? createLocalRecordId();
    this.tickets.set(key, ticket);
    try {
      const access = await this.write(id, async api => (await api.post<PurchaseAnswer>('/wallet/purchases', { ticket, item, catalog: wardrobeCatalog.version }))?.wallet);
      this.tickets.delete(key);
      return access;
    } catch (error) {
      if (gameErrorCode(error)) this.tickets.delete(key);
      throw error;
    }
  }
  /** The member has seen `repaired`: do not show it again. */
  told(id: string): void { if (this.note(id).length) this.setNote(id, []); }
  async apply(id: string, outfit: Outfit): Promise<WardrobeAccess> { return this.write(id, api => api.put('/wallet/outfit', { outfit })); }
  /** Keep the outfit that is worn under a new name. */
  async savePreset(id: string, label: string): Promise<WardrobeAccess> {
    return this.write(id, api => api.post('/wallet/presets', { label, outfit: this.open(id).equipped }));
  }
  async restore(id: string, preset: string): Promise<WardrobeAccess> {
    const saved = this.open(id).presets.find(p => p.id === preset);
    if (!saved) throw new Error('Unknown outfit preset');
    return this.apply(id, saved.outfit);
  }

  private get current(): string | null { const user = this.deps.user(); return user === null ? null : accountProfileId(user); }
  private async load(id: string): Promise<void> {
    const { api, earlier } = this.deps, turn = this.turn;
    try {
      let state = checked(await api.get('/wallet'));
      const old = state.chosen || id !== this.current ? null : earlier();
      if (old) {
        state = checked(await api.post('/wallet/adopt', { outfit: old }));
        if (turn === this.turn) this.setNote(id, wardrobeSlots.filter(slot => old[slot] !== undefined && state.outfit[slot] !== old[slot]));
      }
      if (turn === this.turn) this.keep(id, state, false);
    } catch (error) { if (turn === this.turn && gameDown(error)) this.keep(id, null, true); }
    if (turn !== this.turn && id === this.current) await this.load(id);
  }
  private async write(id: string, send: (api: GameClient) => Promise<WalletState>): Promise<WardrobeAccess> {
    if (id !== this.current) throw new Error('Another account is signed in');
    const turn = ++this.turn;
    try {
      const state = checked(await send(this.deps.api)), alone = turn === this.turn;
      this.told(id);
      this.turn++;
      this.keep(id, state, false);
      // Answers to writes that overlap may arrive in any order, and this one may be the older.
      if (!alone) void this.refresh();
    } catch (error) {
      const alone = turn === this.turn;
      this.turn++;
      if (gameDown(error) && alone) this.keep(id, null, true);
      // Refused: this device knew something else than the server. Or a newer write went through, or may have, so the connection may be back.
      else if (gameDown(error) || gameErrorCode(error)) void this.refresh();
      throw error;
    }
    return this.open(id);
  }
  /** Note an answer, or with null that there was none. */
  private keep(id: string, state: WalletState | null, offline: boolean): void {
    const seen = () => JSON.stringify([this.offline.has(id), this.read(id)]), before = seen();
    if (offline) this.offline.add(id); else this.offline.delete(id);
    if (state) {
      this.known.set(id, state);
      try { this.storage.setItem(PREFIX + id, JSON.stringify(state)); } catch { /* Known for this visit only. */ }
    }
    if (seen() !== before) this.deps.changed();
  }
  private note(id: string): readonly unknown[] {
    let note = this.notes.get(id);
    if (note === undefined) try { note = JSON.parse(this.storage.getItem(NOTE + id) ?? '[]'); } catch { /* Nothing to tell. */ }
    return Array.isArray(note) ? note : [];
  }
  private setNote(id: string, slots: readonly string[]): void {
    this.notes.set(id, slots);
    try { this.storage.setItem(NOTE + id, JSON.stringify(slots)); } catch { /* Told in this visit only. */ }
  }
  private read(id: string): WalletState | null {
    const known = this.known.get(id);
    if (known) return known;
    try { const saved = JSON.parse(this.storage.getItem(PREFIX + id) ?? 'null'); return isState(saved) ? saved : null; } catch { return null; }
  }
  private get storage(): Pick<Storage, 'getItem' | 'setItem'> { return (this.deps.storage ?? (() => globalThis.localStorage))(); }
}
