import * as THREE from 'three';
import { config } from '../game/GameConfig';
import type { GameEvents } from '../game/GameEvents';
import type { SeatId, Side } from '../game/types';
import { COURT, HALL, netTopY } from '../court/CourtGeometry';
import { integrateShuttle, type ShuttleState } from './ShuttlePhysics';
import { NET_MESH_BOTTOM, sweptShuttleNet, sweptSphereCapsule, sweptSpherePlaneY, type SweepHit } from './ShuttleCollision';

export interface BodyCapsule { owner: Side; seatId?: SeatId; a0: THREE.Vector3; a1: THREE.Vector3; b0: THREE.Vector3; b1: THREE.Vector3; r: number }

type Hit = SweepHit & { kind: 'floor' | 'net' | 'body' | 'underNet'; part?: 'mesh' | 'tape' | 'post'; body?: BodyCapsule };

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

export class ShuttleController {
  readonly state: ShuttleState = { pos: new THREE.Vector3(0, 1, 5), vel: new THREE.Vector3() };
  readonly prevPos = new THREE.Vector3(0, 1, 5);
  lastHitter: Side | null = null;
  /** Which of the hitting pair played it; undefined in singles. */
  lastHitterSeat?: SeatId;
  inPlay = false;
  held = false;
  readonly orientation = new THREE.Quaternion();
  private flipFrom = new THREE.Quaternion();
  private target = new THREE.Quaternion();
  private flipT = Infinity;
  private sinceLaunch = Infinity;
  /** Seconds since the last strike, for timing the receiver's split step. */
  get flightAge(): number { return this.inPlay && !this.held ? this.sinceLaunch : Infinity; }
  private restTimer = 0;
  private underNetReported = false; // once per struck flight
  private tapeContact = false;  // already reported touching the tape
  private falling = false;     // dead shuttle (hit a body): keeps dropping to the floor, no more events

  constructor(private events: GameEvents) {}

  launch(pos: THREE.Vector3, vel: THREE.Vector3, hitter: Side, seatId?: SeatId): void {
    this.state.pos.copy(pos); this.prevPos.copy(pos); this.state.vel.copy(vel);
    this.lastHitter = hitter; this.lastHitterSeat = seatId; this.inPlay = true; this.held = false; this.falling = false; this.tapeContact = false; this.underNetReported = false;
    this.restTimer = 0; this.sinceLaunch = 0;
    this.flipFrom.copy(this.orientation); this.flipT = 0;
    this.aimTarget();
  }

  hold(pos: THREE.Vector3): void {
    this.state.pos.copy(pos); this.prevPos.copy(pos); this.state.vel.set(0, 0, 0);
    this.held = true; this.inPlay = false; this.falling = false; this.restTimer = 0; this.lastHitter = null; this.lastHitterSeat = undefined; this.tapeContact = false; this.underNetReported = false;
  }

  release(vel: THREE.Vector3): void {
    this.held = false; this.inPlay = true; this.falling = false; this.restTimer = 0;
    this.state.vel.copy(vel); this.sinceLaunch = Infinity;
  }

  /** Cork end (model −y) leads: model +y points against the velocity. */
  private aimTarget(): void {
    if (this.state.vel.lengthSq() < 0.09) return;
    _a.copy(this.state.vel).normalize().negate();
    this.target.setFromUnitVectors(UP, _a);
  }

  private updateOrientation(dt: number): void {
    if (this.held) return;
    this.aimTarget();
    if (this.flipT < config.shuttle.flipTime) {
      this.flipT += dt;
      this.orientation.slerpQuaternions(this.flipFrom, this.target, Math.min(1, this.flipT / config.shuttle.flipTime));
    } else this.orientation.copy(this.target);
  }

