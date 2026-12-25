import type { CharacterId, Side } from '../game/types';
import type { CourtVisualId } from '../court/CourtRegistry';
import type { MatchResult } from './MatchResult';
import type { ClientPacket, Snapshot } from './Protocol';

/**
 * Bump on any change the other end cannot live with; a client with another version is told to reload, so roll client and server back together.
 * That includes new court and character ids: a client fails on one it does not know. New optional fields and error codes need no bump.
 */
export const LOBBY_VERSION = 4;
/** Room codes: no 0/O/1/I, so they can be read aloud. */
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
/**
 * Invites look like longer room codes and mean nothing outside the server, which alone knows their room and age:
 * a client can neither read nor extend them.
 */
export const INVITE_CODE = /^[A-HJ-NP-Z2-9]{12}$/;
/** Quick Chat. The wire carries the key, never the text. */
export const QUICK_PHRASES = { nice: 'Hay lắm', sorry: 'Xin lỗi', cheer: 'Cố lên', gg: 'GG' } as const;
export type QuickPhrase = keyof typeof QUICK_PHRASES;
/** Longest free text of a room in characters; the server cuts what is longer. */
export const ROOM_TEXT_MAX = 100;
/** What the operator can switch off: all online play, the search for strangers, Quick Chat, free text in rooms. */
export type Switch = 'online' | 'matchmaking' | 'chat' | 'text';
/** Answer of a plain GET on the socket's own address; needs no sign-in. */
export interface ServiceStatus { off: readonly Switch[] }

/** `hello` must come first. The Jbam token travels only in this message, never in a URL. */
export type LobbyRequest =
  /** `fresh`: this tab wants something new, so a seat in use on another connection must not be taken over (`busy`). */
  | { type: 'hello'; v: number; token: string; fresh?: boolean }
  | { type: 'create'; points: 11 | 21; court: CourtVisualId; character: CharacterId }
  /** `code`: a room code or an invite. */
  | { type: 'join'; code: string; character: CharacterId }
  /** Look for a stranger; 11 points on the court of whoever waited longer. Both have to accept the offer. */
  | { type: 'quick'; court: CourtVisualId; character: CharacterId }
  /** Agree to the offered match. `leave` declines it. */
  | { type: 'accept'; offer: string }
  /** Host of a waiting room: a new invite. */
  | { type: 'invite' }
  /** Host of a waiting room: other rules. Takes back both players' `ready`. */
  | { type: 'configure'; points: 11 | 21; court: CourtVisualId }
  /** `rev`: the room this answers to, so nobody agrees to rules they have not seen. False also calls off the loading. */
  | { type: 'ready'; ready: boolean; rev: number }
  /** While the room is `loading`: whether court and characters are ready here. May be sent again after a failure. */
  | { type: 'loaded'; ok: boolean; rev: number }
  | { type: 'rematch' }
  /** Leaves the queue, offer or room; during a match it concedes. */
  | { type: 'leave' }
  /** To the others in the own room: a quick phrase, or free text. Both count for the same limit. */
  | { type: 'chat'; phrase: QuickPhrase }
  | { type: 'chat'; text: string }
  | { type: 'input'; packet: ClientPacket };

export interface RoomPlayer {
  id: number; name: string; avatar: string | null;
  character: CharacterId; side: Side; connected: boolean; rematch: boolean;
  /** The one who may invite and change the rules. */
  host?: true;
  ready?: true;
  /** While `loading`; absent as long as there is no answer. */
  load?: 'done' | 'failed';
  /** Set while the room waits for this player: milliseconds left to return when the message was sent. */
  graceMs?: number;
}
export interface RoomState {
  code: string; points: 11 | 21; court: CourtVisualId;
  /** Made for two strangers: it has no waiting room to go back to. */
  quick?: true;
  /** Identity of the running or finished match: the same for both players and in its result record. */
  match?: string;
  /** `waiting` until both are ready, `loading` until both have loaded. */
  state: 'waiting' | 'loading' | 'playing' | 'over';
  /** While waiting or loading: changes with the rules, the players and each loading. */
  rev?: number;
  players: RoomPlayer[];
  /** Set once the match has ended; the sides are those of `players` until a rematch swaps them. */
  result?: { winner: Side; score: Record<Side, number>; record?: MatchResult };
}
/** Two strangers were found; the match exists only once both have accepted. */
export interface MatchOffer {
  id: string; points: 11 | 21; court: CourtVisualId;
  /** Milliseconds left to accept when the message was sent. */
  ms: number;
  accepted: boolean; opponentAccepted: boolean;
}
export type LobbyErrorCode = 'version' | 'auth' | 'auth-unavailable' | 'bad-request' | 'no-room' | 'room-full' | 'server-full' | 'replaced'
  /** The invite is too old, or its room is gone. */
  | 'invite-expired'
  /** The account sits in a room or match on another connection. */
  | 'busy'
  /** Too many failed codes; wait a little before the next one. */
  | 'rate-limited'
  /** Switched off by the operator. */
  | `${Switch}-off`;
export type LobbyMessage =
  | { type: 'welcome'; user: { id: number; name: string; avatar: string | null };
      /** True when this account still holds a seat; its `room` message follows. */
      seated?: boolean;
      /** Absent when everything is on. */
      off?: readonly Switch[] }
  | { type: 'queued' }
  /** Sent when an opponent was found and again when one accepts. */
  | { type: 'offer'; offer: MatchOffer }
  /** No match came of the offer; both are out of the queue. `mine`: this player is the reason. */
  | { type: 'offer-closed'; reason: 'declined' | 'expired'; mine: boolean }
  /** Answer to `invite`: good for `ms` from now. */
  | { type: 'invite'; code: string; ms: number }
  /** Sent on every change, and after a reconnect. */
  | { type: 'room'; room: RoomState }
  /**
   * Sent to both players when a match begins and again when play resumes after a lost connection.
   * `match` is new and private to the receiver each time: always start a fresh NetClient with it.
   * Snapshots follow once both clients have sent an input packet for it.
   */
  | { type: 'start'; match: string; side: Side }
  | { type: 'snapshot'; snapshot: Snapshot }
  /** The match has ended, whatever the reason. Once per match; a player who was away gets it on return. */
  | { type: 'result'; result: MatchResult }
  /** Said in this room just now, also to its sender. `from` is an account id. Never kept, so it is not repeated after a reconnect. */
  | { type: 'chat'; from: number; phrase: QuickPhrase }
  | { type: 'chat'; from: number; text: string }
  /** It was not passed on: too many in a short time. */
  | { type: 'chat-refused'; waitMs: number }
  /** Back to the lobby. `forfeit` names the side that left or did not come back in time. */
  | { type: 'closed'; reason: 'left' | 'forfeit' | 'expired' | 'shutdown' | 'error'; side?: Side }
  | { type: 'error'; code: LobbyErrorCode; message: string };
