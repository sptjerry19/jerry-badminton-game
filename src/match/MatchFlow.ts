import type { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import type { MatchRoster, MatchSeat } from '../game/MatchRoster';
import type { SeatId, TeamId } from '../game/types';
import { other, type Grade, type ShotType, type Side } from '../game/types';
import type { MatchRules } from './MatchRules';
import type { RallyReferee, RallyResult } from './RallyReferee';

export type FlowState = 'serving' | 'rally' | 'pointEnd' | 'interval' | 'gameOver';
export interface MatchStats {
  fastestSmashKmh: number;
  winners: Record<Side, number>;
  errors: Record<Side, number>;
  avgTimingMs: number;
  longestRally: number;
}
/** A completed lineup result; it does not follow later roster or viewer changes. */
export interface SeatMatchResult {
  readonly winnerTeam: TeamId;
  readonly score: Readonly<Record<TeamId, number>>;
  readonly seats: readonly (Pick<MatchSeat, 'id' | 'teamId' | 'displayName' | 'side'> & { readonly fastestSmashKmh: number })[];
}

export interface MatchFlowEvents {
  seatHit: { seatId: SeatId; teamId: TeamId; shot: ShotType; speed: number };
  rallyEnded: { result: RallyResult };
  gameOver: { winner: Side; stats: MatchStats; seatResult?: SeatMatchResult };
  serveReady: { server: Side };
}
type ServeTag = 'served' | 'reserve' | 'fault' | 'pending';
type FlowEmitter = { emit<K extends keyof MatchFlowEvents>(kind: K, data: MatchFlowEvents[K]): void };

/** Coordinates a single match without depending on rendering or input. */
export class MatchFlow {
  state: FlowState = 'serving';
  paused = false;
  lastResult: RallyResult | null = null;
  readonly stats: MatchStats = { fastestSmashKmh: 0, winners: { near: 0, far: 0 },
    errors: { near: 0, far: 0 }, avgTimingMs: 0, longestRally: 0 };
  private elapsed = 0;
  private lastHitter: Side | null = null;
  private hits = 0;
  private measuredHits = 0;
  private readonly fastestBySeat = new Map<SeatId, number>();

  /** Provide the rule book, referee, and a queued event sink. */
  constructor(readonly rules: MatchRules, readonly referee: RallyReferee, private readonly events: FlowEmitter, private readonly roster?: MatchRoster) {}

  /** Reset rally timing and ask the game to position a new service. */
  beginServe(): void {
    this.state = 'serving'; this.elapsed = 0; this.lastHitter = null; this.hits = 0;
    this.events.emit('serveReady', { server: this.rules.server });
  }

  /** Advance simulation time only when gameplay is unpaused. */
  update(dt: number): void {
    if (this.paused || dt <= 0) return;
    if (this.state !== 'pointEnd' && this.state !== 'interval') return;
    this.elapsed += dt;
    if (this.state === 'interval') {
      if (this.elapsed >= config.match.intervalTime) this.beginServe();
    } else if (this.elapsed >= config.match.resetDelay) {
      const winner = this.rules.winner();
      if (winner) {
        this.state = 'gameOver';
        const { winners, errors, ...rest } = this.stats;
        const seatResult = this.snapshotSeatResult(winner);
        this.events.emit('gameOver', { winner, stats: { ...rest, winners: { ...winners }, errors: { ...errors } },
          ...(seatResult ? { seatResult } : {}) });
      } else if (this.rules.intervalDue()) {
        this.state = 'interval'; this.elapsed = 0;
      } else this.beginServe();
    }
  }

  /** Allow the input layer to finish the mid-game interval early. */
  skipInterval(): void {
    if (!this.paused && this.state === 'interval') this.beginServe();
  }

  /** Start the first-flight service judgment or handle a missed/repeated toss. */
  onServeOutcome(outcome: ServeTag | { kind: ServeTag }): void {
    if (this.paused || this.state !== 'serving') return;
    const kind = typeof outcome === 'string' ? outcome : outcome.kind;
    if (kind === 'reserve') this.beginServe();
    if (kind === 'fault') this.finish(this.referee.judgeServeMiss(this.rules.server));
    if (kind === 'served') {
      this.referee.beginRally(this.rules.server, this.rules.receiverBox(), this.rules.receiverSeat());
      this.lastHitter = this.rules.server;
      this.hits = 1;
      this.elapsed = 0;
      this.state = 'rally';
    }
  }

  /** Resolve a floor contact while a rally is live. */
  onLanded(pos: Vector3, lastHitter: Side | null): void {
    if (this.paused || this.state !== 'rally') return;
    const owner = lastHitter ?? this.lastHitter;
    if (owner) this.finish(this.referee.judgeLanded(pos, owner));
  }

  /** Record net contact without ending the rally. */
  onNet(): void { if (!this.paused && this.state === 'rally') this.referee.onNet(); }

  /** End the rally immediately if the hitter sends the shuttle underneath the net. */
  onUnderNet(pos: Vector3, owner: Side): void {
    if (!this.paused && this.state === 'rally') this.finish(this.referee.judgeUnderNet(owner, pos));
  }

  /** Resolve a shot hitting either player. */
  onBody(owner: Side): void {
    if (!this.paused && this.state === 'rally') this.finish(this.referee.judgeBody(owner));
  }

  /** Resolve a shuttle leaving the hall. */
  onOutOfHall(owner: Side | null = this.lastHitter): void {
    if (!this.paused && this.state === 'rally' && owner) this.finish(this.referee.judgeOutOfHall(owner));
  }

  /** Track the latest hitter and running performance totals. Doubles callers must identify the seat. */
  onHit(owner: Side, shot: ShotType, speed: number, _grade: Grade, errorMs: number, seatId?: SeatId): void {
    if (this.paused || this.state !== 'rally') return;
    if (this.hits === 1 && owner === this.rules.server && (shot === 'serveLong' || shot === 'serveShort')) return;
    const fault = seatId && owner === this.lastHitter ? this.referee.judgeDoubleTouch(owner)
      : this.referee.judgeReceiver(owner, seatId);
    if (fault) { this.finish(fault); return; }
    this.referee.onHit(owner); this.lastHitter = owner; this.hits++;
    if (shot === 'jumpSmash' || shot === 'halfSmash') {
      this.stats.fastestSmashKmh = Math.max(this.stats.fastestSmashKmh, speed * 3.6);
    }
    const seat = seatId ? this.roster?.seat(seatId) : this.singlesSeat(owner);
    if (seat) {
      if (shot === 'jumpSmash' || shot === 'halfSmash') {
        this.fastestBySeat.set(seat.id, Math.max(this.fastestBySeat.get(seat.id) ?? 0, speed * 3.6));
      }
      this.events.emit('seatHit', { seatId: seat.id, teamId: seat.teamId, shot, speed });
    }
    this.measuredHits++;
    this.stats.avgTimingMs += (Math.abs(errorMs) - this.stats.avgTimingMs) / this.measuredHits;
  }

  /** Request point-ending slow motion; the caller handles frame-time hit stop. */
  requestTimeScale(): number {
    return this.state === 'pointEnd' && this.elapsed < config.match.slowmoTime ? config.match.rallyEndSlowmo : 1;
  }

  /** Peak smash speed for one seat, unaffected by camera and controller changes. */
  fastestSmashForSeat(id: SeatId): number { return this.fastestBySeat.get(id) ?? 0; }

  private singlesSeat(side: Side): MatchSeat | undefined {
    return this.roster?.seats.length === 2 ? this.roster.seatsOnSide(side)[0] : undefined;
  }

  private snapshotSeatResult(winner: Side): SeatMatchResult | undefined {
    const near = this.singlesSeat('near'), far = this.singlesSeat('far');
    if (!near || !far) return;
    const score = { [near.teamId]: this.rules.score.near, [far.teamId]: this.rules.score.far } as Record<TeamId, number>;
    return Object.freeze({
      winnerTeam: (winner === 'near' ? near : far).teamId,
      score: Object.freeze(score),
      seats: Object.freeze([near, far].map(({ id, teamId, displayName, side }) =>
        Object.freeze({ id, teamId, displayName, side, fastestSmashKmh: this.fastestSmashForSeat(id) }))),
    });
  }

  private finish(result: RallyResult): void {
    this.state = 'pointEnd'; this.elapsed = 0; this.lastResult = result;
    this.stats.longestRally = Math.max(this.stats.longestRally, this.hits);
    if (result.call === 'in') this.stats.winners[result.winner]++;
    else if (result.call !== 'body' || result.fault) this.stats.errors[other(result.winner)]++;
    this.rules.awardRally(result.winner);
    this.events.emit('rallyEnded', { result });
  }
}
