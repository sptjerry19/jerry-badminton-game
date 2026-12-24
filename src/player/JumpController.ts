import { config } from '../game/GameConfig';

export const jumpVelocity = (gravity: number, height: number): number => Math.sqrt(2 * gravity * height);

export type JumpPhase = 'grounded' | 'startup' | 'airborne';

export interface JumpInput {
  jumpPressed: boolean; grounded: boolean; canJump: boolean;
  /** Current vertical velocity (used for landing impact). */
  vy?: number;
  /** Current feet height (used for measuring jump height). */
  y?: number;
}
export interface JumpOutput { takeoffVy: number | null; landed: boolean; landingImpact: number; startupProgress: number }

/** Jump startup, input buffer, coyote time, takeoff velocity and landing detection. */
export class JumpController {
  phase: JumpPhase = 'grounded';
  jumped = false;
  airTime = 0; takeoffY = 0; apexY = 0; lastJumpHeight = 0;
  private sinceJumpPress = Infinity;
  private sinceGrounded = 0;
  private startupT = 0;

  /** Normalized knee load during the existing takeoff delay. */
  get load(): number {
    return this.phase === 'startup' ? Math.min(1, this.startupT / config.jump.startup) : 0;
  }

  private takeoff(y: number): number {
    const c = config.jump;
    this.phase = 'airborne'; this.jumped = true; this.airTime = 0;
    this.takeoffY = y; this.apexY = y; this.sinceJumpPress = Infinity;
    return jumpVelocity(c.gravity, c.height);
  }

  update(dt: number, i: JumpInput): JumpOutput {
    const c = config.jump, y = i.y ?? 0;
    const out: JumpOutput = { takeoffVy: null, landed: false, landingImpact: 0, startupProgress: 0 };
    this.sinceJumpPress = i.jumpPressed ? 0 : this.sinceJumpPress + dt;
    this.sinceGrounded = i.grounded ? 0 : this.sinceGrounded + dt;
    const buffered = this.sinceJumpPress <= c.inputBuffer + 1e-9;

    if (this.phase === 'airborne') {
      this.airTime += dt;
      this.apexY = Math.max(this.apexY, y);
      if (i.grounded) {
        out.landed = true; out.landingImpact = Math.abs(i.vy ?? 0);
        this.lastJumpHeight = this.jumped ? this.apexY - this.takeoffY : 0;
        this.phase = 'grounded'; this.jumped = false;
      } else if (!this.jumped && buffered && i.canJump && this.sinceGrounded <= c.coyoteTime + 1e-9) {
        out.takeoffVy = this.takeoff(y); // coyote jump: walked off the ground
        return out;
      }
    }

    if (this.phase === 'grounded') {
      if (!i.grounded) {
        this.phase = 'airborne'; this.jumped = false; this.airTime = 0; this.takeoffY = y; this.apexY = y;
        if (buffered && i.canJump && this.sinceGrounded <= c.coyoteTime + 1e-9) out.takeoffVy = this.takeoff(y);
        return out;
      }
      if (buffered && i.canJump) {
        this.phase = 'startup'; this.startupT = dt; this.sinceJumpPress = Infinity;
      }
    } else if (this.phase === 'startup') {
      if (!i.grounded) { this.phase = 'airborne'; this.jumped = false; return out; }
      this.startupT += dt;
    }

    if (this.phase === 'startup') {
      out.startupProgress = Math.min(1, this.startupT / c.startup);
      if (this.startupT >= c.startup - 1e-9) {
        out.takeoffVy = this.takeoff(y);
        out.startupProgress = 1;
      }
    }
    return out;
  }
}
