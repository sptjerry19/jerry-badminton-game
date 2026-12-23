import type { CharacterId, Side } from '../game/types';
import type { CourtVisualId } from '../court/CourtRegistry';
import type { ClientPacket, Snapshot } from './Protocol';

/** Bump on any change here; a client with another version is told to reload. */
export const LOBBY_VERSION = 1;
/** Room codes: no 0/O/1/I, so they can be read aloud. */
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

/** `hello` must come first. The Jbam token travels only in this message, never in a URL. */
export type LobbyRequest =
  | { type: 'hello'; v: number; token: string }
  | { type: 'create'; points: 11 | 21; court: CourtVisualId; character: CharacterId }
  | { type: 'join'; code: string; character: CharacterId }
  /** Pair with the next waiting stranger; 11 points on the first player's court. */
  | { type: 'quick'; court: CourtVisualId; character: CharacterId }
  | { type: 'rematch' }
  /** Leaves the queue or room; during a match it concedes. */
  | { type: 'leave' }
  | { type: 'input'; packet: ClientPacket };

export interface RoomPlayer {
  id: number; name: string; avatar: string | null;
  character: CharacterId; side: Side; connected: boolean; rematch: boolean;
  /** Set while the match waits for this player: milliseconds left to return when the message was sent. */
  graceMs?: number;
}
export interface RoomState {
  code: string; points: 11 | 21; court: CourtVisualId;
  state: 'waiting' | 'playing' | 'over';
  players: RoomPlayer[];
  /** Set once the match has ended; the sides are those of `players` until a rematch swaps them. */
  result?: { winner: Side; score: Record<Side, number> };
}
export type LobbyErrorCode = 'version' | 'auth' | 'auth-unavailable' | 'bad-request' | 'no-room' | 'room-full' | 'server-full' | 'replaced'
  /** Too many failed codes; wait a little before the next one. */
  | 'rate-limited';
export type LobbyMessage =
  | { type: 'welcome'; user: { id: number; name: string; avatar: string | null };
      /** True when this account still holds a seat; its `room` message follows. */
      seated?: boolean }
  | { type: 'queued' }
  /** Sent on every change, and after a reconnect. */
  | { type: 'room'; room: RoomState }
  /**
   * Sent to both players when a match begins and again when play resumes after a lost connection.
   * `match` is new and private to the receiver each time: always start a fresh NetClient with it.
   * Snapshots follow once both clients have sent an input packet for it.
   */
  | { type: 'start'; match: string; side: Side }
  | { type: 'snapshot'; snapshot: Snapshot }
  /** Back to the lobby. `forfeit` names the side that left or did not come back in time. */
  | { type: 'closed'; reason: 'left' | 'forfeit' | 'expired' | 'shutdown' | 'error'; side?: Side }
  | { type: 'error'; code: LobbyErrorCode; message: string };
