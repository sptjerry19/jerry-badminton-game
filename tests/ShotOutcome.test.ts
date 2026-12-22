import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { computeOutcome, type OutcomeInput } from '../src/shots/ShotOutcome';
import { config } from '../src/game/GameConfig';
import { predictLanding, integrateShuttle, simulateUntil } from '../src/shuttle/ShuttlePhysics';
import { inSingles, netTopY } from '../src/court/CourtGeometry';
import { sweptShuttleNet } from '../src/shuttle/ShuttleCollision';
const base: OutcomeInput = {shot:'clear',from:new Vector3(0,1.6,4),aim:new Vector3(0,0,-5.5),
errorS:0,centering:1,charge:1,backhand:false,side:'near',rng:()=>0.5};
it('lands a centered clear close to the requested aim',()=>{
 const aim=new Vector3(1,0,-5.5), out=computeOutcome({...base,aim});
 expect(predictLanding({pos:base.from,vel:out.vel},config.shuttle)?.pos.distanceTo(aim)).toBeLessThan(0.3);
});
it('biases early and late in opposite directions in both player frames',()=>{
 for(const side of ['near','far'] as const) {
  const z=side==='near'?1:-1, from=base.from.clone().multiplyScalar(z).setY(1.6);
  const aim=base.aim.clone().multiplyScalar(z);
  const early=computeOutcome({...base,side,from,aim,errorS:-0.08,scatterMul:0});
  const late=computeOutcome({...base,side,from,aim,errorS:0.08,scatterMul:0});
  expect(early.target.x*z).toBeLessThan(-0.45); expect(early.target.z*z).toBeLessThan(-5.85);
  expect(late.target.x*z).toBeGreaterThan(0.45); expect(late.target.z*z).toBeGreaterThan(-5.15);
 }
});
it('caps a net shot and computes smash speed and backhand penalty',()=>{
 expect(computeOutcome({...base,shot:'netShot'}).target.z).toBeGreaterThanOrEqual(-2.6);
 expect(computeOutcome({...base,shot:'jumpSmash'}).speed).toBeCloseTo(52);
 expect(computeOutcome({...base,shot:'jumpSmash',backhand:true}).speed).toBeCloseTo(44.2);
});
it.each([3.55,5])('clears the net on a well-timed standing smash from z=%s',z=>{
 for(const depth of [3,5.5]){
  const from=new Vector3(0,1.65,z),aim=new Vector3(0,0,-depth);
  const out=computeOutcome({...base,from,aim,shot:'halfSmash',upstroke:false,scatterMul:0,errorS:-.025});
  const state={pos:from.clone(),vel:out.vel.clone()};
  for(let j=0;j<360&&state.pos.z>0;j++)integrateShuttle(state,config.shuttle,1/120);
  expect(state.pos.z).toBeLessThanOrEqual(0);
  expect(state.pos.y).toBeGreaterThan(netTopY(state.pos.x)+config.shuttle.radius);
  // At full range the half-smash speed cap may leave the shot short.
  const landing=predictLanding(state,config.shuttle)!.pos;
  expect(inSingles(landing.x,landing.z,'far')).toBe(true);
 }
});
it('lowers the net crossing for a late low drop',()=>{
 const from=new Vector3(0,0.5,1);
 const cross=(e:number)=>{
   const out=computeOutcome({...base,from,shot:'drop',errorS:e,scatterMul:0});
   const s={pos:from.clone(),vel:out.vel.clone()};
   for(let i=0;i<720 && s.pos.z>0;i++) integrateShuttle(s,config.shuttle,1/240);
   return s.pos.y;
 };
 expect(cross(0.08)).toBeLessThan(cross(0)); expect(cross(0.08)).toBeLessThan(netTopY(0)+0.15);
});

it('Easy assist gives reachable phông, bỏ nhỏ and lướt a playable net clearance',()=>{
 for(const [shot,from,aim,errorS] of [
  ['clear',new Vector3(0,1.55,4),new Vector3(0,0,-5.5),0.035],
  ['drop',new Vector3(0,1.35,3),new Vector3(0,0,-2.4),0.045],
  ['drive',new Vector3(0,0.96,3.5),new Vector3(0,0,-5),0.035],
  ['clear',new Vector3(-1,1.8,5.3),new Vector3(0.9,0,-5.8),0.025],
  ['drop',new Vector3(0.8,1.5,4.7),new Vector3(-0.8,0,-2.0),0.045],
  ['drive',new Vector3(-0.8,1.18,2.0),new Vector3(1.0,0,-4.2),0.03],
 ] as const){
  const out=computeOutcome({...base,shot,from,aim,errorS,assist:true,scatterMul:0});
  const s={pos:from.clone(),vel:out.vel.clone()};
  let crossing:number|undefined;
  for(let j=0;j<720 && s.pos.y>config.shuttle.corkRadius;j++){
   const prev=s.pos.clone();integrateShuttle(s,config.shuttle,1/120);
   if(prev.z>0&&s.pos.z<=0)crossing=prev.y+(s.pos.y-prev.y)*prev.z/(prev.z-s.pos.z);
  }
  expect(crossing,shot).toBeGreaterThan(netTopY(0)+config.shuttle.radius);
  expect(s.pos.distanceTo(aim),shot).toBeLessThan(0.8);
 }
});


