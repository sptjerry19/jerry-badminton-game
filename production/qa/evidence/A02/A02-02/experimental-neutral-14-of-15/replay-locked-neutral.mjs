import fs from 'node:fs';
const read = name => fs.readFileSync(new URL(name,import.meta.url),'utf8');
if (!process.env.PLAYWRIGHT_MODULE) process.env.PLAYWRIGHT_MODULE=import.meta.resolve('playwright-core');
globalThis.__a02BundledHeadless=read('headless-reference.mjs.txt');
let wrap=read('locked-neutral-policy.mjs.txt');
const nested="await import('data:text/javascript,'+encodeURIComponent(s));";
if(!wrap.includes(nested))throw Error('locked policy wrapper mismatch');
await import('data:text/javascript,'+encodeURIComponent(wrap.replace(nested,'globalThis.locked=s;').replace("import.meta.resolve('vite')",JSON.stringify(import.meta.resolve('vite')))));
const n=globalThis.locked;
const a=n.indexOf('const locals={}'),z=n.indexOf('match=await HeadlessSingles.create');
if(a<0||z<=a)throw Error('locked chooser unavailable');
const boot=`
const mode='neutral';
const [{createSimulationFigure,parseSimulationTemplate},{advanceSimulationFigure},{GameEvents},{ShuttleController},{PlayerController},{integrateShuttle},{netTopY,inSingles}]=await Promise.all(['/src/simulation/SimulationFigure.ts','/src/simulation/AdvanceFigure.ts','/src/game/GameEvents.ts','/src/shuttle/ShuttleController.ts','/src/player/PlayerController.ts','/src/shuttle/ShuttlePhysics.ts','/src/court/CourtGeometry.ts'].map(x=>import(x)));
const tpl=await parseSimulationTemplate(await (await fetch('/models/athlete.glb')).arrayBuffer());
const match={flow:game.flow,figures:game.figure};
`+n.slice(a,z).replace('match.flow.state','game.flow.state')+`
const botOriginal=game.bot.bind(game);
game.bot=(dt,side,serving)=>choose(side,serving,botOriginal(dt,side,serving));
const cpuWallBegin=performance.now();
`;
let driver=read('fastdrop-pressure.mjs.txt');
driver=driver.replace('[[314159,0],[314159,.18],[314159,.18],[314159,.18],[271828,.18],[8675309,.18]]','[[314159,0]]');
const m="await import('data:text/javascript,'+encodeURIComponent(source));";
if(!driver.includes(m))throw Error('driver mismatch');
driver=driver.replace(m, 'source=source.replace("      for (let batch = 0;", '+JSON.stringify(boot)+' + "\\n      for (let batch = 0;").replace("config:{bot:", "previewStats:stats,simWallMs:performance.now()-cpuWallBegin,config:{bot:"); '+"source=source.replace('    const result = await page.evaluate(async () => {','    const cdp = await page.context().newCDPSession(page); await cdp.send(\"Performance.enable\"); const before = await cdp.send(\"Performance.getMetrics\"); const result = await page.evaluate(async () => {').replace('return result;','const after=await cdp.send(\"Performance.getMetrics\"); const ms=(name)=>1000*((after.metrics.find(m=>m.name===name)?.value??0)-(before.metrics.find(m=>m.name===name)?.value??0)); return {...result,chromiumTaskMs:ms(\"TaskDuration\"),chromiumScriptMs:ms(\"ScriptDuration\")};'); "+m);
driver=driver.replace('console.log(JSON.stringify({seed,band,...result}));','console.log(JSON.stringify({seed,band,...result}));if(result.qualified<15||result.incomplete||result.completed!==result.scoredPoints)process.exitCode=1;').replace('console.log(String(e));','console.error(e);process.exitCode=2;');
await import('data:text/javascript,'+encodeURIComponent(driver));