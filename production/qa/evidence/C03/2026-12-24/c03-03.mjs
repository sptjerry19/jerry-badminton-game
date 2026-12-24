import { run, says, ready, state, play, simulate, menu, released } from './harness.mjs';
await run('c03-03', async t => {
  const A = await released('A');
  t.s.fault = name => name === '/courts/training-center.webp' ? 'slow' : null;
  let p = await t.open();
  await says(p, 'Đang lưu dữ liệu'); await t.shot(p, 'c03-03-1-dang-luu.png');
  await says(p, 'Đã lưu xong'); await t.shot(p, 'c03-03-2-san-sang.png');
  t.check('báo sẵn sàng sau khi tải xong', true, 'Đã lưu xong, chơi được khi mất mạng.');
  const saved = await p.evaluate(async v => (await (await caches.open('jerry-badminton-' + v)).keys()).length, A.version);
  t.check('mọi tệp của bản dựng đã lưu', saved === Object.keys(A.assets).length, `${saved}/${Object.keys(A.assets).length}`);
  t.check('trang được service worker phục vụ ngay lần đầu', await p.evaluate(() => Boolean(navigator.serviceWorker.controller)));
  const cdp = await p.context().newCDPSession(p);
  const m = await cdp.send('Page.getAppManifest'), parsed = JSON.parse(m.data);
  t.check('manifest đúng tên và biểu tượng, Chrome không báo lỗi', parsed.name === 'Jerry Badminton' && parsed.icons.length === 3 && !m.errors.length, { name: parsed.name, errors: m.errors });
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  t.check('Chrome coi trang là cài được', !installabilityErrors.length, installabilityErrors);

  await t.close(); await t.s.stop(); await t.launch();
  p = await t.open();
  await ready(p); await t.shot(p, 'c03-03-3-mat-mang-sanh.png');
  t.check('đóng Chrome, tắt máy chủ, mở lại vẫn vào được sảnh', true, await state(p));
  await p.click('.jb-dock button:has-text("Tập luyện")'); await p.click('.jb-home dialog button:has-text("Tập luyện")');
  await p.waitForFunction(() => window.__qa.game.view !== 'main');
  const hit = await p.evaluate(() => {
    const g = window.__qa.game; g.show('play');
    let launched = 0, hits = 0; const launch = g.shuttle.launch.bind(g.shuttle);
    g.shuttle.launch = (...a) => { launched++; return launch(...a); };
    g.events.on('shuttleHit', e => { if (e.owner === 'near') hits++; });
    const step = seconds => { for (let i = 0; i < seconds * 120; i++) g.step(1 / 120); };
    // Bài phòng thủ: bắn cầu bằng phím T rồi vung vợt, dò thời điểm vung cho tới khi trúng.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' }));
    for (let delay = .2; delay < 1.6 && !hits; delay += .05) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); g.kai.pos.set(0, 0, 3);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' }));
      step(delay); g.virtual = { kind: 'power', remaining: .05, first: true }; step(1);
    }
    return { launched, hits, kind: g.mode.kind };
  });
  await p.evaluate(() => { window.__qa.game.show('play'); }); await p.waitForTimeout(700); await t.shot(p, 'c03-03-4-mat-mang-san-tap.png');
  t.check('sân tập mất mạng: máy bắn cầu và Kai đánh trúng', hit.launched > 0 && hit.hits > 0, hit);
  await menu(p); await play(p, 'kai');
  await p.waitForFunction(() => window.__qa.game.mode.kind === 'match' && window.__qa.game.view !== 'modelLoad', null, { timeout: 30000 });
  const score = await simulate(p, 4); await p.waitForTimeout(700); await t.shot(p, 'c03-03-5-mat-mang-tran-kai.png');
  const s = await state(p);
  t.check('trận với máy Kai mất mạng: đúng nhân vật, sân, có tính điểm', s.picks.far === 'kai' && s.court === 'jerry-outdoor' && score.near + score.far === 4, s);
});
