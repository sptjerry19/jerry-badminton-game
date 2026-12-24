import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {Vector3} from 'three';
const vite=await createServer({logLevel:'error',appType:'custom',server:{middlewareMode:true,watch:null,ws:false}});
try{
const {HeadlessDoubles}=await vite.ssrLoadModule('/src/simulation/HeadlessDoubles.ts');
const {MatchRoster}=await vite.ssrLoadModule('/src/game/MatchRoster.ts');
const {parseSimulationTemplate}=await vite.ssrLoadModule('/src/simulation/SimulationFigure.ts');
const {config}=await vite.ssrLoadModule('/src/game/GameConfig.ts');
const {emptyIntent}=await vite.ssrLoadModule('/src/game/types.ts');
const {solveByApex}=await vite.ssrLoadModule('/src/shots/ShotSolver.ts');
const glb=await readFile('public/models/athlete.glb'),template=await parseSimulationTemplate(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength));
const A1='s1',A2='s2',B1='s3',B2='s4',dt=config.physics.fixedDt,still={[A1]:{...emptyIntent()}};
const roster=new MatchRoster({localControllerSeatId:null,viewerSeatId:null,seats:[A1,A2,B1,B2].map((id,n)=>({id,teamId:n<2?'A':'B',side:n<2?'near':'far',characterId:'kai',displayName:id,inputSource:n===0?'remote':'bot'}))});
const match=await HeadlessDoubles.create(template,{seed:314159,points:11,difficulty:'normal',roster,firstServer:A1,firstReceiver:B1});match.start();
function hit(id,shot,from,x,z,apex){const {side}=match.seat(id),vel=solveByApex(from,new Vector3(x,0,z),apex,config.shuttle,new Vector3());match.shuttle.launch(from,vel,side,id);match.events.emit('shuttleHit',{owner:side,seatId:id,pos:from.clone(),speed:vel.length(),shot,grade:'good',errorMs:0});match.events.flush();if(match.flow.state!=='rally')throw Error('fixture invalid')}
function openRally(){match.flow.beginServe();match.events.flush();const send=(id,shot)=>{const sign=match.seat(id).side==='near'?1:-1;hit(id,shot,new Vector3(0,1.4,sign*4),0,sign*-5,6)};send(match.rules.serverSeat(),'serveLong');send(match.rules.receiverSeat(),'clear');if(match.rules.server!=='near')send(match.rules.serverSeat(),'clear');}
function place(id,x,z){const {player,figure}=match.seat(id);player.pos.set(x,0,z);player.vel.set(0,0,0);figure.swing.reset();figure.body.reset()}
let hits=[];match.events.on('shuttleHit',e=>{if(e.owner==='far')hits.push({id:e.seatId,shot:e.shot,pos:e.pos.toArray()})});
let rows=[];
for(let n=0;n<20;n++){
 const x=(n%2?1:-1)*(.1+.1*Math.floor(n/2)),z=-4-.6*(n%3),apex=[2.4,3.2,4.5][n%3],together=n>=14;
 openRally();place(A1,2.5,6);place(A2,-2.5,6);place(B1,together?.35:1.45,-3.7);place(B2,together?-.35:-1.45,-3.7);hits=[];
 hit(A1,apex>4?'lift':'drive',new Vector3(0,1.3,4),x,z,apex);const r=match.tactics.log.at(-1),initial={reachable:[...r.reachable],seat:r.seat,reason:r.reason};
 let replay=[];
 for(let k=0;k<4/dt&&r.outcome==='pending';k++){match.step(dt,still);if(together&&k%10===0) replay.push({t:k*dt,seat:r.seat,b1:match.seat(B1).player.pos.toArray(),b2:match.seat(B2).player.pos.toArray(),shuttle:match.shuttle.state.pos.toArray()})}
 for(let k=0;k<.15/dt;k++)match.step(dt,still);
 rows.push({n:n+1,x,z,apex,together,initial,record:JSON.parse(JSON.stringify(r)),hits:[...hits],replay});
}
await writeFile('balls.json',JSON.stringify(rows,null,2));console.log(JSON.stringify({count:rows.length,passed:rows.filter(x=>x.initial.reachable.length&&[B1,B2].includes(x.record.seat)&&Object.keys(x.record.swings).length<=1&&x.hits.length===(x.record.outcome==='returned'?1:0)&&x.record.contacts===x.hits.length).length,outcomes:rows.reduce((a,v)=>(a[v.record.outcome]=(a[v.record.outcome]||0)+1,a),{}),closeReplay:rows.filter(x=>x.together).length}));
}finally{await vite.close()}
