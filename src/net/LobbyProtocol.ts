import { TEAM_CALL_LABELS, type TeamCall } from '../ai/DoublesTactics';
import type { Difficulty } from '../game/GameConfig';
import type { CharacterId, SeatId, Side } from '../game/types';
import type { CourtVisualId } from '../court/CourtRegistry';
import type { MatchResult } from './MatchResult';
import type { ClientPacket, Snapshot } from './Protocol';

/**
 * Bump on any change the other end cannot live with; a client with another version is told to reload, so roll client and server back together.
 * That includes new court and character ids: a client fails on one it does not know. New optional fields and error codes need no bump.
 */
export const LOBBY_VERSION = 7;
/** Room codes: no 0/O/1/I, so they can be read aloud. */
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
/**
 * Invites look like longer room codes and mean nothing outside the server, which alone knows their room and age:
 * a client can neither read nor extend them.
 */
export const INVITE_CODE = /^[A-HJ-NP-Z2-9]{12}$/;
/** Doubles rooms have seats s1, s2 near and s3, s4 far; singles has s1 near and s2 far. */
export type RoomFormat = 'singles' | 'doubles';
export const ROOM_SEATS: Readonly<Record<RoomFormat, readonly SeatId[]>> = { singles: ['s1', 's2'], doubles: ['s1', 's2', 's3', 's4'] };
/** Court side of a seat. */
export const seatSide = (format: RoomFormat, seat: SeatId): Side => ROOM_SEATS[format].indexOf(seat) < ROOM_SEATS[format].length / 2 ? 'near' : 'far';
/** Things that can be said with one key or tap. The wire carries the key, never text. */
export const QUICK_PHRASES = { nice: 'Hay lắm', sorry: 'Xin lỗi', cheer: 'Cố lên', gg: 'GG' } as const;
export type QuickPhrase = keyof typeof QUICK_PHRASES;
/** Only for the own team in doubles. During a rally they also direct a bot partner, exactly like the calls of an offline match. */
export const TEAM_PHRASES = TEAM_CALL_LABELS;
/** `room` and `match` reach everybody in the room and differ only by whether a match is on; `team` the own side as it is at that moment. */
export type ChatChannel = 'room' | 'match' | 'team';
/** Longest text of one message, in characters: in a room, where it lies over the court, and anywhere else. */
export const ROOM_TEXT_MAX = 100, CHAT_MAX = 200;
/** One message: a known phrase or free text, never both. */
export type ChatSay = { phrase: QuickPhrase | TeamCall; text?: undefined } | { text: string; phrase?: undefined };
/** Control characters, marks that turn the writing direction, and letters that show nothing. What joins emoji (U+200D, U+FE0F) stays. */
const UNSEEN = /(?![\u200D\uFE0F])[\p{Cc}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800\u{1D159}]/gu;
/** Marks on one letter, beyond what any language needs: they would pile up over the lines around. */
const PILE = /(\p{M}{4})\p{M}+/gu;
/** Text as it may be shown: one line of what can be seen; null when nothing or too much is left. */
export function chatText(raw: unknown, max = CHAT_MAX): string | null {
  // The bound comes first, so nobody can make the clean-up itself expensive.
  if (typeof raw !== 'string' || raw.length > max * 8) return null;
  const text = raw.replace(/\s+/g, ' ').replace(UNSEEN, '').normalize('NFC').replace(PILE, '$1').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(text) && [...text].length <= max ? text : null;
}
/** What can be off: all online play, the search for strangers, Quick Chat, free text in rooms, and ranked play, which also needs an open season. */
export type Switch = 'online' | 'matchmaking' | 'chat' | 'text' | 'ranked';
/** Answer of a plain GET on the socket's own address; needs no sign-in. */
export interface ServiceStatus { off: readonly Switch[] }

