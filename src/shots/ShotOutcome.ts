import { Vector3 } from 'three';
import { COURT, inSingles, netTopY } from '../court/CourtGeometry';
import { config } from '../game/GameConfig';
import type { Grade, ShotType, Side } from '../game/types';
import { clampTargetDistance, solveByApex, solveBySpeed } from './ShotSolver';
import { integrateShuttle, simulateUntil } from '../shuttle/ShuttlePhysics';
import { gradeTiming } from './ShotTable';

export interface OutcomeInput {
  shot: ShotType; from: Vector3; aim: Vector3; errorS: number; centering: number;
  charge: number; backhand: boolean; side: Side; rng: () => number; scatterMul?: number; assist?: boolean;
  /** Explicit mouse stroke direction. Bots and serves retain their own flight model. */
  upstroke?: boolean;
}
export interface Outcome { vel: Vector3; target: Vector3; grade: Grade; q: number; errorMs: number; speed: number }

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const timingFactor = { perfect: 1, good: 0.85, poor: 0.55 } as const;

/** Preserve the normal flight when it already clears; only raise feasible returns. */
function clearTape(from: Vector3, target: Vector3, net: number, vel: Vector3): void {
  if (from.z * target.z >= 0 || Math.abs(target.z) < 0.4) return;
  const p = config.shuttle, dt = config.physics.fixedDt;
  const crosses = (v: Vector3): boolean => {
    const result = simulateUntil({pos:from,vel:v},p,(pos)=>pos.z*from.z<=0||pos.y<=p.corkRadius,3,dt);
    return !!result && result.pos.z*from.z<=0 && result.pos.y>=net+p.radius+0.045;
  };
  if (crosses(vel)) return;
  const candidate = new Vector3(), info={clamped:false};
  for(let apex=Math.max(from.y+0.10,net+0.14);apex<=Math.max(from.y+0.10,net+0.14)+2.5;apex+=0.18){
    solveByApex(from,target,apex,p,candidate,info);
    if(!info.clamped && crosses(candidate)){vel.copy(candidate);return;}
  }
}

/**
 * Find a physically descending human smash near the requested landing point.
 * Bracket tape-clearing launches at each speed, then aim inside that range.
 */
function fitJumpSmash(from: Vector3, target: Vector3, net: number, speed: number, out: Vector3): void {
  const p = config.shots, shuttle = config.shuttle, dt = config.physics.fixedDt;
  const side = Math.sign(from.z), opponent = side > 0 ? 'far' : 'near';
  if (side === 0 || side * target.z >= 0) return;
  const dx = target.x - from.x, dz = target.z - from.z, distance = Math.hypot(dx, dz);
  const ux = dx / distance, uz = dz / distance;
  const steep = p.jumpSmashMinDeg, shallow = p.jumpSmashPlayerMaxDeg;
  const tape = net + shuttle.radius + p.jumpSmashNetMargin;
  const state = {pos: new Vector3(), vel: new Vector3()};
  const velocity = (power: number, deg: number, result: Vector3): Vector3 => {
    const angle = deg * Math.PI / 180, horizontal = Math.cos(angle) * power;
    return result.set(ux * horizontal, Math.sin(angle) * power, uz * horizontal);
  };
  const trace = (power: number, deg: number): {clear: boolean; range: number} => {
    state.pos.copy(from);
    velocity(power, deg, state.vel);
    let clear = false;
    for (let t = 0; t < 3; t += dt) {
      const {x, y, z} = state.pos;
      integrateShuttle(state, shuttle, dt);
      if (side * z > 0 && side * state.pos.z <= 0) {
        const f = z / (z - state.pos.z);
        clear = y + (state.pos.y - y) * f >= tape;
      }
      if (state.pos.y <= shuttle.corkRadius) {
        const f = (y - shuttle.corkRadius) / (y - state.pos.y);
        const endX = x + (state.pos.x - x) * f, endZ = z + (state.pos.z - z) * f;
        return {clear: clear && side * endZ < 0, range:(endX - from.x) * ux + (endZ - from.z) * uz};
      }
    }
    return {clear:false, range:0};
  };
  let bestError = Infinity;
  const requestedInCourt = inSingles(target.x, target.z, opponent);
  // Preserve the strongest shot that is within placement tolerance. Fall
  // back to the nearest feasible landing without turning it into a lob.
  const powerSteps = 10, searchSteps = 12;
  for (let i = 0; i <= powerSteps; i++) {
    const power = speed * (1 - (1 - p.jumpSmashMinSpeedRatio) * i / powerSteps);
    const far = trace(power, shallow);
    if (!far.clear) continue;
    let low = steep, high = shallow;
    for (let j = 0; j < searchSteps; j++) {
      const mid = (low + high) / 2;
      if (trace(power, mid).clear) high = mid;
      else low = mid;
    }
    low = high;
    const near = trace(power, low);
    high = shallow;
    if (distance <= near.range) high = low;
    else if (distance >= far.range) low = high;
    else for (let j = 0; j < searchSteps; j++) {
      const mid = (low + high) / 2;
      if (trace(power, mid).range < distance) low = mid;
      else high = mid;
    }
    const angle = (low + high) / 2, landing = trace(power, angle);
    if (!landing.clear) continue;
    const endX = from.x + ux * landing.range, endZ = from.z + uz * landing.range;
    if (requestedInCourt && !inSingles(endX, endZ, opponent)) continue;
    const error = Math.abs(landing.range - distance);
    if (error >= bestError) continue;
    bestError = error;
    velocity(power, angle, out);
    if (error <= p.jumpSmashAimTolerance) return;
  }
}


