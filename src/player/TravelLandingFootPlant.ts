import { Quaternion, Vector3 } from 'three';
import { config } from '../game/GameConfig';
import { athlete } from './Athlete';
import type { Pose } from './Pose';
import { plantLeg } from './poses/Limbs';
import { gaitFootwork, type LocoCtx, type LocoMode } from './poses/Locomotion';

type Pair = [number, number];
type Side = 'L' | 'R';
type Measured = { point: Pair; lift: number; toe: number };
type Foot = {
  stage?: 'support' | 'swing'; anchor?: Pair; start?: Pair; finish?: Pair;
  actual?: Measured; previous?: Measured; rejoin?: Measured;
};
type Gait = {
  dx: number; dz: number; stride: number; support: number;
  width: number; height: number; toe: number; normal: ReturnType<typeof gaitFootwork>;
};
type Stop = {
  age: number; first: number; duration: number; edge: boolean;
  starts: { from: Measured; velocity: Pair; destination: Pair }[];
};
type Travel = {
  phase: number; lastDistance: number; lastGait?: Gait;
  feet: [Foot, Foot]; initial: number; release?: number; stop?: Stop;
};

const sides = ['L', 'R'] as const;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const scale = config.character.scale;
const maxLegReach = Math.hypot(athlete.kneeX-athlete.hipX, athlete.kneeY-athlete.hipY, athlete.kneeZ)
  + Math.hypot(athlete.ankleX-athlete.kneeX, athlete.ankleY-athlete.kneeY, athlete.kneeZ) - .003;

/** A short transfer step at impact; ease back to the authored cadence on toe-off.
 * The shorter diagonal step stays reachable while the landing pelvis is still high. */
function recoveryGait(loco: LocoCtx): Gait {
  const speed = Math.hypot(loco.localVel.x, loco.localVel.z) || 1;
  const dx = loco.localVel.x / speed, dz = loco.localVel.z / speed;
  const side = Math.abs(dx) > Math.abs(dz);
  const run = !side && dz < 0 && speed > config.movement.walkSpeed + .15;
  const diagonal = Math.abs(dx) > .35 && Math.abs(dz) > .35;
  return {
    dx, dz, stride: diagonal ? .67 : side ? .52 : run ? 1.02 : .73, support: .50,
    width: diagonal ? .044 : side ? .076 : .036 + .053 * Math.abs(dx),
    height: side ? .041 : run ? .087 : .067, toe: side ? .13 : run ? .42 : .29,
    normal: gaitFootwork(side, run, dx, loco.motion),
  };
}

function guide(g: Gait, index: number, cycle: number) {
  const phase = (cycle + index * .5) % 1;
  const swing = clamp01((phase - g.support) / (1 - g.support));
  const lift = Math.sin(Math.PI * swing) ** 2;
  const span = g.stride * g.support / (2 * scale);
  const along = span * (swing > 0 ? -Math.cos(Math.PI * swing) : 1 - 2 * phase / g.support);
  return { phase, swing, planted: phase <= g.support,
    x: (index === 0 ? -1 : 1) * (athlete.hipX + g.width) + g.dx * along,
    z: g.dz * along, lift: g.height * lift, toe: -g.toe * lift };
}

/** Visual, lower-joint-only transition from moving jump to authored gait.
 * World anchors belong only to weight-bearing feet. Root motion, character asset,
 * hand/racket transforms and collision geometry are never written. */
export class TravelLandingFootPlant {
  private travel?: Travel;
  private lead?: number;
  private readonly thigh = new Vector3();
  private readonly shin = new Vector3();
  private readonly upper = new Quaternion();
  private readonly lower = new Quaternion();
  private readonly knee = new Quaternion();

  /** Forget the planted feet when the player is moved elsewhere. */
  reset(): void { this.travel = undefined; this.lead = undefined; }

  private ankle(pose: Pose, side: Side, sign: number): [number, number, number] {
    const a = athlete, r = pose.rot;
    this.upper.setFromEuler(r[`leg${side}`]);
    this.lower.copy(this.upper).multiply(this.knee.setFromEuler(r[`knee${side}`]));
    this.thigh.set(sign*(a.kneeX-a.hipX), a.kneeY-a.hipY, -a.kneeZ).applyQuaternion(this.upper);
    this.shin.set(sign*(a.ankleX-a.kneeX), a.ankleY-a.kneeY, a.kneeZ).applyQuaternion(this.lower);
    return [sign*a.hipX+this.thigh.x+this.shin.x, a.hipY+this.thigh.y+this.shin.y, this.thigh.z+this.shin.z];
  }

