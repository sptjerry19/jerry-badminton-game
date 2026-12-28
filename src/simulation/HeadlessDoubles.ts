import type { Group } from 'three';
import type { BotStrength } from '../ai/Difficulty';
import { DoublesTactics } from '../ai/DoublesTactics';
import { mulberry32 } from '../core/rng';
import { config, type Difficulty } from '../game/GameConfig';
import { GameEvents } from '../game/GameEvents';
import type { MatchRoster } from '../game/MatchRoster';
import type { PlayerIntent, SeatId } from '../game/types';
import { DoublesRules } from '../match/DoublesRules';
import { MatchFlow } from '../match/MatchFlow';
import { RallyReferee } from '../match/RallyReferee';
import { motionStyles } from '../player/MotionStyle';
import { PlayerController } from '../player/PlayerController';
import { ShuttleController, type BodyCapsule } from '../shuttle/ShuttleController';
import { advanceSimulationFigure } from './AdvanceFigure';
import { createDoublesSeat, doublesBotIntent, registerDoublesHit, setupDoublesServe, stepDoublesTick,
  type DoublesSeat, type DoublesTick } from './DoublesTick';
import { createSimulationFigure } from './SimulationFigure';

export interface HeadlessDoublesOptions {
  readonly seed: number;
  readonly points: 11 | 21;
  readonly difficulty: Difficulty;
  /** Seats that play at another strength than the rest. */
  readonly difficulties?: Partial<Record<SeatId, BotStrength>>;
  /** Give every player their character's motion and racket hand, as in HeadlessSingles. Off keeps one motion per side. */
  readonly characterMotion?: boolean;
  /** Four seats; any seat whose input source is not `bot` runs through the human input path. */
  readonly roster: MatchRoster;
  readonly firstServer: SeatId;
  readonly firstReceiver: SeatId;
  /** Order in which seats are created and stepped; results must not depend on it. */
  readonly order?: readonly SeatId[];
}
/** Commands for non-bot seats; a missing one is played by that seat's own brain, as a simulated human. */
export type DoublesInputs = Partial<Record<SeatId, PlayerIntent>>;

/** An actual headless doubles match; the caller owns time and the input transport. */
export class HeadlessDoubles {
  readonly rules: DoublesRules;
  readonly flow: MatchFlow;
  readonly tactics: DoublesTactics;
  readonly bodies: BodyCapsule[] = [];
  time = 0;
  stage: 'main' | 'play' | 'result' = 'main';
  private reactionTime = 0;
  private inputs: DoublesInputs = {};
  private readonly tick: DoublesTick;

  private constructor(options: HeadlessDoublesOptions, readonly events: GameEvents,
    readonly shuttle: ShuttleController, readonly seats: readonly DoublesSeat[]) {
    this.rules = new DoublesRules(options.points, options.roster, options.firstServer, options.firstReceiver);
    this.flow = new MatchFlow(this.rules, new RallyReferee(), events, options.roster);
    this.tactics = new DoublesTactics(seats);
    const isBot = (id: SeatId): boolean => options.roster.seat(id)!.inputSource === 'bot';
    this.tick = {
      flow: this.flow, rules: this.rules, events, shuttle, tactics: this.tactics, seats, bodies: this.bodies, isBot,
      intent: (seat, dt, serving) => {
        const input = isBot(seat.id) ? undefined : this.inputs[seat.id];
        if (input) return { ...input, aim: input.aim.clone() };
        const i = doublesBotIntent(this.tick, seat, dt, serving);
        // A person serves with one click; the target depth picks the short serve.
        if (serving && !isBot(seat.id)) i.powerPressed ||= i.softPressed;
        return i;
      },
      advanceFigure: (seat, intent, dt, server, waiting) => advanceSimulationFigure(seat.player, seat.figure, intent, {
        dt, time: this.time, reactionTime: this.reactionTime, rallyWinner: this.flow.lastResult?.winner ?? null,
        server, waiting, bot: isBot(seat.id), assist: Boolean(isBot(seat.id) && intent.preferredShot), shuttle, bodies: this.bodies,
      }),
    };
    events.on('serveReady', () => setupDoublesServe(this.tick));
    events.on('shuttleHit', e => registerDoublesHit(this.tick, e, this.time));
    events.on('shuttleNet', () => this.flow.onNet());
    events.on('shuttleUnderNet', e => this.flow.onUnderNet(e.pos, e.lastHitter));
    events.on('shuttleLanded', e => this.flow.onLanded(e.pos, e.lastHitter));
    events.on('shuttleBody', e => this.flow.onBody(e.owner));
    events.on('shuttleOutOfHall', () => this.flow.onOutOfHall());
    events.on('rallyEnded', () => { this.reactionTime = 0; this.tactics.endRally(); });
    events.on('gameOver', () => { this.stage = 'result'; this.flow.paused = true; });
  }

  /** Create all four kinematic figures without mounting them in a scene. */
  static async create(template: Group, options: HeadlessDoublesOptions): Promise<HeadlessDoubles> {
    const events = new GameEvents(), shuttle = new ShuttleController(events), rng = mulberry32(options.seed);
    const seats = await Promise.all((options.order ?? options.roster.seats.map(s => s.id)).map(async id => {
      const { side, characterId } = options.roster.seat(id)!, player = new PlayerController(side === 'near' ? 'kai' : 'mai', side, id);
      if (options.characterMotion) player.motion = motionStyles[characterId];
      return createDoublesSeat(player, await createSimulationFigure(template, player, shuttle, events, rng), options.difficulties?.[id] ?? options.difficulty, rng);
    }));
    return new HeadlessDoubles(options, events, shuttle, seats);
  }

  seat(id: SeatId): DoublesSeat { return this.seats.find(s => s.id === id)!; }

  /** Enter the first real service; construction alone does not generate a point or tick. */
  start(): void {
    if (this.stage !== 'main') throw new Error('HeadlessDoubles can only start once');
    this.stage = 'play'; this.flow.beginServe(); this.events.flush();
  }

  /** Play one fixed tick. */
  step(dt: number = config.physics.fixedDt, inputs: DoublesInputs = {}): void {
    if (this.stage !== 'play') return;
    this.time += dt; this.reactionTime += dt; this.inputs = inputs;
    stepDoublesTick(dt, this.tick);
  }
}
