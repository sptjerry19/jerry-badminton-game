import { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import type { ChibiRig } from '../player/ChibiRig';
import { sweptSphereSphere } from '../shuttle/ShuttleCollision';

export type FaceRig = Pick<ChibiRig, 'racketFaceWorld'>;
/** Obtain the rig's racket-face center, rather than the center of its handle. */
export function faceAt(rig: FaceRig, out: Vector3): Vector3 { return rig.racketFaceWorld(out); }

/** Swept probe with fixed-step previous and current face centers. */
export class RacketHitbox {
  readonly prev = new Vector3();
  readonly curr = new Vector3();
  private initialized = false;
  /** Capture the current sim-space face after applying animation. */
  sample(rig: FaceRig): void {
    if(this.initialized) this.prev.copy(this.curr);
    faceAt(rig,this.curr);
    if(!this.initialized){ this.prev.copy(this.curr); this.initialized=true; }
  }
  /** Sweep the active interval; optional horizontal scaling does not increase vertical reach. */
  sweep(b0: Vector3,b1: Vector3,lo=0,hi=1,horizontalScale=1) {
    if(!this.initialized || hi<lo) return null;
    const a=b0.clone().lerp(b1,lo), b=b0.clone().lerp(b1,hi);
    const u=this.prev.clone().lerp(this.curr,lo), v=this.prev.clone().lerp(this.curr,hi);
    const scale=new Vector3(1/horizontalScale,1,1/horizontalScale);
    const d0=a.clone().sub(u).multiply(scale), d1=b.clone().sub(v).multiply(scale);
    const delta=d1.clone().sub(d0), origin=new Vector3();
    const radius=config.swing.hitRadius+config.shuttle.corkRadius;
    const overlap=d0.lengthSq()<=radius*radius;
    const hit=overlap ? {t:0} : sweptSphereSphere(d0,d1,config.shuttle.corkRadius,origin,origin,config.swing.hitRadius);
    if(!hit) return null;
    const near=delta.lengthSq()>1e-12?Math.max(0,Math.min(1,-d0.dot(delta)/delta.lengthSq())):0;
    const centering=1-Math.min(1,d0.addScaledVector(delta,near).length()/radius);
    return {t:lo+(hi-lo)*hit.t,point:a.lerp(b,hit.t),centering};
  }
}
