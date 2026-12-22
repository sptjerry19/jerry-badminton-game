import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'file:///C:/Users/Admin/lemo-opuscar/node_modules/playwright-core/index.mjs';

const {url,wsToken}=JSON.parse((await readFile(process.argv[2],'utf8')).split(/\r?\n/)[0]);
const base=new URL(url), token=base.searchParams.get('token');
if(base.hostname!=='127.0.0.1'||!wsToken||!token)throw Error('Vite loopback transport required');
const n=Number(process.argv[3]??10), label=process.argv[4]??'virtual';
const browser=await chromium.launch({channel:'chrome'});
const sockets=[];
const timers=[];
const reports=[];
const summary=(r)=>({room:r.room,ticks:r.ticks,sent:r.sent,p95StepMs:r.p95StepMs,p95CoreBatchMs:r.p95CoreBatchMs,
 p95SyncTransportBatchMs:r.p95SyncTransportBatchMs,p95DeferredTransportPumpMs:r.p95DeferredTransportPumpMs,p95OutboundQueueMs:r.p95OutboundQueueMs,
 p95AllRoomsMs:r.p95AllRoomsMs,p95SchedulerQueueMs:r.p95SchedulerQueueMs,error:r.error,wallSeconds:r.wallSeconds});
const standalone=(i)=>new Promise((resolve,reject)=>{
 const wsurl=new URL(base.origin);wsurl.protocol='ws:';wsurl.searchParams.set('token',wsToken);
 const ws=new WebSocket(wsurl,'vite-hmr');sockets.push(ws);let received=0,lastTick=0,seq=0,timer;
 const send=(event,data)=>ws.send(JSON.stringify({type:'custom',event,data}));
 ws.addEventListener('open',()=>send('d01:join',{token,room:'virtual-'+Math.floor(i/2)}));
 ws.addEventListener('error',reject);
 ws.addEventListener('message',e=>{
  const msg=JSON.parse(e.data);
  if(msg.event==='d01:join'){
   const side=msg.data.side, far=side==='far';
   timer=setInterval(()=>send('d01:input',{seq:++seq,intent:{moveX:0,moveY:0,facingYaw:far?Math.PI:0,aimX:0,aimZ:far?3:-3,powerHeld:false,softHeld:false}}),1000/60);
   timers.push(timer);
  }
  if(msg.event==='d01:snapshot'){
   if(msg.data.tick<=lastTick){reject(Error('snapshot regression'));return;}
   lastTick=msg.data.tick;received++;
  }
  if(msg.event==='d01:report'){clearInterval(timer);resolve({received,lastTick,report:msg.data});}
  if(msg.event==='d01:full')reject(Error('capacity denied'));
 });
});
const deadline=new Promise((_,reject)=>timers.push(setTimeout(()=>reject(Error('D01 supplemental wall timeout')),260000)));
try{
 const browserPeers=Array.from({length:2},async()=>{
  const ctx=await browser.newContext(),page=await ctx.newPage(),target=new URL(base.href);
  target.searchParams.set('room','browser');
  await page.goto(target.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.d01Report,undefined,{timeout:260000});
  return page.evaluate(()=>window.d01Report);
 });
 const outcomes=await Promise.race([Promise.all([...browserPeers,...Array.from({length:(n-1)*2},(_,i)=>standalone(i))]),deadline]);
 reports.push(outcomes[0],...outcomes.slice(2).filter((_,i)=>i%2===0).map(v=>v.report));
 const browserSame=JSON.stringify(outcomes[0].snapshot)===JSON.stringify(outcomes[1].snapshot);
 const clientsComplete=browserSame&&outcomes.slice(2).every(v=>v.received===3600&&v.lastTick===21600);
 const data={label,clientMix:{chromium:2,node:(n-1)*2},clientsComplete,rooms:reports,
   virtualClients:outcomes.slice(2).map(o=>({received:o.received,lastTick:o.lastTick}))};
 await writeFile('production/qa/evidence/D01/'+label+'.json',JSON.stringify(data,null,2));
 console.log(JSON.stringify({label,clientsComplete,rooms:reports.map(summary)}));
 if(!clientsComplete||reports.some(x=>x.error||x.ticks!==21600||x.sent.near!==3600||x.sent.far!==3600))process.exitCode=1;
}finally{for(const t of timers)clearTimeout(t);for(const ws of sockets)ws.close();await browser.close();}
