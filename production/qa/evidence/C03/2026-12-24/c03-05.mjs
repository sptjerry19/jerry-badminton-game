import { run, says, ready, state, play, simulate, hashes, released, caches_ } from './harness.mjs';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stored = p => p.evaluate(() => Object.fromEntries(Object.entries({ ...localStorage }).sort()));
const update = p => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); const w = r.installing; if (w) await new Promise(f => { const c = () => ['installed', 'redundant'].includes(w.state) && f(); w.addEventListener('statechange', c); c(); }); return { waiting: Boolean(r.waiting) }; });
const changed = ['/models/athlete.glb', '/models/roster/bona.glb', '/manifest.webmanifest'].map(f => '/badminton' + f);
await run('c03-05', async t => {
  const A = await released('A'), B = await released('B'), only = (r, paths) => Object.fromEntries(paths.map(k => [k, r.assets[k]]));
  t.check('chuẩn bị: B khác A ở manifest và GLB', changed.every(k => A.assets[k] !== B.assets[k]), { A: A.version, B: B.version });
  let p = await t.open(); await says(p, 'Đã lưu xong'); await ready(p);
  await p.evaluate(() => { const g = window.__qa.game; const id = g.profiles.create('Khách thử').profile.id;
    g.wardrobeStore.buy(id, 'shirt-c'); g.wardrobeStore.apply(id, { racket: 'racket-b', shoes: 'shoes-b', pants: 'pants-b', shirt: 'shirt-c' }); });
  await p.click('.jb-play-entry'); await p.selectOption('select[aria-label="Điểm thắng"]', '21');
  await play(p, 'kai'); await p.waitForFunction(() => window.__qa.game.mode.kind === 'match' && window.__qa.game.view !== 'modelLoad' && window.__qa.game.roster.picks.far === 'kai');
  const score = await simulate(p, 5), data = await stored(p);
  // Từ đây trận chạy theo thời gian thật, Kai do bàn phím điều khiển.
  await p.evaluate(() => { window.__match = window.__qa.game.flow; window.__qa.game.autopilot = false; });
  let last = score;

  t.s.release = 'B'; t.s.log.length = 0; t.s.fault = name => name.endsWith('.glb') ? 'drop' : null;
  let u = await update(p);
  const stillA = async label => {
    const s = await state(p), got = await hashes(p, changed);
    t.check(`${label}: tài nguyên trang nhận vẫn là A`, same(got, only(A, changed)), got);
    // Lúc giao cầu người chơi bị giữ trong ô giao, ô này dừng ở x = 0: đi về phía còn nhiều chỗ, không thì phím đúng vẫn đứng yên.
    const moved = await p.evaluate(async () => { const g = window.__qa.game; g.show('play'); for (let i = 0; i < 100 && !['serving', 'rally'].includes(g.flow.state); i++) await new Promise(f => setTimeout(f, 50)); const x = g.kai.pos.x, box = g.kai.restricted, code = x > (box ? (box.minX + box.maxX) / 2 : 0) ? 'KeyA' : 'KeyD', key = type => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })); key('keydown'); await new Promise(f => setTimeout(f, 700)); key('keyup'); return +(g.kai.pos.x - x).toFixed(2); });
    t.check(`${label}: vẫn trận đó, điểm không bị đặt lại, phím di chuyển vẫn chạy được`, s.release === 'A' && s.score.near >= last.near && s.score.far >= last.far && moved !== 0 && await p.evaluate(() => window.__match === window.__qa.game.flow), { ...s, moved });
    last = s.score;
  };
  t.check('tải B bị đứt ở GLB: B không được cài', !u.waiting && t.s.log.some(l => l.startsWith('B drop')), { ...u, log: t.s.log, caches: await caches_(p) });
  await stillA('B đứt giữa chừng');
  await p.evaluate(() => { const g = window.__qa.game; return g.roster.template('/badminton/models/roster/bona.glb'); });
  t.check('nạp nhân vật mới giữa chừng vẫn được, từ kho A', true);

  t.s.fault = () => null; u = await update(p);
  t.check('B tải xong: đứng chờ, chưa thay A', u.waiting, { ...u, caches: await caches_(p) });
  await stillA('B đã chờ sẵn');
  await t.shot(p, 'c03-05-1-tran-A-khi-B-cho.png');
  const second = await t.open(); t.check('mở thêm thẻ thứ hai: vẫn A vì thẻ đầu còn trận', (await state(second)).release === 'A', await state(second)); await second.close();
  await stillA('sau khi đóng thẻ thứ hai');
  const more = await simulate(p, 60); const end = await state(p);
  t.check('trận cũ chơi tiếp tới hết', end.flow === 'gameOver' && end.view === 'result', { more, view: end.view });
  const after = await stored(p);

  await p.reload(); await p.waitForFunction(() => window.__qa?.release === 'B', null, { timeout: 20000 }); await ready(p);
  const all = async (label, r) => {
    const got = await hashes(p, Object.keys(r.assets));
    t.check(`${label}: cả ${Object.keys(r.assets).length} tệp đúng bản`, same(got, r.assets), { trang: await p.getAttribute('meta[name=app-version]', 'content'), caches: await caches_(p) });
  };
  await t.s.stop(); await all('mở lại sau trận, máy chủ đã tắt', B);
  t.check('chỉ còn kho của B', same(Object.keys(await caches_(p)), ['jerry-badminton-' + B.version]));
  t.check('hồ sơ và bộ đồ còn nguyên', same(await stored(p), after) && Object.keys(data).every(k => k in after) && JSON.stringify(after).includes('shirt-c') && JSON.stringify(after).includes('Khách thử'), Object.keys(after));
  const guest = await p.evaluate(() => { const g = window.__qa.game, id = g.profiles.guests().profiles.find(x => x.name === 'Khách thử').id; g.profiles.select(id); g.show('main'); const w = g.wardrobeStore.open(id); return { name: g.profiles.current().profile.name, recent: g.profiles.current().profile.recent.length, equipped: w.equipped, repaired: w.repaired, warning: w.warning }; });
  t.check('bản B đọc được hồ sơ, kết quả trận và bộ đồ cũ', guest.equipped.shirt === 'shirt-c' && guest.recent === 1 && !guest.repaired.length && !guest.warning, guest);
  await p.waitForTimeout(1500); await t.shot(p, 'c03-05-2-ban-B.png');

  // Đường thứ hai: đóng hẳn rồi mở lại (B sang một bản khác, ở đây dùng lại A làm bản mới).
  t.s.release = 'A'; await t.s.start(); u = await update(p); t.check('bản kế tiếp tải xong và đứng chờ', u.waiting, u);
  await t.s.stop(); await t.close(); await t.launch(); p = await t.open();
  await p.waitForFunction(() => window.__qa?.release === 'A', null, { timeout: 20000 }); await ready(p);
  await all('đóng Chrome rồi mở lại, mất mạng', A);
  t.check('dữ liệu vẫn nguyên sau lần cập nhật thứ hai', same(await stored(p), after));
});
