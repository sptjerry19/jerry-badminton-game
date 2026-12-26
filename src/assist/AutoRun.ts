import { COURT } from '../court/CourtGeometry';
import { config } from '../game/GameConfig';
import type { PlayerController } from '../player/PlayerController';
import type { ShuttleController } from '../shuttle/ShuttleController';
import { predictLanding, simulateUntil } from '../shuttle/ShuttlePhysics';

/** Seconds between two looks at the flight; it only bends at the net or when the server corrects it. */
const RETHINK = 0.05;

/** Move assist (C09): walks one player to where the incoming shuttle can be struck, and back to the middle afterwards. */
export class AutoRun {
  /** Seconds since the opponent struck. Own clock: online, the shuttle's flight age is not kept. */
  private seen = 0;
  private incoming = false;
  private look = 0;
  private readonly target = { x: 0, z: 0 };

  /** Forget the current flight, so that the next one gets its full reaction time. */
  reset(): void { this.incoming = false; this.seen = this.look = 0; }

  /** Write the wanted court direction, of length 0 to 1, into `out`. Call exactly once per tick. */
  step(dt: number, player: PlayerController, shuttle: ShuttleController, out: { x: number; z: number }): void {
    const a = config.assist, m = player.side === 'near' ? 1 : -1;
    const incoming = shuttle.inPlay && !shuttle.held && shuttle.lastHitter !== null && shuttle.lastHitter !== player.side;
    if (incoming && !this.incoming) this.seen = this.look = 0;
    this.incoming = incoming;
    out.x = out.z = 0;
    if (incoming) {
      this.seen += dt; this.look -= dt;
      if (this.seen < a.reaction) return;
      if (this.look <= 0) { this.look = RETHINK; this.plan(player, shuttle, m); }
    } else { this.target.x = 0; this.target.z = m * a.baseZ; }
    const dx = this.target.x - player.pos.x, dz = this.target.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d <= a.stopRadius) return;
    const speed = Math.min(1, d / a.slowRadius) / d;
    out.x = dx * speed; out.z = dz * speed;
  }

  private plan({ side, motion }: PlayerController, shuttle: ShuttleController, m: 1 | -1): void {
    const a = config.assist, land = predictLanding(shuttle.state, config.shuttle)?.pos;
    // Short of the net, or clearly out: leave it and wait in the middle.
    if (!land || land.z * m <= 0 || land.z * m > COURT.halfLength + a.outMargin || Math.abs(land.x) > COURT.singlesHalfWidth + a.outMargin) {
      this.target.x = 0; this.target.z = m * a.baseZ; return;
    }
    let { x, z } = land;
    // A flat shuttle is met before it lands; the strings only help near the landing point, so stay close to it.
    const cork = simulateUntil(shuttle.state, config.shuttle, (p, v) => (side === 'near' ? p.z > 0 : p.z < 0) && v.y < 0 && p.y <= a.contactY, 3)?.pos;
    if (cork) {
      const dx = cork.x - x, dz = cork.z - z, share = Math.min(1, a.maxShift / Math.max(1e-6, Math.hypot(dx, dz)));
      x += dx * share; z += dz * share;
    }
    this.target.x = x - m * motion.hand * a.standX; this.target.z = z + m * a.standZ;
  }
}
