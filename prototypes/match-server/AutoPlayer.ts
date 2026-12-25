import { Vector3 } from 'three';
import { mulberry32 } from '../../src/core/rng';
import { config } from '../../src/game/GameConfig';
import { other, type SeatId, type Side } from '../../src/game/types';
import type { NetClient } from '../../src/net/NetClient';
import { integrateShuttle } from '../../src/shuttle/ShuttlePhysics';

/** Plays one seat with only what its client knows. For tests and `?auto=1`; not a game bot. */
export class AutoPlayer {
  private readonly rng: () => number;
  private flight = '';
  private aim = { aimX: 0, aimZ: 0 };
  private smash = false;
  private struckAt = -Infinity;
  private waited = 0;

  /** `seat`: which of the pair this is, in doubles; it leaves the partner's shuttles alone. */
  constructor(private readonly client: NetClient, private readonly side: Side, seed: number, private readonly seat?: SeatId) { this.rng = mulberry32(seed); }

  /** Call once per local tick, before advance(). */
  think(): void {
    const c = this.client, s = c.latest;
    if (!s || s.winner) return;
    const sign = this.side === 'near' ? 1 : -1;
    if (s.phase === 'serving' && (this.seat ? s.serverSeat === this.seat : s.server === this.side)) {
      c.set({ moveX: 0, moveY: 0, aimX: 0, aimZ: -sign * (s.rally % 4 === 3 ? 2.6 : 6) });
      if (++this.waited % 90 === 0) c.press('powerPressed');
      return;
    }
    this.waited = 0;
    const { shuttle, player } = c;
    let target = new Vector3(this.seat ? this.seat === 's1' || this.seat === 's3' ? 1.5 : -1.5 : 0, 0, sign * 3.4), incoming = false;
    if (s.phase === 'rally' && shuttle.inPlay && shuttle.lastHitter === other(this.side) && (!this.seat || s.taker === this.seat)) {
      const flight = `${s.rally}/${s.events.at(-1)?.id ?? this.flight.split('/')[1]}`;
      if (flight !== this.flight) {
        this.flight = flight; this.struckAt = -Infinity; this.smash = this.rng() < 0.5;
        // Include tight drops at the legal aim margin to exercise net contacts.
        this.aim = { aimX: (this.rng() * 2 - 1) * 2.75, aimZ: -sign * (this.rng() < 0.35 ? config.camera.aimNetMargin : 4.6 + this.rng() * 2.3) };
      }
      const at = this.meet(sign);
      if (at) { target = at; incoming = true; }
    }
    const dx = target.x - player.pos.x, dz = target.z - player.pos.z, far = Math.hypot(dx, dz);
    const go = far > 0.06 ? Math.min(1, far * 4) / far : 0;
    c.set({ moveX: sign * dx * go, moveY: -sign * dz * go, yaw: sign > 0 ? 0 : Math.PI, buttons: far > 1 ? 1 : 0, ...this.aim });
    if (!incoming || far > 0.5 || c.tick - this.struckAt < 60) return;
    this.struckAt = c.tick;
    if (this.smash && shuttle.state.pos.y > 2.2) { c.press('jumpPressed'); c.press('smashPressed'); return; }
    const high = shuttle.state.pos.y > 1.6;
    c.press(high ? 'powerPressed' : 'softPressed'); c.press(high ? 'powerReleased' : 'softReleased');
  }

  /** Where to stand so the first reachable cork passes the racket side. */
  private meet(sign: number): Vector3 | null {
    const { shuttle, player } = this.client;
    const f = { pos: shuttle.state.pos.clone(), vel: shuttle.state.vel.clone() }, dt = config.physics.fixedDt;
    let last: Vector3 | null = null;
    for (let t = 0; t < 3 && f.pos.y > 0.3; t += dt) {
      if (f.pos.z * sign > 0.3 && f.pos.y < 1.45) {
        last = new Vector3(f.pos.x - sign * player.motion.hand * 0.47, 0, f.pos.z + sign * 0.5);
        if (last.distanceTo(player.pos) / config.movement.walkSpeed < t - 0.15) return last;
      }
      integrateShuttle(f, config.shuttle, dt);
    }
    return last;
  }
}
