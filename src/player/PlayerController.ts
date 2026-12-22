import * as THREE from 'three';
import { config } from '../game/GameConfig';
import { COURT, type Box } from '../court/CourtGeometry';
import type { PlayerId, PlayerIntent, SeatId, Side } from '../game/types';
import { clamp } from '../core/math';
import { computeWishDir, stepFacing, stepHorizontalVelocity } from './Movement';
import { JumpController } from './JumpController';
import { Stamina } from './Stamina';
import { LungeDive } from './LungeDive';
import { neutralMotion } from './MotionStyle';

const SPRINT_RESUME = 10;
const _wish = new THREE.Vector3();
const _dir = new THREE.Vector3();

/** One player's body: strafe movement, jump, stamina, lunge/dive. Shared by Kai and the bot. */
export class PlayerController {
  /** Bound to the selected avatar when a match figure is installed. */
  motion = neutralMotion;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  facingYaw = 0;
  grounded = true;
  readonly stamina = new Stamina();
  readonly lungeDive = new LungeDive();
  readonly jump = new JumpController();
  /** Written by SwingSystem: scales target speed while swinging. */
  swingSpeedMul = 1;
  sprinting = false;
  /** Sprint stays off after running dry until Shift is released or stamina recovers. */
  sprintExhausted = false;
  landedThisStep = false;
  landingImpact = 0;
  timeSinceLanding = Infinity;
  /** Walkable box; override with restrictTo() while serving/receiving. */
  private readonly _bounds: Box = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  private restricted: Box | null = null;

  /** Doubles names the seat so contacts can be told apart within a side; singles leaves it unset. */
  constructor(readonly id: PlayerId, readonly side: Side, public seatId?: SeatId) {
    this.facingYaw = side === 'near' ? 0 : Math.PI;
  }

  get airborne(): boolean { return !this.grounded; }

  /** Current walkable box, computed from the side and config each time. */
  get bounds(): Box {
    const b = this._bounds;
    if (this.restricted) { Object.assign(b, this.restricted); return b; }
    const m = config.movement;
    const w = COURT.singlesHalfWidth + m.sideLimit;
    b.minX = -w; b.maxX = w;
    const back = COURT.halfLength + m.backLimit;
    if (this.side === 'near') { b.minZ = m.netGap; b.maxZ = back; } else { b.minZ = -back; b.maxZ = -m.netGap; }
    return b;
  }

  restrictTo(box: Box | null): void { this.restricted = box ? { ...box } : null; }

  /** Velocity in the body frame (right +x, up +y, forward −z), for choosing step animations. */
  localVelocity(out: THREE.Vector3): THREE.Vector3 {
    const s = Math.sin(this.facingYaw), c = Math.cos(this.facingYaw);
    const fwd = -s * this.vel.x - c * this.vel.z;
    const right = c * this.vel.x - s * this.vel.z;
    return out.set(right, this.vel.y, -fwd);
  }

  step(dt: number, intent: PlayerIntent, diveTarget: { pos: THREE.Vector3; t: number } | null = null, isBot = false): void {
    const m = config.movement;
    this.stamina.update(dt);

    let dash = this.lungeDive.update(dt);
    computeWishDir(intent.moveX, intent.moveY, intent.facingYaw, _wish);
    const moving = _wish.lengthSq() > 1e-6;

    // Lunge / dive start (grounded and free only); the dash begins on this very step.
    if (intent.lungePressed && this.grounded && !dash.locked) {
      const kind = isBot && !(intent.sprint && moving) ? 'lunge' : 'dive';
      if (this.stamina.spend(config.stamina[kind])) {
        if (diveTarget) _dir.subVectors(diveTarget.pos, this.pos);
        else if (moving) _dir.copy(_wish);
        else _dir.set(-Math.sin(intent.facingYaw), 0, -Math.cos(intent.facingYaw));
        this.lungeDive.start(kind, _dir, diveTarget?.t, this.motion.hand);
        if (kind === 'dive') {
          // Initial vertical speed for a flight ending exactly at the down pose.
          this.vel.y = 0.5 * config.jump.gravity * this.lungeDive.duration;
          this.grounded = false;
          this.sprinting = false;
        }
        dash = this.lungeDive.update(dt);
      }
    }
    const locked = dash.locked;
    const diving = this.lungeDive.state === 'dive' || this.lungeDive.state === 'down';
    this.facingYaw = stepFacing(this.facingYaw, diving ? this.lungeDive.facingYaw : intent.facingYaw,
      dt, diving ? Math.max(m.turnSpeedDeg, 180 / this.lungeDive.duration) : m.turnSpeedDeg);

    // Jump
    const jo = this.jump.update(dt, { jumpPressed: intent.jumpPressed, grounded: this.grounded, canJump: !locked, vy: this.vel.y, y: this.pos.y });
    if (jo.takeoffVy !== null) { this.vel.y = jo.takeoffVy; this.grounded = false; }

    // Horizontal
    this.landedThisStep = false;
    if (!intent.sprint || this.stamina.value >= SPRINT_RESUME) this.sprintExhausted = false;
    if (this.grounded) this.sprinting = false; // airborne keeps the takeoff speed
    if (dash.vel) {
      this.vel.x = dash.vel.x; this.vel.z = dash.vel.z;
    } else if (locked) {
      stepHorizontalVelocity(this.vel, _wish.set(0, 0, 0), 0, this.grounded, dt, m);
    } else {
      let speed = m.walkSpeed;
      if (this.grounded) {
        if (intent.sprint && moving && !this.sprintExhausted) {
          if (this.stamina.drain(config.stamina.sprintPerSec, dt)) this.sprinting = true;
          else this.sprintExhausted = true;
        }
      }
      if (this.sprinting) speed = m.sprintSpeed;
      stepHorizontalVelocity(this.vel, _wish, speed * this.swingSpeedMul, this.grounded, dt, m);
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    if (this.lungeDive.state === 'down') this.vel.x = this.vel.z = 0;

    // Vertical: exact constant-gravity step.
    if (!this.grounded) {
      const g = config.jump.gravity;
      this.pos.y += this.vel.y * dt - 0.5 * g * dt * dt;
      this.vel.y -= g * dt;
      if (this.pos.y <= 1e-9) { this.landingImpact = Math.abs(this.vel.y); this.pos.y = 0; this.vel.y = 0; this.grounded = true; this.landedThisStep = true; this.timeSinceLanding = 0; this.sprinting = false; }
    }

    if (!this.landedThisStep) this.timeSinceLanding += dt;
    const b = this.bounds;
    const cx = clamp(this.pos.x, b.minX, b.maxX), cz = clamp(this.pos.z, b.minZ, b.maxZ);
    if (cx !== this.pos.x) { this.pos.x = cx; this.vel.x = 0; }
    if (cz !== this.pos.z) { this.pos.z = cz; this.vel.z = 0; }
  }
}