/** `hello` must come first. The Jbam token travels only in this message, never in a URL. */
export type LobbyRequest =
  /** `fresh`: this tab wants something new, so a seat in use on another connection must not be taken over (`busy`). */
  | { type: 'hello'; v: number; token: string; fresh?: boolean }
  /** Without `format`: singles. */
  | { type: 'create'; format?: RoomFormat; points: 11 | 21; court: CourtVisualId; character: CharacterId }
  /** `code`: a room code or an invite. */
  | { type: 'join'; code: string; character: CharacterId }
  /**
   * Look for strangers, alone; without `format` and `ranked`: casual singles. Casual play has 11 points on the court of whoever waited longest,
   * ranked play its own rules. Everybody has to accept the offer. Asking again moves the player to the new queue.
   */
  | { type: 'quick'; court: CourtVisualId; character: CharacterId; format?: RoomFormat; ranked?: boolean }
  /** Host of a doubles waiting room with one ready friend on the same side and nobody else: look for two opponents. `ready: false` of either stops it. */
  | { type: 'search'; ranked: boolean }
  /** Agree to the offered match. `leave` declines it. */
  | { type: 'accept'; offer: string }
  /** Host of a waiting room: a new invite. */
  | { type: 'invite' }
  /** Host of a waiting room: other rules. Takes back both players' `ready`. */
  | { type: 'configure'; points: 11 | 21; court: CourtVisualId }
  /** `rev`: the room this answers to, so nobody agrees to rules they have not seen. False also calls off the loading, or the search of a party and its offer. */
  | { type: 'ready'; ready: boolean; rev: number }
  /** While the room is `loading`: whether court and characters are ready here. May be sent again after a failure. */
  | { type: 'loaded'; ok: boolean; rev: number }
  | { type: 'rematch' }
  /** Leaves the queue, offer or room; during a match it concedes, in doubles for the whole side. */
  | { type: 'leave' }
  /** Doubles waiting room: take an empty seat or change places with a bot; a person's seat is only asked for. */
  | { type: 'seat'; seat: SeatId }
  /** Answer to somebody who asked for this player's seat. */
  | { type: 'seat-answer'; from: number; ok: boolean }
  /** Host of a doubles waiting room: put a bot on a seat without a person, change its difficulty, or (null) take it away. */
  | { type: 'bot'; seat: SeatId; difficulty: Difficulty | null }
  /** Host of a waiting room: send a person out. */
  | { type: 'kick'; id: number }
  | { type: 'chat'; channel: ChatChannel } & ChatSay
  | { type: 'input'; packet: ClientPacket };

