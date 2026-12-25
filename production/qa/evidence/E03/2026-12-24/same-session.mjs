import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const {chromium}=createRequire('D:/jerry/jerryBadminton/frontend/package.json')('playwright-core');
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--mute-audio']});
const c=await b.newContext({viewport:{width:1280,height:720}});
const p=await c.newPage(), errors=[], result={};
p.on('pageerror',e=>errors.push(e.message));
await p.route('**/api/**',r=>r.fulfill({status:401,contentType:'application/json',body:'{}'}));
const click=async re=>p.locator('button:visible').filter({hasText:re}).first().evaluate(e=>e.click());
async function into(points){
 await click(/Chơi ngay/i); await click('Đánh đôi');
 await p.locator('select[aria-label="Điểm thắng"]').selectOption(String(points));
 await click('Vào sân');
 await p.waitForFunction(()=>document.querySelector('.jb-character-load')?.dataset.stage==='ready'||__dev.state().view==='play',null,{timeout:30000});
 if(await p.evaluate(()=>__dev.state().view!=='play')) await click('Vào sân');
 await p.waitForFunction(()=>__dev.state().view==='play');
 return p.evaluate(()=>({score:__dev.state().score,roster:__dev.roster().seats,server:__dev.roster().serverSeatId,receiver:__dev.roster().receiverSeatId}));
}
async function play(){
 return p.evaluate(async ()=>{
  __dev.forceRun(true); __dev.autoplayer(true); 
  const trace=[],seen=new Set(); let secs=0;
  while(__dev.state().view!=='result'&&secs<2400){
   if(__dev.state().view==='pause') [...document.querySelectorAll('button')].find(e=>e.checkVisibility()&&/Tiếp tục/.test(e.textContent))?.click();
   const s=__dev.state(),r=__dev.roster(),key=s.score.near+'-'+s.score.far;
   if(s.flow==='serving'&&!seen.has(key)){seen.add(key);trace.push({score:s.score,server:r.serverSeatId,receiver:r.receiverSeatId,seats:r.seats.map(s=>({id:s.id,side:s.side,pos:s.pos}))});}
   __dev.runSimulation(.1);secs+=.1;
   if(Math.round(secs*10)%200===0)await new Promise(r=>setTimeout(r));
  }
  return {score:__dev.state().score,view:__dev.state().view,secs,trace,shuttleLog:__dev.roster().shuttleLog?.map(r=>({side:r.side,seat:r.seat,reason:r.reason,changes:r.changes,swings:r.swings,hitBy:r.hitBy,outcome:r.outcome,contacts:r.contacts}))};
 });
}
try{
 await p.goto('http://127.0.0.1:5391/badminton/'); await p.waitForFunction(()=>window.__dev?.state().ready,null,{timeout:30000});
 result.start11=await into(11);result.first=await play();
 await p.screenshot({path:'first.png'}); await p.evaluate(()=>__dev.autoplayer(false)); await click(/Về menu/i); await p.waitForFunction(()=>__dev.state().view==='main'); result.lobby=await p.evaluate(()=>__dev.state().view);
 result.start21=await into(21);result.second=await play(); await p.screenshot({path:'second.png'});
}catch(e){result.failure=String(e);console.error(e)}
result.errors=errors;writeFileSync('same-session.json',JSON.stringify(result,null,2)); await b.close();
console.log(JSON.stringify({start11:result.start11?.score,first:result.first?.score,lobby:result.lobby,start21:result.start21?.score,second:result.second?.score,services:[result.first?.trace.length,result.second?.trace.length],missing: [result.first?.trace.filter(x=>!x.server||!x.receiver).length,result.second?.trace.filter(x=>!x.server||!x.receiver).length],failure:result.failure,errors}));
