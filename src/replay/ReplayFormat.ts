import type { CourtVisualId } from '../court/CourtRegistry';
import type { CharacterId, Grade, SeatId, ShotType, Side, TeamId } from '../game/types';
import type { FlowState } from '../match/MatchFlow';
import type { CallKind, RallyResult } from '../match/RallyReferee';
import type { MotionWire, StrokeWire } from '../net/FigureWire';
import type { Outfit } from '../wardrobe/WardrobeCatalog';

/**
 * Version of the simulation a recording came from. Bump it whenever an old recording would no longer be shown as it
 * was played: another tick rate, court size, skeleton or scoring, or any change to the lists in FigureWire or to this format.
 */
export const REPLAY_VERSION = 1;
/** A frame at least this often (20/s), and one at every event. */
export const FRAME_TICKS = 6;
export const PHASES: readonly FlowState[] = ['serving', 'rally', 'pointEnd', 'interval', 'gameOver'];

export type Score = Record<Side, number>;
export interface ReplaySeat {
  id: SeatId; team: TeamId; side: Side; character: CharacterId; name: string;
  /** Absent when the recorder did not know it; the default outfit is shown then. */
  outfit?: Outfit;
}
/** Who played, where and by which rules. */
export interface ReplayHead {
  match: string; points: 11 | 21; court: CourtVisualId; tickRate: number;
  /** Random seed of a server match, for looking into a dispute; watching does not use it. */
  seed?: number;
  seats: ReplaySeat[];
}
/** Everything that decided the match, numbered 1, 2, 3… A `serve` is a checkpoint: a point begins or its service is repeated. */
export type ReplayEvent = { id: number; tick: number } & (
  | { type: 'serve'; server: SeatId; score: Score }
  /** `speed` in m/s. `foul`: the hit itself was a fault, so it counts for nothing. */
  | { type: 'hit'; seat: SeatId; shot: ShotType; grade: Grade; pos: number[]; speed: number; foul?: true }
  | { type: 'net' }
  /** `hits`: as the match counted them, the service included. `at`: where the cork landed, x and z. */
  | { type: 'rally'; winner: Side; call: CallKind; fault?: RallyResult['fault']; at?: [number, number]; hits: number; score: Score }
  | { type: 'over'; winner: Side });
export type SeatWire = [x: number, y: number, z: number, yaw: number, motion: MotionWire, stroke?: StrokeWire];
/** `placement` changes with every service; `flags`: 1 held, 2 in play; `hitter`: index into the seats, or -1. */
export type FrameWire = [tick: number, phase: number, placement: number, flags: number, hitter: number,
  px: number, py: number, pz: number, vx: number, vy: number, vz: number, ...seats: SeatWire[]];
/** One recording. An event comes right before the frame of its tick. */
export interface ReplayFile { v: number; head: ReplayHead; log: (ReplayEvent | FrameWire)[]; sum: number }

/** FNV-1a over a line, carried on from `sum`. */
export function addSum(sum: number, line: string): number {
  for (let n = 0; n < line.length; n++) sum = Math.imul(sum ^ line.charCodeAt(n), 0x01000193);
  return sum >>> 0;
}
export const SUM_START = 0x811c9dc5;
/** Checksum of a whole recording. It finds damage, not forgery. */
export const checksum = (head: unknown, log: readonly unknown[]): number =>
  log.reduce<number>((sum, line) => addSum(sum, JSON.stringify(line)), addSum(SUM_START, JSON.stringify(head)));
