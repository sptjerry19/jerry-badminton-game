import { Vector3 } from 'three';
import { COURT } from '../court/CourtGeometry';
import { config } from '../game/GameConfig';
import type { GameEventMap } from '../game/GameEvents';
import { other, type PlayerIntent, type SeatId, type ShotType, type Side } from '../game/types';
import type { PlayerController } from '../player/PlayerController';
import type { ShuttleController } from '../shuttle/ShuttleController';
import type { BotBrain } from './BotBrain';

/** Team calls: "Để tôi", "Tôi thủ", "Lên lưới". */
export type TeamCall = 'mine' | 'defend' | 'net';
export const TEAM_CALL_LABELS: Record<TeamCall, string> = { mine: 'Để tôi', defend: 'Tôi thủ', net: 'Lên lưới' };

/** What the tactics need to know about one player; human seats keep a brain to judge their reach. */
export interface TacticsSeat {
  readonly id: SeatId;
  readonly side: Side;
  readonly player: PlayerController;
  brain: BotBrain;
}

/** Why this player is responsible. `leave` means the shuttle never comes down in court. */
export type AssignReason = 'receiver' | 'call' | 'closer' | 'onlyReach' | 'leastLate' | 'leave';
/** One shuttle sent to a pair, kept for review (E03-03). */
export interface ShuttleRecord {
  readonly side: Side;
  seat: SeatId | null;
  reason: AssignReason;
  /** Players who could still reach it when the responsibility was last decided. */
  reachable: SeatId[];
  contact: Vector3 | null;
  /** Every change of responsibility, in seconds after the opponents' hit. */
  readonly changes: { at: number; seat: SeatId | null; reason: AssignReason }[];
  /** Swing commands per player during this flight. */
  readonly swings: Partial<Record<SeatId, number>>;
  hitBy: SeatId | null;
  /** Touches by this pair; two is a double-touch fault. */
  contacts: number;
  /** `whiff`: swung and missed. `outOfReach`: nobody could get there. `left`: could, but never swung. `short`: it never crossed the net. */
  outcome: 'pending' | 'returned' | 'whiff' | 'outOfReach' | 'left' | 'out' | 'short';
}

interface Team {
  /** `column` is front/back (attack), `sides` is left/right (defence). */
  shape: 'column' | 'sides';
  /** False right after leaving `sides`, when nobody holds the front yet. */
  settled: boolean;
  front: SeatId;
  left: SeatId;
  call: { by: SeatId; call: TeamCall } | null;
}

const HIGH: readonly ShotType[] = ['clear', 'attackClear', 'lift', 'serveLong'];
const SMASH: readonly ShotType[] = ['jumpSmash', 'halfSmash'];
const LOG_LIMIT = 400;

/** Chooses each pair's shape, the one player responsible for each shuttle, and where the other covers. */
export class DoublesTactics {
  /** Newest last; the current shuttle is `pending`. */
  readonly log: ShuttleRecord[] = [];
  private readonly seats: readonly TacticsSeat[];
  private readonly teams: Record<Side, Team>;
  private current: ShuttleRecord | null = null;
  private receiver: SeatId | null = null;
  private spots: Partial<Record<SeatId, Vector3>> | null = null;
  private live = false;
  private crossed = false;
  private committed = false;
  private age = 0;
  private wait = 0;

  /** Needs both players of both sides; their order does not matter. */
  constructor(seats: readonly TacticsSeat[]) {
    this.seats = [...seats].sort((a, b) => a.id.localeCompare(b.id));
    const team = (side: Side): Team => {
      const [a, b] = this.pair(side);
      if (!a || !b) throw new Error('Doubles tactics require two players on each side');
      return { shape: 'sides', settled: false, front: a.id, left: a.id, call: null };
    };
    this.teams = { near: team('near'), far: team('far') };
  }

  /** Hold the service positions until the first hit; `receiver` alone may return the serve. */
  beginService(receiver: SeatId, spots: Partial<Record<SeatId, Vector3>>): void {
    this.close();
    this.receiver = receiver; this.spots = spots; this.live = true;
  }

