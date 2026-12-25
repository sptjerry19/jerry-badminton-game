import type { RankedFormat } from '../ranking/Ranking';

/** Tunables of friendlies between clubs. */
export const friendlyConfig = { /** How long an invitation waits for an answer. */ inviteHours: 48, /** Results shown, newest first. */ played: 20, /** Open ones of a club. */ open: 10 };
export interface FriendlyPerson { id: number; name: string }
/** A friendly as one of its two clubs sees it. */
export interface Friendly {
  id: number; format: RankedFormat; points: 11 | 21;
  /** `invited`: the other club has not answered. `agreed`: both teams are known, the match can be played. */
  state: 'invited' | 'agreed';
  /** This club sent the invitation. */
  host: boolean;
  /** Name of the other club. */
  rival: string;
  team: FriendlyPerson[]; others: FriendlyPerson[];
  /** End of the invitation, milliseconds since 1970; null once agreed. */
  until: number | null;
  /** Code of the room, only for who plays in it; null when the lobby has none free right now. */
  room?: string | null;
}
/** `score`: this club's points first. */
export interface FriendlyResult { id: number; format: RankedFormat; rival: string; team: FriendlyPerson[]; others: FriendlyPerson[]; won: boolean; score: [number, number]; at: number }
/** Answer of `GET /friendlies` and of every change to one. For members only. */
export interface FriendlyPage {
  now: number; club: number;
  /** The caller may invite, answer and call off. */
  manage: boolean;
  open: Friendly[];
  /** Friendlies of the open season. `season`: null between two; those matches are in no table. */
  record: { season: string | null; won: number; lost: number };
  played: FriendlyResult[];
}
