import type { Group } from 'three';
import { BotBrain } from '../ai/BotBrain';
import { BotPerception } from '../ai/BotPerception';
import { botStyle, coarseReaction, difficultyParams, type BotStrength } from '../ai/Difficulty';
import { config, type Difficulty } from '../game/GameConfig';
import { GameEvents } from '../game/GameEvents';
import { emptyIntent, other, type PlayerIntent, type Side } from '../game/types';
import type { MatchRoster } from '../game/MatchRoster';
import { mulberry32 } from '../core/rng';
import { MatchFlow } from '../match/MatchFlow';
import { MatchRules } from '../match/MatchRules';
import { RallyReferee } from '../match/RallyReferee';
import { PlayerController } from '../player/PlayerController';
import { motionStyles } from '../player/MotionStyle';
import { ShuttleController, type BodyCapsule } from '../shuttle/ShuttleController';
import { advanceSimulationFigure } from './AdvanceFigure';
import { stepMatchTick } from './MatchTick';
import { registerSinglesHit, setupSinglesServe, singlesBotIntent } from './SinglesLifecycle';
import { createSimulationFigure, type SimulationFigure } from './SimulationFigure';

export interface HeadlessSinglesOptions {
  readonly seed: number;
  readonly points: 11 | 21;
  /** Of the far bot; 'easy' also gives people its aim assist. */
  readonly difficulty: Difficulty;
  /** Strength of the bot on a side, without any effect on the help people get. Near is 'normal' and far is `difficulty` when absent. */
  readonly bots?: Partial<Record<Side, BotStrength>>;
  readonly roster?: MatchRoster;
  /** Generate both sides locally, including the local seat. */
  readonly autopilot?: boolean;
  /** Private replay observers can compare or substitute the already-generated intent. */
  readonly onBotIntent?: (side: Side, serving: boolean, intent: PlayerIntent) => PlayerIntent;
  readonly onRandomDraw?: (value: number) => void;
}
export interface SinglesInputs {
  readonly near?: PlayerIntent;
  readonly far?: PlayerIntent;
  readonly aimHeight?: -1 | 0 | 1;
}

/** An actual headless singles match; the caller owns time and the input transport. */
export class HeadlessSingles {
  readonly events = new GameEvents();
  readonly shuttle = new ShuttleController(this.events);
  readonly players = { near: new PlayerController('kai', 'near'), far: new PlayerController('mai', 'far') };
  readonly figures = {} as Record<Side, SimulationFigure>;
  readonly flow: MatchFlow;
  private readonly rng: () => number;
  private readonly strength: Readonly<Record<Side, BotStrength>>;
  private readonly sense: Record<Side, BotPerception>;
  private readonly brains: Record<Side, BotBrain>;
  private readonly bodies: BodyCapsule[] = [];
  time = 0;
  reactionTime = 0;
  stage: 'main' | 'play' | 'result' = 'main';

  private constructor(private readonly options: HeadlessSinglesOptions) {
    if (options.roster && options.roster.seats.length !== 2) throw new Error('HeadlessSingles requires two seats');
    const seeded = mulberry32(options.seed);
    this.rng = () => { const v = seeded(); options.onRandomDraw?.(v); return v; };
    this.flow = new MatchFlow(new MatchRules(options.points), new RallyReferee(), this.events, options.roster);
    this.players.near.pos.set(0, 0, 3); this.players.far.pos.set(0, 0, -3);
    this.strength = { near: options.bots?.near ?? 'normal', far: options.bots?.far ?? options.difficulty };
    const sense = (side: Side) => new BotPerception(difficultyParams(this.strength[side]), this.rng, coarseReaction(this.strength[side]));
    this.sense = { near: sense('near'), far: sense('far') };
    this.brains = { near: this.brain('near'), far: this.brain('far') };
    this.events.on('serveReady', () => setupSinglesServe(this.context(), () => {
      this.brains.far = this.brain('far'); this.brains.near = this.brain('near');
    }, () => {}));
    this.events.on('shuttleHit', (e) => {
      const local = this.controlSide();
      if (local && e.owner === other(local)) this.figures[local]?.swing.clearBufferedStroke();
      registerSinglesHit(this.context(), e);
      this.sense.near.onShuttleHit(this.shuttle.state, this.time); this.sense.far.onShuttleHit(this.shuttle.state, this.time);
    });
    this.events.on('shuttleNet', () => this.flow.onNet());
    this.events.on('shuttleUnderNet', e => this.flow.onUnderNet(e.pos, e.lastHitter));
    this.events.on('shuttleLanded', (e) => {
      const side = this.controlSide(); if (side) this.figures[side]?.swing.clearBufferedStroke();
      this.flow.onLanded(e.pos, e.lastHitter);
    });
    this.events.on('shuttleBody', (e) => this.flow.onBody(e.owner));
    this.events.on('shuttleOutOfHall', () => this.flow.onOutOfHall());
    this.events.on('rallyEnded', () => { this.reactionTime = 0; });
    this.events.on('gameOver', () => { this.stage = 'result'; this.flow.paused = true; });
  }

