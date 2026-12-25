// C08-03: một trận 11 điểm chỉ bằng tay cầm trên bản production. node tran.mjs
import { writeFile } from 'node:fs/promises';
import { out, withBrowser } from './harness.mjs';
const log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); };
await withBrowser(async (open, browser) => {
  const p = await open(); log.browser = browser; const t0 = Date.now(); let trusted = 0;
  await p.evaluate(() => { window.__trusted = []; for (const t of ['pointerdown', 'keydown', 'mousemove', 'touchstart']) addEventListener(t, e => { if (e.isTrusted) __trusted.push(t); }, true); window.__events = []; for (const n of ['shuttleHit', 'pointWon', 'rallyEnded']) __g.events.on(n, e => __events.push({ n, owner: e.owner, shot: e.shot })); });
  await p.press('down'); log.first = await p.at(); await p.shot('sanh'); 
  await p.choose('.jb-play-entry'); await p.waitForTimeout(400); log.dialog = await p.at(); await p.shot('chon-tran');
  await p.choose('dialog .jb-match .jb-primary');
  await p.waitForFunction(() => __g.view === 'play' || [...document.querySelectorAll('button')].some(b => b.textContent === 'Vào sân' && b.checkVisibility()), null, { timeout: 40000 });
  if (await p.evaluate(() => __g.view) !== 'play') { log.loadScreen = true; await p.choose(p.button('Vào sân')); }
  await p.view('play'); await p.waitForTimeout(1500); log.start = await p.evaluate(() => ({ view: __g.view, points: __g.mode.points, kind: __g.mode.kind, lock: __g.hud.lock.checkVisibility(), locked: Boolean(document.pointerLockElement) }));
  expect(log.start.view === 'play' && !log.start.lock && log.start.points === 11, 'vào sân sai: ' + JSON.stringify(log.start)); await p.shot('giao-cau');
  // Tạm dừng và tiếp tục ngay đầu trận.
  await p.press('start'); await p.view('pause'); await p.waitForTimeout(300); log.pauseFocus = await p.at(); await p.shot('tam-dung'); await p.press('a'); await p.view('play');
  await p.pilot(); let shots = 0, mark = '', since = Date.now(); const seenShot = new Set();
  const done = p.waitForFunction(() => __g.view === 'result', null, { timeout: 540000, polling: 500 }).then(() => true, () => false); let over = false; done.then(v => { over = true; log.finished = v; });
  while (!over) { await p.waitForTimeout(1000); const s = await p.evaluate(() => ({ view: __g.view, state: __g.flow.state, score: __g.flow.rules.score, action: __g.figure.near.action, y: __g.kai.pos.y })); log.last = s; const key = JSON.stringify([s.score, s.state]); if (key !== mark) { mark = key; since = Date.now(); } if (Date.now() - since > 90000) throw new Error('đứng yên 90 giây ở ' + key); if (s.state === 'rally' && !shots) { shots++; await p.shot('pha-cau'); } }
  log.score = await p.evaluate(() => ({ ...__g.flow.rules.score })); log.used = await p.evaluate(() => __seen);
  log.hits = await p.evaluate(() => { const c = {}; for (const e of __events) if (e.n === 'shuttleHit' && e.owner === 'near') c[e.shot] = (c[e.shot] ?? 0) + 1; return c; });
  expect(log.finished, 'trận không kết thúc: ' + JSON.stringify(log.last)); expect(Math.max(log.score.near, log.score.far) >= 11, 'tỷ số cuối sai');
  await p.waitForTimeout(1200); log.resultFocus = await p.at(); await p.shot('ket-qua');
  await p.choose(p.button('Đấu lại')); await p.waitForFunction(() => __g.view === 'play' || [...document.querySelectorAll('button')].some(b => b.textContent === 'Vào sân' && b.checkVisibility())); if (await p.evaluate(() => __g.view) !== 'play') await p.choose(p.button('Vào sân'));
  await p.view('play'); await p.waitForTimeout(500); log.rematch = await p.evaluate(() => ({ ...__g.flow.rules.score })); expect(!log.rematch.near && !log.rematch.far, 'đấu lại không về 0–0');
  await p.evaluate(() => __stopPilot()); await p.waitForTimeout(100); await p.press('start'); await p.view('pause'); await p.choose(p.button('Về menu')); await p.view('main'); log.lobby = true;
  log.trusted = await p.evaluate(() => __trusted); expect(!log.trusted.length, 'có chuột hoặc phím thật'); log.errors = p.errors; expect(!p.errors.length, 'lỗi trang'); log.seconds = Math.round((Date.now() - t0) / 1000);
}).catch(e => { log.problems.push(e.message); });
await writeFile(out('tran.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); if (log.problems.length) process.exitCode = 1;
