import type { GameEvents } from '../game/GameEvents';
import { emptyIntent, type PlayerIntent, type Side } from '../game/types';
import type { MatchFlow } from '../match/MatchFlow';
import type { PlayerController } from '../player/PlayerController';
import type { BodyCapsule, ShuttleController } from '../shuttle/ShuttleController';
import type { SimulationFigure } from './SimulationFigure';
import { zeroSwing } from './AdvanceFigure';

interface MatchTickSide {
  readonly player: PlayerController;
  readonly figure: SimulationFigure;
}

export interface PracticeTick {
  update(dt: number): void;
  isServing(): boolean;
  resetServe(): void;
  /** A lesson that plays against a live far side; plain practice leaves that court empty. */
  hasRival?(): boolean;
}

/** A fixed tick's dependencies; adapters provide inputs and presentation callbacks only. */
export interface MatchTick {
  readonly flow: MatchFlow;
  readonly events: GameEvents;
  readonly shuttle: ShuttleController;
  readonly bodies: BodyCapsule[];
  readonly near: MatchTickSide;
  readonly far?: MatchTickSide;
  readonly practice?: PracticeTick;
  readonly autopilot: boolean;
  controlSide(): Side | null;
  buildIntent(dt: number): PlayerIntent;
  usesBot(side: Side): boolean;
  availableIntent?(side: Side): PlayerIntent | undefined;
  bot(dt: number, side: Side, serving: boolean): PlayerIntent;
  constrainServeAim(intent: PlayerIntent): void;
  advanceFigure(player: PlayerController, figure: SimulationFigure, intent: PlayerIntent,
    dt: number, server: Side | null, waiting: boolean): void;
  afterPhysics(near: PlayerIntent, far: PlayerIntent, local: Side | null): void;
}

/** Perform one authoritative step; caller owns time supply, pausing and frame-rate policy. */
export function stepMatchTick(dt: number, x: MatchTick): void {
  const { flow, events, shuttle, bodies, near, far, practice } = x;
  if (!practice) {
    flow.update(dt / Math.max(0.01, flow.requestTimeScale()));
    events.flush(); // Reset service before sampling input for the next point.
    if (flow.state === 'gameOver') { events.flush(); return; }
  } else practice.update(dt);
  const serving = !practice && flow.state === 'serving';
  const practiceServe = practice?.isServing() && near.figure.serve.state !== 'done';
  const waiting = !practice && (flow.state === 'interval' || flow.state === 'pointEnd');
  const farLive = !practice || Boolean(practice.hasRival?.());
  const human = x.buildIntent(dt), allowAI = x.autopilot && !practice, local = x.controlSide();
  const intentFor = (side: Side): PlayerIntent => {
    if (waiting || (!farLive && side === 'far')) return emptyIntent();
    if (side === local && !allowAI) return human;
    if (x.usesBot(side) || allowAI) return x.bot(dt, side, serving && flow.rules.server === side);
    return x.availableIntent?.(side) ?? { ...emptyIntent(), facingYaw: side === 'near' ? 0 : Math.PI };
  };
  const ni = intentFor('near'), fi = intentFor('far');
  if (waiting && far) { ni.facingYaw = near.player.facingYaw; fi.facingYaw = far.player.facingYaw; }
  const server = serving ? flow.rules.server : practiceServe ? 'near' : null;
  const humanServer = server !== null && server === local && !allowAI;
  if (humanServer) {
    x.constrainServeAim(human);
    (server === 'near' ? near : far)?.figure.serve.copyLockedAim(human.aim);
  }
  if (server) {
    const side = server === 'near' ? near : far, i = server === 'near' ? ni : fi;
    const result = side?.figure.serve.update(dt, side.player.lungeDive.state === 'none' ? i : zeroSwing(i), humanServer);
    if (result === 'miss' || result === 'reserve') {
      if (practice) practice.resetServe();
      else flow.onServeOutcome(result === 'miss' ? 'fault' : 'reserve');
    } else if (result === 'served' && !practice) flow.onServeOutcome('served');
  }
  bodies.length = 0;
  x.advanceFigure(near.player, near.figure, ni, dt, server, waiting);
  if (farLive && far) x.advanceFigure(far.player, far.figure, fi, dt, server, waiting);
  near.figure.swing.resolveContact(shuttle);
  if (farLive) far?.figure.swing.resolveContact(shuttle);
  shuttle.step(dt, bodies);
  x.afterPhysics(ni, fi, local);
  events.flush();
}
