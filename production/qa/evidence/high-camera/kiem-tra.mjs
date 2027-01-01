// Góc nhìn từ trên cao trong Chrome thật, trên dev server. node kiem-tra.mjs <playwright-core/index.mjs> [phone,pc,courts,far]
// Chạy từng phần khi máy bận; phần không chạy giữ kết quả cũ trong kiem-tra.json.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.argv[2]).href), url = process.env.GAME_URL ?? 'http://localhost:5181/badminton/', parts = (process.argv[3] ?? 'phone,pc,courts,far').split(',');
const out = n => fileURLToPath(new URL(n, import.meta.url)), log = { problems: [] }, KEYS = { phone: ['phoneHigh', 'drag', 'phoneLow'], pc: ['walkHigh', 'pcLow', 'walkLow', 'pcHigh'], courts: ['courts'], far: ['far'] }, expect = (ok, text) => { if (!ok) log.problems.push(text); };
const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, desktop = { viewport: { width: 1366, height: 768 } };
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
async function open(name, options) {
  const p = await (await browser.newContext({ locale: 'vi-VN', serviceWorkers: 'block', ...options })).newPage(); p.setDefaultTimeout(30000);
  p.on('pageerror', e => log.problems.push(name + ': ' + e.message));
  // Chỉ để quan sát: đưa đối tượng Game ra ngoài.
  await p.route('**/src/main.ts*', async r => { const q = await r.fetch(), c = await q.text(); await r.fulfill({ response: q, body: c.replace(/new Game\(/, '((...a)=>globalThis.__g=new Game(...a))(') }); });
  await p.goto(url); await p.waitForFunction(() => window.__g && window.__dev);
  p.shot = n => p.screenshot({ path: out(n + '.jpg'), type: 'jpeg', quality: 80 });
  p.match = async (extra = {}, court = 'jerry-outdoor') => { await p.evaluate(([e, c]) => { __dev.forceRun(true); __g.enter({ kind: 'match', difficulty: 'normal', points: 11, ...e }, false, c); }, [extra, court]); await p.waitForFunction(() => __g.pendingStart === null && __g.view === 'play' && __g.figure.near); await p.waitForTimeout(700); };
  p.cam = () => p.evaluate(() => ({ at: __g.camera.position.toArray().map(v => +v.toFixed(2)), fov: +__g.camera.fov.toFixed(1), view: __g.settingsMenu.settings.cameraView, draw: __dev.renderInfo() }));
  /** Pha cầu dừng hình: cầu đang bay tới, người chơi ở x, z. */
  p.rally = async (x, z) => { await p.evaluate(([x, z]) => { __dev.teleportKai(x, z); __dev.dropShuttle(-1, 2, -4, 1, 9, 9); }, [x, z]); await p.waitForTimeout(300); };
  return p;
}
const jobs = {
  async phone() {
    const p = await open('phone', phone); await p.match(); await p.rally(1, 4);
    log.phoneHigh = await p.cam(); expect(log.phoneHigh.fov === 44, 'điện thoại không mở bằng góc cao');
    const cdp = await p.context().newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const centre = role => p.evaluate(r => { const b = document.querySelector(`[data-role=${r}]`).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, role);
    const aim = () => p.evaluate(() => [__g.courtAim.x, __g.courtAim.z].map(v => +v.toFixed(2)));
    log.drag = {};
    // Pha cầu kết thúc giữa chừng thì game hủy ngón tay đúng luật; khi đó làm lại với pha mới và ghi số lần.
    for (const role of ['hit', 'smash', 'save']) for (let tries = 1; tries <= 4; tries++) {
      await p.evaluate(() => { __dev.runSimulation(0); __g.flow.state === 'rally' || __dev.dropShuttle(-1, 2, -4, 1, 9, 9); __g.courtAim.set(0, 0, -3); }); await p.rally(1, 4); await p.waitForTimeout(100);
      const { x, y } = await centre(role), from = await aim(); await touch('touchStart', [{ x, y, id: 1 }]); await p.waitForTimeout(40);
      // Bốn trang chạy cùng lúc nên khung hình có thể đến chậm: chờ trạng thái, ngón tay vẫn đang giữ.
      const dive = role === 'save' ? await p.waitForFunction(() => __g.kai.lungeDive.state === 'dive' && 'dive', null, { timeout: 1500, polling: 'raf' }).then(h => h.jsonValue(), () => 'none') : 'none';
      for (let n = 1; n <= 6; n++) { await touch('touchMove', [{ x: x - 9 * n, y: y - 5 * n, id: 1 }]); await p.waitForTimeout(16); }
      const to = await aim(), live = await p.evaluate(() => __g.flow.state === 'rally'); if (!live && tries < 4) { await touch('touchEnd', []); await p.waitForTimeout(400); continue; } if (role === 'hit') await p.shot('dien-thoai-keo-danh');
      await touch('touchEnd', []); log.drag[role] = { from, to, dive, live, tries }; expect(to[0] < from[0] - .8 && to[1] < from[1] - .5, 'kéo không dời điểm rơi: ' + role);
      await p.waitForTimeout(150); break;
    }
    expect(log.drag.save.dive === 'dive', 'nhấn Cứu cầu không nhoài ngay');
    await p.match(); await p.rally(1, 4); const b = p.locator('.jb-view'); await b.tap(); await p.waitForTimeout(400);
    log.phoneLow = await p.cam(); expect(log.phoneLow.view === 'low' && log.phoneLow.fov > 70, 'nút không về góc sau lưng'); await p.shot('dien-thoai-sau-lung');
    await b.tap(); await p.waitForTimeout(200); expect((await p.cam()).view === 'high', 'nút không trở lại góc cao');
    await p.evaluate(() => __g.courtAim.set(-1.6, 0, -5.2)); await p.rally(0, 8.8); await p.shot('dien-thoai-lui-het-san');
  },
  async pc() {
    const p = await open('pc', desktop); await p.match(); await p.evaluate(() => { __g.courtAim.set(2.4, 0, -5); __g.updateCameraAim(); }); await p.rally(0, 4);
    // WASD phải đi thẳng dù đang ngắm lệch hẳn sang phải.
    const run = async key => { await p.rally(0, 4); const a = await p.evaluate(() => __g.kai.pos.toArray()); await p.keyboard.down(key); await p.waitForTimeout(350); const b = await p.evaluate(() => __g.kai.pos.toArray()); await p.keyboard.up(key); return [+(b[0] - a[0]).toFixed(3), +(b[2] - a[2]).toFixed(3)]; };
    log.walkHigh = { W: await run('w'), D: await run('d') }; expect(Math.abs(log.walkHigh.W[0]) < .02 && log.walkHigh.W[1] < -.3 && Math.abs(log.walkHigh.D[1]) < .02 && log.walkHigh.D[0] > .3, 'WASD lệch');
    await p.shot('pc-tren-cao'); await p.evaluate(() => { __g.hud.updateTiming({ countdownSeconds: .1, progress: .7 }, 'leftClick'); __g.hud.notifyCall('in'); }); await p.keyboard.press('v'); await p.waitForTimeout(400); log.pcLow = await p.cam(); expect(log.pcLow.view === 'low', 'phím V không đổi góc'); await p.shot('pc-sau-lung');
    log.walkLow = { W: await run('w') }; await p.keyboard.press('v'); await p.waitForTimeout(200); log.pcHigh = await p.cam();
    await p.evaluate(() => __g.openSettings()); await p.locator('[aria-label="Góc nhìn"]').first().waitFor(); await p.waitForTimeout(1500); await p.shot('cai-dat');
    await p.match({ doubles: true }); await p.shot('pc-danh-doi');
    await p.reload(); await p.waitForFunction(() => window.__g); expect(await p.evaluate(() => __g.settingsMenu.settings.cameraView) === 'high', 'không nhớ góc nhìn');
  },
  // Phía bên kia lưới, như người ngồi ghế xa khi chơi online.
  async far() {
    const p = await open('far', phone); log.far = {};
    for (const court of ['jerry-outdoor', 'championship-arena', 'night-stadium', 'professional-arena', 'rooftop-court', 'school-court', 'sunset-park', 'training-center']) {
      await p.evaluate(c => { const s = (id, teamId, side, characterId, displayName, inputSource) => ({ id, teamId, side, characterId, displayName, inputSource });
        __dev.forceRun(true); __dev.setRoster({ seats: [s('s1', 'A', 'near', 'kai', 'Kai', 'bot'), s('s2', 'B', 'far', 'mai', 'Mai', 'keyboard')], localControllerSeatId: 's2', viewerSeatId: 's2' });
        __g.enter({ kind: 'match', difficulty: 'normal', points: 11 }, false, c); }, court);
      await p.waitForFunction(() => __g.pendingStart === null && __g.view === 'play' && __g.figure.far); await p.evaluate(() => { __g.renderer.localClippingEnabled = true; __g.courtScene.openFarEnd(true); });
      await p.waitForTimeout(700); log.far[court] = (await p.cam()).at; expect(log.far[court][2] === -12.4, 'phía xa sai chỗ: ' + court); await p.shot('phia-xa-' + court);
    }
  },
  async courts() {
    const p = await open('courts', phone); log.courts = {};
    for (const court of ['jerry-outdoor', 'championship-arena', 'night-stadium', 'professional-arena', 'rooftop-court', 'school-court', 'sunset-park', 'training-center']) {
      await p.match({}, court); await p.rally(1, 4); await p.waitForTimeout(300); log.courts[court] = (await p.cam()).draw; await p.shot('san-' + court);
    }
  },
};
// Hai trang một lượt: bốn trang 3D cùng lúc làm máy nghẽn và kết quả không tin được.
for (const pair of [['phone', 'pc'], ['courts', 'far']].map(p => p.filter(n => parts.includes(n)))) await Promise.all(pair.map(n => jobs[n]().catch(e => log.problems.push(n + ': ' + e.message.split('\n')[0]))));
// Trang không mở được thì chưa đo được gì: giữ nguyên kết quả cũ.
const unopened = log.problems.some(t => t.includes('page.goto'));
const old = JSON.parse(await readFile(out('kiem-tra.json'), 'utf8').catch(() => '{}'));
for (const [part, keys] of Object.entries(KEYS)) if (!parts.includes(part)) for (const k of keys) if (k in old) log[k] = old[k];
if (!unopened) await writeFile(out('kiem-tra.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log, null, 1)); if (log.problems.length) process.exitCode = 1;
// Chrome có lúc không chịu đóng: kết quả đã ghi rồi, nên chỉ chờ 5 giây; thoát ra thì Playwright tự dọn trình duyệt.
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 5000))]); process.exit();
