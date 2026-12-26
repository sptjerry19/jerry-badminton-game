// C09-02 (phím, tay cầm), C09-03 (phần không cần mạng) và C09-04 trên bản production. node cai-dat.mjs
import { writeFile } from 'node:fs/promises';
import { files, match, setAssist, watch, withBrowser } from '../../C10/2026-12-26/chung.mjs';
const out = files(import.meta.url), log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); };
const shot = (p, name) => p.screenshot({ path: out(name + '.jpg'), type: 'jpeg', quality: 80 });
const on = p => p.evaluate(() => ({ assisted: __g.assisted, hud: document.body.classList.contains('jb-assist'), prompts: document.querySelector('.jb-shortcuts').innerText.replace(/\s+/g, ' ') }));
const stored = p => p.evaluate(() => __g.profiles.current().profile.settings.moveAssist);
const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyQ', 'ShiftLeft'];
await withBrowser(async (open, browser) => {
  log.browser = browser; const p = await open();
  // Mặc định tắt; ô có ở cả Chung lẫn Điều khiển; bật rồi tải lại vẫn bật.
  await p.evaluate(() => __g.openSettings()); await p.view('settings'); const box = () => p.getByLabel('Hỗ trợ di chuyển', { exact: true });
  expect(!await box().isChecked(), 'mặc định phải tắt'); expect(await box().isVisible(), 'không thấy ô ở Chung');
  await p.getByRole('button', { name: 'Điều khiển', exact: true }).and(p.locator(':visible')).click(); expect(await box().isVisible(), 'không thấy ô ở Điều khiển'); await shot(p, 'cai-dat-dieu-khien');
  await setAssist(p, true); await p.reload(); await p.waitForFunction(() => window.__g?.view === 'main'); log.afterReload = await stored(p); expect(log.afterReload === true, 'tải lại thì mất lựa chọn');
  // Trận bot: phím không làm gì. Để máy giao rồi giữ mọi phím.
  await match(p); await watch(p); await p.waitForTimeout(300); log.bot = await on(p); expect(log.bot.assisted && log.bot.hud, 'trận bot không có hỗ trợ');
  await p.evaluate(() => { __g.input.state.clear(); }); await p.waitForTimeout(600); const from = await p.evaluate(() => [...__g.kai.pos.toArray()]);
  for (const k of KEYS) await p.keyboard.down(k); await p.waitForTimeout(700);
  log.keys = await p.evaluate(from => ({ moved: Math.hypot(__g.kai.pos.x - from[0], __g.kai.pos.z - from[2]), y: __g.kai.pos.y, state: __g.flow.state, stamina: __g.kai.stamina.value, swing: __g.figure.near.swing.state }), from);
  for (const k of KEYS) await p.keyboard.up(k); expect(log.keys.moved < .05 && log.keys.y < .01 && log.keys.stamina === 100, 'phím vẫn lái nhân vật: ' + JSON.stringify(log.keys)); await shot(p, 'hud');
  // Không ra lệnh cả pha: chạy tới nhưng không vung, cầu rơi và mất điểm.
  await p.evaluate(() => { __g.flow.rules.server = 'far'; __g.flow.beginServe(); __g.events.flush(); });
  await p.waitForFunction(() => __g.flow.state === 'rally', null, { timeout: 15000 }); log.idle = { swings: 0, farthest: 0 };
  while (await p.evaluate(() => __g.flow.state) === 'rally') { const s = await p.evaluate(() => [__g.figure.near.swing.state, __g.kai.vel.length()]); if (s[0] !== 'ready') log.idle.swings++; log.idle.farthest = Math.max(log.idle.farthest, s[1]); await p.waitForTimeout(40); }
  log.idle.score = await p.evaluate(() => ({ ...__g.flow.rules.score })); expect(!log.idle.swings && log.idle.farthest > .5 && log.idle.score.far === 1, 'không ra lệnh mà kết quả lạ: ' + JSON.stringify(log.idle));
  // Tắt rồi bật giữa trận từ tạm dừng.
  await p.evaluate(() => __g.doPause()); await p.view('pause'); await setAssist(p, false); await p.evaluate(() => { __g.show(__g.backView); __g.resume(); }); await p.view('play'); await p.waitForTimeout(200); log.off = await on(p); expect(!log.off.assisted && !log.off.hud && /WASD/.test(log.off.prompts), 'tắt giữa trận không có hiệu lực');
  await p.waitForTimeout(900); log.still = await p.evaluate(() => ({ vel: __g.kai.vel.length(), move: [__g.intent.moveX, __g.intent.moveY], swing: __g.figure.near.swing.state })); expect(log.still.vel < .05 && !log.still.move[0] && !log.still.move[1] && log.still.swing === 'ready', 'còn bước chạy hoặc cú vung sót: ' + JSON.stringify(log.still)); await p.evaluate(() => __g.doPause()); await p.view('pause'); await setAssist(p, true); await p.evaluate(() => __g.resume()); await p.view('play'); await p.waitForTimeout(200); expect((await on(p)).assisted, 'bật giữa trận không có hiệu lực');
  // Tay cầm: gợi ý đổi, nút khác không làm gì, RT là phông.
  await p.press('up'); await p.waitForTimeout(200); log.pad = await on(p); expect(/LT\s*Bỏ nhỏ/.test(log.pad.prompts) && /RT\s*Phông/.test(log.pad.prompts), 'gợi ý tay cầm sai: ' + log.pad.prompts); await shot(p, 'hud-tay-cam');
  await p.waitForFunction(() => __g.flow.state === 'serving', null, { timeout: 15000 }); await p.stick(1, 1, 0, 0); for (const b of ['a', 'b', 'x', 'lb']) await p.press(b, 4); await p.stick(0, 0, 0, 0); log.padKeys = await p.evaluate(() => ({ y: __g.kai.pos.y, action: __g.figure.near.action, swing: __g.figure.near.swing.state })); expect(log.padKeys.y < .01 && log.padKeys.action === 'none', 'nút tay cầm khác vẫn có tác dụng');
  await p.evaluate(() => { __pad.plugged = false; });
  // Đôi và bài học: như khi tắt, có lời báo; tập tự do và trận đơn: chạy lại, không phải bật lại.
  const go = async (mode, name) => { await p.evaluate(m => __g.enter(m, false), mode); await p.waitForFunction(() => __g.view === 'play' || [...document.querySelectorAll('button')].some(b => b.textContent === 'Vào sân' && b.checkVisibility()), null, { timeout: 30000 }); if (await p.evaluate(() => __g.view) !== 'play') await p.getByRole('button', { name: 'Vào sân', exact: true }).and(p.locator(':visible')).click(); await p.view('play'); await p.waitForTimeout(250); const s = { ...await on(p), toast: await p.evaluate(() => document.querySelector('.jb-toast').textContent) }; log[name] = s; await shot(p, name); return s; };
  let s = await go({ kind: 'match', difficulty: 'normal', points: 11, doubles: true }, 'danh-doi'); expect(!s.assisted && !s.hud && /chưa có trong đánh đôi/.test(s.toast), 'đánh đôi: ' + JSON.stringify(s));
  s = await go({ kind: 'training', mode: 'free', academy: 'practice' }, 'hoc-vien'); expect(!s.assisted && !s.hud, 'học viện: ' + JSON.stringify(s));
  s = await go({ kind: 'training', mode: 'free' }, 'tap-tu-do'); expect(s.assisted && s.hud, 'tập tự do: ' + JSON.stringify(s));
  s = await go({ kind: 'match', difficulty: 'easy', points: 11 }, 'tran-don'); expect(s.assisted, 'trận đơn: ' + JSON.stringify(s)); expect(await stored(p) === true, 'lựa chọn đã lưu bị đổi');
  // Hồ sơ khác giữ lựa chọn riêng.
  log.profiles = await p.evaluate(() => { const first = __g.profiles.current().profile.id, store = __g.profiles, keys = Object.keys(localStorage).filter(k => k.startsWith('badminton.profile.')); return { first, keys: keys.length, methods: typeof store.current }; });
  log.errors = p.errors; expect(!p.errors.length, 'lỗi trang');
}).catch(e => { log.problems.push(e.message); });
await writeFile(out('cai-dat.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); if (log.problems.length) process.exitCode = 1;
