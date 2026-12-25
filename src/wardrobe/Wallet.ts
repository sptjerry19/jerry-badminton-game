import type { Outfit } from './WardrobeCatalog';
import type { SavedOutfit } from './WardrobeStore';

/** What the match server keeps for one member, as `GET /wallet` and every change to it answer. */
export interface WalletState {
  /** Version of the server's catalogue. */
  readonly catalog: number;
  readonly coins: number; readonly xp: number;
  /** Bought items; the free ones are not named. */
  readonly owned: readonly string[];
  readonly outfit: Outfit;
  /** False until the member saved an outfit or took over an earlier one; `outfit` is the default one then. */
  readonly chosen: boolean;
  /** Without the built-in default outfit. */
  readonly presets: readonly SavedOutfit[];
}
/** Answer of `POST /wallet/purchases`; `purchase` is the same each time a ticket is sent. */
export interface PurchaseAnswer { readonly purchase: { ticket: string; item: string; price: number; at: number }; readonly wallet: WalletState }

/** Level 2 takes `step` XP, and each further level `step` more than the one before. */
export const levelConfig = { step: 100 };
/** Level of an account with this much XP, from 1. */
export const levelOf = (xp: number): number => Math.floor((1 + Math.sqrt(1 + 8 * xp / levelConfig.step)) / 2);