it.each([
 ['clear', new Vector3(0,1.55,4), new Vector3(0,0,-5.5)],
 ['drop', new Vector3(0,1.65,1.7), new Vector3(0,0,-1.5)],
] as const)('raises the human %s arc with charge while retaining the intended landing point', (shot,from,aim)=>{
 const arc=(charge:number)=>{
  const out=computeOutcome({...base,shot,from,aim,charge,upstroke:false,assist:true,scatterMul:0});
  const landed=predictLanding({pos:from,vel:out.vel},config.shuttle);
  expect(landed?.pos.distanceTo(aim)).toBeLessThan(0.8);
  const state={pos:from.clone(),vel:out.vel.clone()};
  let apex=from.y,crossing=0;
  for(let n=0;n<720&&state.pos.y>config.shuttle.corkRadius;n++){
   const prev=state.pos.clone(); integrateShuttle(state,config.shuttle,config.physics.fixedDt);
   apex=Math.max(apex,state.pos.y);
   if(prev.z>0&&state.pos.z<=0)crossing=prev.y+(state.pos.y-prev.y)*prev.z/(prev.z-state.pos.z);
  }
  expect(crossing).toBeGreaterThan(netTopY(0)+config.shuttle.radius);
  return apex;
 };
 expect(arc(1)-arc(0)).toBeGreaterThan(0.04);
});

it('increases fixed-speed human stroke power without changing uncharged bot arcs',()=>{
 const hit={...base,shot:'jumpSmash' as const,from:new Vector3(0,2.9,3),upstroke:false,scatterMul:0};
 expect(computeOutcome({...hit,charge:1}).speed).toBeGreaterThan(computeOutcome({...hit,charge:0}).speed);
 const bot={...base,scatterMul:0};
 expect(computeOutcome({...bot,charge:1}).vel.toArray()).toEqual(computeOutcome({...bot,charge:0}).vel.toArray());
});



function traceSmash(from:Vector3,vel:Vector3){
 const state={pos:from.clone(),vel:vel.clone()};
 const dt=config.physics.fixedDt, radius=config.shuttle.corkRadius;
 const side=Math.sign(from.z);
 let netHit=false,crossing=0;
 const previous=new Vector3();
 for(let n=0;n<360&&state.pos.y>radius;n++){
  previous.copy(state.pos); integrateShuttle(state,config.shuttle,dt);
  if(sweptShuttleNet(previous,state.pos,config.shuttle.radius))netHit=true;
  if(side*previous.z>0&&side*state.pos.z<=0){
   const f=previous.z/(previous.z-state.pos.z);
   const x=previous.x+(state.pos.x-previous.x)*f;
   crossing=previous.y+(state.pos.y-previous.y)*f-netTopY(x);
  }
  if(state.pos.y<=radius)state.pos.lerp(previous,(radius-state.pos.y)/(previous.y-state.pos.y));
 }
 const angle=Math.atan2(vel.y,Math.hypot(vel.x,vel.z))*180/Math.PI;
 return {landing:state.pos,angle,crossing,netHit};
}

it.each([-3,-1.5])('keeps a clean airborne human smash aimed to z=%s downward and clear of the tape',depth=>{
 const from=new Vector3(0,2.8,3.55),aim=new Vector3(0,0,depth);
 const out=computeOutcome({...base,from,aim,shot:'jumpSmash',upstroke:false,charge:.45,scatterMul:0});
 const flight=traceSmash(from,out.vel);
 expect(flight.angle).toBeLessThanOrEqual(-7.99);
 expect(flight.netHit).toBe(false);
 expect(flight.crossing).toBeGreaterThan(config.shuttle.radius);
 expect(inSingles(flight.landing.x,flight.landing.z,'far')).toBe(true);
 expect(flight.landing.distanceTo(aim)).toBeLessThan(depth===-3?.35:1.75);
 expect(out.speed).toBeGreaterThan(29);
});

it('does not turn an infeasible low, far-back human smash into a rising lob',()=>{
 const from=new Vector3(0,2,5),aim=new Vector3(0,0,-3.6);
 const out=computeOutcome({...base,from,aim,shot:'jumpSmash',upstroke:false,scatterMul:0});
 const flight=traceSmash(from,out.vel);
 expect(flight.angle).toBeLessThanOrEqual(-7.99);
 expect(flight.netHit||flight.crossing<=config.shuttle.radius).toBe(true);
});



it('still fits a physically reachable human smash after an early edge contact without hiding its poor grade',()=>{
 const from=new Vector3(.32,2.85,3.55),aim=new Vector3(0,0,-1.5);
 const out=computeOutcome({...base,from,aim,shot:'jumpSmash',upstroke:false,
  charge:.93,centering:.1,errorS:-.068,scatterMul:0});
 const flight=traceSmash(from,out.vel);
 expect(out.grade).toBe('poor');
 expect(out.errorMs).toBe(-68);
 expect(flight.angle).toBeLessThanOrEqual(-7.99);
 expect(flight.netHit).toBe(false);
 expect(flight.crossing).toBeGreaterThan(config.shuttle.radius);
 expect(inSingles(flight.landing.x,flight.landing.z,'far')).toBe(true);
});


it('assisted bot half smash clears the tape from a low standing contact', () => {
  const from = new Vector3(-0.25, 1.38, -3.61);
  const { vel } = computeOutcome({ shot: 'halfSmash', from, aim: new Vector3(1.32, 0, 3.6), errorS: 0.025,
    centering: 0.95, charge: 1, backhand: false, side: 'far', rng: () => 0.5, assist: true });
  const atNet = simulateUntil({ pos: from, vel }, config.shuttle, pos => pos.z >= 0)!;
  expect(atNet.pos.y).toBeGreaterThan(netTopY(atNet.pos.x) + config.shuttle.radius);
});
