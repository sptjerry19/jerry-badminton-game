import { chromium } from 'file:///C:/Users/Admin/lemo-opuscar/node_modules/playwright-core/index.mjs';
import { createServer } from '../../../../../node_modules/vite/dist/node/index.js';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const v=await createServer({server:{host:'127.0.0.1',port:5198,strictPort:true}});
await v.listen();
let b;
const results=[];
try {
  b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1366,height:768}});
  const pageErrors=[];
  p.on('pageerror',e=>pageErrors.push(e.message));
  for (const [difficulty,points] of [['hard',11],['easy',21],['normal',21],['hard',21],['easy',11],['normal',11]]) {
    if(results.length===0) await p.goto('http://127.0.0.1:5198/');
    await p.waitForFunction(()=>window.__dev?.state().ready);
    await p.locator('select').filter({has:p.locator('option[value=hard]')}).selectOption(difficulty);
    await p.locator('select').filter({has:p.locator('option[value="21"]')}).selectOption(String(points));
    await p.getByRole('button',{name:'Đấu với máy',exact:true}).click();
    await p.waitForFunction(()=>window.__dev.state().view==='play');
    const start = await p.evaluate(()=>({state:window.__dev.state(),seq:window.__dev.events().at(-1)?.seq??0}));
    const finish=await p.evaluate(()=>{
      const d=window.__dev;
      d.forceRun(true);
      d.autoplayer(true);
            let seq=d.events().at(-1)?.seq??0;const initialSeq=seq;
      const points=[];
      for(let i=0;i<600&&d.state().view!=='result';i++){
        d.runSimulation(1);
        for(const e of d.events(seq)){
          if(e.seq!==seq+1)throw new Error('event cursor gap');
          seq=e.seq;
          if(e.type==='rallyEnded')points.push(e);
        }
      }
      return {points,score:d.state().score,view:d.state().view,events:d.events(initialSeq).filter(e=>e.type==='gameOver')};
    });
    assert.equal(finish.view,'result');
    assert.equal(finish.events.length,1);
    assert.ok(Math.max(finish.score.near,finish.score.far)>=points);
    const tally={near:0,far:0};
    for(const e of finish.points)tally[e.data.result.winner]++;
    assert.deepEqual(tally,finish.score);
    const beforeInput=await p.evaluate(()=>({state:window.__dev.state(),seq:window.__dev.events().at(-1).seq}));
    await p.keyboard.down('w');
    await p.keyboard.press('Space');
    await p.keyboard.press('e');
    await p.mouse.click(45,45);
    await p.waitForTimeout(200);
    await p.keyboard.up('w');
    const afterInput=await p.evaluate(()=>({state:window.__dev.state(),seq:window.__dev.events().at(-1).seq}));
    const cameraSettledDelta=afterInput.state.camera.pos.map((x,i)=>x-beforeInput.state.camera.pos[i]); delete afterInput.state.camera; delete beforeInput.state.camera; assert.deepEqual(afterInput,beforeInput);
    const summary=await p.getByRole('button',{name:'Đấu lại',exact:true}).evaluate(b=>b.parentElement.querySelector('p').textContent);
    const stats=finish.events[0].data.stats;
    for(const expected of [
      `${tally.near} : ${tally.far}`,
      `Đập nhanh nhất: ${Math.round(stats.fastestSmashKmh)} km/h`,
      `Thắng trực tiếp: ${stats.winners.near}`,
      `Tự đánh hỏng: ${stats.errors.near}`,
      `Lệch trung bình: ${Math.round(stats.avgTimingMs)}ms`
    ])assert.ok(summary.includes(expected),summary);
    const screenshot='extended-result-'+difficulty+'-'+points+'.png';
    await p.getByRole('button',{name:'Đấu lại',exact:true}).waitFor();
    await p.screenshot({path:new URL(screenshot,import.meta.url).pathname.replace(/^\/(\w:)/,'$1')});
    await p.getByRole('button',{name:'Đấu lại',exact:true}).click();
    await p.waitForFunction(()=>window.__dev.state().view==='play');
    const reset=await p.evaluate(()=>window.__dev.state().score);
    assert.deepEqual(reset,{near:0,far:0});
    const rematch=await p.evaluate((seq)=>({state:window.__dev.state(),events:window.__dev.events(seq)}),afterInput.seq);
    assert.equal(rematch.state.kai.stamina,start.state.kai.stamina);
    assert.equal(rematch.state.mai.stamina,start.state.mai.stamina);
    assert.ok(rematch.events.every(e=>e.type==='serveReady'));
    await p.keyboard.press('Escape');
    await p.getByRole('button',{name:'Về menu',exact:true}).click();
    await p.getByRole('button',{name:'Đấu với máy',exact:true}).waitFor();
    const entry={difficulty,points,finish,reset,screenshot,summary,frozen:true,cameraSettledDelta,rematchStamina:[rematch.state.kai.stamina,rematch.state.mai.stamina],rematchEventTypes:rematch.events.map(e=>e.type)};
    results.push(entry);
    console.log(JSON.stringify({difficulty,points,tally,reset,frozen:true}));
  }
  assert.deepEqual(pageErrors,[]);
  await writeFile(new URL('extended.json',import.meta.url),JSON.stringify({results,pageErrors},null,2)+'\n');
} finally {
  await b?.close();
  await v.close();
}



