import { chromium } from 'file:///C:/Users/Admin/lemo-opuscar/node_modules/playwright-core/index.mjs';
import { createServer } from '../../../../../node_modules/vite/dist/node/index.js';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const v=await createServer({server:{host:'127.0.0.1',port:5197,strictPort:true}});
await v.listen();
let b;
const results=[];
try {
  b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1366,height:768}});
  const pageErrors=[];
  p.on('pageerror',e=>pageErrors.push(e.message));
  for (const [difficulty,points] of [['hard',11],['easy',21],['normal',21],['hard',21],['easy',11],['normal',11]]) {
    await p.goto('http://127.0.0.1:5197/');
    await p.waitForFunction(()=>window.__dev?.state().ready);
    await p.locator('select').filter({has:p.locator('option[value=hard]')}).selectOption(difficulty);
    await p.locator('select').filter({has:p.locator('option[value="21"]')}).selectOption(String(points));
    await p.getByRole('button',{name:'Đấu với máy',exact:true}).click();
    await p.waitForFunction(()=>window.__dev.state().view==='play');
    const finish=await p.evaluate(()=>{
      const d=window.__dev;
      d.forceRun(true);
      d.autoplayer(true);
      for(let i=0;i<60&&d.state().view!=='result';i++)d.runSimulation(10);
      return {score:d.state().score,view:d.state().view,events:d.events().filter(e=>e.type==='gameOver')};
    });
    assert.equal(finish.view,'result');
    assert.equal(finish.events.length,1);
    assert.ok(Math.max(finish.score.near,finish.score.far)>=points);
    const screenshot='result-'+difficulty+'-'+points+'.png';
    await p.getByRole('button',{name:'Đấu lại',exact:true}).waitFor();
    await p.screenshot({path:new URL(screenshot,import.meta.url).pathname.replace(/^\/(\w:)/,'$1')});
    await p.getByRole('button',{name:'Đấu lại',exact:true}).click();
    await p.waitForFunction(()=>window.__dev.state().view==='play');
    const reset=await p.evaluate(()=>window.__dev.state().score);
    assert.deepEqual(reset,{near:0,far:0});
    const entry={difficulty,points,finish,reset,screenshot};
    results.push(entry);
    console.log(JSON.stringify(entry));
  }
  assert.deepEqual(pageErrors,[]);
  await writeFile(new URL('rerun.json',import.meta.url),JSON.stringify({results,pageErrors},null,2)+'\n');
} finally {
  await b?.close();
  await v.close();
}
