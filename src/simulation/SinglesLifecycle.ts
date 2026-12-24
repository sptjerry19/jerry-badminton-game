import { Vector3 } from 'three';
import { COURT, type Box } from '../court/CourtGeometry';
import { config } from '../game/GameConfig';
import type { GameEventMap } from '../game/GameEvents';
import { other, type PlayerIntent, type Side } from '../game/types';
import type { BotBrain } from '../ai/BotBrain';
import type { BotPerception } from '../ai/BotPerception';
import type { MatchFlow } from '../match/MatchFlow';
import type { PlayerController } from '../player/PlayerController';
import type { ShuttleController } from '../shuttle/ShuttleController';
import type { SimulationFigure } from './SimulationFigure';

const mid = (a: number, b: number): number => (a + b) * 0.5;

interface SinglesPlayers {
  player(side: Side): PlayerController;
  figure(side: Side): SimulationFigure | undefined;
}
interface SinglesContext extends SinglesPlayers {
  readonly flow: MatchFlow;
  readonly shuttle: ShuttleController;
}

/** Place a player and reset swept history without replacing its controller. */
export function placeSinglesPlayer(pl: PlayerController, f: SimulationFigure | undefined, x: number, z: number): void {
  pl.pos.set(x, 0, z); pl.vel.set(0, 0, 0); pl.grounded = true;
  pl.timeSinceLanding = Infinity; pl.lungeDive.cancel();
  if (f) { f.prev.copy(pl.pos); f.yaw = pl.facingYaw; f.distance = 0; f.action = 'none'; f.body.reset(); f.animation.resetFeet(); }
}

/** Reset the real figure and service state in the same order in every runtime. */
export function setupSinglesServe(x: SinglesContext, resetBrains: () => void, onServerPlaced: (server: Side) => void): void {
  const r = x.flow.rules;
  const slots: [Side, Box][] = [[r.server, r.serverBox()], [other(r.server), r.receiverBox()]];
  for (const [side, box] of slots) {
    const pl = x.player(side), f = x.figure(side);
    pl.facingYaw = side === 'near' ? 0 : Math.PI; pl.restrictTo(box);
    placeSinglesPlayer(pl, f, mid(box.minX, box.maxX), mid(box.minZ, box.maxZ));
    f?.serve.reset(); f?.swing.reset();
  }
  resetBrains();
  const pl = x.player(r.server);
  onServerPlaced(r.server);
  x.shuttle.hold(pl.pos.clone().add(new Vector3(0, config.serve.tossHandY, 0)));
}

/** Register the hit in authoritative flow; the opening swing removes service restrictions. */
export function registerSinglesHit(x: SinglesContext, e: GameEventMap['shuttleHit']): void {
  const { flow } = x;
  if (flow.state === 'serving' && e.owner === flow.rules.server && (e.shot === 'serveLong' || e.shot === 'serveShort')) {
    flow.onServeOutcome('served'); x.player('near').restrictTo(null); x.player('far').restrictTo(null);
  }
  flow.onHit(e.owner, e.shot, e.speed, e.grade, e.errorMs);
}

/** Use the real bot adapter and the common serving target conventions. */
export function singlesBotIntent(x: SinglesContext, brain: BotBrain, sense: BotPerception, dt: number, side: Side, serving: boolean): PlayerIntent {
  const pl = x.player(side), opp = x.player(other(side));
  const shuttle = x.shuttle; sense.update(dt, shuttle.state, pl.pos);
  const i = brain.think(dt, { self: pl, opponentPos: opp.pos, shuttle: shuttle.state,
    shuttleInPlay: shuttle.inPlay, lastHitter: shuttle.lastHitter, serving, racketReady: x.figure(side)?.swing.state === 'ready' }, sense);
  if (serving) {
    const b = x.flow.rules.receiverBox(), z = side === 'near' ? -1 : 1;
    i.aim.set(mid(b.minX, b.maxX), 0, z * (i.softHeld || i.softPressed || i.softReleased ? COURT.shortService + 0.7 : COURT.halfLength - 0.55));
    i.facingYaw = side === 'near' ? 0 : Math.PI;
  }
  return i;
}