export interface RoomPlayer {
  seat: SeatId;
  /** Played by the server at this difficulty; `id` is 0 then. Always there, ready and agreed. */
  bot?: Difficulty;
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
/** `from` asked for the seat of `to`: account ids. A declined one stays until it runs out, and cannot be repeated before. */
export interface SeatRequest { from: number; to: number; /** Milliseconds left when the message was sent. */ ms: number; declined?: true }
/** Which queue somebody waits in. */
export interface SearchState {
  format: RoomFormat; ranked?: true;
  /** Milliseconds waited when the message was sent. */
  ms: number;
  /** Ranked play: nobody is found while the connection of this account is slower than `maxMs`. */
  slow?: { id: number; pingMs: number; maxMs: number };
}
/**
 * Why a party no longer searches, and the accounts it is due to. `cancelled`, `declined` and `expired` (an offer not accepted in time) leave both
 * in the room; after `left` and `lost` (connection gone for too long) the other one is alone there.
 * `too-long`: nobody was found for as long as a party may search; `ranked-off`: ranked play has closed. Neither is due to anybody.
 */
export interface SearchStopped { reason: 'cancelled' | 'declined' | 'expired' | 'left' | 'lost' | 'ranked-off' | 'too-long'; by: number[] }
/** What ranked play sets for everybody, whatever their own settings say. */
export interface RankedRules { ranked: true; /** Named after the difficulty that has this help. */ aimAssist: Difficulty }
export interface RoomState extends Partial<RankedRules> {
  format: RoomFormat;
  /** Doubles waiting room only: open requests for a seat. */
  requests?: SeatRequest[];
  code: string; points: 11 | 21; court: CourtVisualId;
  /** Made for strangers from a queue: it has no waiting room to go back to. `ranked` ones have no rematch either. */
  quick?: true;
  /** A room of a club friendly or a tournament match: only its named people get in, seats and rules are fixed, and there is no rematch. */
  event?: 'club' | 'tournament';
  /** While `searching`. */
  search?: SearchState;
  /** Until the next change of the room. */
  stopped?: SearchStopped;
  /** Identity of the running or finished match: the same for both players and in its result record. */
  match?: string;
  /** `waiting` until all are ready, `loading` until all have loaded. A party that looks for opponents is `searching`: nobody can join or change the room. */
  state: 'waiting' | 'searching' | 'loading' | 'playing' | 'over';
  /** While waiting, searching or loading: changes with the rules, the players and each loading. */
  rev?: number;
  /** Doubles: in seat order, bots included. An empty seat is simply missing. */
  players: RoomPlayer[];
  /**
   * Set once the match has ended; the sides are those of `players` until a rematch swaps them. A doubles room that
   * goes back to waiting keeps it until the next match; who played then is in `record`.
   */
  result?: { winner: Side; score: Record<Side, number>; record?: MatchResult };
}
/** Opponents were found; the match exists only once everybody has accepted. */
export interface MatchOffer extends Partial<RankedRules> {
  id: string; format: RoomFormat; points: 11 | 21; court: CourtVisualId;
  /** Milliseconds left to accept when the message was sent. */
  ms: number;
  /** This player, and anybody else. */
  accepted: boolean; opponentAccepted: boolean;
  /** How many have accepted, and how many there are. */
  ready: number; of: number;
}
export type LobbyErrorCode = 'version' | 'auth' | 'auth-unavailable' | 'bad-request' | 'no-room' | 'room-full' | 'server-full' | 'replaced'
  /** The invite is too old, or its room is gone. */
  | 'invite-expired'
  /** The account sits in a room or match on another connection. */
  | 'busy'
  /** The room looks for opponents, so nobody can join it now. */
  | 'room-searching'
  /** Too many failed codes; wait a little before the next one. */
  | 'rate-limited'
  /** Switched off by the operator. `ranked-off` also comes on its own, to whoever waits for ranked play when it closes. */
  | `${Switch}-off`;
export type LobbyMessage =
  | { type: 'welcome'; user: { id: number; name: string; avatar: string | null };
      /** True when this account still holds a seat; its `room` message follows. */
      seated?: boolean;
      /** Absent when everything is on. */
      off?: readonly Switch[] }
  /** Searching alone. Without `search`: casual singles, begun just now. Sent again when something about the search changes. */
  | { type: 'queued'; search?: SearchState }
  /** Sent when opponents were found and again when one accepts. */
  | { type: 'offer'; offer: MatchOffer }
  /** No match came of the offer. `mine`: this player is the reason. `again`: the search goes on with the time waited so far; otherwise it is over. */
  | { type: 'offer-closed'; reason: 'declined' | 'expired'; mine: boolean; again?: true }
  /** Answer to `invite`: good for `ms` from now. */
  | { type: 'invite'; code: string; ms: number }
  /** Sent on every change, and after a reconnect. */
  | { type: 'room'; room: RoomState }
  /**
   * Sent to both players when a match begins and again when play resumes after a lost connection.
   * `match` is new and private to the receiver each time: always start a fresh NetClient with it.
   * Snapshots follow once both clients have sent an input packet for it.
   */
  | { type: 'start'; match: string; side: Side; /** Doubles only. */ seat?: SeatId }
  | { type: 'snapshot'; snapshot: Snapshot }
  /** The match has ended, whatever the reason. Once per match; a player who was away gets it on return. */
  | { type: 'result'; result: MatchResult }
  /** Said in this room, also sent to its sender. `id` is unique, so a repeated one is shown once; `from` is an account id. Never stored. */
  | { type: 'chat'; id: string; from: number; channel: ChatChannel } & ChatSay
  /** The message was not passed on: too many in a short time. */
  | { type: 'chat-refused'; waitMs: number }
  /** Back to the lobby. `forfeit` names the side that left or did not come back in time; `removed`: sent out by the host. */
  | { type: 'closed'; reason: 'left' | 'removed' | 'forfeit' | 'expired' | 'shutdown' | 'error'; side?: Side }
  | { type: 'error'; code: LobbyErrorCode; message: string };
