// Development-only A02 benchmark: point at a running Vite dev server.
// Set PLAYWRIGHT_MODULE to an installed playwright-core entrypoint if unavailable locally.
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

const url = new URL('/__a02_rally_benchmark.html', process.argv[2] ?? 'http://localhost:5182');
if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname)) {
  throw new Error('A02 requires a local Vite dev server');
}
const mod = process.env.PLAYWRIGHT_MODULE ?? 'playwright-core';
const { chromium } = await import(isAbsolute(mod) ? pathToFileURL(mod).href : mod);
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});

async function measure() {
  const page = await browser.newPage();
  const pageErrors = []; page.on('pageerror', err => pageErrors.push(err.message));
  try {
    await page.route(url.href, r => r.fulfill({ contentType:'text/html',body:
      '<!doctype html><canvas id="game"></canvas><script type="module">import { Game } from "/src/game/Game.ts"; const three = performance.getEntriesByType("resource").find(r=>new URL(r.name).pathname.endsWith("/three.js")); const T = await import(three?.name ?? "/node_modules/.vite/deps/three.js"); const canvas = document.querySelector("canvas"); window.benchmarkGame = new Game(canvas,new T.WebGLRenderer({canvas}));</script>' }));
    await page.goto(url.href);
    await page.waitForFunction(() => window.__dev?.state().ready, {}, {timeout:20000});
    const result = await page.evaluate(async () => {
      const game = window.benchmarkGame, dev = window.__dev;
      const gameModule = performance.getEntriesByType('resource').find(r=>new URL(r.name).pathname==='/src/game/Game.ts');
      if (!gameModule) throw Error('Game module not loaded');
      const readbackSource = await (await fetch(gameModule.name)).text();
      const seed = Number(readbackSource.match(/\brng\s*=\s*mulberry32\((\d+)\)/)?.[1]);
      if(seed!==314159) throw Error('A02 default Game seed was not verified as 314159');
      const configUrl = performance.getEntriesByType('resource').find(r=>r.name.includes('/src/game/GameConfig.ts'));
      const { config } = await import(configUrl?.name ?? '/src/game/GameConfig.ts');
      const { createRallyMeasure, reduceRallyEvents } = await import('/src/game/RallyEventReducer.ts');
      let state = createRallyMeasure(dev.events().at(-1)?.seq ?? 0), restarts = 0, ticks = 0, recordCount = 0;
      dev.forceRun(true);
      dev.autoplayer(true);
      let earlierPoints = 0;
      const pointTotal = () => game.flow.rules.score.near + game.flow.rules.score.far;
      const step = game.step.bind(game);
      // Start the next real match on the first tick after game over; no menu time.
      game.step = dt => {
        if (game.flow.state === 'gameOver' || game.view !== 'play') {
          earlierPoints += pointTotal();
          game.enter({kind:'match',difficulty:'normal',points:21},false);
          restarts++;
        }
        ticks++; step(dt);
      };
      for (let batch = 0; batch < 18; batch++) {
        dev.runSimulation(10);
        const records = dev.events(state.lastSeq); recordCount += records.length; state = reduceRallyEvents(state, records);
      }
      const histogram = {}, calls = {};
      const rallies = state.completed.map(({hits,start,shots,end})=>{
        const {call,winner} = end.data.result;
        histogram[hits] = (histogram[hits] ?? 0) + 1;
        calls[call] = (calls[call] ?? 0) + 1;
        const server = start.data?.server;
        if (!['near','far'].includes(server) || !['near','far'].includes(winner) || typeof call!=='string') {
          throw Error('Invalid serve or result data in rally journal');
        }
        const strokeSequence = shots.map(({data})=>{
          if (!['near','far'].includes(data?.owner)||typeof data?.shot!=='string') throw Error('Invalid shuttleHit data');
          return {owner:data.owner,shot:data.shot};
        });
        return {hits,server,strokeSequence,call,winner};
      });
      const scoredPoints = earlierPoints + pointTotal();
      return {seconds:ticks*config.physics.fixedDt,seed,ticks,recordCount,restarts,qualified:state.qualifying,completed:rallies.length,
        unfinishedHits:state.pendingHits,incomplete:state.incomplete,scoredPoints,histogram,calls,rallies,
        config:{bot:config.bot.normal,hitRadius:config.swing.hitRadius,reachX:config.swing.reachX,reachY:config.swing.reachY}};
    });
    if (pageErrors.length) throw Error(pageErrors.join(String.fromCharCode(10))); return result;
  } finally { await page.close(); }
}

try {
  const runs = [];
  for (let run = 0; run < 3; run++) runs.push(await measure());
  const repeatable = runs.every(run => JSON.stringify(run) === JSON.stringify(runs[0]));
  const passed = repeatable && runs.every(run => run.ticks===21600 && !run.incomplete && run.scoredPoints === run.completed && run.qualified >= 15);
  console.log(JSON.stringify({passed,repeatable,runs},null,2));
  if (!passed) process.exitCode = 1;
} finally { await browser.close(); }
