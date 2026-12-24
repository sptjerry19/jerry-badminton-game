import { run, says, ready, state, play, menu, pickCourt } from './harness.mjs';
const enter = async (p, court, bot = 'mai') => {
  await pickCourt(p, court); await play(p, bot);
  return state(p);
};
await run('c03-04', async t => {
  // Đứt giữa lúc tải trước: Jerry Outdoor đã lưu, từ Professional Arena trở đi chưa.
  let installing = false;
  t.s.fault = name => { if (name === '/courts/professional-arena.webp') installing = true; return installing ? 'drop' : null; };
  // Trang tự tải mô hình trước, rồi mới gây đứt cho service worker.
  let blocked = false; const fault = t.s.fault; t.s.fault = name => blocked ? fault(name) : null;
  await t.close(); const context = await t.launch();
  await context.addInitScript(() => { const r = navigator.serviceWorker.register.bind(navigator.serviceWorker); navigator.serviceWorker.register = async (...a) => { while (!window.__go) await new Promise(f => setTimeout(f, 50)); return r(...a); }; });
  let p = await t.open(); await ready(p);
  blocked = true; await p.evaluate(() => { window.__go = true; });
  await says(p, 'Chưa lưu đủ'); await t.shot(p, 'c03-04-1-luu-do-dang.png');
  const kept = await p.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).map(r => new URL(r.url).pathname.replace('/badminton', '')); });
  t.check('chuẩn bị: chỉ Jerry Outdoor được lưu, Professional Arena chưa', kept.includes('/courts/jerry-outdoor.webp') && !kept.includes('/courts/professional-arena.webp'), kept);
  await t.s.stop();
  let at = Date.now(); let s = await enter(p, 'professional-arena');
  t.check('mở Professional Arena khi chưa lưu và mất mạng: không chờ', s.court === 'professional-arena', { ms: Date.now() - at, ...s });
  await p.waitForTimeout(700); await t.shot(p, 'c03-04-2-arena-chua-luu.png');
  await menu(p); s = await enter(p, 'jerry-outdoor');
  t.check('quay lại Jerry Outdoor vẫn chơi được', s.court === 'jerry-outdoor' && s.stage === 'ready', s);

  await menu(p); blocked = false; t.s.log.length = 0; await t.s.start();
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await says(p, 'Đã lưu xong');
  t.check('có mạng lại: tải tiếp phần thiếu, không tải lại phần đã lưu', !t.s.log.some(l => l.endsWith('/courts/jerry-outdoor.webp')) && t.s.log.some(l => l.endsWith('/courts/professional-arena.webp')), t.s.log);
  await t.s.stop(); await t.close(); await t.launch();
  p = await t.open(); await ready(p);
  for (const court of ['professional-arena', 'training-center', 'jerry-outdoor']) {
    s = await enter(p, court); t.check(`mất mạng, sau khi lưu đủ: mở ${court}`, s.court === court, s);
    if (court === 'professional-arena') { await p.waitForTimeout(700); await t.shot(p, 'c03-04-3-arena-da-luu.png'); }
    await menu(p);
  }

  // Dữ liệu bị trình duyệt xóa mất một phần, máy đang mất mạng rồi mạng treo.
  const evict = path => p.evaluate(async path => (await caches.open((await caches.keys())[0])).delete('/badminton' + path), path);
  await evict('/models/roster/bona.glb'); await evict('/courts/professional-arena.webp');
  await p.reload(); await p.waitForFunction(() => window.__qa); await ready(p); await says(p, 'Chưa lưu đủ');
  await pickCourt(p, 'professional-arena'); at = Date.now(); await says(p, 'dữ liệu chưa lưu'); await t.shot(p, 'c03-04-4-can-mang.png');
  t.check('chọn sân thiếu tệp: báo cần mạng', true, { ms: Date.now() - at, text: await p.locator('body>[role=status]').textContent() });
  s = await enter(p, 'professional-arena'); t.check('sân thiếu ảnh vẫn mở được', s.court === 'professional-arena', s); await menu(p);
  at = Date.now(); s = await enter(p, 'jerry-outdoor', 'bona'); await says(p, 'dữ liệu chưa lưu'); await t.shot(p, 'c03-04-5-thieu-nhan-vat.png');
  t.check('thiếu mô hình Bona, mất mạng: báo lỗi, có nút thoát', s.view === 'modelLoad' && s.stage === 'failed', { ms: Date.now() - at, ...s });
  await p.click('.jb-character-load button:has-text("Về menu")');
  s = await enter(p, 'jerry-outdoor'); t.check('về menu, Jerry Outdoor với Mai vẫn chơi được', s.view !== 'modelLoad' && s.stage === 'ready', s); await menu(p);
  t.s.fault = () => 'stall'; await t.s.start();
  at = Date.now(); s = await enter(p, 'jerry-outdoor', 'bona');
  t.check('mạng treo không trả lời: dừng chờ sau khoảng 20 giây', s.stage === 'failed' && Date.now() - at < 25000, { ms: Date.now() - at, ...s });
  t.s.fault = () => null; await p.click('button:has-text("Thử lại")'); await p.waitForFunction(() => window.__qa.game.roster.stage === 'ready', null, { timeout: 20000 });
  t.check('có mạng lại: bấm Thử lại thì tải được Bona', true, await state(p));
});
