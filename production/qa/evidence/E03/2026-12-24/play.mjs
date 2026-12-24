// node play.mjs lobby|match11|match21|mine|defend|net|aim|seats [touch] — cần máy chủ dev ở URL_GAME và playwright-core ở PLAYWRIGHT_FROM.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? 'D:/jerry/jerryBadminton/frontend/package.json')('playwright-core');
const URL = process.env.URL_GAME ?? 'http://127.0.0.1:5321/badminton/', part = process.argv[2], here = import.meta.dirname.replaceAll('\\', '/');
const touch = part === 'aim' || process.argv[3] === 'touch', calls = ['mine', 'defend', 'net'].includes(part), dir = part === 'seats' ? here.replace('/E03/', '/E02/') : here;
const name = part + (touch && part !== 'aim' ? '-touch' : '');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--mute-audio'] });
const c = await b.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
const p = await c.newPage(), errors = [], out = {};
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
const click = text => p.locator('button:visible').filter({ hasText: text }).first().evaluate(e => e.click());
const shot = file => p.screenshot({ path: `${dir}/${file}.png` });
const inPlay = async () => {
  await p.waitForFunction(() => document.querySelector('.jb-character-load')?.dataset.stage === 'ready' || __dev.state().view === 'play', null, { timeout: 30000 });
  if (await p.evaluate(() => __dev.state().view !== 'play')) await click('Vào sân');
  await p.waitForFunction(() => __dev.state().view === 'play');
};
/** Send one team call the way a player would: a real key press, or a real tap on its button. */
const LABELS = { mine: 'Để tôi', defend: 'Tôi thủ', net: 'Lên lưới' };
const call = async id => {
  if (!touch) return p.keyboard.press({ mine: '1', defend: '2', net: '3' }[id]);
  const box = await p.locator('.jb-calls button').filter({ hasText: LABELS[id] }).boundingBox();
  await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};
