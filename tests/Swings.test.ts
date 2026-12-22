import { expect,it } from 'vitest';
import { Vector3 } from 'three';
import { createPose } from '../src/player/Pose';
import { rallyPose, servePose, swingPose } from '../src/player/poses/Swings';
import { config } from '../src/game/GameConfig';
import type { ShotType } from '../src/game/types';

it('flexes the elbow before each stroke, extends into contact and recovers', () => {
 for (const shot of ['serveShort','serveLong','netShot','lift','drive','clear','drop','halfSmash'] as const) {
  const pose = (t: number) => shot === 'serveShort' || shot === 'serveLong'
   ? servePose(shot === 'serveShort', t, createPose())
   : rallyPose(shot !== 'lift','fore',shot,t,0,new Vector3(.42,1.1,-.5),createPose());
  const contact = pose(.5).rot.elbowR.x;
  expect(contact).toBeGreaterThan(0);
  expect(pose(.25).rot.elbowR.x).toBeGreaterThan(contact + .4);
  expect(pose(1).rot.elbowR.x).toBeGreaterThan(contact);
 }
});

it('loads the overheads together and varies the follow-through for both players',()=>{
 for(const bot of [false,true]){
  const pose=(shot:ShotType,t:number)=>bot
   ?swingPose('overhead','fore',t,1,new Vector3(),createPose(),0,shot)
   :rallyPose(true,'fore',shot,t,1,new Vector3(.42,1.48,-.5),createPose());
  expect(pose('clear',.25)).toEqual(pose('drop',.25));
  expect(pose('clear',.25)).toEqual(pose('halfSmash',.25));
  expect(pose('clear',.25).rot.armL.x).toBeGreaterThan(1.5);
  expect(pose('drop',.75).rot.armR.x).toBeGreaterThan(pose('clear',.75).rot.armR.x);
  expect(pose('halfSmash',.75).rot.torso.x).toBeLessThan(pose('clear',.75).rot.torso.x);
 }
});

it('steps forward for the net, lifts through a low contact and stays wide for a drive',()=>{
 const pose=(shot:ShotType,t:number)=>rallyPose(shot!=='lift','fore',shot,t,0,new Vector3(.42,.7,-.5),createPose()).rot;
 expect(pose('netShot',.5).legR.x).toBeGreaterThan(pose('drive',.5).legR.x);
 expect(pose('netShot',.5).armL.x).toBeLessThan(0);
 expect(pose('lift',.75).armR.x).toBeGreaterThan(pose('netShot',.75).armR.x);
 expect(pose('drive',.5).legR.z).toBeGreaterThan(pose('lift',.5).legR.z);
});
it('samples repeatably and limits lateral reach',()=>{
 const s=(x:number)=>swingPose('overhead','fore',0.5,1,new Vector3(x,0,0),createPose());
 expect(s(900)).toEqual(s(config.swing.reachX)); expect(s(0.2)).toEqual(s(0.2));
 expect(s(0.2)).not.toEqual(s(0));
});
it('retains the raised racket through a charged mouse release',()=>{
 const pose=(phase:number)=>rallyPose(true,'fore','halfSmash',phase,1,new Vector3(.4,1.5,-.5),createPose());
 expect(pose(0)).toEqual(pose(-1));
});
it('mirrors the pose key across the body and supports a low serve',()=>{
 const v=new Vector3();
 const f=swingPose('side','fore',0.5,1,v,createPose());
 const b=swingPose('side','back',0.5,1,v,createPose());
 expect(b.rot.armR.z).toBeCloseTo(-f.rot.armR.z);
 expect(b.rot.torso.y).toBeCloseTo(-f.rot.torso.y);
 expect(swingPose('serve','fore',0.5,1,v,createPose()).rot.armR.x)
 .toBeLessThan(swingPose('overhead','fore',0.5,1,v,createPose()).rot.armR.x);
});
