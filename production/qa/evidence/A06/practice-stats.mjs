import {chromium} from 'file:///C:/Users/Admin/lemo-opuscar/node_modules/playwright-core/index.mjs';
import {createServer} from '../../../../node_modules/vite/dist/node/index.js';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const probe={name:'a06-04-observer',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/game/GameEvents.ts'))return code+`\nconst originalOn=GameEvents.prototype.on;GameEvents.prototype.on=function(...a){window.__qaBus=this;return originalOn.apply(this,a)};`;
 if(id.endsWith('/src/training/TrainingManager.ts'))return code+`\nconst originalUpdate=TrainingManager.prototype.update;TrainingManager.prototype.update=function(...a){window.__qaTraining=this;return originalUpdate.apply(this,a)};`;
}};
const v=await createServer({plugins:[probe],server:{host:'127.0.0.1',port:5198,strictPort:true}});await v.listen();let b;
try{
 b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});const p=await b.newPage();
 await p.goto('http://127.0.0.1:5198');await p.waitForFunction(()=>window.__dev?.state().ready);
 await p.getByRole('button',{name:'Tập luyện',exact:true}).click();await p.waitForFunction(()=>window.__dev.state().view==='play');
 await p.evaluate(()=>{window.__dev.forceRun(true);window.__dev.runSimulation(1/120);});
 const initial=await p.evaluate(async()=>{
  const {Vector3}=await import('/node_modules/.vite/deps/three.js');
  const m=window.__qaTraining,e=window.__qaBus;
  window.__qaSequence=()=>{
   const pos=new Vector3(-1.8,0,-5.85);
   for(const owner of ['near','far']){
    e.emit('shuttleHit',{owner,pos,shot:'jumpSmash',speed:owner==='near'?40:55,grade:'perfect',errorMs:-20});
    e.emit('swingMissed',{owner});
    e.emit('shuttleLanded',{pos,lastHitter:owner});
   }
   e.flush();window.__dev.runSimulation(1/120);
  };
  window.__qaSequence();window.__qaSnapshot=m.stats.snapshot();return window.__qaSnapshot;
 });
 const hud=p.locator('.jb-score');
 await p.waitForFunction(()=>document.querySelector('.jb-score').textContent.includes('144 km/h'));
 const display=await hud.textContent();assert.match(display,/1 .*1 .*1 .*144 km\/h .*20ms/);
 const inactive=await p.evaluate(()=>{const m=window.__qaTraining;m.active=false;window.__qaSequence();return m.stats.snapshot();});assert.deepEqual(inactive,initial);assert.equal(await hud.textContent(),display);
 await p.evaluate(()=>{window.__qaTraining.active=true;});await p.keyboard.press('r');
 await p.waitForFunction(()=>document.querySelector('.jb-score').textContent.includes('0 km/h'));
 const final=await p.evaluate(()=>({snapshot:window.__qaTraining.stats.snapshot(),retained:window.__qaSnapshot}));
 assert.deepEqual(initial,{hits:1,misses:1,targetHits:1,fastestSmashKmh:144,avgTimingMs:20});
 assert.deepEqual(final.snapshot,{hits:0,misses:0,targetHits:0,fastestSmashKmh:0,avgTimingMs:0});assert.deepEqual(final.retained,initial);
 const result={initial,display,inactive,final,resetHud:await hud.textContent()};console.log(JSON.stringify(result));
 await writeFile(new URL('practice-stats.json',import.meta.url),JSON.stringify(result,null,2));
}finally{await b?.close();await v.close();}