try {
  await p.goto(URL); await p.waitForFunction(() => window.__dev?.state().ready, null, { timeout: 30000 });
  if (part !== 'seats') {
    await click(/Chơi ngay/i); await click('Đánh đôi');
    if (part === 'match21') await p.locator('select[aria-label="Điểm thắng"]').selectOption('21');
    await p.waitForTimeout(500); if (part === 'lobby') await shot(name + '-lobby');
  }
  if (part === 'lobby') {
    out.auto = await p.locator('.jb-partners select').evaluateAll(l => l.map(s => s.selectedOptions[0].text));
    await p.locator('select[aria-label="Đồng đội"]').selectOption('mai'); await p.locator('select[aria-label="Đối thủ 2"]').selectOption('mai');
    await p.waitForTimeout(400); await shot(name + '-chosen');
    await click('Vào sân'); await inPlay(); await p.waitForTimeout(1200); await shot(name + '-court');
    const seats = () => p.evaluate(() => __dev.roster().seats.map(s => s.id + ':' + s.characterId));
    out.chosen = await seats();
    // Back to the lobby: the choice is still there, singles ignores it.
    await p.evaluate(() => __dev.forceRun(true));
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); await click(/Về menu/); await p.waitForTimeout(500);
    out.view = await p.evaluate(() => __dev.state().view);
    await click(/Chơi ngay/i);
    out.kept = await p.locator('.jb-partners select').evaluateAll(l => l.map(s => s.value));
    await click('Đánh đơn'); out.hiddenInSingles = await p.locator('.jb-partners').isHidden(); await p.waitForTimeout(200); await shot(name + '-singles');
    await click('Vào sân'); await inPlay(); out.singles = await seats();
  } else if (part !== 'seats') {
    await click('Vào sân'); await inPlay(); await p.waitForTimeout(1500); if (!calls) await shot(name + '-court');
    out.start = await p.evaluate(() => ({ score: __dev.state().score, seats: __dev.roster().seats, server: __dev.roster().serverSeatId }));
  }
  if (part.startsWith('match')) {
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
      const log = __dev.roster().shuttleLog, outcomes = {};
      for (const r of log) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
      return { score: __dev.state().score, view: __dev.state().view, seconds, servers, outcomes, handedOver: log.filter(r => r.changes.length > 1).length };
    });
    await p.waitForTimeout(300); await shot(name + '-result');
    await click('Đấu lại'); await inPlay(); await p.waitForTimeout(500);
    out.rematch = await p.evaluate(() => ({ score: __dev.state().score, view: __dev.state().view, seats: __dev.roster().seats.map(s => s.characterId) }));
  }
  if (calls || part === 'aim') {
    await p.evaluate(() => {
      __dev.forceRun(true); __dev.autoplayer(true);
      window.seat = id => __dev.roster().seats.find(s => s.id === id).pos;
      window.last = () => __dev.roster().shuttleLog.at(-1);
      window.pressed = () => [...document.querySelectorAll('.jb-calls [aria-pressed=true]')].map(e => e.textContent.trim());
      // A shuttle the partner would take although the player can also get there, still early in its flight.
      window.partners = () => { const r = last(), s = __dev.state();
        return s.flow === 'rally' && r?.outcome === 'pending' && r.side === 'near' && r.seat === 's2' && r.reason === 'closer' && s.shuttle.pos[2] < 1; };
      window.lifted = () => { const r = last(); return __dev.state().flow === 'rally' && r?.outcome === 'pending' && r.side === 'far' && __dev.state().shuttle.vel[1] > 3; };
      window.serving = () => __dev.state().flow === 'serving';
    });
    if (part === 'mine') { out.mine = []; out.control = []; }
    for (let n = 0; part === 'mine' && n < 6; n++) {
      await p.waitForFunction(() => !partners(), null, { timeout: 60000 }); await p.waitForFunction(() => partners(), null, { timeout: 60000 });
      const calling = n % 2 === 0;
      if (calling) await call('mine');
      // Follow this one shuttle to its end inside the page.
      const seen = await p.evaluate(async () => {
        const n = __dev.roster().shuttleLog.length, r = last(), from = seat('s2'); let away = 9, called = false;
        while (last() === r && r.outcome === 'pending') {
          called ||= pressed().includes('Để tôi') || pressed().some(t => t.endsWith('Để tôi'));
          if (r.contact) { const q = seat('s2'); away = Math.hypot(q[0] - r.contact.x, q[2] - r.contact.z); }
          await new Promise(requestAnimationFrame);
        }
        return { buttonLit: called, taker: r.seat, reason: r.reason, changes: r.changes.map(c => c.seat + ':' + c.reason), swings: { ...r.swings }, hitBy: r.hitBy, outcome: r.outcome, partnerFromContactAtHit: +away.toFixed(2) };
      });
      out[calling ? 'mine' : 'control'].push(seen);
    }
    if (part === 'mine') { await p.waitForFunction(() => partners(), null, { timeout: 60000, polling: 'raf' }); await call('mine'); await shot(name + '-court'); }
    for (const id of ['defend', 'net'].filter(id => id === part)) {
      const rows = out[id] = [];
      for (let n = 0; n < 6; n++) {
        await p.waitForFunction(() => serving(), null, { timeout: 90000 });
        await p.waitForFunction(() => lifted(), null, { timeout: 90000 });
        const calling = n % 2 === 0;
        if (calling) { await call(id); if (n === 0) { await p.waitForTimeout(700); await shot(name + '-court'); } }
        rows.push(await p.evaluate(async calling => {
          const depth = [], lit = pressed(); let started = performance.now();
          while (__dev.state().flow === 'rally') {
            // Partner depth while the shuttle is somebody else's, once there was time to move.
            if (performance.now() - started > 700 && __dev.roster().responsible !== 's2') depth.push(seat('s2')[2]);
            await new Promise(requestAnimationFrame);
          }
          while (!serving()) await new Promise(requestAnimationFrame);
          await new Promise(r => setTimeout(r, 100));
          const s = __dev.state(), q = seat('s2'), odd = s.score[s.server] % 2;
          return { called: calling, lit, samples: depth.length, partnerDepth: depth.length ? +(depth.reduce((a, b) => a + b) / depth.length).toFixed(2) : null,
            nextServe: { score: s.score, server: __dev.roster().serverSeatId, s1: seat('s1').map(v => +v.toFixed(2)), s2: q.map(v => +v.toFixed(2)), odd, stillLit: pressed() } };
        }, calling));
      }
    }
  }
  if (part === 'aim') {
    // Drag the aim as far right as it goes, in a rally and at the player's own serve.
    await p.evaluate(() => { __dev.autoplayer(false); });
    const cdp = await c.newCDPSession(p);
    const swipe = async (from, to, y) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
      for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + (to - from) * k / 8, y }] }); await p.waitForTimeout(25); }
      await p.waitForTimeout(80);
      const aim = await p.evaluate(() => ({ aim: __dev.state().aim, flow: __dev.state().flow }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return aim;
    };
    await p.evaluate(() => __dev.setScore(0, 0)); await p.waitForTimeout(300);
    await p.waitForFunction(() => serving());
    out.serveSeat = await p.evaluate(() => __dev.roster().serverSeatId);
    out.serveAim = [await swipe(430, 830, 150), await swipe(600, 100, 150)];
    await shot('aim-serve');
    // The same swipe right after the serve, in doubles and then in singles.
    const rally = async file => {
      const box = await p.locator('.jb-pad [data-role=serve]').boundingBox();
      await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await p.waitForFunction(() => __dev.state().flow === 'rally', null, { timeout: 10000 });
      const right = await swipe(432, 838, 150);
      await shot(file); return right;
    };
    out.rallyAimDoubles = await rally('aim-rally');
    await p.evaluate(() => __dev.forceRun(false));
    await p.locator('.jb-pause').evaluate(e => e.click()); await p.waitForTimeout(300); await click(/Về menu/); await p.waitForTimeout(500);
    await click(/Chơi ngay/i); await click('Đánh đơn'); await click('Vào sân'); await inPlay(); await p.waitForTimeout(800);
    out.rallyAimSingles = await rally('aim-rally-singles');
  }
  if (part === 'seats') {
    await p.evaluate(() => {
      const seat = (id, side) => ({ id, side, teamId: side === 'near' ? 'A' : 'B', characterId: 'kai', displayName: id, inputSource: id === 's1' ? 'keyboard' : 'bot' });
      __dev.setRoster({ localControllerSeatId: 's1', viewerSeatId: 's1', seats: [seat('s1', 'near'), seat('s2', 'near'), seat('s3', 'far'), seat('s4', 'far')] });
      __dev.startRoster();
    });
    await inPlay(); await p.evaluate(() => { __dev.forceRun(true); });
    const views = async phase => {
      const far = phase === 'sau' ? 1 : 0;
      out[phase] = await p.evaluate(() => ({ server: __dev.roster().serverSeatId, score: __dev.state().score, flow: __dev.state().flow }));
      for (const id of ['s1', 's2', 's3', 's4']) {
        // Restart this serve each time: a bot server strikes within two seconds.
        await p.evaluate(([id, far]) => { __dev.setViewer(id); __dev.setScore(0, far); }, [id, far]); await p.waitForTimeout(700); await shot(`${phase}-${id}${touch ? '-touch' : ''}`);
      }
    };
    await p.evaluate(() => { __dev.setScore(0, 0); }); await p.waitForTimeout(400); await views('truoc');
    // The serve passes to the other side at 0-1, where their server stands in the left court.
    await p.evaluate(() => { __dev.dropShuttle(0, 1, 3, 0, 0, 0); __dev.runSimulation(0.6); });
    await p.waitForFunction(() => __dev.state().flow === 'serving' && __dev.state().server === 'far', null, { timeout: 20000 });
    await p.waitForTimeout(50); await views('sau');
    // A partner standing between the camera and the shuttle, then out of the way again.
    await p.evaluate(() => { __dev.autoplayer(true); __dev.setViewer('s1'); });
    await p.evaluate(async () => { window.blocksView = (await import('/badminton/src/fx/SeatMarkers.ts')).blocksView; });
    for (const [file, covers] of [['che', true], ['roi', false]]) {
      await p.waitForFunction(covers => {
        // The game's own test for who covers the shuttle, on a partner far enough aside to be seen past the viewer.
        const [me, mate] = __dev.roster().seats.slice(0, 2).map(s => s.pos), s = __dev.state(), v = ([x, y, z]) => ({ x, y, z });
        if (s.flow !== 'rally' || me[2] < mate[2] + 0.5) return false;
        const hides = blocksView(v(s.camera.pos), [v(s.shuttle.pos)], v(mate));
        return covers ? hides && Math.abs(me[0] - mate[0]) > 0.45 : !hides && Math.abs(me[0] - mate[0]) > 1;
      }, covers, { timeout: 90000, polling: 'raf' });
      await shot(file + (touch ? '-touch' : ''));
      out[file] = await p.evaluate(() => ({ seats: __dev.roster().seats.slice(0, 2).map(s => s.pos.map(v => +v.toFixed(2))), shuttle: __dev.state().shuttle.pos.map(v => +v.toFixed(2)) }));
    }
  }
} catch (e) { out.failure = String(e).slice(0, 600); await shot(name + '-loi').catch(() => {}); }
out.errors = [...new Set(errors)]; await b.close();
writeFileSync(`${dir}/${name}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out).slice(0, 6000));
