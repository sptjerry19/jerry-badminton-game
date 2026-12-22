// node play.mjs match11|match21|seats|touch — cần PLAYWRIGHT_CORE và máy chủ dev ở URL.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE);
const URL = process.env.URL_GAME ?? 'http://127.0.0.1:5196', part = process.argv[2], here = import.meta.dirname;
const seatsDir = here.replace('E03', 'E02');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--enable-unsafe-swiftshader'] });
const c = await b.newContext(part === 'touch' ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 620 } });
const p = await c.newPage(), errors = [];
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
const click = text => p.locator('button:visible').filter({ hasText: text }).first().evaluate(e => e.click());
const out = {};
try {
  await p.goto(URL); await p.waitForFunction(() => window.__dev?.state().ready, null, { timeout: 30000 });
  if (part !== 'seats') {
    await click('Đánh đôi');
    if (part === 'match21') await p.locator('select[aria-label="Điểm thắng"]').selectOption('21');
    await p.waitForTimeout(300); await p.screenshot({ path: `${here}/${part}-lobby.png` });
    await click(/Chơi ngay/i);
    await p.waitForFunction(() => document.querySelector('.jb-character-load')?.dataset.stage === 'ready' || __dev.state().view === 'play', null, { timeout: 30000 });
    if (await p.evaluate(() => __dev.state().view !== 'play')) await click('Vào sân');
    await p.waitForTimeout(1500); await p.screenshot({ path: `${here}/${part}-court.png` });
    out.start = await p.evaluate(() => ({ state: __dev.state().score, seats: __dev.roster().seats, server: __dev.roster().serverSeatId }));
  }
  if (part.startsWith('match')) {
    // Headless Chrome may refuse pointer lock and pause the match, so keep it running through the dev hook.
    out.result = await p.evaluate(async () => {
      __dev.forceRun(true); __dev.autoplayer(true);
      const resume = () => [...document.querySelectorAll('button')].find(e => e.checkVisibility() && /Tiếp tục/.test(e.textContent))?.click();
      const servers = []; let seconds = 0, last = '';
      while (__dev.state().view !== 'result' && seconds < 2400) {
        if (__dev.state().view === 'pause') resume();
        __dev.runSimulation(1); seconds++;
        const s = __dev.state(), r = __dev.roster(), k = s.score.near + '-' + s.score.far;
        if (s.flow === 'serving' && k !== last) { last = k; servers.push(k + ':' + r.serverSeatId); }
        if (seconds % 20 === 0) await new Promise(r => setTimeout(r));
      }
      return { score: __dev.state().score, view: __dev.state().view, seconds, servers };
    });
    await p.waitForTimeout(300); await p.screenshot({ path: `${here}/${part}-result.png` });
    await click('Đấu lại'); await p.waitForTimeout(500);
    out.rematch = await p.evaluate(() => ({ score: __dev.state().score, view: __dev.state().view, seats: __dev.roster().seats.length }));
    // Back to singles: the partners must leave the court.
    await p.evaluate(() => { __dev.autoplayer(false); });
  }
  if (part === 'seats') {
    out.seats = await p.evaluate(async () => {
      const seat = (id, side) => ({ id, side, teamId: side === 'near' ? 'A' : 'B', characterId: 'kai', displayName: id, inputSource: id === 's1' ? 'keyboard' : 'bot' });
      __dev.setRoster({ localControllerSeatId: 's1', viewerSeatId: 's1', seats: [seat('s1', 'near'), seat('s2', 'near'), seat('s3', 'far'), seat('s4', 'far')] });
      __dev.startRoster(); __dev.forceRun(true);
      return __dev.roster();
    });
    await p.waitForTimeout(3000);
    if (await p.evaluate(() => __dev.state().view !== 'play')) await click('Vào sân');
    for (const phase of ['truoc', 'sau']) {
      if (phase === 'sau') await p.evaluate(() => __dev.setScore(0, 0) ?? __dev.dropShuttle(0, 1, 3, 0, 0, 0)), await p.waitForTimeout(2500), await p.evaluate(() => __dev.runSimulation(4));
      for (const id of ['s1', 's2', 's3', 's4']) {
        await p.evaluate(id => __dev.setViewer(id), id); await p.waitForTimeout(700);
        await p.screenshot({ path: `${seatsDir}/${phase}-${id}.png` });
      }
      out[phase] = await p.evaluate(() => ({ server: __dev.roster().serverSeatId, score: __dev.state().score, flow: __dev.state().flow }));
    }
  }
} catch (e) { out.failure = String(e).slice(0, 600); await p.screenshot({ path: `${here}/${part}-loi.png` }); }
out.errors = errors; await b.close();
(await import('node:fs')).writeFileSync(`${part === 'seats' ? seatsDir : here}/${part}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out).slice(0, 2500));
