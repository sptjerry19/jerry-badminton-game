import { Quaternion, Vector3 } from 'three';
import { config } from '../../game/GameConfig';
import type { ShotType } from '../../game/types';
import { blendPose, type Pose } from '../Pose';
import { resetPose } from './Locomotion';
import { bendArms, plantLeg, stance } from './Limbs';
import { athlete } from '../Athlete';
import { neutralMotion, type MotionStyle } from '../MotionStyle';

export type SwingFamily='overhead'|'side'|'under'|'serve';
export type Hand='fore'|'back';
type Keys=readonly [number,number,number,number,number];
const shoulder = new Vector3();
const lowStep = (shot: ShotType | null) => shot === 'netShot' ? 1 : shot === 'lift' ? .85 : 0;
const hipTravel = .1;
const keys:Record<Exclude<SwingFamily,'serve'>,{x:Keys;y:Keys;z:Keys;body:Keys}>={
 overhead:{x:[1.62,2.66,2.07,0.83,0.42],y:[-0.4,-0.72,-0.28,0.34,0.40],z:[0.28,0.54,0.36,0.08,0.18],body:[-0.1,-0.38,-0.16,0.29,0.08]},
 side:{x:[0.57,0.91,1.28,1.19,0.42],y:[-0.48,-1.18,-0.12,1.06,0.45],z:[0.49,1.06,0.73,0.36,0.18],body:[-0.1,-0.51,-0.13,0.42,0.08]},
 under:{x:[-0.27,-0.7,0.37,1.25,0.42],y:[-0.3,-0.48,-0.1,0.32,0.15],z:[0.45,0.53,0.31,0.2,0.18],body:[-0.08,-0.28,-0.09,0.24,0.08]},
};
const clamp=(n:number,b:number)=>Math.max(-b,Math.min(b,n));
function sample(v:Keys, phase:number):number{
 const x=Math.max(0,Math.min(1,phase))*4, i=Math.min(3,Math.floor(x)), t=x-i, t2=t*t,t3=t2*t;
 const a=v[i]!,b=v[i+1]!,m0=i===0?0:(b-v[i-1]!)*0.5,m1=i===3?0:(v[i+2]!-a)*0.5;
 return (2*t3-3*t2+1)*a+(t3-2*t2+t)*m0+(-2*t3+3*t2)*b+(t3-t2)*m1;
}

/** The toss loads the stroke before its timed sweep begins. */
export function prepareServe(short: boolean, progress: number, out: Pose, loaded: Pose): Pose {
 resetPose(out);
 out.rot.torso.x = -.07;
 out.rot.armL.set(.98, 0, .16);
 out.rot.armR.set(.47, 0, .56);
 out.rot.wrist.set(-.38, 0, -.4);
 out.rot.head.x = -.15;
 stance(out, 0, .062, .026);
 bendArms(out, .3, .7);
 const t = Math.min(1, Math.max(0, progress));
 return blendPose(out, servePose(short, 0, loaded), t*t*(3-2*t), out);
}

/** A compact backhand push or a low-to-high forehand pendulum.
 * Keys are preparation, backswing, contact, follow-through and recovery.
 * Both string beds pass through the same toss in the player's local frame. */
export function servePose(short: boolean, t: number, out: Pose): Pose {
 resetPose(out);
 const r = out.rot;
 const key = (v: Keys) => sample(v, t);
 if (short) {
  r.torso.set(-.06, key([.06,.08,.05,-.06,0]), 0);
  r.armR.set(key([1.22,1.26,1.46,1.7,1.55]), 0, key([.34,.36,.35,.21,.1]));
  r.wrist.set(key([2.22,2.03,2.04,2.04,1.39]), key([-.59,-.88,-.39,.37,.84]),
    key([1.7,1.52,1.78,1.44,2.55]));
  r.armL.set(key([1.17,.98,.54,.32,.4]), 0, -.34);
  stance(out, .06, .055, key([.029,.036,.027,.024,.03]));
 } else {
  r.torso.set(key([-.13,-.17,-.07,.1,.01]), key([-.41,-.5,.12,.46,.15]), 0);
  r.armR.set(key([-.45,-.74,.54,1.68,1.36]), key([.36,.44,0,-.16,-.12]),
    key([.7,.74,.6,.22,.19]));
  r.wrist.set(key([-1.8,-2.1,.08,.08,-.21]), key([-.01,.05,-.81,-.81,-1.42]),
    key([.14,-.34,1.26,2.88,2.08]));
  r.armL.set(key([1.88,1.75,.95,.22,.35]), 0, -.35);
  stance(out, -.08, .06, key([.03,.043,.025,.02,.03]));
 }
 r.head.set(key([.13,.02,-.14,short ? .03 : .32,.09]), -r.torso.y*.68, 0);
 return bendArms(out, key([.34,.44,.62,.8,.88]),
  short ? key([1.05,1.24,.65,.52,.92]) : key([.58,.84,.18,.5,.9]));
}

