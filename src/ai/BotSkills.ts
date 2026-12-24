import { Vector3 } from 'three';
import { COURT, inDoubles, inSingles } from '../court/CourtGeometry';
import { config } from '../game/GameConfig';
import type { Side } from '../game/types';
import type { PlayerController } from '../player/PlayerController';
import { integrateShuttle, predictLanding, type ShuttleState } from '../shuttle/ShuttlePhysics';

/** A high cork a player can get under in time. */
export interface SmashSpot { mode: 'ground' | 'air'; pos: Vector3; stand: Vector3; t: number }

/** Seconds from asking for a jump until its highest point. */
const jumpLead = (): number => config.jump.startup + Math.sqrt(2 * config.jump.height / config.jump.gravity);

/**
 * Where to stand to smash this falling cork, or null when it is too deep, too low or too far away.
 * `standFor` turns a contact point into the feet position of an overhead stroke.
 */
export function smashSpot(shuttle: ShuttleState, self: PlayerController, mode: SmashSpot['mode'], speed: number,
  standFor: (contact: Vector3) => Vector3): SmashSpot | null {
  const tune = config.bot.attack, height = mode === 'air' ? tune.airContactY : tune.groundContactY;
  const sim = { pos: shuttle.pos.clone(), vel: shuttle.vel.clone() }, step = config.physics.fixedDt;
  for (let t = step; t <= tune.maxLeadSeconds; t += step) {
    integrateShuttle(sim, config.shuttle, step);
    if (sim.vel.y >= 0 || sim.pos.y > height) continue;
    const { pos } = sim, landing = predictLanding(sim, config.shuttle)?.pos;
    // It was already below the contact height, so there is nothing to smash.
    if (pos.y < height - tune.heightBand || (self.side === 'near' ? pos.z <= 0 : pos.z >= 0)) return null;
    if (Math.abs(pos.z) < tune.minDepth || Math.abs(pos.z) > tune.maxDepth || !landing) return null;
    const stand = standFor(pos);
    if (Math.hypot(landing.x - stand.x, landing.z - stand.z) > config.swing.receiveLandingRadius - tune.circleMargin) return null;
    const lead = mode === 'air' ? jumpLead() : config.swing.powerDuration * config.swing.idealPhase;
    const run = Math.hypot(stand.x - self.pos.x, stand.z - self.pos.z);
    return run <= speed * Math.max(0, t - lead - tune.settleSeconds) + tune.standSlack ? { mode, pos: pos.clone(), stand, t } : null;
  }
  return null;
}

/** Landing point of a cork that only a dive started now can still reach; null while it is too early, too far or going out. */
export function diveSpot(shuttle: ShuttleState, self: PlayerController, side: Side, doubles: boolean): { pos: Vector3; t: number } | null {
  const tune = config.bot.rescue, landing = predictLanding(shuttle, config.shuttle);
  if (!landing || landing.t > tune.latestSeconds || landing.t < config.dive.duration * 0.6) return null;
  const { x, z } = landing.pos, run = Math.hypot(x - self.pos.x, z - self.pos.z);
  if (!(doubles ? inDoubles : inSingles)(x, z, side, tune.lineMargin)) return null;
  const reach = tune.armReach + config.dive.distance * Math.min(1, (landing.t - 0.025) / config.dive.duration);
  return run >= tune.minRun && run <= reach ? landing : null;
}

/** Open corner for a smash: away from the opponent, with a little spread so it cannot be read. */
export function smashTarget(opponent: Vector3, side: Side, rng: () => number): Vector3 {
  const tune = config.bot.attack, sign = side === 'near' ? -1 : 1;
  const lane = opponent.x >= 0 ? -1 : 1;
  return new Vector3(lane * Math.min(COURT.singlesHalfWidth - 0.2, tune.lateralMin + (tune.lateralMax - tune.lateralMin) * rng()), 0,
    sign * (tune.depthMin + (tune.depthMax - tune.depthMin) * rng()));
}
