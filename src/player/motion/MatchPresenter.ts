import { Vector3 } from 'three';
import { config } from '../../game/GameConfig';
import { other, type Side } from '../../game/types';
import { integrateShuttle, type ShuttleState } from '../../shuttle/ShuttlePhysics';
import type { SimulationFigure } from '../../simulation/SimulationFigure';
import type { PlayerController } from '../PlayerController';
import { presentFigure, type Aids } from './Presentation';

/** What of the shuttle a picture of the players needs; the match's own shuttle has all of it. */
export interface SeenShuttle { readonly state: ShuttleState; readonly inPlay: boolean; readonly held: boolean; readonly lastHitter: Side | null }
export interface Expected { seconds: number; height: number; right: number; forward: number }

/** Seconds looked ahead and between two looks, and how near to the best place (metres) a shuttle has to pass to be worth raising the racket. */
const expect = { ahead: .62, step: 1 / 60, every: 1 / 20, reach: 1.15, follow: .3, best: { right: .38, forward: .3, height: 1.4 }, high: .45 };
const sim: ShuttleState = { pos: new Vector3(), vel: new Vector3() };

/** Where and when the shuttle passes best for this player, if it comes to them at all. A look ahead only: it changes nothing. */
export function expectShuttle(shuttle: SeenShuttle, pl: PlayerController): Expected | null {
  if (!shuttle.inPlay || shuttle.held || shuttle.lastHitter !== other(pl.side)) return null;
  sim.pos.copy(shuttle.state.pos); sim.vel.copy(shuttle.state.vel);
  const c = Math.cos(pl.facingYaw), s = Math.sin(pl.facingYaw), hand = pl.motion.hand, { best } = expect;
  let least = expect.reach, found: Expected | null = null;
  for (let t = 0; t <= expect.ahead; t += expect.step) {
    const run = Math.min(t, expect.follow), x = sim.pos.x - pl.pos.x - pl.vel.x * run, z = sim.pos.z - pl.pos.z - pl.vel.z * run, height = sim.pos.y - (pl.grounded ? 0 : pl.pos.y);
    if (sim.pos.y < .08) break;
    const right = (c * x - s * z) * hand, forward = -(s * x + c * z), off = Math.hypot(Math.abs(right) - best.right, forward - best.forward, (height - best.height) * expect.high, Math.max(0, .5 - height));
    if (off < least) { least = off; found = { seconds: t, height, right, forward }; }
    integrateShuttle(sim, config.shuttle, expect.step);
  }
  return found;
}

/** Draws the players of a match or of a replay. It reads the game after its ticks and hands nothing back. */
export class MatchPresenter {
  private readonly next = new Map<PlayerController, { at: number; seen: Expected | null }>();
  private clock = 0; private readonly aids: Aids = {};

  /** One picture, `dt` seconds of the match after the last; the roots already stand where they are shown. `drawn` is the shuttle in this picture. */
  frame(seats: Iterable<readonly [PlayerController, SimulationFigure | undefined]>, shuttle: SeenShuttle, drawn: Vector3, dt: number): void {
    this.clock += dt;
    for (const [pl, figure] of seats) {
      if (!figure) continue;
      let e = this.next.get(pl); if (!e) this.next.set(pl, e = { at: -1, seen: null });
      if (this.clock - e.at >= expect.every || shuttle.lastHitter !== other(pl.side)) { e.at = this.clock; e.seen = expectShuttle(shuttle, pl); }
      else if (e.seen) { e.seen.seconds -= dt; if (e.seen.seconds < 0) e.seen = null; }
      this.aids.look = shuttle.inPlay || shuttle.held ? drawn : null; this.aids.incoming = e.seen; this.aids.struck = shuttle.lastHitter === pl.side;
      presentFigure(figure, pl, dt, this.aids);
    }
  }
}