/** Apply contact timing, centering, charge and seeded scatter, then solve the launch. */
export function computeOutcome(i: OutcomeInput): Outcome {
  const p = config.shots, s = config.swing;
  const errorMs = i.errorS * 1000;
  const assisted = i.assist === true && Math.abs(errorMs) <= 90;
  const grade = gradeTiming(errorMs*(assisted?0.80:1)), c = clamp01(i.centering);
  const clearNet = assisted || (i.upstroke !== undefined && grade !== 'poor');
  const q = timingFactor[grade] * (0.6 + 0.4 * c), bias = clamp01(Math.abs(errorMs) / s.biasRefMs) * (assisted?0.60:1);
  const target = i.aim.clone().setY(0), vel = new Vector3();
  const limit = i.shot === 'drop' ? p.dropMaxDist : i.shot === 'netShot' ? p.netShotMaxDist : i.shot === 'block' ? p.blockMaxDist : Infinity;
  if (Number.isFinite(limit)) clampTargetDistance(i.from, target, 0, limit, target);
  const heading = target.clone().sub(i.from).setY(0);
  if (heading.lengthSq() < 1e-10) heading.set(0,0,i.side==='near'?-1:1);
  heading.normalize();
  const right = new Vector3(-heading.z,0,heading.x);
  const sign = Math.sign(errorMs);
  target.addScaledVector(right, sign * p.biasSide * bias).addScaledVector(heading, -sign * p.biasDepth * bias);
  const scatter = (grade === 'perfect' ? p.scatterPerfect : grade === 'good' ? p.scatterGood : p.scatterPoor) *
    (1.6 - 0.6 * c) * (i.backhand ? s.backhandScatterMul : 1) * (i.scatterMul ?? 1) * (assisted?0.60:1);
  const theta = 2 * Math.PI * i.rng(), radius = Math.sqrt(clamp01(i.rng())) * scatter;
  target.x += Math.cos(theta)*radius; target.z += Math.sin(theta)*radius;
  if (Number.isFinite(limit)) {
    const side = i.side === 'near' ? -1 : 1;
    if (side * target.z > limit) target.z = side * limit;
  }
  const dz = target.z-i.from.z;
  const xAtNet = Math.abs(dz)>1e-9 ? i.from.x+(target.x-i.from.x)*clamp01(-i.from.z/dz) : i.from.x;
  const net = netTopY(Math.max(-COURT.postX,Math.min(COURT.postX,xAtNet)));
  const lateApex = errorMs > 0 ? p.biasApex * bias : 0;
  let top: number;
  switch(i.shot) {
    case 'clear': top=p.clearApex; break;
    case 'attackClear': top=p.attackClearApex; break;
    case 'lift': top=p.liftApex; break;
    case 'drop': top=Math.max(i.from.y,net)+p.dropOverNet; break;
    case 'fastDrop': top=Math.max(net,i.from.y)+p.fastDropRise; break;
    case 'netShot': top=net+p.netShotOverNet; break;
    case 'block': top=p.blockApex; break;
    case 'serveLong': top=p.serveLongApex; break;
    case 'serveShort': top=net+p.serveShortOverNet; break;
    default: {
      const sm=i.shot==='jumpSmash', half=i.shot==='halfSmash';
      const base=sm?p.jumpSmashSpeed:half?p.halfSmashSpeed:p.driveSpeed;
      const speed=base*(0.7+0.3*clamp01(i.charge))*(0.6+0.4*q)*(i.backhand?s.backhandSpeedMul:1);
      const humanSmash=sm&&i.upstroke===false;
      solveBySpeed(i.from,target,speed,sm?p.jumpSmashMinDeg:i.upstroke?1:p.halfSmashMinDeg,
        sm?(humanSmash?p.jumpSmashPlayerMaxDeg:p.jumpSmashMaxDeg):p.halfSmashMaxDeg,config.shuttle,vel);
      if(humanSmash)fitJumpSmash(i.from,target,net,speed,vel);
      // A standing chibi reaches only just above the tape. Keep a clean
      // half smash playable with the lowest clearing arc when necessary.
      // Jump smashes still rely on the actual height and angle of contact.
      if(clearNet && (i.shot==='drive'||(half&&i.upstroke===false)))clearTape(i.from,target,net,vel);
      return {vel,target,grade,q,errorMs,speed:vel.length()};
    }
  }
  // Human placement shots keep their chosen target; charge changes the solved arc,
  // not the velocity after solving. Bots and service keep their existing flight.
  if (i.upstroke !== undefined && i.shot !== 'serveLong' && i.shot !== 'serveShort') {
    const highArc = i.shot === 'clear' || i.shot === 'attackClear' || i.shot === 'lift';
    top += (clamp01(i.charge) - 1) * (highArc ? p.highArcChargeRise : p.lowArcChargeRise);
  }
  solveByApex(i.from,target,top-lateApex,config.shuttle,vel);
  if(clearNet && ['drop','fastDrop','netShot','clear','attackClear','lift','block'].includes(i.shot))clearTape(i.from,target,net,vel);
  return {vel,target,grade,q,errorMs,speed:vel.length()};
}
