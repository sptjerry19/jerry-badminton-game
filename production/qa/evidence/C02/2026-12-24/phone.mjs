// C02-01..04 trên điện thoại GIẢ LẬP: node phone.mjs <thao-tac|cai-dat>. Ghi <phần>.json và ảnh.
const part = process.argv[2];
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, phone } from './harness.mjs';
const out = n => fileURLToPath(new URL(n, import.meta.url)), log = {};
const insets = { left: 47, right: 47, top: 0, bottom: 21 };
await withGame(async (open, browser) => {
  const p = await open(phone, '', insets), shot = n => p.screenshot({ path: out(n + '.png') });
  const view = v => p.waitForFunction(v => window.__game.view === v, v);
  const rects = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.jb-score,.jb-pause,.jb-energy,.jb-drills button,.jb-pad button')].filter(e => e.getClientRects().length)
    .map(e => { const r = e.getBoundingClientRect(); return [e.dataset.role ?? (e.className.split(' ')[0] || e.textContent), [r.left, r.top, r.right, r.bottom].map(Math.round)]; })));
  // Từ 2026-12-23 vùng joystick và vùng vuốt ngắm phủ cả hai nửa màn hình, nằm dưới các nút khác.
  const zones = ['move', 'aim'];
  const inside = r => Object.entries(r).filter(([k]) => !zones.includes(k)).filter(([, [l, t, rr, b]]) => l < 47 || rr > 844 - 47 || t < 0 || b > 390 - 21).map(([k]) => k);
  const overlaps = r => { const e = Object.entries(r).filter(([k]) => !zones.includes(k)), bad = [];
    e.forEach(([a, x], i) => e.slice(i + 1).forEach(([b, y]) => { const round = k => ['move', 'save', 'jump', 'smash', 'hit', 'serve'].includes(k); // nút tròn: so khoảng cách tâm
      if (round(a) && round(b) ? Math.hypot(x[0] + x[2] - y[0] - y[2], x[1] + x[3] - y[1] - y[3]) < x[2] - x[0] + y[2] - y[0] : x[0] < y[2] && y[0] < x[2] && x[1] < y[3] && y[1] < x[3]) bad.push(a + '/' + b); })); return bad; };
  await shot('sanh-vung-khuyet');
  // Vào tập bằng chạm.
  await p.tapOn('.jb-dock button:has-text("Tập luyện")'); await p.tapOn('.jb-home dialog button:has-text("Tập luyện")');
  await p.waitForFunction(() => window.__game.view !== 'main');
  if (await p.evaluate(() => window.__game.view) === 'modelLoad') { await p.waitForTimeout(500); await p.tapOn('.jb-menu:not([hidden]) button:has-text("Vào sân")'); }
  await view('play'); await p.waitForSelector('.jb-drills:visible'); await p.waitForTimeout(300); await shot('tap-mac-dinh');
  log.layout = { rects: await rects() }; log.layout.outsideSafeArea = inside(log.layout.rects); log.layout.overlaps = overlaps(log.layout.rects);
  const input = () => p.evaluate(() => ({ strokes: window.__strokes, move: window.__move, held: window.__held }));
  const press = t => p.tapOn(`.jb-menu:not([hidden]) button:has-text("${t}")`);
  if (part === 'thao-tac') {
  // C02-04: năm bài và ba lệnh.
  const st = () => p.evaluate(() => ({ mode: window.__game.training.mode, stats: window.__game.training.stats.snapshot(), auto: document.querySelector('.jb-drills button:nth-child(7)').textContent }));
  log.drills = [];
  for (const [i, m] of ['smash', 'defense', 'net', 'serve', 'free'].entries()) { await p.tapOn(`.jb-drills button:nth-child(${i + 1})`); await p.waitForTimeout(150); const s = await st(); assert.equal(s.mode, m); log.drills.push(m);
    if (m === 'serve') await shot('tap-giao'); }
  await p.tapOn('.jb-drills button:nth-child(1)'); await p.tapOn('.jb-drills button:nth-child(7)');
  await p.evaluate(() => { const g = window.__game, l = g.shuttle.launch.bind(g.shuttle); window.__feeds = 0; g.shuttle.launch = (...a) => { window.__feeds++; return l(...a); }; const s = g.step.bind(g); window.__sim = 0; g.step = dt => { window.__sim += dt; s(dt); }; });
  const sim = s => p.waitForFunction(t => window.__sim > t, (await0 => await0 + s)(simNow), { timeout: 60000 }).then(async () => { simNow = await p.evaluate(() => window.__sim); });
  let simNow = 0; await sim(3.5); const off = await p.evaluate(() => window.__feeds);
  await p.tapOn('.jb-drills button:nth-child(6)'); await p.waitForTimeout(200); const manual = await p.evaluate(() => window.__feeds);
  await p.evaluate(() => window.__game.training.stats.miss()); const before = (await st()).stats.misses; await p.tapOn('.jb-drills button:nth-child(8)'); await p.waitForTimeout(150); const after = (await st()).stats.misses;
  await p.tapOn('.jb-drills button:nth-child(7)'); simNow = await p.evaluate(() => window.__sim); await sim(3.3); const on = await p.evaluate(() => window.__feeds);
  log.feeder = { off, manual, on, misses: [before, after] }; assert.deepEqual([off, manual, after], [0, 1, 0]); assert.ok(before >= 1 && on >= 2);
  // C02-01: hai ngón thật, hủy riêng ngón đánh, nhấc muộn.
  await p.tapOn('.jb-drills button:nth-child(5)'); await p.waitForTimeout(150);
  await p.evaluate(() => { const g = window.__game, b = g.pad.input.sampleIntent.bind(g.pad.input); window.__strokes = 0; g.pad.input.sampleIntent = o => { const i = b(o); if (i.powerReleased) window.__strokes++; window.__move = [i.moveX, i.moveY]; window.__held = i.powerHeld; return i; };
    addEventListener('pointerdown', e => { window.__last = e.pointerId; }, true); });
  const r = await rects(), c = k => [(r[k][0] + r[k][2]) / 2, (r[k][1] + r[k][3]) / 2], [mx, my] = c('move'), [hx, hy] = c('hit');
  await p.touch('touchStart', [1, mx, my]); await p.touch('touchMove', [1, mx + 45, my]);
  await p.touch('touchStart', [1, mx + 45, my], [2, hx, hy]); await p.waitForTimeout(250); const held = await input(); await shot('hai-ngon');
  await p.evaluate(() => document.querySelector('[data-role=hit]').dispatchEvent(new PointerEvent('pointercancel', { pointerId: window.__last, pointerType: 'touch', bubbles: true })));
  await p.touch('touchEnd', [2, hx, hy]); await p.waitForTimeout(250); const canceled = await input();
  await p.touch('touchEnd'); await p.waitForTimeout(150); const released = await input();
  await p.tapOn('[data-role=hit]'); await p.waitForTimeout(250); const again = await input();
  log.cancel = { held, canceled, released, again };
  assert.ok(held.held && Math.abs(held.move[0]) > .5); assert.ok(!canceled.held && canceled.strokes === 0 && Math.abs(canceled.move[0]) > .5); assert.deepEqual([Math.hypot(...released.move), again.strokes], [0, 1]);
  // Ngón thứ hai bấm được nút Tạm dừng khi ngón đầu giữ joystick.
  await p.touch('touchStart', [1, mx, my]); await p.touch('touchMove', [1, mx + 45, my]); await p.tapOn('.jb-pause', [[1, mx + 45, my]]); await view('pause'); await p.touch('touchEnd');
  log.secondFingerPause = true; await press('Tiếp tục'); await view('play');
  // C02-02: xoay dọc, xoay lại, blur khi đang giữ hai ngón.
  const interruptions = {};
  for (const [name, interrupt] of Object.entries({ portrait: () => p.setViewportSize({ width: 390, height: 844 }), landscapeFlip: () => p.evaluate(() => window.dispatchEvent(new Event('orientationchange'))), blur: () => p.evaluate(() => window.dispatchEvent(new Event('blur'))) })) {
    const s0 = (await input()).strokes;
    await p.touch('touchStart', [1, mx, my]); await p.touch('touchMove', [1, mx + 45, my]); await p.touch('touchStart', [1, mx + 45, my], [2, hx, hy]); await p.waitForTimeout(150);
    await interrupt(); await view('pause'); await p.waitForTimeout(200);
    if (name === 'portrait') { log.rotateHint = await p.locator('.jb-rotate').isVisible(); await shot('xoay-doc'); await p.setViewportSize(phone.viewport); }
    await p.touch('touchEnd'); await press('Tiếp tục'); await view('play'); await p.waitForTimeout(250);
    const s = await input(); interruptions[name] = { extraStrokes: s.strokes - s0, move: s.move, held: s.held };
    assert.deepEqual([s.strokes - s0, Math.hypot(...s.move), s.held], [0, 0, false]);
    await p.tapOn('[data-role=hit]'); await p.waitForTimeout(200); assert.equal((await input()).strokes, s0 + 1);
  }
  log.interruptions = interruptions; assert.ok(log.rotateHint);
  } else {
  // C02-03: cài đặt từ màn tạm dừng.
  await p.tapOn('.jb-pause'); await view('pause'); await press('Cài đặt'); await view('settings'); await press('Điều khiển'); await shot('cai-dat-dieu-khien');
  const set = (key, v) => p.evaluate(([k, v]) => { const i = document.querySelector(`[data-key=${k}]`); if (i.type === 'checkbox') i.click(); else { i.value = v; i.dispatchEvent(new Event('input')); } }, [key, v]);
  const aimShift = async () => { const q = await rects(), x = (q.hit[0] + q.hit[2]) / 2, y = (q.hit[1] + q.hit[3]) / 2; await p.touch('touchStart', [3, x, y]); await p.touch('touchMove', [3, x + 15, y]); await p.waitForTimeout(150); const a = await p.evaluate(() => Math.abs(window.__game.courtAim.x)); await p.touch('touchEnd'); await p.waitForTimeout(150); return a; };
  await set('sensitivity', .0015); await press('Trái'); await press('Xong'); await view('pause'); await press('Tiếp tục'); await view('play'); await p.waitForTimeout(200); const low = await aimShift();
  await p.tapOn('.jb-pause'); await view('pause'); await press('Cài đặt');
  await set('sensitivity', .005); await set('buttonSize', 1.4); await set('hitX', 1); await set('hitY', 1); await set('practiceAssist'); await press('Xong'); await press('Tiếp tục'); await view('play'); await p.waitForTimeout(250); const high = await aimShift();
  const big = await rects(); await shot('tay-trai-nut-to-nhat');
  const hits = await p.evaluate(() => [...document.querySelectorAll('.jb-pad button')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(), f = (x, y) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)?.closest('button') === e; return [e.dataset.role, f(.5, .5) && f(.5, .06) && f(.5, .94) && f(.06, .5) && f(.94, .5)]; }));
  log.settings = { aim: { low, high }, rects: big, outsideSafeArea: inside(big), overlaps: overlaps(big), hitAreaMatches: Object.fromEntries(hits) };
  assert.ok(high > low * 2); assert.ok(big.hit[2] < 422 && big.move[0] > 422); assert.ok(hits.filter(h => h[0] !== 'aim' && h[0] !== 'move').every(h => h[1])); assert.deepEqual([log.settings.outsideSafeArea, log.settings.overlaps], [[], []]);
  const saved = await p.evaluate(() => JSON.parse(localStorage['badminton.profile.default']).settings);
  await p.reload(); await p.ready();
  const loaded = await p.evaluate(() => ({ settings: { ...window.__game.settingsMenu.settings }, left: document.body.classList.contains('jb-left'), size: document.body.style.getPropertyValue('--pad-size') }));
  assert.deepEqual(loaded.settings, saved); assert.ok(loaded.left && loaded.size === '1.4' && !loaded.settings.practiceAssist);
  await p.tapOn('.jb-dock button:has-text("Tập luyện")'); await p.tapOn('.jb-home dialog button:has-text("Tập luyện")'); await p.waitForTimeout(600);
  if (await p.evaluate(() => window.__game.view) === 'modelLoad') await press('Vào sân');
  await view('play'); await p.waitForTimeout(300); log.reloadedPractice = await rects(); assert.ok(log.reloadedPractice.hit[2] < 422);
  await p.tapOn('.jb-pause'); await view('pause'); await press('Cài đặt'); await press('Đặt lại');
  log.reset = await p.evaluate(() => JSON.parse(localStorage['badminton.profile.default']).settings); assert.equal(log.reset.buttonSize, 1); assert.equal(log.reset.leftHanded, false); assert.equal(log.reset.practiceAssist, true);
  // Khung nhỏ nhất và dọc.
  await press('Xong'); await press('Tiếp tục'); await view('play'); await p.waitForTimeout(200); await p.insets({ left: 0, right: 0, top: 47, bottom: 34 }); await p.setViewportSize({ width: 390, height: 844 }); await view('pause'); await press('Tiếp tục'); await p.waitForTimeout(300); await shot('doc-dang-choi');
  log.portraitOverlaps = overlaps(await rects()); assert.deepEqual(log.portraitOverlaps, []);
  }
  await writeFile(out(part + '.json'), JSON.stringify({ browser, errors: p.errors, ...log }, null, 1)); assert.deepEqual(p.errors, []);
}).catch(async e => { console.error(e, JSON.stringify(log)); process.exitCode = 1; });
console.log(JSON.stringify(log));
