import type { FlowState } from '../match/MatchFlow';
import type { CallKind, RallyResult } from '../match/RallyReferee';
import type { TeamCall } from '../ai/DoublesTactics';
import { emptyIntent, type Grade, type PlayerIntent, type SeatId, type ShotType, type Side } from '../game/types';
import { PlayerController } from '../player/PlayerController';
import type { Box } from '../court/CourtGeometry';
import { netConfig } from './NetConfig';
import type { MotionWire, StrokeWire } from './FigureWire';

/** Bump on any wire change; both ends refuse a different version. */
export const PROTOCOL_VERSION = 3;

/** Held buttons first, then edges that act on exactly one tick. */
export const BUTTON = {
  sprint: 1, powerHeld: 2, softHeld: 4, backHeld: 8,
  jumpPressed: 16, lungePressed: 32, powerPressed: 64, powerReleased: 128,
  softPressed: 256, softReleased: 512, smashPressed: 1024, autoStroke: 2048, cancel: 4096,
} as const;
export type ButtonName = keyof typeof BUTTON;
const HELD_MASK = BUTTON.sprint | BUTTON.powerHeld | BUTTON.softHeld | BUTTON.backHeld;
const ALL_MASK = 8191;
const NAMES = Object.keys(BUTTON) as ButtonName[];

/** Everything one player may say; positions, hits and scores have no place on this wire. */
export interface NetInput {
  moveX: number; moveY: number;
  aimX: number; aimZ: number;
  yaw: number;
  buttons: number;
}
export interface Command extends NetInput {
  /** Increases by one per command; a repeated or older number is ignored. */
  seq: number;
  /** Server tick the command is meant for. A late one acts on the next tick. */
  tick: number;
  /** Rallies completed when it was issued; its actions do not carry into another rally. */
  rally: number;
}
type CommandWire = [seq: number, tick: number, rally: number, moveX: number, moveY: number,
  aimX: number, aimZ: number, yaw: number, buttons: number];

export interface ClientPacket {
  v: number;
  match: string;
  /** Packet number, echoed by the server for clock and latency estimates. */
  id: number;
  /** Last match event received. */
  event: number;
  /** All commands not acknowledged yet, oldest first, so one lost packet loses nothing. */
  commands: CommandWire[];
}

export type MatchEvent = { id: number; tick: number } & (
  /** Where the racket met the cork, how fast it left (m/s) and how early or late the stroke was (ms). */
  | { type: 'hit'; owner: Side; /** Doubles: which of the pair. */ seat?: SeatId; shot: ShotType; grade: Grade; pos: number[]; speed: number; ms: number }
  | { type: 'net' }
  | { type: 'rally'; rally: number; winner: Side; call: CallKind; score: Record<Side, number>; server: Side;
      fault?: RallyResult['fault']; /** Where the cork landed, x and z. */ at?: [number, number] }
  | { type: 'over'; winner: Side; score: Record<Side, number> }
);

/** Names a player in one match: the side in singles, the seat in doubles. */
export type PlayerKey = Side | SeatId;
/** One more body to draw, in doubles. */
export interface BodyWire { seat: SeatId; at: [number, number, number, number]; move: MotionWire; stroke?: StrokeWire }

/** Full state each time: any single snapshot is enough to resume from. */
export interface Snapshot {
  v: number;
  match: string;
  tick: number;
  /** Last command applied for the receiving seat. */
  ack: number;
  phase: FlowState;
  rally: number;
  score: Record<Side, number>;
  server: Side;
  winner: Side | null;
  /** Changes whenever the server places both players for a service. */
  placement: number;
  own: PlayerWire;
  /** Doubles only: the partner and the second opponent; `foe` is then the opponent with the lower seat. */
  others?: BodyWire[];
  /** Doubles only: who serves and who alone may return it. */
  serverSeat?: SeatId; receiverSeat?: SeatId;
  /** Doubles only: who of the own team should take the shuttle, and the team's call in force. The other team's never leave the server. */
  taker?: SeatId; call?: [by: SeatId, call: TeamCall];
  /** Opponent x, y, z, yaw. */
  foe: [number, number, number, number];
  /** How the opponent's body moves, for the animation only. */
  foeMove?: MotionWire;
  /** Current strokes; absent when there is none. The opponent's never tells more than the pose shows. */
  ownStroke?: StrokeWire;
  foeStroke?: StrokeWire;
  shuttle: { pos: number[]; vel: number[]; hitter: Side | null; /** Doubles: which of the pair. */ seat?: SeatId; live: boolean; held: boolean };
  events: MatchEvent[];
  /** Packet numbers received since the last snapshot, with their arrival tick. */
  echoes: [id: number, tick: number][];
}