  step(dt: number, bodies: readonly BodyCapsule[]): void {
    this.prevPos.copy(this.state.pos);
    if (this.held) return;
    this.sinceLaunch += dt;
    if (!this.inPlay && !this.falling) return;
    const p = config.shuttle, s = this.state;
    this.updateOrientation(dt);
    if (this.inPlay) this.tapeRest(dt);
    const n = Math.min(16, Math.max(1, Math.ceil((s.vel.length() * dt) / p.radius)));
    const h = dt / n;
    for (let k = 0; k < n && (this.inPlay || this.falling); k++) {
      let remaining = h;
      for (let iter = 0; iter < 4 && remaining > 1e-9; iter++) {
        const f0 = (k + (h - remaining) / h) / n, f1 = (k + 1) / n;
        const next: ShuttleState = { pos: s.pos.clone(), vel: s.vel.clone() };
        integrateShuttle(next, p, remaining);
        const hit = this.earliest(s.pos, next.pos, bodies, f0, f1);
        if (!hit) { s.pos.copy(next.pos); s.vel.copy(next.vel); break; }
        integrateShuttle(s, p, remaining * hit.t);
        s.pos.copy(hit.point);
        this.respond(hit);
        remaining *= 1 - hit.t;
        if (!this.inPlay && !this.falling) break;
      }
      if (this.inPlay && this.checkBounds()) break;
    }
  }

