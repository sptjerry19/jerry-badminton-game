import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'file:///C:/Users/Admin/lemo-opuscar/node_modules/playwright-core/index.mjs';
const url=new URL(process.argv[2]);if(url.hostname!=='127.0.0.1')throw Error('Loopback only');
const proof='production/qa/evidence/D01';await mkdir(proof,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:process.env.D01_VISIBLE!=='1',args:['--enable-unsafe-swiftshader']});
try {
 const label=process.env.D01_LABEL??(process.env.D01_DELAY!==undefined?'delay-'+process.env.D01_DELAY:process.env.D01_SCORE==='1'?'scores':process.env.D01_LONG==='1'?'metrics':'smoke');
 const count=Number(process.env.D01_ROOMS??1);
 const clients=await Promise.all(Array.from({length:count*2},async(_,i)=>{
  const ctx=await browser.newContext();const page=await ctx.newPage();const target=new URL(url.href);
  target.searchParams.set('room','verify-'+Math.floor(i/2));
  if(process.env.D01_DELAY!==undefined)target.searchParams.set('delay',process.env.D01_DELAY);
  if(process.env.D01_FIXTURE||process.env.D01_SCORE==='1')target.searchParams.set('manual','1');
  await page.goto(target.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.d01State?.tick>=6,undefined,{timeout:25000});
  return page;
 }));
 const first=await Promise.all(clients.slice(0,2).map(x=>x.evaluate(()=>window.d01State)));
 if(JSON.stringify(first[0].score)!==JSON.stringify(first[1].score)||first[0].server!==first[1].server)throw Error('Clients disagree');
 const data={clients:first};
 if(process.env.D01_FIXTURE){
  const script=JSON.parse(await readFile(process.env.D01_FIXTURE,'utf8'));data.points=[];
  for(const entry of script){
   await clients[entry.client].waitForFunction(t=>window.d01State.tick>=t,entry.tick);
   if(entry.intent)await clients[entry.client].evaluate(e=>window.d01Command(e.intent,e.targetTick),entry);
   if(entry.expected){
    const {seq,near,far,server}=entry.expected;
    await Promise.all(clients.slice(0,2).map(p=>p.waitForFunction(e=>{const x=window.d01State;return x.seq===e.seq&&x.score.near===e.near&&x.score.far===e.far&&x.server===e.server;},{seq,near,far,server})));
    data.points.push(await Promise.all(clients.slice(0,2).map(p=>p.evaluate(()=>window.d01State))));
   }
  }
 }
 if(process.env.D01_SCORE==='1'){
  const seats={};for(const p of clients.slice(0,2))seats[await p.evaluate(()=>window.d01Side)]=p;
  data.points=[];
  for(let round=0;round<2;round++){
   for(const p of Object.values(seats)) await p.waitForFunction(r=>window.d01State.seq===r&&window.d01State.phase==='serving',round);
   const offset=await seats.near.evaluate(()=>window.d01State.tick+60);
   const a=round===0?-1.29:1.29;
   await seats.near.evaluate(({offset,a})=>{window.d01Command({softPressed:true,aimX:a,aimZ:-2.8},offset+6);window.d01Command({softReleased:true,aimX:a,aimZ:-2.8},offset+39);},{offset,a});
   for(let lo=42;lo<=80;lo+=13){
    await seats.far.waitForFunction(e=>window.d01State.tick>=e.offset+e.lo-16,{offset,lo});
    await seats.far.evaluate(({offset,lo})=>{for(let t=lo;t<=Math.min(80,lo+12);t++)window.d01Command({moveY:1,facingYaw:Math.PI},offset+t);},{offset,lo});
   }
   await seats.far.evaluate(({offset,round})=>window.d01Command({softPressed:true,softReleased:true,facingYaw:Math.PI,aimX:round===0?5:2,aimZ:3.9},offset+90),{offset,round});
   const score=round===0?{near:1,far:0}:{near:1,far:1},call=round===0?'out':'in',server=round===0?'near':'far';
   await Promise.all(Object.values(seats).map(p=>p.waitForFunction(e=>{const x=window.d01State;return x.seq===e.seq&&x.score.near===e.score.near&&x.score.far===e.score.far&&x.calls.at(-1)===e.call&&x.server===e.server&&(e.seq===2||x.phase==='serving');},{seq:round+1,score,call,server},{timeout:12000}))).catch(async err=>{console.error(JSON.stringify(await Promise.all(Object.values(seats).map(p=>p.evaluate(()=>({state:window.d01State,ack:window.d01Ack,side:window.d01Side}))))));throw err;});
   data.points.push(await Promise.all(Object.values(seats).map(p=>p.evaluate(()=>window.d01State))));
  }
 }

 if(process.env.D01_CAP_PROBE==='1'){
  const before=await clients[0].evaluate(()=>window.d01State);
  const extra=await (await browser.newContext()).newPage(),target=new URL(url.href);
  target.searchParams.set('room','overflow');await extra.goto(target.href);
  await extra.waitForFunction(()=>document.querySelector('#status')?.textContent?.includes('đầy'));
  await clients[0].waitForFunction(t=>window.d01State.tick>=t,before.tick+120);
  const after=await clients[0].evaluate(()=>window.d01State);
  if(after.seq!==before.seq||JSON.stringify(after.score)!==JSON.stringify(before.score))throw Error('Existing room changed after rejection');
  data.capacitySmoke={refused:await extra.locator('#status').textContent(),before,after};
  await extra.close();
 }
 if(process.env.D01_DELAY!==undefined){await Promise.all(clients.map(p=>p.waitForFunction(()=>window.d01AckStats().samples>=120)));data.appDelay=await Promise.all(clients.map(p=>p.evaluate(()=>window.d01AckStats())));}
 if(process.env.D01_LONG==='1'){
  await Promise.all(clients.map(p=>p.evaluate(()=>window.d01Heartbeat())));
  await Promise.all(clients.map(p=>p.waitForFunction(()=>window.d01Report,undefined,{timeout:240000})));
  data.measurements=await Promise.all(clients.filter((_,i)=>i%2===0).map(p=>p.evaluate(()=>window.d01Report)));data.clientAck=await Promise.all(clients.map(p=>p.evaluate(()=>window.d01AckStats())));
 }
 await Promise.all(clients.slice(0,2).map((x,i)=>x.screenshot({path:proof+'/'+label+'-guest-'+(i+1)+'.png'})));
 await writeFile(proof+'/'+label+'-browser-'+count+'.json',JSON.stringify(data,null,2));
 console.log(JSON.stringify(data));
}finally {await browser.close();}
