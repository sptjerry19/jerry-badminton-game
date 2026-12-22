// Two real pages against a running d03-server. Usage: node verify-d03.mjs <printed url> <output folder>
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_CORE??'playwright-core');
const url=new URL(process.argv[2]),out=process.argv[3];
if(url.hostname!=='127.0.0.1'||!out)throw Error('Loopback URL and output folder required');
await mkdir(out,{recursive:true});
const PLAY_MS=Number(process.env.D03_PLAY_MS??35000);
const browser=await chromium.launch({executablePath:process.env.CHROME??'/usr/bin/google-chrome',headless:true});
const errors=[],result={};
const need=(ok,why)=>{if(!ok)throw Error(why);};
async function pair(query){
 const pages=[];
 for(const n of [0,1]){
  const page=await browser.newPage({viewport:{width:880,height:780}});
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const target=new URL(url);for(const [k,v] of Object.entries(query))target.searchParams.set(k,v);
  await page.goto(target.href);
  if(n===0)await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('chờ'));
  pages.push(page);
 }
 await Promise.all(pages.map(p=>p.waitForFunction(()=>window.d03?.latest&&window.d03.tick>0)));
 return pages;
}
try{
 // 1. Autoplayed rallies over the middle network profile.
 const [a,b]=await pair({auto:'1',net:'100/20/1'});
 await a.waitForTimeout(PLAY_MS);
 await a.screenshot({path:out+'/tran-A.png'});await b.screenshot({path:out+'/tran-B.png'});
 const read=p=>p.evaluate(()=>({side:window.d03.options.side,match:window.d03.latest.match,rallies:window.d03.rallies,stats:window.d03.stats()}));
 const [ra,rb]=[await read(a),await read(b)],n=Math.min(ra.rallies.length,rb.rallies.length);
 need(n>0&&ra.match===rb.match&&JSON.stringify(ra.rallies.slice(0,n))===JSON.stringify(rb.rallies.slice(0,n)),'Two pages disagree');

 // 2. A opens the menu for two seconds; the server and B carry on.
 const ticks=()=>Promise.all([a,b].map(p=>p.evaluate(()=>window.d03.latest.tick)));
 const before=await ticks();await a.keyboard.press('Escape');
 const still=()=>a.evaluate(()=>JSON.stringify(window.d03.view()));const first=await still();
 await a.waitForTimeout(2000);
 const after=await ticks();need(await still()===first,'A moved behind the menu');
 need(after[1]-before[1]>200,'Server slowed down for the menu');
 // 3. Leaving asks first, then ends the match for both.
 await a.click('#leave');const warning=await a.textContent('#menuText');await a.screenshot({path:out+'/menu-canh-bao.png'});
 need(await a.evaluate(()=>!window.d03Report),'Left without a warning');
 await a.click('#leave');await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.d03Report)));
 const report=await b.evaluate(()=>window.d03Report);
 need(JSON.stringify(report.rallies.slice(0,n))===JSON.stringify(ra.rallies.slice(0,n)),'Pages differ from the server');
 result.auto={network:'RTT 100 ms, dao động 20 ms, mất/lặp/đảo 1%',agreedRallies:n,A:ra.stats,B:rb.stats,menuServerTicks:after[1]-before[1],warning,server:report};
 await a.close();await b.close();

 // 4. Real keyboard and mouse: a click serves, a key moves.
 const [c,d]=await pair({net:'100/20/1'});
 await c.waitForTimeout(1500);
 await c.evaluate(()=>{window.moved=[];addEventListener('keydown',e=>{if(e.code!=='KeyD')return;const t=performance.now(),x=window.d03.view().me.x;
  const look=()=>Math.abs(window.d03.view().me.x-x)>0.001?window.moved.push(performance.now()-t):requestAnimationFrame(look);requestAnimationFrame(look);},true);});
 for(let i=0;i<8;i++){const key=i%2?'KeyA':'KeyD';await c.keyboard.down(key);await c.waitForTimeout(180);await c.keyboard.up(key);await c.waitForTimeout(120);}
 const box=await c.locator('canvas').boundingBox();
 await c.mouse.click(box.x+box.width/2-60,box.y+90);
 await d.waitForFunction(()=>window.d03.latest.phase==='rally',undefined,{timeout:5000});
 await c.waitForTimeout(400);await d.screenshot({path:out+'/giao-cau-B-nhin.png'});
 result.manual={keyToMotionMs:await c.evaluate(()=>window.moved.map(Math.round)),stats:await c.evaluate(()=>window.d03.stats())};
 result.pageErrors=errors;need(!errors.length,errors.join('\n'));
 console.log(JSON.stringify(result));
}finally{await writeFile(out+'/browser.json',JSON.stringify({...result,pageErrors:errors},null,1));await browser.close();}