  /** Fraction of the coming tick at which the shuttle first meets a body, the net or the floor; Infinity if clear. */
  firstObstacle(dt: number, bodies: readonly BodyCapsule[]): number {
    if (this.held || !this.inPlay) return Infinity;
    const p = config.shuttle, s: ShuttleState = { pos: this.state.pos.clone(), vel: this.state.vel.clone() };
    const n = Math.min(16, Math.max(1, Math.ceil((s.vel.length() * dt) / p.radius))), from = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      from.copy(s.pos);
      integrateShuttle(s, p, dt / n);
      const hit = this.earliest(from, s.pos, bodies, k / n, (k + 1) / n);
      if (hit) return (k + hit.t) / n;
    }
    return Infinity;
  }

  private earliest(p0: THREE.Vector3, p1: THREE.Vector3, bodies: readonly BodyCapsule[], f0: number, f1: number): Hit | null {
    const p = config.shuttle;
    let best: Hit | null = null;
    const take = (h: SweepHit | null, kind: Hit['kind'], extra?: Partial<Hit>) => { if (h && (!best || h.t < best.t)) best = { ...h, kind, ...extra }; };
    take(sweptSpherePlaneY(p0, p1, p.corkRadius, 0), 'floor');
    if (!this.inPlay) return best;
    const net = sweptShuttleNet(p0, p1, p.radius);
    if (net) take(net, 'net', { part: net.part });
    // The gap below the mesh remains physically open; passing through it is a rules fault,
    // not a collision. Sweep the centre plane so fast shots cannot skip the judgement.
    if (!this.underNetReported && this.lastHitter) {
      const side = this.lastHitter === 'near' ? 1 : -1;
      if (side * p0.z >= 0 && side * p1.z < 0) {
        const t = -p0.z / (p1.z - p0.z);
        const point = new THREE.Vector3().lerpVectors(p0, p1, t);
        if (Math.abs(point.x) <= COURT.postX && point.y < NET_MESH_BOTTOM)
          take({ t, point, normal: new THREE.Vector3(0, 0, side) }, 'underNet');
      }
    }
    for (const b of bodies) {
      if (b.owner === this.lastHitter && b.seatId === this.lastHitterSeat && this.sinceLaunch < p.selfBodyGrace) continue;
      _a.lerpVectors(b.a0, b.a1, f0); _b.lerpVectors(b.a0, b.a1, f1);
      _c.lerpVectors(b.b0, b.b1, f0); _d.lerpVectors(b.b0, b.b1, f1);
      take(sweptSphereCapsule(p0, p1, p.radius, _a, _b, _c, _d, b.r), 'body', { body: b });
    }
    return best;
  }

  private respond(hit: Hit): void {
    const p = config.shuttle, s = this.state;
    if (hit.kind === 'floor') {
      s.pos.y = p.corkRadius; s.vel.set(0, 0, 0);
      const wasPlay = this.inPlay;
      this.inPlay = false; this.falling = false;
      if (wasPlay) this.events.emit('shuttleLanded', { pos: s.pos.clone(), lastHitter: this.lastHitter });
      return;
    }
    if (hit.kind === 'underNet') {
      this.underNetReported = true;
      if (this.lastHitter) this.events.emit('shuttleUnderNet', { pos: s.pos.clone(), lastHitter: this.lastHitter });
      // No impulse: the shuttle still falls naturally; the referee ends the rally.
      return;
    }
    if (hit.kind === 'body') {
      this.events.emit('shuttleBody', { pos: s.pos.clone(), owner: hit.body!.owner, ...(hit.body!.seatId && { seatId: hit.body!.seatId }) });
      s.vel.multiplyScalar(p.deadSpeedMul);
      this.inPlay = false; this.falling = true;
      return;
    }
    const speed = s.vel.length();
    const n = hit.normal;
    if (hit.part === 'mesh') {
      // absorbed: the normal component is killed, the rest is damped; the shuttle drops at the foot of the net
      const vn = s.vel.dot(n);
      if (vn < 0) s.vel.addScaledVector(n, -vn);
      s.vel.multiplyScalar(p.netMeshDamping);
    } else {
      const vn = s.vel.dot(n);
      if (hit.part === 'tape' && -vn < p.tapeRestSpeed) {
        if (vn < 0) s.vel.addScaledVector(n, -vn);                          // gentle contact: slide along the tape
      } else {
        if (vn < 0) s.vel.addScaledVector(n, -2 * vn);
        s.vel.multiplyScalar(p.tapeRestitution);
        if (hit.part === 'tape') s.vel.y = Math.abs(s.vel.y);
      }
    }
    s.pos.addScaledVector(n, 1e-4);
    if (hit.part === 'tape') { if (this.tapeContact) return; this.tapeContact = true; }
    this.events.emit('shuttleNet', { pos: s.pos.clone(), part: hit.part!, speed });
  }

  /**
   * Physics keeps running. Only a shuttle that STAYS in contact with the tape, slowly, for tapeRestTime is
   * pushed off toward the last hitter's court.
   */
  private tapeRest(dt: number): void {
    const p = config.shuttle, s = this.state, tapeR = COURT.tapeHeight / 2;
    const R = tapeR + p.radius;
    const dy = s.pos.y - (netTopY(s.pos.x) - tapeR);
    const near = Math.abs(s.pos.x) <= COURT.postX && dy >= 0 && Math.hypot(dy, s.pos.z) <= R + 0.006;
    if (!near) { this.restTimer = 0; this.tapeContact = false; return; }
    if (s.vel.length() >= p.tapeRestSpeed) { this.restTimer = 0; return; }
    this.restTimer += dt;
    if (this.restTimer < p.tapeRestTime) return;
    const side = this.lastHitter ?? (s.pos.z >= 0 ? 'near' : 'far');
    const sign = side === 'near' ? 1 : -1;
    s.pos.z = sign * Math.max(Math.abs(s.pos.z), Math.sqrt(Math.max(0, R * R - dy * dy)) + 0.004);
    s.vel.set(0, 0, sign * p.tapePushSpeed);
    this.restTimer = 0;
    this.events.emit('shuttleNet', { pos: s.pos.clone(), part: 'tape', speed: 0 });
  }

  private checkBounds(): boolean {
    const s = this.state, p = config.shuttle;
    const out = s.pos.y > p.ceilingY || s.pos.x < HALL.minX || s.pos.x > HALL.maxX || s.pos.z < HALL.minZ || s.pos.z > HALL.maxZ;
    if (!out) return false;
    this.events.emit('shuttleOutOfHall', { pos: s.pos.clone() });
    this.inPlay = false; this.falling = false; s.vel.set(0, 0, 0);
    return true;
  }

  renderPosition(alpha: number, out: THREE.Vector3): THREE.Vector3 {
    return out.lerpVectors(this.prevPos, this.state.pos, Math.min(1, Math.max(0, alpha)));
  }
}
