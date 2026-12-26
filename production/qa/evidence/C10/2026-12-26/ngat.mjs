// C10-02 (cỡ máy, bố cục, tắt hỗ trợ) và C10-04 (xoay, chuyển ứng dụng, tạm dừng giữa lúc vuốt). node ngat.mjs
import { writeFile } from 'node:fs/promises';
import { files, match, setAssist, swiper, upright, watch, withBrowser } from './chung.mjs';
const out = files(import.meta.url), log = { problems: [] }, expect = (ok, text) => { if (!ok) log.problems.push(text); };
const shot = (p, name) => p.screenshot({ path: out(name + '.jpg'), type: 'jpeg', quality: 80, scale: 'css' });
const state = p => p.evaluate(() => ({ view: __g.view, orders: __w.orders.length, fov: +__g.camera.fov.toFixed(1), y: +__g.camera.position.y.toFixed(1), hint: [...document.querySelectorAll('.jb-rotate')].some(e => e.checkVisibility()), stick: Boolean(document.querySelector('.jb-pad [data-role=move]')?.checkVisibility()), swipe: Boolean(document.querySelector('.jb-swipe')?.checkVisibility()) }));
/** Các ô trên HUD không đè nhau và nằm trong màn hình. */
const overlap = p => p.evaluate(() => { const all = ['.jb-score', '.jb-pause', '.jb-energy', '.jb-toast'].map(s => [s, document.querySelector(s)]).filter(([, e]) => e?.checkVisibility() && e.textContent + e.className !== 'jb-toast').map(([s, e]) => [s, e.getBoundingClientRect()]), bad = [];
  all.forEach(([a, r], n) => { if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) bad.push(a + ' ra ngoài'); for (const [b, q] of all.slice(n + 1)) if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) bad.push(a + ' đè ' + b); }); return bad; });