  apply(pose: Pose, loco: LocoCtx, mode: LocoMode, dt: number, upperActive: boolean): void {
    const root = loco.courtPosition;
    if (!root || loco.lunge !== 'none' || !(loco.speed > .65 || this.travel) ||
        (mode === 'idle' && upperActive)) {
      this.reset(); return;
    }
    if (loco.grounded && !this.travel && (mode !== 'land' || this.lead === undefined)) return;
    const yaw = loco.courtYaw ?? 0, distance = loco.distance ?? 0;
    const c = Math.cos(yaw), sin = Math.sin(yaw), squeeze = Math.sqrt(pose.squash);
    const h = loco.motion?.hand ?? 1;
    const world = (x: number, z: number): Pair => [root.x + (c*h*x+sin*z)*scale, root.z + (-sin*h*x+c*z)*scale];
    const gait = loco.speed > .15 ? recoveryGait(loco) : this.travel?.lastGait ?? recoveryGait(loco);
    const lead = Math.abs(gait.dx) > .65 ? Number(gait.dx > 0) : Number(gait.dz >= 0);

    if (!loco.grounded) {
      this.travel = undefined;
      if (loco.vy >= 0) { this.lead = undefined; return; }
      const gravity = config.jump.gravity;
      const untilGround = (loco.vy + Math.sqrt(loco.vy ** 2 + 2 * gravity * root.y)) / gravity;
      const blend = ease((.135 - untilGround) / .125);
      if (blend <= 0) return;
      this.lead = lead;
      sides.forEach((side, i) => {
        const sign = i === 0 ? -1 : 1, next = guide(gait, i, .27 + lead * .5);
        const [x, y, z] = this.ankle(pose, side, sign);
        const targetX = (i === lead ? sign * athlete.hipX : next.x) * squeeze - pose.rootOffset.x;
        const targetZ = (i === lead ? 0 : next.z) * squeeze - pose.rootOffset.z;
        const lift = Math.max(0,(y-athlete.ankleY)*pose.squash + pose.rootOffset.y);
        plantLeg(pose, side, -(z + (targetZ-z)*blend), x + (targetX-x)*blend - sign*athlete.hipX,
          lift + (next.lift - lift)*blend, next.toe*blend);
      });
      return;
    }

    if (!this.travel && mode === 'land' && this.lead !== undefined) {
      this.travel = { phase: .27 + this.lead * .5, lastDistance: distance, feet: [{}, {}], initial: this.lead };
      this.lead = undefined;
    }
    const v = this.travel;
    if (!v) return;
    v.lastGait = gait;
    const distanceStep = distance - v.lastDistance;
    if (mode !== 'land' && v.release === undefined &&
        v.feet.some(f => f.stage === 'swing') && v.feet.some(f => f.stage === 'support')) v.release = 0;
    if (v.release !== undefined) v.release = Math.min(1, v.release + Math.abs(distanceStep) / gait.normal.stride);
    const t = ease(v.release ?? 0), normal = gait.normal;
    const g: Gait = { ...gait, stride: gait.stride + (normal.stride - gait.stride)*t,
      support: gait.support + (normal.support - gait.support)*t, width: gait.width + (normal.width - gait.width)*t,
      height: gait.height + (normal.height - gait.height)*t, toe: gait.toe + (normal.toe - gait.toe)*t };

    const bound = loco.courtBounds, vx = c*h*loco.localVel.x+sin*loco.localVel.z, vz = -sin*h*loco.localVel.x+c*loco.localVel.z;
    const tx = bound && Math.abs(vx) > .1 && Math.abs(vz) < .1 ? ((vx > 0 ? bound.maxX : bound.minX) - root.x)/vx : Infinity;
    const tz = bound && Math.abs(vz) > .1 && Math.abs(vx) < .1 ? ((vz > 0 ? bound.maxZ : bound.minZ) - root.z)/vz : Infinity;
    const untilEdge = Math.min(tx, tz);
    const atEdge = v.initial < 0 && (mode === 'forward' || mode === 'back' || v.stop?.edge) && untilEdge >= 0 && untilEdge <= .049;
    const earlyToeOff = atEdge && (v.stop?.edge || v.feet.some((foot, i) => {
      if (foot.stage !== 'support' || !foot.actual || foot.actual.lift > .001) return false;
      const dx = foot.actual.point[0] - (root.x + vx*untilEdge), dz = foot.actual.point[1] - (root.z + vz*untilEdge);
      const localX = h*(c*dx-sin*dz)/scale - (i === 0 ? -1 : 1)*athlete.hipX;
      return Math.hypot(localX, athlete.ankleY + .030 - athlete.hipY, (sin*dx+c*dz)/scale) > maxLegReach;
    }));
    const slowing = earlyToeOff || loco.speed < .03 || (v.initial < 0 && Math.abs(distanceStep) < .03 * dt);
    if (slowing && !v.stop && v.feet.every(f => f.actual)) {
      const floor = v.feet.findIndex(f => f.stage === 'support' && f.actual!.lift < .001);
      const first = floor !== -1 ? 1-floor : Number(v.feet[0].actual!.lift > v.feet[1].actual!.lift);
      v.stop = { age: 0, first, edge: Boolean(earlyToeOff), duration: earlyToeOff ? .076 : floor !== -1 ? .15 : .105,
        starts: v.feet.map((foot, i) => {
          const from = foot.actual!, destination = world((i === 0 ? -1 : 1)*(athlete.hipX+.072),0);
          if (earlyToeOff) { destination[0] += vx*untilEdge; destination[1] += vz*untilEdge; }
          const prev = foot.previous?.point ?? from.point;
          return { from, destination, velocity: [(from.point[0]-prev[0])/dt,(from.point[1]-prev[1])/dt] };
        }) };
    }
    if (!slowing && v.stop) {
      const grounded = v.feet.findIndex(f => f.stage === 'support' && (f.actual?.lift ?? Infinity) < .001);
      const plant = grounded === -1 ? v.stop.first : grounded;
      // Rejoin early in the unloaded half-step, not mid-swing at a distant target.
      v.phase = .045 + plant * .5; v.release = undefined;
      v.feet.forEach((foot, i) => {
        foot.start = foot.finish = undefined; foot.rejoin = foot.actual;
        foot.anchor = i === plant ? foot.actual?.point : undefined;
        foot.stage = i === plant ? 'support' : undefined;
      });
      v.stop = undefined;
    }
    if (v.stop) v.stop.age += dt;
    v.phase += distanceStep / g.stride; v.lastDistance = distance;

    sides.forEach((side, i) => {
      const sign = i === 0 ? -1 : 1, next = guide(g, i, v.phase), foot = v.feet[i];
      let point = world(next.x, next.z), { lift, toe } = next;
      if (v.stop) {
        const { age, duration, first, starts } = v.stop;
        const { from, velocity, destination } = starts[i];
        const u = clamp01((age - (i === first ? 0 : duration)) / duration), blend = ease(u);
        if (u <= 0) { point = from.point; lift = from.lift; toe = from.toe; }
        else {
          const tangent = u * (1-u)**2;
          const coord = (axis: 0 | 1) => {
            const delta = destination[axis] - from.point[axis];
            const aligned = Math.max(0, Math.min(Math.abs(delta)*1.3, Math.sign(delta)*velocity[axis]*duration));
            return from.point[axis] + delta*blend + Math.sign(delta)*aligned*tangent;
          };
          point = [coord(0), coord(1)]; lift = (1-blend)*from.lift + .045*Math.sin(Math.PI*u)**2; toe = (1-blend)*from.toe;
        }
        const floor = u >= 1 || (u <= 0 && from.lift < .001);
        foot.anchor = floor ? point : undefined; foot.stage = floor ? 'support' : 'swing';
      } else if (next.planted) {
        if (!foot.anchor || foot.stage === 'swing') foot.anchor = v.initial === i ? world(sign*athlete.hipX,0) : foot.finish ?? point;
        point = foot.anchor; foot.stage = 'support'; foot.start = foot.finish = undefined; lift = toe = 0;
      } else {
        const end = guide(g, i, 1 - i*.5), [endX, endZ] = world(end.x, end.z);
        const remain = (1-next.phase)*g.stride;
        const x = root.x + (c*h*gait.dx+sin*gait.dz)*remain, z = root.z + (-sin*h*gait.dx+c*gait.dz)*remain;
        const destX = bound ? Math.max(bound.minX, Math.min(bound.maxX,x)) : x;
        const destZ = bound ? Math.max(bound.minZ, Math.min(bound.maxZ,z)) : z;
        const finish: Pair = [endX-root.x+destX,endZ-root.z+destZ];
        foot.finish = finish;
        const blend = ease(next.swing);
        if (foot.stage !== 'swing' || !foot.start) {
          const from = foot.rejoin?.point ?? point, rest = Math.max(.05, 1-blend);
          foot.start = foot.anchor ?? [(from[0]-blend*finish[0])/rest,(from[1]-blend*finish[1])/rest];
          foot.rejoin = undefined; foot.stage = 'swing';
        }
        point = [foot.start[0]+(finish[0]-foot.start[0])*blend, foot.start[1]+(finish[1]-foot.start[1])*blend];
        // A pitched toe clears the floor before the recovering foot advances.
        lift += .009*Math.sin(Math.PI*next.swing);
        toe *= Math.min(1, Math.max(0, lift-.008) / Math.max(.001,g.height));
      }
      const dx = point[0]-root.x, dz = point[1]-root.z;
      const x = h*(c*dx-sin*dz)/scale*squeeze-pose.rootOffset.x;
      const z = (sin*dx+c*dz)/scale*squeeze-pose.rootOffset.z;
      plantLeg(pose, side, -z, x - sign*athlete.hipX, lift, toe);
      const [ax,ay,az] = this.ankle(pose, side, sign);
      foot.previous = foot.actual;
      foot.actual = { point: world((ax+pose.rootOffset.x)/squeeze,(az+pose.rootOffset.z)/squeeze),
        lift: Math.max(0,(ay-athlete.ankleY)*pose.squash + pose.rootOffset.y), toe };
    });
    v.initial = -1;
    // Neutral has converged to regular idle; no more correction until the next jump.
    if (mode === 'idle' && !loco.hasPlanarInput && v.stop && v.stop.age >= 2*v.stop.duration) this.travel = undefined;
  }
}