  /** Forget calls and responsibility when the rally ends. */
  endRally(): void {
    this.close();
    this.live = false; this.teams.near.call = this.teams.far.call = null;
  }

  /**
   * Send a team call. "mine" covers one incoming shuttle; the others last until the rally ends.
   * Returns false between rallies, when nothing is recorded.
   */
  call(by: SeatId, call: TeamCall): boolean {
    const seat = this.seats.find(s => s.id === by);
    if (!seat || !this.live) return false;
    this.teams[seat.side].call = { by, call };
    this.wait = 0;
    return true;
  }

  /** The call this player has in force, or null. */
  called(by: SeatId): TeamCall | null {
    return Object.values(this.teams).find(t => t.call?.by === by)?.call?.call ?? null;
  }

  /** The player responsible for the shuttle in flight, or null. */
  responsible(): SeatId | null { return this.current?.seat ?? null; }

  /** This pair's present shape and roles, for display and tests. */
  formation(side: Side): Readonly<Pick<Team, 'shape' | 'front' | 'left'>> { return this.teams[side]; }

  /** Start judging a new flight; call when a hit is delivered, after the match flow has seen it. */
  onHit(e: GameEventMap['shuttleHit'], shuttle: ShuttleController): void {
    if (!this.live || !e.seatId) return;
    if (this.current && this.current.side !== e.owner) {
      // Their own side touched it again: that is a second contact on the shuttle just returned, and the rally is over.
      this.log.pop(); this.current = null;
      const returned = this.log.at(-1);
      if (returned?.side === e.owner) returned.contacts++;
      return;
    }
    const mine = this.teams[e.owner], theirs = this.teams[other(e.owner)], high = HIGH.includes(e.shot);
    if (this.current) { this.current.hitBy = e.seatId; this.current.contacts++; this.close(); }
    if (e.shot === 'serveLong' || e.shot === 'serveShort') this.spots = null;
    else this.receiver = null;
    if (mine.call?.call === 'mine') mine.call = null;
    if (e.shot === 'serveShort') mine.front = e.seatId;
    else this.takeRole(mine, e.seatId, e.pos.z);
    mine.shape = high ? 'sides' : 'column';
    // Whoever takes this high shuttle picks front or back afresh; see `assign`.
    if (high && theirs.shape === 'sides') { theirs.shape = 'column'; theirs.settled = false; }
    else if (SMASH.includes(e.shot)) theirs.shape = 'sides';
    this.splitSides(e.owner); this.splitSides(other(e.owner));
    this.current = { side: other(e.owner), seat: null, reason: 'leave', reachable: [], contact: null,
      changes: [], swings: {}, hitBy: null, contacts: 0, outcome: 'pending' };
    this.log.push(this.current); if (this.log.length > LOG_LIMIT) this.log.shift();
    this.age = 0; this.committed = this.crossed = false;
    this.assign(shuttle);
  }

  /** Reconsider who can get there; a player who has started the swing keeps the shuttle. */
  update(dt: number, shuttle: ShuttleController): void {
    if (!this.current || !shuttle.inPlay) return;
    this.age += dt; this.wait -= dt;
    this.crossed ||= shuttle.state.pos.z > 0 === (this.current.side === 'near');
    if (!this.committed && this.wait <= 0) this.assign(shuttle);
  }

  /** Record a seat's swing command for the shuttle in flight. */
  noteIntent(id: SeatId, i: PlayerIntent): void {
    const c = this.current;
    if (!c || this.side(id) !== c.side || !(i.powerPressed || i.softPressed || i.smashPressed)) return;
    c.swings[id] = (c.swings[id] ?? 0) + 1;
    if (id === c.seat) this.committed = true;
  }

