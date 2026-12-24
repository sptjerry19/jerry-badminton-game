import type { GameEvents } from '../game/GameEvents';
import type { SeatId, Side } from '../game/types';
import type { MatchFlow } from '../match/MatchFlow';
import { encodeMotion, encodeStroke } from '../net/FigureWire';
import type { PlayerController } from '../player/PlayerController';
import type { ShuttleController } from '../shuttle/ShuttleController';
import type { SimulationFigure } from '../simulation/SimulationFigure';
import { addSum, FRAME_TICKS, PHASES, REPLAY_VERSION, SUM_START, type FrameWire, type ReplayEvent, type ReplayHead, type SeatWire } from './ReplayFormat';

/** The running match, in the order of `head.seats`. It is only read. */
export interface ReplaySource {
  readonly events: GameEvents;
  readonly flow: Pick<MatchFlow, 'state' | 'rules'>;
  readonly shuttle: ShuttleController;
  readonly seats: readonly { readonly id: SeatId; readonly player: PlayerController; readonly figure: SimulationFigure }[];
  serverSeat(): SeatId;
}
/** Recorder tunables. */
export const recorderConfig = {
  /** A match longer than this leaves no recording, so that a stalled one cannot fill the memory (some 5 KB a second). */
  maxMinutes: 60,
};
type EventBody = ReplayEvent extends infer E ? E extends ReplayEvent ? Omit<E, 'id' | 'tick'> : never : never;
const m = (n: number): number => Math.round(n * 1e3) / 1e3 || 0;

/**
 * Writes down what a match shows and decides. It hears nothing but the simulation: no chat, account or address can get in.
 * Create it after everything else listens to the match events and before the first service; call `step()` after every tick.
 */
export class ReplayRecorder {
  private tick = 0;
  private events = 0;
  private placement = 0;
  private hits = 0;
  private pending: EventBody[] = [];
  private lines: string[] = [];
  private sum: number;
  private done = false;
  private readonly stops: (() => void)[];

  constructor(private readonly head: ReplayHead, private readonly source: ReplaySource) {
    this.sum = addSum(SUM_START, JSON.stringify(head));
    const { events, flow } = source, score = () => ({ ...flow.rules.score });
    this.stops = [
      events.on('serveReady', () => { this.placement++; this.hits = 0; this.pending.push({ type: 'serve', server: source.serverSeat(), score: score() }); }),
      events.on('shuttleHit', e => {
        const foul = flow.state !== 'rally';
        if (!foul) this.hits++;
        this.pending.push({ type: 'hit', seat: e.seatId ?? this.seatOn(e.owner)!, shot: e.shot, grade: e.grade, pos: e.pos.toArray().map(m), speed: m(e.speed), ...(foul && { foul }) });
      }),
      events.on('shuttleNet', () => { this.pending.push({ type: 'net' }); }),
      events.on('rallyEnded', ({ result: r }) => { this.pending.push({ type: 'rally', winner: r.winner, call: r.call, ...(r.fault && { fault: r.fault }),
        ...(r.pos && { at: [m(r.pos.x), m(r.pos.z)] }), hits: this.hits, score: score() }); }),
      events.on('gameOver', ({ winner }) => { this.pending.push({ type: 'over', winner }); }),
    ];
  }
  /** Note the tick that was just played. */
  step(): void {
    if (this.done) return;
    this.tick++;
    const urgent = this.pending.length > 0, over = this.pending.some(e => e.type === 'over');
    for (const e of this.pending) this.write({ id: ++this.events, tick: this.tick, ...e });
    this.pending = [];
    if (urgent || this.tick % FRAME_TICKS === 0) this.write(this.frame());
    if (over) this.stop();
    if (this.tick >= recorderConfig.maxMinutes * 60 * this.head.tickRate && !this.done) { this.stop(); this.lines = []; }
  }
  /** Stop listening. What was recorded stays. */
  stop(): void { this.done = true; for (const stop of this.stops) stop(); }
  /** Nothing is left of it, because the match took too long. */
  get lost(): boolean { return this.done && !this.lines.length; }
  /** The recording so far as JSON (see `ReplayFile`); empty when there is none. */
  text(): string {
    if (this.pending.length) this.step();
    if (!this.lines.length) return '';
    return `{"v":${REPLAY_VERSION},"head":${JSON.stringify(this.head)},"log":[\n${this.lines.join(',\n')}\n],"sum":${this.sum}}`;
  }

  private write(line: ReplayEvent | FrameWire): void {
    const text = JSON.stringify(line);
    this.lines.push(text); this.sum = addSum(this.sum, text);
  }
  private seatOn(side: Side | null): SeatId | undefined { return this.head.seats.find(s => s.side === side)?.id; }
  private frame(): FrameWire {
    const { flow, shuttle, seats } = this.source, { pos, vel } = shuttle.state, hitter = shuttle.lastHitterSeat ?? this.seatOn(shuttle.lastHitter);
    return [this.tick, PHASES.indexOf(flow.state), this.placement, Number(shuttle.held) + 2 * Number(shuttle.inPlay), seats.findIndex(s => s.id === hitter),
      m(pos.x), m(pos.y), m(pos.z), m(vel.x), m(vel.y), m(vel.z), ...seats.map(({ player: p, figure }): SeatWire => {
        const seat: SeatWire = [m(p.pos.x), m(p.pos.y), m(p.pos.z), m(p.facingYaw), encodeMotion(p)], stroke = encodeStroke(figure.swing.view, this.tick, false);
        if (stroke) seat.push(stroke);
        return seat;
      })];
  }
}