/** Load each stroke, extend through contact, then fold into recovery.
 * The contact solver sees the complete arm chain for both players. */
function technique(out: Pose, shot: ShotType | null, hand: Hand, t: number, motion: MotionStyle): Pose {
 if (shot === 'serveShort' || shot === 'serveLong') return servePose(shot === 'serveShort', t, out);
 if (!shot || shot === 'block') {
  stance(out, 0, .077, .04);
  return bendArms(out, .88, sample([1.03,1.2,.45,.77,1],t));
 }
 const r = out.rot, s = hand === 'fore' ? 1 : -1;
 const wind = sample([0,1,0,0,0],t);
 const follow = sample([0,0,0,1,.52],t);
 const reach = sample([0,.48,1,.74,.18],t);
 const turn = follow - wind;
 let left: number, right: number;
 let elbowOut = 0;
 switch (shot) {
  case 'clear': case 'attackClear':
  case 'drop': case 'fastDrop':
  case 'halfSmash': case 'jumpSmash': {
   // Disguise the drop with the same pointing arm and shoulder load.
   const drop = shot === 'drop' || shot === 'fastDrop';
   const smash = shot === 'jumpSmash' || shot === 'halfSmash';
   const finish = shot === 'jumpSmash' ? 1.18 : smash ? 1 : drop ? .21 : .6;
   // Uncoil from the shoulder. Let the forearm catch up after the elbow
   // straightens. Keep the same wind-up until the last part of the stroke.
   const after = Math.max(0, (t-.5)*2);
   const snap = Math.sin(Math.PI * Math.sqrt(after)) ** 2;
   const carry = Math.sin(Math.PI * after) ** 2;
   r.armL.x += motion.freeArm*wind - .48*follow;
   r.armL.z -= .37*wind + .15*reach;
   r.torso.y += s*(motion.finishTurn*finish*follow - motion.shoulderLoad*wind);
   r.torso.x += .16*wind - (smash ? .48 : drop ? .08 : .12)*follow;
   r.torso.z += s*(.13*wind + (smash ? .2 : .07)*carry);
   r.armR.z += s*(.38*wind - .3*finish*follow);
   r.armR.x += (drop ? .62 : smash ? -.3 : .23)*carry;
   r.wrist.x -= .22*wind + .37*finish*follow + (smash ? .39 : drop ? .04 : .12)*snap;
   r.wrist.y += s*(.28*finish*follow + (shot === 'fastDrop' ? .59 : drop ? .24 : .08)*snap);
   r.head.x += .31*wind + .14*reach + (smash ? .21 : drop ? -.08 : .13)*follow;
   r.head.z = -.7*r.torso.z;
   // Transfer weight from back to front over stationary shoes.
   out.rootOffset.z = -.066*turn;
   out.rootOffset.y = -.031 - .044*wind + .014*reach - .018*follow - .027*finish*carry;
   plantLeg(out, 'R', -.062 + out.rootOffset.z, .064);
   plantLeg(out, 'L', .062 + out.rootOffset.z, -.064);
   left = .85 - .63*wind + .21*follow;
   elbowOut = 1.55 * Math.max(0, wind);
   right = sample([.84,1.55,.14,smash ? .52 : drop ? .9 : .65,1],t);
   break;
  }
  case 'drive':
   // Keep the stroke short and turn across the body at chest height.
   r.armR.y += s*.29*turn;
   r.armR.z += s*.23*wind;
   r.wrist.y += s*.28*turn;
   r.armL.x -= .34*reach;
   r.armL.z -= .44*reach;
   stance(out, .04, .093, .04 + .016*reach);
   left = .9 - .32*reach;
   right = sample([1,1.32,.38,.85,1],t);
   break;
  case 'netShot':
   // Keep the upper arm quiet and brush across the cork with the wrist.
   r.torso.x -= .19*(wind+follow);
   r.torso.y -= s*.31*turn;
   r.armL.x -= 1.38*reach;
   r.armL.z -= .61*reach;
   r.armR.y += s*.19*follow;
   r.wrist.y += s*(.12*turn + motion.netBrush*follow);
   r.head.x += .1*reach;
   left = .84 - .63*reach;
   right = sample([.94,1.12,.19,.43,.9],t);
   break;
  case 'lift':
   r.torso.x += .14*follow - .29*wind;
   r.armL.x -= 1.05*reach;
   r.armL.z -= .23*reach;
   r.armR.x += .37*follow - .16*wind;
   r.wrist.x += .34*turn;
   r.head.x += .3*follow - .18*wind;
   left = .84 - .52*reach;
   right = sample([.97,.82,.15,.67,.94],t);
   break;
 }
 if (shot === 'netShot' || shot === 'lift') {
  // The shoe lands before the low contact. Let the knee absorb the approach
  // while the rear foot remains fixed, then draw the lead leg back.
  const step = lowStep(shot) * sample([0,.6,1,.84,.16],t);
  const toe = Math.sin(Math.PI*Math.min(1,t/.42)) + Math.sin(Math.PI*Math.max(0,(t-.69)/.31));
  out.rootOffset.set(0, -.035 - .084*step, -hipTravel*step);
  plantLeg(out, 'R', .03 + .16*step, .067, .042*toe, .2*toe);
  plantLeg(out, 'L', -.099 + out.rootOffset.z, -.067);
 }
 r.head.y = -.65*r.torso.y;
 return bendArms(out, left, right, elbowOut);
}

