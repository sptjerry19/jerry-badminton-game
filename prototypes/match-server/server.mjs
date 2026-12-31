import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'vite';
import {Vector3} from 'three';

const PORT=Number(process.env.D01_PORT??5191), CAP=Number(process.env.D01_ROOM_CAP??1);
const DEFER_SEND=process.env.D01_DEFER_SEND==='1', OUTBOX_LIMIT=256;
const EXPECTED=Number(process.env.D01_EXPECTED_ROOMS??1);
const DT=1/120, INTERVAL=1000/120, MAX_TICKS=21600;
const vite=await createServer({configFile:false,server:{host:'127.0.0.1',port:PORT,strictPort:true,watch:null}});
const {HeadlessSingles}=await vite.ssrLoadModule('/src/simulation/HeadlessSingles.ts');
const {MatchRoster}=await vite.ssrLoadModule('/src/game/MatchRoster.ts');
const {emptyIntent}=await vite.ssrLoadModule('/src/game/types.ts');
const {GLTFLoader}=await vite.ssrLoadModule('/src/core/GltfLoader.ts');
const glb=await readFile('public/models/athlete.glb');
const sourcePaths=['src/simulation/HeadlessSingles.ts','src/simulation/MatchTick.ts','src/simulation/SimulationFigure.ts','src/simulation/AdvanceFigure.ts','src/game/GameConfig.ts','prototypes/match-server/server.mjs','public/models/athlete.glb'];
const sourceDigest=Object.fromEntries(await Promise.all(sourcePaths.map(async path=>[path,createHash('sha256').update(await readFile(path)).digest('hex')])));
const {scene}=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
const roster=new MatchRoster({localControllerSeatId:null,viewerSeatId:null,seats:[
 {id:'s1',teamId:'A',side:'near',characterId:'kai',displayName:'Guest A',inputSource:'remote'},
 {id:'s2',teamId:'B',side:'far',characterId:'mai',displayName:'Guest B',inputSource:'remote'},
]});
const rooms=new Map(), peers=new Map(), token=randomUUID();
const flags=['sprint','jumpPressed','lungePressed','powerHeld','powerPressed','powerReleased','softHeld','softPressed','softReleased','backHeld','cancel','smashPressed'];
const p95=a=>[...a].sort((a,b)=>a-b)[Math.max(0,Math.ceil(a.length*.95)-1)]??0;
const bytes=o=>Buffer.byteLength(JSON.stringify(o));
const send=(peer,event,data)=>{
 if(peer.client.socket.readyState!==1||peer.client.socket.bufferedAmount>256*1024)return false;
 peer.client.send(event,data);return true;
};
let next=Infinity, pump;
const batchSpans=[], coreSpans=[], syncTransportSpans=[], deferredTransportSpans=[], loopQueue=[], pumpGaps=[], outbox=[];
let sendPending=false;
let lastPumpAt=null;
function snapshot(room) {
 const {match,tick,seq}=room,{players,shuttle,flow}=match;
 return {tick,seq,score:{...flow.rules.score},server:flow.rules.server,phase:flow.state,
  near:players.near.pos.toArray(),far:players.far.pos.toArray(),cork:shuttle.state.pos.toArray(),live:shuttle.inPlay,calls:room.calls.slice(-4),hits:room.hits.slice(-8)};
}
function ready(peer,room) {send(peer,'d01:join',{side:peer.side,room:room.id,...snapshot(room)});}
function report(room) {
 const ms=(room.finishedAt??performance.now())-room.started,cpu=process.cpuUsage(room.cpu);
 return {room:room.id,sourceDigest,deferred:DEFER_SEND,error:room.error??null,pendingSnapshots:room.pending,p95OutboundQueueMs:p95(room.outboundLag),ticks:room.tick,sent:room.sent,wallSeconds:ms/1000,cpuMs:(cpu.user+cpu.system)/1000,
  activeAtStart:room.activeAtStart,appBytesIn:room.in,appBytesOut:room.out,p95InputQueueMs:p95(room.delays),
  p95StepMs:p95(room.steps),rallySamples:room.rallySteps.length,p95RallyStepMs:p95(room.rallySteps),p95RallyPoseMs:p95(room.rallyPose),p95RallyCollisionMs:p95(room.rallyCollision),p95CoreBatchMs:p95(coreSpans),p95SyncTransportBatchMs:p95(syncTransportSpans),p95DeferredTransportPumpMs:p95(deferredTransportSpans),p95PoseMs:p95(room.pose),p95CollisionMs:p95(room.collision),p95AllRoomsMs:p95(batchSpans),p95SchedulerQueueMs:p95(loopQueue),maxSchedulerQueueMs:loopQueue.reduce((max,n)=>Math.max(max,n),0),pumpGaps:pumpGaps.slice(-20),wallTickBuckets:room.wallTicks,wallBroadcastBuckets:room.wallSent,wallScheduledBuckets:room.wallScheduled,
  memory:process.memoryUsage(),snapshot:snapshot(room)};
}
function finish(room) {
 const m=report(room);
 for(const peer of room.peers)send(peer,'d01:report',m);
 console.log(JSON.stringify(m));
}
function requestSend(delay=false){
 if(sendPending)return;
 sendPending=true;
 const drain=()=>{
  sendPending=false;const started=performance.now();
  while(outbox.length&&performance.now()-started<2){
   const job=outbox[0],{room}=job;
   if(room.error){outbox.shift();continue;}
   if(!job.wire){job.wire=JSON.stringify({type:'custom',event:'d01:snapshot',data:job.data});job.appBytes=bytes(job.data);}
   const blocked=job.pending.find(peer=>peer.client.socket.readyState!==1||peer.client.socket.bufferedAmount>256*1024);
   if(blocked){deferredTransportSpans.push(performance.now()-started);requestSend(true);return;}
   for(const peer of job.pending){peer.client.socket.send(job.wire);room.sent[peer.side]++;room.out[peer.side]+=job.appBytes;}
   room.outboundLag.push(performance.now()-job.at);const bucket=Math.floor((performance.now()-room.started)/1000);room.wallSent[bucket]=(room.wallSent[bucket]??0)+1;
   outbox.shift();if(--room.pending===0&&room.stopped)finish(room);
  }
  deferredTransportSpans.push(performance.now()-started);if(outbox.length)requestSend();
 };
 if(delay)setTimeout(drain,4);else setImmediate(drain);
}
function scheduledSnapshot(room,data){
 if(!DEFER_SEND){
  const bucket=Math.floor((performance.now()-room.started)/1000);room.wallSent[bucket]=(room.wallSent[bucket]??0)+1;
  for(const peer of room.peers)if(send(peer,'d01:snapshot',data)){room.sent[peer.side]++;room.out[peer.side]+=bytes(data);}
  return;
 }
 if(outbox.length>=OUTBOX_LIMIT){room.error='outbound backlog exceeded safe test envelope';room.stopped=true;finish(room);return;}
 room.pending++;outbox.push({room,data,at:performance.now(),pending:[...room.peers]});requestSend();
}
function runTick() {
 const monotonic=performance.now();if(lastPumpAt!==null&&monotonic-lastPumpAt>100)pumpGaps.push({atMs:monotonic,gapMs:monotonic-lastPumpAt,targetMs:next,overdueMs:monotonic-next});lastPumpAt=monotonic;
 const sample=performance.now(), due=next;
 let catchUp=0;
 while(next<=performance.now()&&catchUp++<5){
  const start=performance.now(), active=[...rooms.values()].filter(r=>r.started!==null&&!r.stopped);
  if(!active.length){next=Infinity;lastPumpAt=null;return;}
  loopQueue.push(Math.max(0,start-next));if(loopQueue.length>21600)loopQueue.shift();
  let batchCore=0,batchTransport=0;
  for(const room of active){
   const begin=performance.now(), input={};
   for(const peer of room.peers){
    const command=peer.queue[0]?.tick<=room.tick+1?peer.queue.shift():null;
    if(command){
     input[peer.side]=command.intent;room.delays.push(begin-command.arrived);
     const a=performance.now();send(peer,'d01:ack',{seq:command.seq,tick:room.tick+1});batchTransport+=performance.now()-a;
    }
   }
   const wallSecond=Math.floor((begin-room.started)/1000);room.wallTicks[wallSecond]=(room.wallTicks[wallSecond]??0)+1;const wasRally=room.match.flow.state==="rally";room.component={pose:0,collision:0};const coreStart=performance.now();room.match.step(DT,input);batchCore+=performance.now()-coreStart;room.tick++;room.steps.push(performance.now()-begin);room.pose.push(room.component.pose);room.collision.push(room.component.collision);if(wasRally){room.rallySteps.push(performance.now()-coreStart);room.rallyPose.push(room.component.pose);room.rallyCollision.push(room.component.collision);}
   if(room.tick%6===0){
    const data=snapshot(room);room.wallScheduled[wallSecond]=(room.wallScheduled[wallSecond]??0)+1;
    const outStart=performance.now();scheduledSnapshot(room,data);batchTransport+=performance.now()-outStart;
   }
   if(room.tick>=MAX_TICKS){room.stopped=true;room.finishedAt=performance.now();if(room.pending===0&&!room.error)queueMicrotask(()=>finish(room));}
  }
  coreSpans.push(batchCore);syncTransportSpans.push(batchTransport);batchSpans.push(performance.now()-start);if(batchSpans.length>21600)batchSpans.shift();
  next+=INTERVAL;
 }
 if(Number.isFinite(next))pump=setTimeout(runTick,Math.max(0,next-performance.now()));
}
function launch(room) {
 if(room.started!==null||room.peers.length!==2)return;
 room.match.start();room.activeAtStart=[...rooms.values()].filter(r=>r.started!==null&&!r.stopped).length+1;
 room.started=performance.now();room.cpu=process.cpuUsage();
 for(const peer of room.peers)ready(peer,room);
 if(!Number.isFinite(next)){lastPumpAt=null;pumpGaps.length=0;batchSpans.length=0;coreSpans.length=0;syncTransportSpans.length=0;deferredTransportSpans.length=0;loopQueue.length=0;next=performance.now()+INTERVAL;pump=setTimeout(runTick,0);}
}
vite.ws.on('d01:join',async (msg,client)=>{
 if(!msg||msg.token!==token||peers.has(client.socket))return;
 const id=String(msg.room??'');if(!/^[a-z0-9-]{1,24}$/.test(id))return;
 let room=rooms.get(id);
 if(!room){
  if(rooms.size>=CAP){client.send('d01:full',{max:CAP});return;}
  room={id,peers:[],match:null,tick:0,seq:0,calls:[],hits:[],started:null,stopped:false,steps:[],delays:[],pending:0,outboundLag:[],pose:[],collision:[],rallySteps:[],rallyPose:[],rallyCollision:[],component:{pose:0,collision:0},wallTicks:{},wallSent:{},wallScheduled:{},
   sent:{near:0,far:0},in:{near:0,far:0},out:{near:0,far:0}};
  rooms.set(id,room);
  room.creating=HeadlessSingles.create(scene,{seed:314159,points:11,difficulty:'normal',roster}).then(match=>{
   room.match=match;
   const measure=(target,key,bucket)=>{const original=target[key].bind(target);target[key]=(...args)=>{const t=performance.now();try{return original(...args);}finally{room.component[bucket]+=performance.now()-t;}};};
   for(const f of Object.values(match.figures)){measure(f.animation,'update','pose');measure(f.swing,'resolveContact','collision');}measure(match.shuttle,'step','collision');
   match.events.on('shuttleHit',e=>{room.hits.push({tick:room.tick+1,owner:e.owner,shot:e.shot});if(room.hits.length>8)room.hits.shift();});match.events.on('rallyEnded',e=>{room.seq++;room.calls.push(e.result.call);});
  });
 }
 if(room.peers.length>=2||room.stopped){client.send('d01:full',{max:2});return;}
 const peer={client,side:room.peers.length?'far':'near',last:0,queue:[],room};room.peers.push(peer);peers.set(client.socket,peer);
 client.socket.once('close',()=>{peers.delete(client.socket);if(room.tick<MAX_TICKS)room.error='peer disconnected';room.stopped=true;if(room.peers.every(p=>!peers.has(p.client.socket)))rooms.delete(id);});
 await room.creating;
 const readyRooms=[...rooms.values()].filter(r=>r.match&&r.peers.length===2&&!r.stopped&&r.started===null);
 if(readyRooms.length>=EXPECTED)for(const ready of readyRooms)launch(ready);
});
vite.ws.on('d01:input',(msg,client)=>{
 const peer=peers.get(client.socket);
 if(!peer||peer.room.stopped||!msg||!Number.isSafeInteger(msg.seq)||msg.seq<=peer.last||peer.queue.length>=32)return;
 const i=emptyIntent(), src=msg.intent??{}, bound=(n,l)=>Number.isFinite(n)?Math.max(-l,Math.min(l,n)):0;
 i.moveX=bound(src.moveX,1);i.moveY=bound(src.moveY,1);i.facingYaw=bound(src.facingYaw,Math.PI);
 i.aim=new Vector3(bound(src.aimX,8),0,bound(src.aimZ,8));for(const key of flags)i[key]=src[key]===true;
 const tick=msg.targetTick??peer.room.tick+1; if(!Number.isSafeInteger(tick)||tick<=peer.room.tick||tick>peer.room.tick+120)return; peer.last=msg.seq;peer.queue.push({seq:msg.seq,tick,intent:i,arrived:performance.now()}); peer.queue.sort((a,b)=>a.tick-b.tick||a.seq-b.seq);peer.room.in[peer.side]+=bytes(msg);
});
await vite.listen();
console.log(JSON.stringify({url:'http://127.0.0.1:'+PORT+'/prototypes/match-server/index.html?token='+token,cap:CAP,...(process.env.D01_VIRTUAL==='1'?{wsToken:vite.config.webSocketToken}: {})}));
if(process.env.D01_PROGRESS==='1'){setInterval(()=>console.log(JSON.stringify({progress:true,nowMs:performance.now(),next,rooms:[...rooms.values()].map(r=>({id:r.id,tick:r.tick,sent:r.sent,peers:r.peers.length,stopped:r.stopped})),lastGap:pumpGaps.at(-1)})),15000).unref();}
process.on('SIGINT',async()=>{clearTimeout(pump);await vite.close();process.exit(0);});
