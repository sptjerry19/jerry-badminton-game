// C09-06: một ván 11 điểm trên PC chỉ bằng chuột. node chuot.mjs
import { writeFile } from 'node:fs/promises';
import { files, setAssist, watch, withBrowser } from '../../C10/2026-12-26/chung.mjs';
const out = files(import.meta.url), log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); };
const shot = (p, name) => p.screenshot({ path: out(name + '.jpg'), type: 'jpeg', quality: 80 });
await withBrowser(async (open, browser) => {
  log.browser = browser; const p = await open(); expect(await setAssist(p, true), 'không bật được setting'); await shot(p, 'cai-dat');
  await p.locator('.jb-config footer .jb-primary').click(); await p.view('main'); await p.locator('.jb-play-entry').click(); await p.waitForTimeout(400);
  await p.locator('dialog [aria-label="Độ khó"] button', { hasText: 'Dễ' }).click();
  await p.locator('dialog .jb-match .jb-primary').click();
  await p.waitForFunction(() => __g.view === 'play' || [...document.querySelectorAll('button')].some(b => b.textContent === 'Vào sân' && b.checkVisibility()), null, { timeout: 40000 });
  if (await p.evaluate(() => __g.view) !== 'play') await p.getByRole('button', { name: 'Vào sân', exact: true }).and(p.locator(':visible')).click();
  await p.view('play'); await p.waitForTimeout(500); await watch(p);
  log.start = await p.evaluate(() => ({ points: __g.mode.points, level: __g.mode.difficulty, locked: Boolean(document.pointerLockElement), prompts: document.querySelector('.jb-shortcuts').innerText })); expect(log.start.locked, 'chuột không bị khóa vào sân');
  let x = 600, y = 400; await p.mouse.move(x, y);
  /** Rê chuột thật tới khi tâm ngắm sang đúng bên. */
  const aim = async want => { for (let n = 0; n < 30; n++) { const at = await p.evaluate(() => __g.courtAim.x); if (Math.abs(at - want) < .25) return; x += Math.sign(want - at) * Math.min(120, 40 + 60 * Math.abs(want - at)); if (x < 50 || x > 1300) { x = 600; await p.mouse.move(x, y); continue; } await p.mouse.move(x, y); await p.waitForTimeout(25); } };
  const read = () => p.evaluate(() => ({ view: __g.view, state: __g.flow.state, server: __g.flow.rules.server, serve: __g.figure.near.serve.state, score: { ...__g.flow.rules.score }, hits: __w.hits.length, incoming: __g.flow.state === 'rally' && __g.shuttle.inPlay && __g.shuttle.lastHitter === 'far', box: __g.flow.rules.receiverBox() }));
  log.serves = []; let n = 0, struck = -1, mark = '', since = Date.now(), pic = 0;
  while (Date.now() - since < 60000) {
    const g = await read(); if (g.view !== 'play') break;
    const key = JSON.stringify([g.score, g.hits, g.state]); if (key !== mark) { mark = key; since = Date.now(); }
    const right = n % 2 === 0, strong = n % 4 > 1, button = strong ? 'left' : 'right';
    if (g.state === 'serving' && g.server === 'near' && g.serve === 'holding') {
      const want = right ? g.box.maxX - .5 : g.box.minX + .5; await p.waitForTimeout(400); await aim(want); if (!pic) { pic++; await shot(p, 'giao-cau'); }
      await p.mouse.click(x, y, { button, delay: 40 });
      const kind = await p.waitForFunction(from => __w.hits.slice(from).find(h => h.startsWith('near:serve')), g.hits, { timeout: 4000 }).then(h => h.jsonValue(), () => 'không giao');
      const at = await p.evaluate(() => __g.landing && [__g.landing.x, __g.landing.z]), b = g.box, mid = (b.minX + b.maxX) / 2;
      log.serves.push({ button, right, kind, at: at?.map(v => +v.toFixed(2)), in: at && at[0] > b.minX - .05 && at[0] < b.maxX + .05 && at[1] > b.minZ - .05 && at[1] < b.maxZ + .05, side: at && (at[0] > mid) === right }); n++;
    } else if (g.incoming && g.hits !== struck) { struck = g.hits; await aim(right ? 1.2 : -1.2); await p.mouse.click(x, y, { button, delay: 40 }); if (pic === 1) { pic++; await shot(p, 'pha-cau'); } n++; }
    else await p.waitForTimeout(50);
  }
  log.end = await read(); log.clicks = n;
  log.orders = await p.evaluate(() => { const c = {}; for (const o of __w.orders) c[o] = (c[o] ?? 0) + 1; return c; });
  log.own = await p.evaluate(() => { const c = {}; for (const h of __w.hits) if (h.startsWith('near:')) c[h.slice(5)] = (c[h.slice(5)] ?? 0) + 1; return c; }); log.keys = await p.evaluate(() => __w.keys);
  expect(log.end.view === 'result', 'ván không kết thúc: ' + log.end.view); expect(!log.keys.length, 'có bấm phím');
  expect(log.serves.every(v => v.kind === (v.button === 'left' ? 'near:serveLong' : 'near:serveShort')), 'loại giao sai'); expect(log.serves.every(v => v.in !== false && v.side !== false), 'giao sai ô hoặc sai bên');
  expect(Object.keys(log.own).every(k => ['serveShort', 'serveLong', 'drop', 'clear', 'lift'].includes(k)), 'có cú lạ');
  await p.waitForTimeout(1200); await shot(p, 'ket-qua'); log.errors = p.errors; expect(!p.errors.length, 'lỗi trang');
}).catch(e => { log.problems.push(e.message); });
await writeFile(out('chuot.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); if (log.problems.length) process.exitCode = 1;