/** Sample a C1 swing spline, with bounded body-frame reach assistance. */
export function swingPose(family:SwingFamily,hand:Hand,phase:number,charge:number,reach:Vector3,out:Pose,bonus=0,shot:ShotType|null=null,motion=neutralMotion):Pose {
 if(family==='serve')return servePose(hand==='back',phase,out);
 resetPose(out);
 const k=keys[family], s=hand==='fore'?1:-1, b=config.swing;
 const u=phase<0?Math.max(0,Math.min(0.25,-phase*0.25)):phase;
 const x=clamp(reach.x,b.reachX+bonus),y=clamp(reach.y,b.reachY+bonus),z=clamp(reach.z,b.reachZ+bonus);
 const w=phase<0?0:Math.sin(Math.PI*Math.max(0,Math.min(1,phase)));
 out.rot.armR.set(sample(k.x,u)+w*(0.53*y-0.48*z),
   s*sample(k.y,u)+w*0.7*x,s*sample(k.z,u)-w*(0.65*x+0.28*y));
 out.rot.armL.set(0.42,0,-0.34);
 out.rot.torso.set(w*(family==='overhead'?0.13:-0.17),s*sample(k.body,u)+w*0.61*x,
   w*(0.29*x+0.18*y));
 out.rot.head.set(-out.rot.torso.x*0.38,-out.rot.torso.y*0.43,0);
 if(phase<0) out.rot.armR.x+=0.25*Math.max(0,Math.min(1,charge));
 return technique(out,shot,hand,u,motion);
}

/**
 * Human rally strokes. The hand carries the grip while the wrist unfolds the
 * racket. The contact height shifts the whole arc, never its direction.
 */