  /** Create both actual kinematic figures without mounting them in a scene. */
  static async create(template: Group, options: HeadlessSinglesOptions, farTemplate = template): Promise<HeadlessSingles> {
    const match = new HeadlessSingles(options);
    for (const side of ['near','far'] as const) {
      const player = match.players[side];
      player.motion = motionStyles[options.roster?.seatsOnSide(side)[0]?.characterId ?? player.id];
    }
    [match.figures.near, match.figures.far] = await Promise.all([
      createSimulationFigure(template, match.players.near, match.shuttle, match.events, match.rng),
      createSimulationFigure(farTemplate, match.players.far, match.shuttle, match.events, match.rng, { Jacket: 0xff6824 }),
    ]);
    return match;
  }
  private brain(side: Side): BotBrain { return new BotBrain(this.strength[side], this.rng, { rallyAssist: botStyle(this.strength[side]) === 'normal' }); }
  private context() {
    return { flow: this.flow, shuttle: this.shuttle, player: (s: Side) => this.players[s], figure: (s: Side) => this.figures[s] };
  }
  private controlSide(): Side | null {
    const r = this.options.roster;
    return r ? (r.localControllerSeatId && r.seat(r.localControllerSeatId)?.side) || null : 'near';
  }

  /** Enter the first real service; construction alone does not generate a point or tick. */
  start(): void {
    if (this.stage !== 'main') throw new Error('HeadlessSingles can only start once');
    this.stage = 'play'; this.flow.paused = false; this.flow.beginServe(); this.events.flush();
  }

  /** Play one fixed tick; supplied remote or local commands use the same PlayerIntent. */
  step(dt: number, input: SinglesInputs = {}): void {
    if (this.stage !== 'play') return;
    const local = this.controlSide();
    const clone = (i: PlayerIntent): PlayerIntent => ({ ...i, aim: i.aim.clone() });
    const manual = (side: Side): PlayerIntent => {
      const i = input[side];
      return i ? clone(i) : { ...emptyIntent(), facingYaw: this.players[side].facingYaw };
    };
    const usesBot = (side: Side): boolean => this.options.autopilot === true
      || (!this.options.roster ? side !== local : this.options.roster.seatsOnSide(side)[0]?.inputSource === 'bot');
    this.time += dt;
    stepMatchTick(dt, {
      flow: this.flow, events: this.events, shuttle: this.shuttle, bodies: this.bodies,
      near: { player: this.players.near, figure: this.figures.near }, far: { player: this.players.far, figure: this.figures.far },
      controlSide: () => local, autopilot: this.options.autopilot === true,
      buildIntent: () => local ? manual(local) : emptyIntent(),
      usesBot,
      bot: (dt, side, serving) => {
        const i = singlesBotIntent(this.context(), this.brains[side], this.sense[side], dt, side, serving);
        return this.options.onBotIntent?.(side, serving, i) ?? i;
      },
      availableIntent: (side) => input[side] ? manual(side) : undefined,
      constrainServeAim: (i) => {
        const b = this.flow.rules.receiverBox(), m = config.serve.targetInset;
        const clamp = (v: number, a: number, c: number) => Math.min(c, Math.max(v, a));
        i.aim.set(clamp(i.aim.x, b.minX + m, b.maxX - m), 0, clamp(i.aim.z, b.minZ + m, b.maxZ - m));
      },
      advanceFigure: (player, figure, intent, dt, server, waiting) => {
        const bot = usesBot(player.side);
        advanceSimulationFigure(player, figure, intent, {
          dt, time: this.time, reactionTime: this.reactionTime, rallyWinner: this.flow.lastResult?.winner ?? null,
          server, waiting, bot, assist: !bot && this.options.difficulty === 'easy' || Boolean(bot && intent.preferredShot),
          aimHeight: bot ? undefined : input.aimHeight, shuttle: this.shuttle, bodies: this.bodies,
        });
      },
      afterPhysics: () => { this.reactionTime += dt; },
    });
  }
}