/** Who serves in this snapshot, by the name the match uses. */
export const serverKey = (s: Pick<Snapshot, 'server' | 'serverSeat'>): PlayerKey => s.serverSeat ?? s.server;
/** Who struck the shuttle last. */
export const hitterKey = (s: Snapshot): PlayerKey | null => s.shuttle.seat ?? s.shuttle.hitter;
/** Body and stroke of one of the others. */
export function bodyOf(s: Snapshot, key: PlayerKey): { at: Snapshot['foe']; move?: MotionWire; stroke?: StrokeWire } {
  return s.others?.find(o => o.seat === key) ?? { at: s.foe, move: s.foeMove, stroke: s.foeStroke };
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const natural = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
const clamp = (n: number, limit: number): number => Math.max(-limit, Math.min(limit, n));
const round = (n: number, scale: number): number => Math.round(n * scale) / scale || 0;

/** The precision both ends simulate with, so prediction and server agree exactly. */
export function quantize(i: NetInput): NetInput {
  return {
    moveX: round(clamp(i.moveX, 1), 100), moveY: round(clamp(i.moveY, 1), 100),
    aimX: round(clamp(i.aimX, netConfig.server.aimLimitMetres), 100),
    aimZ: round(clamp(i.aimZ, netConfig.server.aimLimitMetres), 100),
    yaw: round(Math.atan2(Math.sin(i.yaw), Math.cos(i.yaw)), 1000), buttons: i.buttons & ALL_MASK,
  };
}

/** Encode one command for a packet. */
export function encodeCommand(c: Command): CommandWire {
  return [c.seq, c.tick, c.rally, c.moveX, c.moveY, c.aimX, c.aimZ, c.yaw, c.buttons];
}

/** Read an untrusted packet; null when its shape, size or numbers are wrong. */
export function parsePacket(raw: unknown): (Omit<ClientPacket, 'commands'> & { commands: Command[] }) | null {
  const p = raw as ClientPacket | null;
  if (!p || typeof p !== 'object' || p.v !== PROTOCOL_VERSION || typeof p.match !== 'string') return null;
  if (!natural(p.id) || !natural(p.event) || !Array.isArray(p.commands)) return null;
  if (p.commands.length > netConfig.server.maxPendingCommands) return null;
  const commands: Command[] = [];
  for (const w of p.commands as unknown[]) {
    if (!Array.isArray(w) || w.length !== 9 || !w.every(finite)) return null;
    const [seq, tick, rally, moveX, moveY, aimX, aimZ, yaw, buttons] = w as number[];
    if (![seq, tick, rally, buttons].every(natural)) return null;
    commands.push({ seq, tick, rally, ...quantize({ moveX, moveY, aimX, aimZ, yaw, buttons }) });
  }
  return { v: p.v, match: p.match, id: p.id, event: p.event, commands };
}

/** Expand a wire input into the intent the shared simulation takes. */
export function toIntent(i: NetInput): PlayerIntent {
  const intent = { ...emptyIntent(), moveX: i.moveX, moveY: i.moveY, facingYaw: i.yaw };
  intent.aim.set(i.aimX, 0, i.aimZ);
  for (const name of NAMES) intent[name] = (i.buttons & BUTTON[name]) !== 0;
  return intent;
}

/** Commands waiting for their tick. Server and client replay consume it by the same rule. */
export class CommandTimeline {
  /** Last command applied. */
  ack = 0;
  constructor(readonly pending: Command[] = [], public held: NetInput = neutralInput(0)) {}

  /** Input for one tick: the newest due values, plus every due edge exactly once. */
  take(tick: number, rally: number): NetInput {
    let edges = 0;
    while (this.pending.length && this.pending[0].tick <= tick) {
      const c = this.pending.shift()!;
      this.ack = c.seq;
      if (c.rally === rally) edges |= c.buttons & ~HELD_MASK;
      this.held = heldOnly(c);
    }
    return { ...this.held, buttons: this.held.buttons | edges };
  }
}

/** Standing still, looking along `yaw`, no button down. */
export function neutralInput(yaw: number): NetInput {
  return { moveX: 0, moveY: 0, aimX: 0, aimZ: 0, yaw, buttons: 0 };
}
/** Drop the one-tick edges and command header. */
export function heldOnly(i: NetInput): NetInput {
  return { moveX: i.moveX, moveY: i.moveY, aimX: i.aimX, aimZ: i.aimZ, yaw: i.yaw, buttons: i.buttons & HELD_MASK };
}

/** Restricted box (or null), then every movement field in a fixed order. */
export type PlayerWire = [box: [number, number, number, number] | null, ...fields: (number | string | boolean | null)[]];
type Fields = Record<string, unknown>;

// shortcut: walks PlayerController's own (partly private) fields so replay is exact without editing
// src/player; replace with an explicit save/load on PlayerController when that file can change.
const SKIPPED = new Set(['id', 'side', 'seatId', '_bounds', 'restricted', 'out', 'flashT']);
function fieldPaths(o: Fields, path: string[] = []): string[][] {
  return Object.keys(o).filter(k => !SKIPPED.has(k) && o[k] != null).flatMap(k =>
    typeof o[k] === 'object' ? fieldPaths(o[k] as Fields, [...path, k]) : [[...path, k]]);
}
const PATHS = fieldPaths(new PlayerController('kai', 'near') as unknown as Fields);
const owner = (p: PlayerController, path: string[]): Fields =>
  path.slice(0, -1).reduce((o, k) => o[k] as Fields, p as unknown as Fields);

/** Movement state precise enough to continue the same motion on the other end. */
export function encodePlayer(p: PlayerController): PlayerWire {
  const box = (p as unknown as { restricted: Box | null }).restricted;
  return [box && [box.minX, box.maxX, box.minZ, box.maxZ], ...PATHS.map(path => {
    const v = owner(p, path)[path.at(-1)!] as number | string | boolean;
    return typeof v !== 'number' ? v : v === Infinity ? null : round(v, 1e5);
  })];
}

/** Overwrite a controller with a state from encodePlayer. */
export function applyPlayer(p: PlayerController, [box, ...fields]: PlayerWire): void {
  if (fields.length !== PATHS.length) throw new Error('Player state layout mismatch');
  p.restrictTo(box && { minX: box[0], maxX: box[1], minZ: box[2], maxZ: box[3] });
  PATHS.forEach((path, n) => { owner(p, path)[path.at(-1)!] = fields[n] ?? Infinity; });
}
/** Give one controller the exact movement state of another. */
export function copyPlayer(from: PlayerController, to: PlayerController): void {
  to.restrictTo((from as unknown as { restricted: Box | null }).restricted);
  for (const path of PATHS) owner(to, path)[path.at(-1)!] = owner(from, path)[path.at(-1)!];
}