export function rallyPose(down:boolean,hand:Hand,shot:ShotType|null,phase:number,charge:number,contact:Vector3,out:Pose,alignment:Quaternion|null=null,motion=neutralMotion):Pose {
 resetPose(out);
 const s=hand==='back'?-1:1;
 // A charged forehand already completed its backswing. Blend it into the
 // selected contact instead of rewinding the arm on mouse-up.
 const held=down?charge*Math.max(0,1-4*Math.max(0,phase)):0;
 const t=phase<0?charge*.25:Math.min(1,phase+held*(.25-phase));
 const weight=Math.sin(t*Math.PI);
 const slice=shot==='fastDrop', brush=shot==='netShot';
 const sweep=down?-1:1;
 const height=phase<0?1.45:contact.y*(1-held)+1.45*held;
 const {scale,racketScale}=config.character;
 const shoulderY=athlete.shoulderY*scale;
 const angle=Math.atan2(height-shoulderY,.52)+Math.PI/2;
 const arc=brush ? .38 : shot==='drive' ? .6 : .85;
 const winding=sample([-0.35,-1,0,1,.4],t);
 const side=slice ? .33 + .31*Math.max(0,winding) : brush ? .52 : .33;
 const r=out.rot;
 r.torso.set(-.09+weight*(height>config.swing.zoneHigh ? .15 : -.14),s*side*winding,-s*.10*weight);
 r.head.set(-r.torso.x*.42,-r.torso.y*.62,-r.torso.z*.5);
 r.armL.set(.34+.46*weight,0,-.27-.29*weight);
 r.armR.set(angle,0,s*.06);
 if(alignment){
  const q=new Quaternion().slerp(alignment,Math.min(1,1.5*weight)*(1-held)).multiply(new Quaternion().setFromEuler(r.armR));
  r.armR.setFromQuaternion(q,'XYZ');
 }
 // Pitch through the aligned contact in the torso frame. Applying alignment
 // last can invert the sweep when the forearm is bent towards the body.
 const pitch=sweep*arc*winding;
 r.armR.x+=Math.max(-Math.max(.14,angle-.65),Math.min(3.1-angle,pitch));
 // Load above the incoming shuttle before sweeping across chest height.
 // With the taller shoulder the strings otherwise graze it on the backswing.
 if(down&&(shot==='drive'||brush))r.armR.x+=(brush ? .46 : .66)*sample([0,1,0,0,0],t);
 // Neutral GLB shaft points up, 18 degrees out. Curl the wrist in opposite
 // directions to present the two faces and snap through a cut or net brush.
 // Triangle from shoulder to grip to string bed. Shorten the reach for a
 // close return by folding the wrist, without moving the grip in the hand.
 const dx=athlete.wristX-athlete.shoulderX,dy=athlete.wristY-athlete.shoulderY;
 const grip=Math.hypot(dx,dy), shaft=.365*racketScale*athlete.racket;
 // A low step brings the shoulder forward and down. Measure from that
 // shoulder so the grip folds in for a close net return.
 const step = lowStep(shot);
 shoulder.set(athlete.shoulderX, athlete.shoulderY, 0);
 if (step) {
  shoulder.y -= athlete.waistY;
  shoulder.applyEuler(r.torso);
  shoulder.y += athlete.waistY - .035 - .084*step;
  shoulder.z -= hipTravel*step;
 }
 shoulder.multiplyScalar(scale);
 const distance=phase<0 ? .82 : Math.hypot(contact.x-shoulder.x,height-shoulder.y,contact.z-shoulder.z)*(1-held)+.82*held;
 const alpha=Math.acos(clamp(((distance/scale)**2-grip**2-shaft**2-athlete.wristZ**2)/(2*grip*shaft),.995));
 const wrist=Math.min(2.95,Math.atan2(dy,dx)-.4*Math.PI+(hand==='back'?2*Math.PI-alpha:alpha));
 const cut = Math.min(1, Math.max(0, (t-.25)*4));
 const pitchAtGrip = slice ? .09 + .27*cut*cut*(3-2*cut) : brush ? .22 : .09;
 r.wrist.set(pitchAtGrip*weight,side*.24*winding,
   wrist*sample([.43,.97,1,.97,.37],t));
 return technique(out,shot??(down?'halfSmash':null),hand,t,motion);
}
