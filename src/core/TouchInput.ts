import { COURT } from '../court/CourtGeometry';
import { clamp } from './math';
import { config } from '../game/GameConfig';
import { emptyIntent, type PlayerIntent, type Side } from '../game/types';

export type TouchAimMode = 'relative' | 'map';
export type TouchPhase = 'inactive' | 'waiting' | 'serve' | 'rally';
export type TouchRole = 'move' | 'aim' | 'hit' | 'attack' | 'defend' | 'drop' | 'jump' | 'smash' | 'save' | 'serve';
export interface TouchBounds { left: number; top: number; width: number; height: number }
export interface TouchFrame {
  phase: TouchPhase;
  session: number;
  side: Side;
  facingYaw: number;
  /** The authoritative aim, including any correction from the serve rules. */
  courtAim: { x: number; z: number };
  /** How far to either side the aim may go; the singles sideline unless doubles passes its own. */
  halfWidth?: number;
}
export interface TouchTuning {
  radius: number;
  deadZone: number;
  lateralPerPixel: number;
  depthPerPixel: number;
  netMargin: number;
}
export const touchDefaults: Readonly<TouchTuning> = {
  radius: 48, deadZone: 6, lateralPerPixel: .017, depthPerPixel: .024, netMargin: .5,
};
interface Contact {
  role: TouchRole;
  x: number;
  y: number;
  originX: number;
  originY: number;
  aiming?: boolean;
  /** Target when the finger landed; a stroke drag shifts it from there. */
  aimX: number;
  aimZ: number;
  map?: TouchBounds;
}
/** The profile's aim sensitivity as a multiplier; mouse and touch share the slider. */
const sensitivity = () => config.camera.sensitivity / config.camera.baseSensitivity;
const heldStroke = (role: TouchRole) => role === 'attack' || role === 'defend' || role === 'hit';
/** Dragging these buttons moves the aim dot. */
const aimsByDrag = (role: TouchRole) => role === 'hit' || role === 'smash';
const exclusiveStroke = (role: TouchRole) => heldStroke(role) || role === 'drop' || role === 'smash' || role === 'serve';

/** Pointer-independent touch state. An adapter owns DOM capture and chooses when to sample the fixed tick. */
export class TouchInput {
  private readonly contacts = new Map<number, Contact>();
  private readonly pressed = new Set<TouchRole>();
  private readonly released = new Set<TouchRole>();
  private phase: TouchPhase = 'inactive';
  private session = 0;
  private side: Side = 'near';
  private facingYaw = 0;
  private aimX = 0;
  private aimZ = -3;
  private halfWidth: number = COURT.singlesHalfWidth;
  private cancelActions = false;
  private aimDirty = false;

  constructor(private aimMode: TouchAimMode = 'relative', private readonly tuning: Readonly<TouchTuning> = touchDefaults) {}

  /** Switch the aiming experiment without treating old touches as new gestures. */
  setAimMode(mode: TouchAimMode): void {
    if (mode === this.aimMode) return;
    this.clear();
    this.aimMode = mode;
  }

  /** Update the side, phase and authoritative target prior to input dispatch/sampling. */
  sync(frame: TouchFrame): void {
    if (frame.session !== this.session || frame.side !== this.side || frame.phase === 'inactive') {
      if (this.contacts.size || this.pressed.size || this.released.size || this.phase !== 'inactive') this.clear();
    } else if (frame.phase !== this.phase) {
      for (const [id, contact] of this.contacts) {
        if (contact.role !== 'move' && contact.role !== 'aim') this.pointerCancel(id);
      }
      this.pressed.clear();
      this.released.clear();
      this.aimDirty = false;
    }
    this.session = frame.session;
    this.phase = frame.phase;
    this.side = frame.side;
    this.facingYaw = frame.facingYaw;
    this.halfWidth = frame.halfWidth ?? COURT.singlesHalfWidth;
    if (!this.aimDirty) {
      this.aimX = frame.courtAim.x;
      this.aimZ = frame.courtAim.z;
    }
  }

