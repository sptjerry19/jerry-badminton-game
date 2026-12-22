// D03: authoritative 1v1 match for two local windows. Loopback only, guests only.
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {randomInt,randomUUID} from 'node:crypto';
import {createServer} from 'vite';

const PORT=Number(process.env.D03_PORT??5194), CAP=Number(process.env.D03_ROOM_CAP??1);
const SEED=process.env.D03_SEED===undefined?null:Number(process.env.D03_SEED);
const MAX_STALL_MS=250, LOG_EVERY_MS=5000, LINGER_TICKS=240, BUFFER_LIMIT=256*1024;
const root=fileURLToPath(new URL('../../',import.meta.url));
const vite=await createServer({root,configFile:false,cacheDir:'node_modules/.vite-d03',
 optimizeDeps:{entries:['prototypes/match-server/d03.html'],include:['three']},
 server:{host:'127.0.0.1',port:PORT,strictPort:true,watch:null}});
const {MatchRoom}=await vite.ssrLoadModule('/prototypes/match-server/MatchRoom.ts');
const {parseSimulationTemplate}=await vite.ssrLoadModule('/src/simulation/SimulationFigure.ts');
const {PROTOCOL_VERSION}=await vite.ssrLoadModule('/src/net/Protocol.ts');
const {netConfig}=await vite.ssrLoadModule('/src/net/NetConfig.ts');
const glb=await readFile(root+'public/models/athlete.glb');
const template=await parseSimulationTemplate(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength));
const INTERVAL=1000/netConfig.tickRate, token=randomUUID();
const rooms=new Map(), peers=new Map();

function send(peer,event,data){
 const {socket}=peer.client;
 if(socket.readyState!==1||socket.bufferedAmount>BUFFER_LIMIT)return;
 const wire=JSON.stringify({type:'custom',event,data});
 peer.bytesOut+=Buffer.byteLength(wire);socket.send(wire);
}
function report(entry){
 const {room}=entry,seconds=room.tick/netConfig.tickRate;
 return {match:room.id,ticks:room.tick,seconds,score:room.match.flow.rules.score,winner:room.match.flow.rules.winner(),
  rallies:room.log.filter(e=>e.type==='rally'),hits:room.log.filter(e=>e.type==='hit').length,rejected:room.rejected,
  droppedMs:Math.round(entry.droppedMs),maxStepMs:entry.maxStepMs,
  bytesPerSecond:Object.fromEntries(entry.peers.map(p=>[p.side,{in:Math.round(p.bytesIn/seconds),out:Math.round(p.bytesOut/seconds)}]))};
}
function close(entry,why){
 if(entry.closed)return;
 entry.closed=true;clearTimeout(entry.timer);
 if(rooms.get(entry.name)===entry)rooms.delete(entry.name);
 const summary=entry.room?report(entry):null;
 for(const p of entry.peers){send(p,'d03:closed',{why,report:summary});peers.delete(p.client.socket);}
 console.log(JSON.stringify({closed:why,...summary,rallies:summary?.rallies.length}));
}
/** Real time drives fixed ticks; a long stall is dropped rather than replayed in a burst. */
function pump(entry){
 const {room}=entry,now=performance.now();
 if(now-entry.next>MAX_STALL_MS){entry.droppedMs+=now-entry.next;entry.next=now;}
 try{
  while(entry.next<=performance.now()&&!entry.closed){
   const started=performance.now();
   for(const {side,snapshot} of room.step())for(const p of entry.peers)if(p.side===side)send(p,'d03:snapshot',snapshot);
   entry.maxStepMs=Math.max(entry.maxStepMs,performance.now()-started);
   entry.next+=INTERVAL;
   if(room.settled&&++entry.settledTicks>LINGER_TICKS)return close(entry,'finished');
  }
 }catch(error){console.error(error);return close(entry,'server error');}
 const rejected=Object.entries(room.rejected).filter(([why])=>why!=='duplicate');
 if(rejected.length&&now-entry.loggedAt>LOG_EVERY_MS){
  const text=JSON.stringify(Object.fromEntries(rejected));
  if(text!==entry.logged)console.warn('rejected',room.id,entry.logged=text);
  entry.loggedAt=now;
 }
 entry.timer=setTimeout(pump,Math.max(0,entry.next-performance.now()),entry);
}
vite.ws.on('d03:join',async(msg,client)=>{
 if(msg?.token!==token||peers.has(client.socket))return;
 if(msg.version!==PROTOCOL_VERSION)return client.send('d03:refused',{why:'Phiên bản không khớp, hãy tải lại trang'});
 const name=String(msg.room??'');if(!/^[a-z0-9-]{1,24}$/.test(name))return;
 let entry=rooms.get(name);
 if(!entry&&rooms.size>=CAP||entry?.peers.length>=2)return client.send('d03:refused',{why:'Phòng hoặc máy chủ đã đầy'});
 if(!entry){
  entry={name,peers:[],room:null,closed:false,timer:null,next:0,settledTicks:0,droppedMs:0,maxStepMs:0,loggedAt:0,logged:''};
  rooms.set(name,entry);
 }
 const peer={client,side:entry.peers.length?'far':'near',entry,bytesIn:0,bytesOut:0};
 entry.peers.push(peer);peers.set(client.socket,peer);
 client.socket.once('close',()=>{if(peers.get(client.socket)===peer)close(entry,'left');});
 if(entry.peers.length<2)return client.send('d03:waiting',{});
 try{entry.room=await MatchRoom.create(template,{id:randomUUID(),seed:SEED??randomInt(2**31)});}
 catch(error){console.error(error);return close(entry,'server error');}
 if(entry.closed)return;
 for(const p of entry.peers)send(p,'d03:start',{side:p.side,match:entry.room.id});
 entry.next=performance.now()+INTERVAL;pump(entry);
});
vite.ws.on('d03:input',(packet,client)=>{
 const peer=peers.get(client.socket);if(!peer?.entry.room)return;
 peer.bytesIn+=Buffer.byteLength(JSON.stringify(packet)??'');
 peer.entry.room.receive(peer.side,packet);
});
vite.ws.on('d03:leave',(_,client)=>{const peer=peers.get(client.socket);if(peer)close(peer.entry,'left');});
await vite.listen();
console.log('Mở địa chỉ này trong hai cửa sổ:');
console.log('http://127.0.0.1:'+PORT+'/prototypes/match-server/d03.html?token='+token);
process.on('SIGINT',async()=>{for(const entry of rooms.values())close(entry,'server stopped');await vite.close();process.exit(0);});