await withBrowser(async (open, browser) => {
  log.browser = browser; log.sizes = {};
  await Promise.all([[360, 640], [412, 915]].map(async ([width, height]) => { const p = await open({ ...upright, viewport: { width, height } }); p.touchy = true; await setAssist(p, true); await match(p); await p.waitForTimeout(900); log.sizes[width + 'x' + height] = await overlap(p); expect(!log.sizes[width + 'x' + height].length, `${width}x${height}: ${log.sizes[width + 'x' + height]}`); await shot(p, `co-${width}x${height}`); expect(!p.errors.length, 'lỗi trang ' + width); }));
  const p = await open(upright); p.touchy = true; await setAssist(p, true); await match(p, 'jerry-outdoor', 'easy'); await watch(p); const s = await swiper(p); await p.waitForTimeout(400);
  log.upright = await state(p); expect(!log.upright.hint && !log.upright.stick && log.upright.swipe && log.upright.y > 11, 'màn dọc sai: ' + JSON.stringify(log.upright));
  // Sau khi xoay giữa lúc chạm, Chrome giả lập đôi khi không sinh click cho lần chạm đầu; người chơi sẽ chạm lại. Đếm số lần đó.
  log.tapAgain = 0;
  const back = async () => { for (let n = 0; n < 4; n++) { await p.waitForTimeout(500); await p.getByRole('button', { name: 'Tiếp tục', exact: true }).and(p.locator(':visible')).tap(); if (await p.waitForFunction(() => __g.view === 'play', null, { timeout: 1000 }).then(() => true, () => false)) { await p.waitForTimeout(400); return; } log.tapAgain++; } throw new Error('không tiếp tục được'); };
  const rally = async () => { for (let n = 0; n < 40; n++) { const g = await p.evaluate(() => ({ s: __g.flow.state, near: __g.flow.rules.server === 'near', hold: __g.figure.near.serve.state === 'holding' })); if (g.s === 'rally') return; if (g.s === 'serving' && g.near && g.hold) await s.strong(true); await p.waitForTimeout(300); } throw new Error('không vào được pha cầu'); };
  // Đang vuốt thì xoay ngang: tạm dừng, không có lệnh; chơi tiếp ở ngang rồi xoay lại dọc.
  await rally(); let before = (await state(p)).orders; await s.touch('touchStart', 195, 720); await s.touch('touchMove', 240, 600); await p.setViewportSize({ width: 844, height: 390 }); await p.view('pause'); await s.touch('touchEnd');
  await p.waitForTimeout(200); log.turned = await state(p); expect(log.turned.orders === before, 'vuốt dở khi xoay vẫn thành lệnh'); await back(); log.sideways = await state(p); expect(log.sideways.view === 'play' && log.sideways.swipe && log.sideways.y < 9 && !log.sideways.hint && log.sideways.orders === before, 'màn ngang sai: ' + JSON.stringify(log.sideways)); await shot(p, 'ngang');
  await rally(); before = (await state(p)).orders; await s.light(false); await p.waitForTimeout(150); expect((await state(p)).orders === before + 1, 'màn ngang vuốt không nhận');
  await p.setViewportSize(upright.viewport); await p.view('pause'); await back(); log.back = await state(p); expect(log.back.y > 11 && !log.back.hint, 'xoay lại dọc sai: ' + JSON.stringify(log.back));
  // Đang vuốt thì mất tiêu điểm, rồi đang vuốt thì hệ thống hủy chạm.
  await rally(); before = (await state(p)).orders; await s.touch('touchStart', 195, 720); await s.touch('touchMove', 240, 600); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.view('pause'); await s.touch('touchEnd'); await back(); expect((await state(p)).orders === before, 'vuốt dở khi chuyển ứng dụng vẫn thành lệnh');
  await rally(); before = (await state(p)).orders; await s.touch('touchStart', 195, 720); await s.touch('touchMove', 240, 600); await s.touch('touchCancel'); await p.waitForTimeout(150); expect((await state(p)).orders === before, 'chạm bị hủy vẫn thành lệnh');
  await rally(); before = (await state(p)).orders; await s.strong(true); await p.waitForTimeout(150); expect((await state(p)).orders === before + 1, 'lần vuốt mới sau khi bị ngắt không nhận');
  // Chạm và vuốt xuống không ra lệnh.
  await rally(); before = (await state(p)).orders; await s.swipe(3, 4, 60); await s.swipe(10, 120, 200, { y: 640 }); await p.waitForTimeout(100); expect((await state(p)).orders === before, 'chạm hoặc vuốt xuống thành lệnh');
  // Tắt hỗ trợ, và trận đôi khi vẫn cầm dọc: góc cũ, nút cũ, lời nhắc xoay ngang.
  await p.evaluate(() => __g.doPause()); await setAssist(p, false); await p.evaluate(() => __g.resume()); await p.view('play'); await p.waitForTimeout(700); log.off = await state(p); expect(log.off.hint && !log.off.swipe && log.off.y < 9, 'tắt hỗ trợ sai: ' + JSON.stringify(log.off)); await shot(p, 'tat-ho-tro');
  await setAssist(p, true); await p.evaluate(() => __g.enter({ kind: 'match', difficulty: 'easy', points: 11, doubles: true }, false)); await p.waitForFunction(() => __g.view === 'play' || [...document.querySelectorAll('button')].some(b => b.textContent === 'Vào sân' && b.checkVisibility()), null, { timeout: 30000 }); if (await p.evaluate(() => __g.view) !== 'play') await p.getByRole('button', { name: 'Vào sân', exact: true }).and(p.locator(':visible')).tap();
  await p.view('play'); await p.waitForTimeout(700); log.doubles = await state(p); expect(log.doubles.hint && !log.doubles.swipe, 'trận đôi sai: ' + JSON.stringify(log.doubles)); await shot(p, 'danh-doi-doc');
  log.errors = p.errors; expect(!p.errors.length, 'lỗi trang');
}).catch(e => { log.problems.push(e.message); });
await writeFile(out('ngat.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log)); if (log.problems.length) process.exitCode = 1;
