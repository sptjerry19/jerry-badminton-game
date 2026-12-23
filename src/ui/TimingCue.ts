import type { Vector3 } from 'three';
import { config } from '../game/GameConfig';
import { athlete } from '../player/Athlete';
import type { Side } from '../game/types';
import { integrateShuttle, type ShuttleState } from '../shuttle/ShuttlePhysics';

export interface TimingCueInput {
  shuttle: ShuttleState;
  playerPos: Vector3;
  playerYaw: number;
  hand?: 1 | -1;
  side: Side;
  button?: 'power' | 'soft' | 'auto';
  horizonSeconds?: number;
  /** Optional horizontal reach assistance; vertical range is unchanged. */
  horizontalScale?:number;
  /** For queued inputs, plan for the forward phase rather than the top edge of reach. */
  useForwardContact?:boolean;
  /** Allow a cork over or slightly behind the player only within the receive footprint. */
  receiveFootZone?:boolean;
  /** Vertical jump speed for predicting the player's feet during wind-up. */
  playerVy?:number;
  /** Require an airborne overhead contact for an intentional jump smash. */
  airSmash?:boolean;
  keyboardSmash?:'ground'|'air';
  /** Plan an explicit queued jump before Space has been sent to the controller. */
  jumpStartsAfter?:number;
}
export interface TimingCue {
  button: 'power' | 'soft';
  contactSeconds: number;
  /** Time to begin the chosen stroke; negative means the nominal trigger time has passed. */
  countdownSeconds: number;
  /** 0 is outside the lead-in; 1 is the nominal trigger time or later. */
  progress: number;
  contactPos: Vector3;
}

const DEFAULT_HORIZON = 0.65;
const MAX_HORIZON = 0.9;
export const smashShoulderY=athlete.shoulderY*config.character.scale;

/** The E shortcut only attacks a high cork on the player's side of the net. */
export function keyboardSmashContact(point:Vector3,player:Vector3,feetY:number,mode:'ground'|'air',side:Side='near'):boolean{
  const {swing}=config, y=point.y-feetY;
  const maxY=mode==='ground'?Math.max(swing.airSmashContactMaxY,athlete.neckY*config.character.scale+.84):swing.airSmashContactMaxY;
  return (side==='near'?point.z>0:point.z<0)&&y>smashShoulderY&&y<=maxY
    &&Math.hypot(point.x-player.x,point.z-player.z)<=swing.receiveLandingRadius+.36
    &&(mode==='ground'||feetY>=swing.airSmashMinFootY&&point.y>=swing.airSmashMinWorldY);
}

/** Estimate the first reachable sample, without modifying either the player or live shuttle. */
export function predictTimingCue(input: TimingCueInput): TimingCue | null {
  const { shuttle, playerPos, playerYaw, side, button = 'power' } = input;
  const horizon = Math.min(MAX_HORIZON, input.horizonSeconds ?? DEFAULT_HORIZON);
  const dt = config.physics.fixedDt;
  if (!Number.isFinite(horizon) || horizon < 0 || !Number.isFinite(dt) || dt <= 0 || !Number.isFinite(playerYaw)) return null;
  const swing = config.swing;
  const c = Math.cos(playerYaw), s = Math.sin(playerYaw);
  const sim = { pos: shuttle.pos.clone(), vel: shuttle.vel.clone() };
  const ticks = Math.floor(horizon / dt + 1e-9);
  let earlySmash:TimingCue|null=null;
  for (let n = 0; n <= ticks; n++) {
    const p = sim.pos;
    if (!Number.isFinite(p.x + p.y + p.z) || p.y <= config.shuttle.corkRadius) return earlySmash;
    if (side === 'near' ? p.z > 0 : p.z < 0) {
      const dx = p.x - playerPos.x, dz = p.z - playerPos.z;
      const contactSeconds=n*dt;
      let feetY=input.playerVy===undefined?playerPos.y:Math.max(0,playerPos.y+input.playerVy*contactSeconds-.5*config.jump.gravity*contactSeconds**2);
      if(input.keyboardSmash){
        if(input.jumpStartsAfter!==undefined){
          const airTime=Math.max(0,contactSeconds-input.jumpStartsAfter);
          feetY=Math.max(0,playerPos.y+Math.sqrt(2*config.jump.gravity*config.jump.height)*airTime-.5*config.jump.gravity*airTime**2);
        }
        if(keyboardSmashContact(p,playerPos,feetY,input.keyboardSmash,side)){
          const windup=swing.powerDuration*swing.idealPhase,countdownSeconds=contactSeconds-windup;
          const cue:TimingCue={button:'power',contactSeconds,countdownSeconds,
            progress:Math.max(0,Math.min(1,1-countdownSeconds/Math.max(dt,horizon-windup))),contactPos:p.clone()};
          if(contactSeconds>=windup-dt)return cue;
          earlySmash=cue;
        }
        if(n<ticks)integrateShuttle(sim,config.shuttle,dt);
        continue;
      }
      const lateral = (input.hand ?? 1)*(c * dx - s * dz), x = Math.abs(lateral), z = s * dx + c * dz, y = p.y - feetY;
      const reach = swing.hitRadius;
      const horizontalReach=reach*(input.horizontalScale??1);
      const handX = 0.47;
      const nominalY = input.airSmash || y >= swing.zoneHigh ? 1.56 : y < swing.zoneLow ? 0.48 : 1.02;
      const along=input.receiveFootZone?Math.min(Math.abs(z+.5),Math.abs(z)):Math.abs(z+.5);
      const airborneContact=!input.airSmash||(feetY>=swing.airSmashMinFootY&&p.y>=swing.airSmashMinWorldY
        &&y>=swing.airSmashContactMinY&&y<=swing.airSmashContactMaxY);
      if (Number.isFinite(y) && y >= 0.12 && Math.abs(y - nominalY) <= swing.reachY + reach
        && airborneContact && along <= swing.reachZ + horizontalReach
        && Math.abs(x - handX) <= swing.reachX + horizontalReach) {
        const stroke = input.airSmash?'power':button === 'auto'
          ? (y < swing.zoneLow || (lateral < -.12 && y < swing.zoneHigh) ? 'soft' : 'power')
          : button;
        const windup = (stroke === 'soft' ? swing.softDuration : swing.powerDuration) * swing.idealPhase;
        const maxY=input.airSmash?swing.airSmashContactMaxY:stroke==='power'?swing.bufferedPowerContactMaxY:swing.bufferedSoftContactMaxY;
        if(input.useForwardContact&&(contactSeconds<windup-dt||y>maxY)){
          if(n<ticks)integrateShuttle(sim,config.shuttle,dt);
          continue;
        }
        const countdownSeconds = contactSeconds - windup;
        const cueSpan = Math.max(dt, horizon - windup);
        return { button: stroke, contactSeconds, countdownSeconds, progress: Math.max(0, Math.min(1, 1 - countdownSeconds / cueSpan)), contactPos: p };
      }
    }
    if (n < ticks) integrateShuttle(sim, config.shuttle, dt);
  }
  return earlySmash;
}
