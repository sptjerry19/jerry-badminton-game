import { COURT_VISUALS } from '../court/CourtRegistry';
import type { CourtPicks } from '../game/DoublesLineup';
import { MatchRoster } from '../game/MatchRoster';
import type { SeatId, Side } from '../game/types';
import { netConfig } from '../net/NetConfig';
import { motionStyles } from '../player/MotionStyle';
import { checksum, FRAME_TICKS, PHASES, REPLAY_VERSION, type FrameWire, type ReplayEvent, type ReplayFile, type ReplayHead, type ReplaySeat, type Score } from './ReplayFormat';

/** One point, from its service to the next one. `tick` is that of the service; `score` is before it. */
export interface ReplayPoint { tick: number; score: Score; server: SeatId; hits: number }
/** A recording that has been checked from end to end. */
export interface Replay {
  readonly head: ReplayHead;
  readonly roster: MatchRoster;
  readonly frames: readonly FrameWire[];
  readonly events: readonly ReplayEvent[];
  readonly points: readonly ReplayPoint[];
  readonly end: number;
  /** Score at the end. */
  readonly score: Score;
  /** The finished rally with the most hits; the first of several. `point` counts from 0. */
  readonly longest: { point: number; hits: number } | null;
  readonly smash: { point: number; seat: SeatId; kmh: number } | null;
}
/** `version`: made by a game this one cannot show. `damaged`: something is missing or does not add up. */
export class ReplayError extends Error {
  constructor(readonly reason: 'version' | 'damaged') { super('Replay refused: ' + reason); }
}
/** Characters to load, and for each seat whether it is its side's main figure or the partner. Outfits are only fitted to main figures. */
export function replayLineup({ head: { seats } }: Replay): { picks: CourtPicks; seats: { seat: ReplaySeat; main: boolean }[] } {
  const main = (side: Side) => { const own = seats.filter(s => s.side === side); return own.find(s => s.outfit) ?? own[0]!; };
  const near = main('near'), far = main('far'), mate = (seat: ReplaySeat) => seats.find(s => s.side === seat.side && s !== seat)!;
  return { picks: { near: near.character, far: far.character, ...(seats.length > 2 && { partners: { near: mate(near).character, far: mate(far).character } }) },
    seats: seats.map(seat => ({ seat, main: seat === near || seat === far })) };
}
const damaged = (): never => { throw new ReplayError('damaged'); };
const finite = (list: unknown): boolean => Array.isArray(list) && list.every(Number.isFinite);

/** Check parsed JSON and index it. Throws a ReplayError rather than show anything doubtful; `data` is never changed. */
export function readReplay(data: unknown): Replay {
  const file = data as Partial<ReplayFile> | null;
  if (typeof file?.v === 'number' && file.v !== REPLAY_VERSION) throw new ReplayError('version');
  try { return index(file as ReplayFile); }
  // Whatever trips over a missing part is as good as a check for it.
  catch (error) { throw error instanceof ReplayError ? error : new ReplayError('damaged'); }
}

function index({ v, head, log, sum }: ReplayFile): Replay {
  if (v !== REPLAY_VERSION || !log.length || checksum(head, log) !== sum) damaged();
  if (!Object.hasOwn(COURT_VISUALS, head.court) || head.tickRate !== netConfig.tickRate || head.seats.some(s => !Object.hasOwn(motionStyles, s.character))) throw new ReplayError('version');
  const roster = new MatchRoster({ localControllerSeatId: null, viewerSeatId: null, seats: head.seats.map(s => ({
    id: s.id, teamId: s.team, side: s.side, characterId: s.character, displayName: String(s.name), inputSource: 'remote' })) });
  const frames: FrameWire[] = [], events: ReplayEvent[] = [], points: ReplayPoint[] = [], score: Score = { near: 0, far: 0 };
  const agrees = (s: Score) => s.near === score.near && s.far === score.far;
  let open = false, last = 0, longest: Replay['longest'] = null, smash: Replay['smash'] = null;
  /** Events still waiting for the frame of their tick. */
  let waiting = 0;
  for (const line of log) {
    if (Array.isArray(line)) {
      const [tick] = line, seats = line.slice(11);
      if (tick <= last || tick - last > FRAME_TICKS || waiting && waiting !== tick) damaged();
      if (seats.length !== head.seats.length || !finite(line.slice(0, 11)) || !PHASES[line[1]] || !points.length) damaged();
      for (const seat of seats as unknown[][]) if (!finite(seat.slice(0, 4)) || !finite(seat[4]) || seat[5] !== undefined && !finite(seat[5])) damaged();
      frames.push(line); last = tick; waiting = 0;
      continue;
    }
    const { tick } = line;
    if (line.id !== events.length + 1 || !(tick > last) || waiting && waiting !== tick) damaged();
    events.push(line); waiting = tick;
    const point = points.at(-1);
    if (line.type === 'serve') {
      if (!agrees(line.score) || !roster.seat(line.server)) damaged();
      // Another service without a point in between is the same one repeated.
      if (!open) points.push({ tick, score: { ...score }, server: line.server, hits: 0 });
      open = true;
    } else if (line.type === 'hit') {
      const seat = roster.seat(line.seat), kmh = Math.round(line.speed * 3.6);
      if (!seat || !finite(line.pos) || !Number.isFinite(kmh)) damaged();
      if (!line.foul && (line.shot === 'jumpSmash' || line.shot === 'halfSmash') && kmh > (smash?.kmh ?? 0)) smash = { point: points.length - 1, seat: line.seat, kmh };
    } else if (line.type === 'rally') {
      if (!open || !point || line.winner !== 'near' && line.winner !== 'far') return damaged();
      score[line.winner]++;
      if (!agrees(line.score)) damaged();
      open = false; point.hits = line.hits;
      if (line.hits > (longest?.hits ?? 0)) longest = { point: points.length - 1, hits: line.hits };
    }
  }
  if (waiting) damaged();
  return { head, roster, frames, events, points, end: last, score, longest, smash };
}
