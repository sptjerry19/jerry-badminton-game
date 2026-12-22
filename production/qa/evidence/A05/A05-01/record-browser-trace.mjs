import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
const mod = process.env.PLAYWRIGHT_MODULE ?? 'playwright-core';
const { chromium } = await import(isAbsolute(mod) ? pathToFileURL(mod).href : mod);
import {promises as fs} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {gzipSync} from 'node:zlib';
const base='http://localhost:5182',url=base+'/__a05_temp_trace.html';
const b=await chromium.launch({args:['--enable-unsafe-swiftshader']});
try {
 const page=await b.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/core/rng.ts*', async r=>{
  const res=await r.fetch(), src=await res.text(), needle='function mulberry32(seed)';
  console.log('rng',src.slice(0,450)); if(!src.includes(needle)){await r.fulfill({response:res,body:src});return;}
  const direct=src.includes('export '+needle); const patched=src.replace(direct?'export '+needle:needle,'function originalMulberry32(seed)');
  const wrapped=patched+'\n'+(direct?'export ':'')+'function mulberry32(seed){ const next=originalMulberry32(seed); const tape=globalThis.__a05Tape ??= {seeds:[], draws:[]}; const stream=tape.seeds.push(seed)-1; return ()=>{const value=next();tape.draws.push([stream,value]);return value;}; }\n';
  await r.fulfill({response:res,body:wrapped});
 });
 await page.route(url, r=>r.fulfill({contentType:'text/html',body:'<!doctype html><canvas id="game"></canvas><script type="module">import { Game } from "/src/game/Game.ts"; import { config } from "/src/game/GameConfig.ts"; const three = performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname.endsWith("/three.js")); const T = await import(three?.name ?? "/node_modules/.vite/deps/three.js"); const canvas = document.querySelector("canvas"); window.traceGame = new Game(canvas,new T.WebGLRenderer({canvas}));window.traceConfig=config;</script>'}));
 await page.goto(url); try { await page.waitForFunction(()=>window.__dev?.state().ready,{}, {timeout:8000}); } catch(e) {console.log('pageErrors',errors, await page.title());throw e;}
 const trace=await page.evaluate(()=>{
  const g=window.traceGame,d=window.__dev,c=window.traceConfig;
  const tape=globalThis.__a05Tape;
  if(!tape||tape.seeds[0]!==314159)throw new Error('seed tape unavailable');
  const clone=x=>x===undefined?null:JSON.parse(JSON.stringify(x,(_k,v)=>v?.isVector3?[v.x,v.y,v.z]:v));
  const snapshot=()=>clone({flow:g.flow.state,server:g.flow.rules.server,score:g.flow.rules.score,stage:g.view,time:g.time,
   shuttle:{...g.shuttle.state,lastHitter:g.shuttle.lastHitter,inPlay:g.shuttle.inPlay,held:g.shuttle.held},
   players:['near','far'].map(side=>{const p=g.player(side);return {side,pos:p.pos,vel:p.vel,stamina:p.stamina.value,facingYaw:p.facingYaw};})});
  const frames=[]; let current=null; let points=0; let net=0; let legal=0;let returns=0;let firstNetRally=0; const initial={preEnter:snapshot(),draws:clone(tape.draws)};
  const wrap=(obj,k,fn)=>{const orig=obj[k];if(typeof orig!=='function')throw Error('no function '+k);obj[k]=function(...args){return fn.call(this,orig,args);};};
  wrap(g.events,'flush',function(orig,args){
    const q=this.queue.slice(), checkpoint=this.lastSeq; const rv=orig.apply(this,args);
    const records=this.recent.filter(e=>e.seq>checkpoint);
    if(records.length!==q.length)throw Error('event flush length changed');
    if(current) for(const e of records){
      current.events.push(clone({...e,ordinal:current.events.length}));
      if(e.type==='rallyEnded') points++;
      if(e.type==='shuttleNet'){net++;if(!firstNetRally)firstNetRally=points+1;}
      if(e.type==='shuttleHit'){if(e.data.shot==='serveLong'||e.data.shot==='serveShort')legal++;else returns++;}
    }
    return rv;
  });
  wrap(g,'buildIntent',function(orig,args){const v=orig.apply(this,args);if(current)current.raw.keyboard=clone(v);return v;});
  wrap(g,'bot',function(orig,args){const v=orig.apply(this,args);if(current)current.raw[args[1]]={source:'bot',serve:args[2],intent:clone(v)};return v;});
  wrap(g,'advanceFigure',function(orig,args){if(current)current.commands[args[0].side]={playerIntent:clone(args[2]),server:args[4],waiting:args[5]};return orig.apply(this,args);});
  for(const side of ['near','far']){
   const f=g.figure[side];
   wrap(f.swing,'update',function(orig,args){if(current){current.commands[side]??={};current.commands[side].swingIntent=clone(args[1]);current.commands[side].swingOpts=clone(args[3]);}return orig.apply(this,args);});
   wrap(f.serve,'update',function(orig,args){if(current)current.serves.push({side,intent:clone(args[1]),human:args[2]});return orig.apply(this,args);});
  }
  current={events:[]};d.forceRun(true); d.autoplayer(true);initial.entryEvents=current.events;current=null;initial.postEnter=snapshot();initial.startRngCount=tape.draws.length;
  const mode={kind:'match',difficulty:'normal',points:21};
  while((points<10||net===0)&&frames.length<24000){
   const start=tape.draws.length;
   current={tick:frames.length+1,raw:{},commands:{},serves:[],events:[]};
   if(g.flow.state==='gameOver'||g.view!=='play')throw Error('premature game over');
   g.step(c.physics.fixedDt); current.rng=tape.draws.slice(start);current.post=snapshot();frames.push(current);current=null;
  }
  return {schemaVersion:1,seed:tape.seeds[0],rngStreams:tape.seeds,mode,config:clone(c),initial,points,net,firstNetRally,legal,returns,frames};
 });
 if(errors.length) throw Error(errors.join('\n'));
 const dst=join(tmpdir(),'jerry-a05-browser-candidate-314159.json.gz');
 await fs.writeFile(dst,gzipSync(JSON.stringify(trace)));
 console.log(JSON.stringify({dst,seed:trace.seed,frames:trace.frames.length,points:trace.points,net:trace.net,firstNetRally:trace.firstNetRally,legal:trace.legal,returns:trace.returns,rng:trace.rngStreams,end:trace.frames.at(-1).post.score,bytes:(await fs.stat(dst)).size}));
}finally{await b.close();}
