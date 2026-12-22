import { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import type { Side } from '../game/types';
import type { BodyCapsule } from '../shuttle/ShuttleController';
import type { PlayerController } from './PlayerController';
import { DIVE_PITCH, diveExtension, diveHipHeight } from './LungeDive';
import { athlete } from './Athlete';

/** Track two swept capsules per player without allocating them every tick. */
export class BodyHitbox {
  private pieces: BodyCapsule[];
  private ready=false;
  /** Create reusable body and legs capsules for one side. */
  constructor(side:Side){
    this.pieces=[.15,.12].map(r=>({owner:side,r,a0:new Vector3(),a1:new Vector3(),b0:new Vector3(),b1:new Vector3()}));
  }
  /** Append the current and previous endpoints to the physics batch. */
  capsules(owner:PlayerController,out:BodyCapsule[]):void {
    const scale=config.character.scale/1.4;
    const action = owner.lungeDive;
    const extension = diveExtension(action.state, action.elapsed, action.duration);
    const pitch = extension * DIVE_PITCH;
    const hip = athlete.hipY * config.character.scale;
    const hipY = diveHipHeight(extension, action.state === 'getUp') * config.character.scale;
    const setback = action.setback * extension * config.character.scale;
    const dx = -Math.sin(owner.facingYaw), dz = -Math.cos(owner.facingYaw);
    const sin = Math.sin(pitch), cos = Math.cos(pitch);
    for(let i=0;i<2;i++){
      const part=this.pieces[i]!;
      part.seatId=owner.seatId;
      part.a0.copy(part.a1);part.b0.copy(part.b1);
      // Rotate the standing endpoints around the same hip as the visible pose.
      const a = i===0?0:.08*scale-hip, b = i===0?1.22*scale-hip:0;
      const da = sin * a - setback, db = sin * b - setback;
      part.a1.set(dx * da, hipY + cos * a, dz * da).add(owner.pos);
      part.b1.set(dx * db, hipY + cos * b, dz * db).add(owner.pos);
      part.r=(i === 0 ? .15 : .12)*scale;
      if(!this.ready){part.a0.copy(part.a1);part.b0.copy(part.b1);}
      out.push(part);
    }
    this.ready=true;
  }
  /** Drop previous samples after teleport or point reset. */
  reset():void { this.ready=false; }
}