  /** Where this player should wait or cover while the partner plays the shuttle. */
  home(id: SeatId): Vector3 {
    const spot = this.spots?.[id];
    if (spot) return spot;
    const tune = config.bot.doubles, side = this.side(id), team = this.teams[side], sign = side === 'near' ? 1 : -1;
    const posture = team.call && team.call.call !== 'mine' ? team.call : null;
    const contact = this.current?.side === side ? this.current.contact : null;
    const front = posture ? posture.by !== id : team.front === id;
    const out = new Vector3();
    if (posture || team.shape === 'column') {
      const z = !front ? tune.backZ : posture?.call === 'net' ? tune.netCallZ : tune.frontZ;
      out.set((contact?.x ?? 0) * tune.followX, 0, sign * z);
    } else out.set(team.left === id ? -tune.sidesX : tune.sidesX, 0, sign * tune.sidesZ);
    // Cover what is left of the court instead of queueing behind the player who hits.
    if (contact && this.current!.seat !== id && Math.hypot(out.x - contact.x, out.z - contact.z) < tune.clearance) {
      const away = (contact.x > 0 ? -1 : 1) * tune.clearance;
      out.x = Math.max(-COURT.doublesHalfWidth, Math.min(COURT.doublesHalfWidth, contact.x + away));
    }
    return out;
  }

  private assign(shuttle: ShuttleController): void {
    const c = this.current!, tune = config.bot.doubles, call = this.teams[c.side].call;
    this.wait = tune.rethink;
    const plans = this.pair(c.side).flatMap(seat => {
      const plan = seat.brain.reach(shuttle.state, seat.player, Math.max(0, tune.readyDelay - this.age));
      return plan ? [{ id: seat.id, plan, cost: plan.run - (seat.id === c.seat ? tune.switchMargin : 0) }] : [];
    });
    // Too low to play now: keep the player who was already on it.
    if (!plans.length && c.seat) return;
    const able = plans.filter(p => p.plan.reachable);
    const pool = able.length ? able : plans;
    let pick = pool.length ? pool.reduce((a, b) => b.cost < a.cost ? b : a) : null;
    let reason: AssignReason = !pick ? 'leave' : able.length > 1 ? 'closer' : able.length ? 'onlyReach' : 'leastLate';
    const caller = call?.call === 'mine' ? able.find(p => p.id === call.by) : undefined;
    if (caller) { pick = caller; reason = 'call'; }
    if (this.receiver) { pick = plans.find(p => p.id === this.receiver) ?? null; reason = pick ? 'receiver' : 'leave'; }
    c.reachable = able.map(p => p.id); c.contact = pick?.plan.pos ?? null;
    if (!c.changes.length || (pick?.id ?? null) !== c.seat) {
      c.seat = pick?.id ?? null; c.reason = reason;
      c.changes.push({ at: this.age, seat: c.seat, reason });
    }
    const team = this.teams[c.side];
    if (pick && team.shape === 'column') this.takeRole(team, pick.id, pick.plan.pos.z);
  }

  /** Give the front to whoever hits there. Near the middle a settled pair keeps its roles, or both would cross for nothing. */
  private takeRole(team: Team, id: SeatId, z: number): void {
    const tune = config.bot.doubles, depth = Math.abs(z);
    const band = team.shape === 'column' && team.settled ? tune.roleBand : 0;
    if (depth < tune.frontDepth - band) team.front = id;
    else if (depth >= tune.frontDepth + band) team.front = this.partner(id).id;
    team.settled = true;
  }

  private close(): void {
    const c = this.current;
    if (!c) return;
    c.outcome = c.hitBy ? 'returned' : !this.crossed ? 'short' : c.seat && c.swings[c.seat] ? 'whiff'
      : !c.seat ? 'out' : c.reachable.length ? 'left' : 'outOfReach';
    this.current = null;
  }
  private splitSides(side: Side): void {
    const [a, b] = this.pair(side);
    this.teams[side].left = a!.player.pos.x <= b!.player.pos.x ? a!.id : b!.id;
  }
  private pair(side: Side): TacticsSeat[] { return this.seats.filter(s => s.side === side); }
  private side(id: SeatId): Side { return this.seats.find(s => s.id === id)!.side; }
  private partner(id: SeatId): TacticsSeat { return this.pair(this.side(id)).find(s => s.id !== id)!; }
}
