import { config } from '../game/GameConfig';
import { other, type PlayerIntent, type Side } from '../game/types';
import type { PlayerController } from '../player/PlayerController';
import { reactionPose } from '../player/poses/Reactions';
import type { BodyCapsule, ShuttleController } from '../shuttle/ShuttleController';
import { predictLanding } from '../shuttle/ShuttlePhysics';
import type { SimulationFigure } from './SimulationFigure';

export interface FigureStep {
  dt: number;
  time: number;
  reactionTime: number;
  rallyWinner: Side | null;
  server: Side | null;
  waiting: boolean;
  bot: boolean;
  assist: boolean;
  aimHeight?: -1 | 0 | 1;
  shuttle: ShuttleController;
  bodies: BodyCapsule[];
  /** Seconds since the last strike when `shuttle` cannot tell. */
  flightAge?: number;
  /** Presentation observer after the action and its swing transition are committed. */
  onGroundAction?(): void;
}

/** Retain movement/aim while dropping all swing inputs during service or point reset. */
export function zeroSwing(i: PlayerIntent): PlayerIntent {
  return {
    ...i, powerPressed: false, powerReleased: false, powerHeld: false,
    softPressed: false, softReleased: false, softHeld: false, smashPressed: false,
  };
}

/** Apply one authoritative player, racket pose and body-capsule tick without any renderer. */
export function advanceSimulationFigure(
  pl: PlayerController, f: SimulationFigure, i: PlayerIntent, frame: FigureStep,
): void {
  const { dt, server, waiting, bot, shuttle } = frame;
  f.prev.copy(pl.pos);
  f.yaw = pl.facingYaw;
  const dive = pl.lungeDive;
  // Sample the live trajectory on the Q edge, independent of the optional HUD marker.
  const target = (!bot || i.sprint) && i.lungePressed && dive.state === 'none' && shuttle.inPlay &&
    !shuttle.held && shuttle.lastHitter === other(pl.side) ? predictLanding(shuttle.state, config.shuttle) : null;
  // Keep the toss and service stroke together. Before the toss Q can still be practised.
  if (server === pl.side && f.serve.state !== 'holding') i.lungePressed = false;
  f.swing.update(dt, server !== null || waiting ? zeroSwing(i) : i, shuttle, {
    bot, assist: frame.assist, inputBuffer: server === null && !waiting,
    receiveAssist: !bot && server === null && !waiting, aimHeight: bot ? undefined : frame.aimHeight,
  });
  pl.step(dt, i, target && target.pos.z * (pl.side === 'near' ? 1 : -1) > 0 ? target : null, bot);
  poseSimulationFigure(pl, f, i, frame);
}

/** The second half of a tick: pose an already moved player. Online play moves the players by other means. */
export function poseSimulationFigure(pl: PlayerController, f: SimulationFigure, i: PlayerIntent, frame: FigureStep): void {
  const { dt, server, waiting, shuttle } = frame, dive = pl.lungeDive;
  // Racket sampling must see the fixed-tick transform, never a rendered interpolation.
  f.root.position.copy(pl.pos);
  f.root.rotation.y = pl.facingYaw;
  pl.localVelocity(f.local);
  f.local.x *= pl.motion.hand;
  const speed = Math.hypot(f.local.x, f.local.z), action = pl.lungeDive.state;
  const diving = action === 'dive' || action === 'down' || action === 'getUp';
  if (action !== f.action) {
    f.action = action;
    if (action === 'dive') {
      if (server === null && shuttle.inPlay && shuttle.lastHitter === other(pl.side)) f.swing.startDive(i);
      else f.swing.reset();
    }
    if (action === 'lunge' || action === 'dive') frame.onGroundAction?.();
  }
  if (pl.grounded && action === 'none') f.distance += Math.hypot(pl.pos.x - f.prev.x, pl.pos.z - f.prev.z);
  const ctx = {
    motion: pl.motion,
    localVel: f.local, speed, grounded: pl.grounded, vy: pl.vel.y, landingT: pl.timeSinceLanding, time: frame.time,
    heightAboveCourt: pl.pos.y, hasPlanarInput: i.moveX !== 0 || i.moveY !== 0,
    receiveT: shuttle.lastHitter === other(pl.side) ? frame.flightAge ?? shuttle.flightAge : undefined,
    jumpLoad: pl.jump.load, overheadPhase: f.swing.overheadPhase,
    courtPosition: pl.pos, courtYaw: pl.facingYaw, courtBounds: pl.bounds,
    lunge: action, distance: f.distance, actionT: dive.elapsed, diveDuration: dive.duration, diveSetback: dive.setback,
  };
  f.mood = waiting && frame.rallyWinner !== null ? (frame.rallyWinner === pl.side ? 'celebrate' : 'sad') : null;
  f.tossing = f.mood === null && !diving && f.swing.state === 'ready' && server === pl.side && action === 'none' && (f.serve.state === 'holding' || f.serve.state === 'tossed');
  f.swing.guide(shuttle);
  f.animation.update(dt, ctx, diving ? null : waiting && frame.rallyWinner !== null
    ? out => reactionPose(frame.rallyWinner === pl.side ? 'celebrate' : 'sad', frame.reactionTime, out)
    : f.swing.state !== 'ready' ? out => f.swing.upperPose(out) ?? out
    : server === pl.side && action === 'none' && (f.serve.state === 'holding' || f.serve.state === 'tossed')
      ? out => f.serve.preparation(out) : null);
  if (!waiting && !(server === pl.side && shuttle.lastHitter === null)) f.body.capsules(pl, frame.bodies);
  else f.body.reset();
}

/** Take a body and figure out of whatever they were shown doing, so that the simulation can use them again. */
export function restFigure(p: PlayerController, f: SimulationFigure): void {
  f.swing.reset(); f.serve.reset(); f.body.reset(); f.action = 'none';
  p.restrictTo(null); p.lungeDive.cancel(); p.vel.set(0, 0, 0); p.pos.y = 0; p.grounded = true;
  p.jump.phase = 'grounded'; p.jump.jumped = false; p.swingSpeedMul = 1; p.stamina.reset();
}
