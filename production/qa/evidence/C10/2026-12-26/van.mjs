// C10-03: một ván 11 điểm chỉ bằng vuốt ở 390x844, rồi đấu lại và về sảnh. node van.mjs
import { writeFile } from 'node:fs/promises';
import { files, setAssist, swiper, upright, watch, withBrowser } from './chung.mjs';
const out = files(import.meta.url), log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); };
const shot = (p, name) => p.screenshot({ path: out(name + '.jpg'), type: 'jpeg', quality: 80, scale: 'css' });
await withBrowser(async (open, browser) => {
  log.browser = browser; const p = await open(upright); p.touchy = true;
  expect(await setAssist(p, true), 'không bật được setting'); await shot(p, 'cai-dat-doc');
  await p.locator('.jb-config footer .jb-primary').tap(); await p.view('main');
  await p.locator('.jb-play-entry').tap(); await p.waitForTimeout(400); await shot(p, 'chon-tran-doc');
  await p.locator('dialog [aria-label="Độ khó"] button', { hasText: 'Dễ' }).tap();
  await p.locator('dialog .jb-match .jb-primary').tap();
  await p.waitForFunction(() => __g.view === 'play' || [...document.querySelectorAll('button')].some(b => b.textContent === 'Vào sân' && b.checkVisibility()), null, { timeout: 40000 });
  if (await p.evaluate(() => __g.view) !== 'play') await p.getByRole('button', { name: 'Vào sân', exact: true }).and(p.locator(':visible')).tap();
  await p.view('play'); await watch(p); const s = await swiper(p); log.start = await p.evaluate(() => ({ points: __g.mode.points, level: __g.mode.difficulty, upright: __g.pad.rotate.hidden, doubles: Boolean(__g.mode.doubles) }));
  log.serves = []; let n = 0, struck = 0, mark = '', moved = 0, since = Date.now(), pic = false;
  const read = () => p.evaluate(() => ({ view: __g.view, state: __g.flow.state, server: __g.flow.rules.server, serve: __g.figure.near.serve.state, score: { ...__g.flow.rules.score }, hits: __w.hits.length, incoming: __g.flow.state === 'rally' && __g.shuttle.inPlay && __g.shuttle.lastHitter === 'far',
    scroll: [scrollX, scrollY, visualViewport.scale].join() }));
  while (Date.now() - since < 60000) {
    const g = await read(); if (g.view === 'result') break;
    if (g.scroll !== '0,0,1') moved++;
    const key = JSON.stringify([g.score, g.hits, g.state]);
    if (key !== mark) { mark = key; since = Date.now(); }
    const right = n % 2 === 0, strong = n % 4 > 1;
    if (g.state === 'serving' && g.server === 'near' && g.serve === 'holding') {
      await p.waitForTimeout(500); await (strong ? s.strong(right) : s.light(right));
      const kind = await p.waitForFunction(from => __w.hits.slice(from).find(h => h.startsWith('near:serve')), g.hits, { timeout: 4000 }).then(h => h.jsonValue(), () => 'không giao');
      const land = await p.evaluate(() => { const b = __g.flow.rules.receiverBox(), at = __g.landing; return { box: b, at: at && [at.x, at.z] }; });
      log.serves.push({ strong, right, kind, order: await p.evaluate(() => __w.orders.at(-1)), in: land.at && land.at[0] > land.box.minX - .05 && land.at[0] < land.box.maxX + .05 && land.at[1] > land.box.minZ - .05 && land.at[1] < land.box.maxZ + .05 }); n++;
    } else if (g.incoming && g.hits !== struck) { struck = g.hits; await p.waitForTimeout(150); await (strong ? s.strong(right) : s.light(right)); if (!pic) { pic = true; await shot(p, 'pha-cau-doc'); } n++; }
    else await p.waitForTimeout(60);
  }
  log.end = await read(); log.swipes = n; log.moved = moved;
  log.orders = await p.evaluate(() => { const c = {}; for (const o of __w.orders) c[o] = (c[o] ?? 0) + 1; return c; });
  log.own = await p.evaluate(() => { const c = {}; for (const h of __w.hits) if (h.startsWith('near:')) c[h.slice(5)] = (c[h.slice(5)] ?? 0) + 1; return c; });
  expect(log.end.view === 'result', 'ván không kết thúc'); expect(!moved, 'trang bị cuộn hoặc phóng to');
  expect(log.serves.every(v => v.kind === (v.strong ? 'near:serveLong' : 'near:serveShort')), 'loại giao sai'); expect(log.serves.every(v => v.in !== false), 'giao ra ngoài ô');
  expect(Object.values(log.orders).reduce((a, b) => a + b, 0) === n, 'số lệnh khác số lần vuốt');
  expect(Object.keys(log.own).every(k => ['serveShort', 'serveLong', 'drop', 'clear', 'lift'].includes(k)), 'có cú lạ');
  await p.waitForTimeout(1200); await shot(p, 'ket-qua-doc');
  await p.getByRole('button', { name: 'Đấu lại', exact: true }).and(p.locator(':visible')).tap(); await p.waitForTimeout(600);
  if (await p.evaluate(() => __g.view) !== 'play') await p.getByRole('button', { name: 'Vào sân', exact: true }).and(p.locator(':visible')).tap();
  await p.view('play'); log.rematch = await p.evaluate(() => ({ ...__g.flow.rules.score })); expect(!log.rematch.near && !log.rematch.far, 'đấu lại không về 0–0');
  await p.locator('.jb-pause').tap(); await p.view('pause'); await p.waitForTimeout(200); await shot(p, 'tam-dung-doc');
  await p.getByRole('button', { name: 'Về menu', exact: true }).and(p.locator(':visible')).tap(); await p.view('main'); log.lobby = true;
  log.errors = p.errors; expect(!p.errors.length, 'lỗi trang');
}).catch(e => { log.problems.push(e.message); });
await writeFile(out('van.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); if (log.problems.length) process.exitCode = 1;
