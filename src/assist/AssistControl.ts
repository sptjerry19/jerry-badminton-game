import { COURT } from '../court/CourtGeometry';
import type { TouchPhase } from '../core/TouchInput';
import { config } from '../game/GameConfig';
import type { PlayerIntent } from '../game/types';
import type { PlayerController } from '../player/PlayerController';
import type { ShuttleController } from '../shuttle/ShuttleController';
import { AutoRun } from './AutoRun';

/** One of the two strokes of move assist. Left and right are as the player sees the court. */
export interface AssistOrder { stroke: 'drop' | 'clear'; side: 'left' | 'right' }

/** What the assist reads each tick. */
export interface AssistView {
  phase: TouchPhase;
  player: PlayerController;
  /** Online this is the own predicted shuttle. */
  shuttle: ShuttleController;
  /** A press before this is lost by the swing, so the order waits for it. */
  racketReady: boolean;
}

/** The order as shown on the HUD. */
export function orderLabel({ stroke, side }: AssistOrder, serving: boolean): string {
  const name = serving ? stroke === 'drop' ? 'Giao ngắn' : 'Giao dài' : stroke === 'drop' ? 'Bỏ nhỏ' : 'Phông';
  return `${name} ${side === 'left' ? 'trái' : 'phải'}`;
}

/**
 * Move assist (C09): the player only orders a drop or a clear, to the left or the right. This turns the order and the
 * automatic footwork into the same intent a keyboard gives, so simulation, prediction and server stay as they are.
 */
export class AssistControl {
  private readonly run = new AutoRun();
  private readonly dir = { x: 0, z: 0 };
  private given: AssistOrder | null = null;
  private pending: AssistOrder | null = null;
  /** Seconds the pending order has waited without a shuttle coming. */
  private early = 0;
  /** The last order sent; its target stays on court until the stroke is over. */
  private aimed: AssistOrder | null = null;
  /** A mouse or stick serves across the aim it points at; a swipe has none and goes wide. */
  private serveX: number | null = null;

  /** Give an order from outside the intent, such as a swipe. It is taken at the next `apply`. */
  order(o: AssistOrder): void { this.given = o; }

  /** Drop every order and forget the flight. */
  clear(): void { this.given = this.pending = this.aimed = null; this.early = 0; this.run.reset(); }

  /** Read the two stroke presses in `i` as orders, then overwrite it. Call once per tick; returns the order taken in this tick. */
  apply(dt: number, { phase, player, shuttle, racketReady }: AssistView, i: PlayerIntent): AssistOrder | null {
    const a = config.assist, m = player.side === 'near' ? 1 : -1;
    const swiped = this.given !== null;
    const taken: AssistOrder | null = i.cancel ? null : this.given ?? (i.powerPressed || i.softPressed
      ? { stroke: i.powerPressed ? 'clear' : 'drop', side: i.aim.x * m >= 0 ? 'right' : 'left' } : null);
    this.given = null;
    if (i.cancel) this.pending = this.aimed = null;
    if (taken) { this.pending = taken; this.early = 0; this.serveX = swiped ? null : i.aim.x; }

    i.sprint = i.jumpPressed = i.lungePressed = i.backHeld = i.smashPressed = false;
    i.powerHeld = i.powerPressed = i.powerReleased = i.softHeld = i.softPressed = i.softReleased = false;
    delete i.autoStroke; delete i.preferredShot;

    const incoming = phase === 'rally' && shuttle.inPlay && !shuttle.held && shuttle.lastHitter !== null && shuttle.lastHitter !== player.side;
    if (phase === 'serve') {
      if (this.pending) { i.powerPressed = true; this.aimed = this.pending; this.pending = null; }
    } else if (!incoming) {
      this.aimed = null; this.early += dt;
      if (this.early > a.earlySeconds || phase === 'inactive') this.pending = null;
    } else if (this.pending && racketReady) {
      i.softPressed = i.softReleased = i.autoStroke = true; this.aimed = this.pending; this.pending = null;
    }
    if (this.aimed) {
      const drop = this.aimed.stroke === 'drop', sign = this.aimed.side === 'right' ? m : -m, serve = phase === 'serve';
      // The service box clamps the wide target back inside.
      i.aim.set(serve ? this.serveX ?? sign * COURT.singlesHalfWidth : sign * a.aimX, 0,
        -m * (serve ? drop ? a.serveShortZ : a.serveLongZ : drop ? a.dropZ : a.clearZ));
    }

    i.facingYaw = m > 0 ? 0 : Math.PI;
    if (phase === 'rally') this.run.step(dt, player, shuttle, this.dir);
    else { this.run.reset(); this.dir.x = this.dir.z = 0; }
    // Facing the net, the court axes are the player's right and back, with the side's sign.
    i.moveX = this.dir.x * m; i.moveY = -this.dir.z * m;
    return taken;
  }
}