  /** Accept a fresh finger only if the appropriate role is vacant. */
  pointerDown(id: number, role: TouchRole, x: number, y: number, bounds?: TouchBounds): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(y) || this.phase === 'inactive' || this.contacts.has(id)) return false;
    if (role === 'serve' ? this.phase !== 'serve' : role !== 'move' && role !== 'aim' && this.phase !== 'rally') return false;
    for (const c of this.contacts.values()) {
      // A look finger may stay down while another one strikes; the stroke then owns the aim.
      if (role === 'aim' && aimsByDrag(c.role)) return false;
      if (c.role === role || (exclusiveStroke(role) && exclusiveStroke(c.role))) return false;
    }
    if (role === 'aim' && this.aimMode === 'map' &&
        (!bounds || !Number.isFinite(bounds.left + bounds.top + bounds.width + bounds.height) ||
        bounds.width <= 0 || bounds.height <= 0)) return false;
    const c = { role, x, y, originX: x, originY: y, aimX: this.aimX, aimZ: this.aimZ, map: bounds };
    this.contacts.set(id, c);
    if (role === 'aim' && this.aimMode === 'map') this.updateAim(c, x, y);
    if (heldStroke(role) || role === 'jump' || role === 'save') this.pressed.add(role);
    return true;
  }

  /** A moving pointer never changes its originally assigned role. */
  pointerMove(id: number, x: number, y: number): void {
    const c = this.contacts.get(id);
    if (!c || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (c.role === 'aim' && ![...this.contacts.values()].some(o => aimsByDrag(o.role))) this.updateAim(c, x, y);
    if (aimsByDrag(c.role)) {
      // A tap keeps the last target. A short thumb drag shifts it, starting from where it is
      // so neither the ring nor the camera jumps.
      const dx = x - c.originX, dy = y - c.originY;
      if (Math.hypot(dx, dy) > this.tuning.deadZone || c.aiming) {
        c.aiming = true;
        const sign = this.side === 'near' ? 1 : -1;
        const radius = (c.map ? clamp(c.map.height * .16, 44, 95) : 64) / sensitivity();
        this.aimX = clamp(c.aimX + sign * dx / radius * this.halfWidth, -this.halfWidth, this.halfWidth);
        const depth = Math.round((Math.abs(c.aimZ) - 3.3 * dy / radius) * 10) / 10;
        this.aimZ = -sign * clamp(depth, this.tuning.netMargin, COURT.halfLength);
        this.aimDirty = true;
      }
    }
    c.x = x;
    c.y = y;
  }

  /** Release once; a canceled finger has no match here and cannot trigger a stroke. */
  pointerUp(id: number): void {
    const c = this.contacts.get(id);
    if (!c) return;
    this.contacts.delete(id);
    if (heldStroke(c.role)) this.released.add(c.role);
    if (c.role === 'serve' || c.role === 'drop' || c.role === 'smash') this.pressed.add(c.role);
    if (c.role === 'drop') this.released.add(c.role);
  }

  /** Cancel the affected role, with no synthetic release and no disruption to other fingers. */
  pointerCancel(id: number): void {
    const c = this.contacts.get(id);
    if (!c) return;
    this.contacts.delete(id);
    this.pressed.delete(c.role);
    this.released.delete(c.role);
    if (heldStroke(c.role)) this.cancelActions = true;
  }

  /** Pause, orientation, focus and session loss cancel every contact and pending edge. */
  clear(): void {
    this.contacts.clear();
    this.pressed.clear();
    this.released.clear();
    this.cancelActions = true;
    this.aimDirty = false;
  }

  /** Return/consume exactly the same intent fields as desktop. Sample only once per physics tick. */
  sampleIntent(out: PlayerIntent = emptyIntent()): PlayerIntent {
    let stickX = 0, stickY = 0, powerHeld = false, softHeld = false;
    for (const c of this.contacts.values()) {
      if (c.role === 'attack' || c.role === 'hit') powerHeld = true;
      if (c.role === 'defend') softHeld = true;
      if (c.role !== 'move') continue;
      const dx = c.x - c.originX, dy = c.originY - c.y, distance = Math.hypot(dx, dy);
      if (distance > this.tuning.deadZone) {
        const magnitude = clamp((distance - this.tuning.deadZone) / (this.tuning.radius - this.tuning.deadZone), 0, 1);
        stickX = dx / distance * magnitude;
        stickY = dy / distance * magnitude;
      }
    }
    // Movement is relative to the court, not the swivelling camera. Convert the
    // court-relative wish into the same facing basis expected by PlayerIntent.
    const sign = this.side === 'near' ? 1 : -1;
    const wx = sign * stickX, wz = -sign * stickY;
    const c = Math.cos(this.facingYaw), s = Math.sin(this.facingYaw);
    const canceled = this.cancelActions;
    out.moveX = c * wx - s * wz;
    out.moveY = -s * wx - c * wz;
    out.sprint = false; // sprinting stays a keyboard action
    out.jumpPressed = this.pressed.has('jump');
    out.lungePressed = this.pressed.has('save');
    out.smashPressed = !canceled && this.pressed.has('smash');
    out.powerHeld = powerHeld;
    out.powerPressed = !canceled && (this.pressed.has('hit') || this.pressed.has('attack') || this.pressed.has('drop') || this.pressed.has('serve'));
    out.powerReleased = !canceled && (this.released.has('hit') || this.released.has('attack') || this.released.has('drop'));
    if (!canceled && this.released.has('hit')) out.autoStroke = true;
    else delete out.autoStroke;
    out.softPressed = !canceled && this.pressed.has('defend');
    out.softHeld = softHeld;
    out.softReleased = !canceled && this.released.has('defend');
    out.backHeld = stickY < -.35;
    out.facingYaw = this.facingYaw;
    out.aim.set(this.aimX, 0, this.aimZ);
    out.cancel = canceled;
    delete out.preferredShot;
    this.pressed.clear();
    this.released.clear();
    this.cancelActions = false;
    this.aimDirty = false;
    return out;
  }

  /** A non-consuming snapshot for aim rings and the optional top-down touch map. */
  target(): Readonly<{ x: number; z: number }> { return { x: this.aimX, z: this.aimZ }; }

  private updateAim(c: Contact, x: number, y: number): void {
    const sign = this.side === 'near' ? 1 : -1;
    const { halfWidth } = this, back = COURT.halfLength, net = this.tuning.netMargin;
    let u = sign * this.aimX, v = sign * this.aimZ;
    if (this.aimMode === 'map' && c.map) {
      u = (clamp((x - c.map.left) / c.map.width, 0, 1) * 2 - 1) * halfWidth;
      v = -back + clamp((y - c.map.top) / c.map.height, 0, 1) * (back - net);
    } else {
      u += (x - c.x) * this.tuning.lateralPerPixel * sensitivity();
      v += (y - c.y) * this.tuning.depthPerPixel * sensitivity();
    }
    this.aimX = sign * clamp(u, -halfWidth, halfWidth);
    this.aimZ = sign * clamp(v, -back, -net);
    this.aimDirty = true;
  }
}
