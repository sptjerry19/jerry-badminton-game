// C04-01, C04-02 và phần giao diện của C04-05. Chạy từ gốc repo: node .../play.mjs pc | phone | phone-trai | bo-qua
// pc, phone, phone-trai: hồ sơ khách mới, thời gian thật, vòng lặp khung hình của trò chơi chạy bình thường.
// PC dùng bàn phím và chuột thật của Chrome (khóa con trỏ), điện thoại giả lập dùng ngón chạm thật qua CDP.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, desktop, phone, guest, outFor } from './harness.mjs';
import { prepare, begin, play } from './touchPlayer.mjs';
const out = outFor(import.meta.url), part = process.argv[2] ?? 'pc', seen = { part, steps: [] };
const left = part === 'phone-trai';
await withGame(async (open, browser) => {
  const touch = part !== 'pc', p = await open(touch ? phone : desktop, left ? guest({}, { leftHanded: true }) : undefined);
  Object.assign(seen, { browser, gpu: p.gpu });
  const st = () => p.evaluate(() => { const g = window.__qa.game, l = g.lessons; return { view: g.view, text: l.status.textContent, hidden: l.status.hidden, step: l.tutorial?.step ?? null, x: g.kai.pos.x, z: g.kai.pos.z, ax: g.courtAim.x, az: g.courtAim.z,
    y: g.shuttle.state.pos.y, sz: g.shuttle.state.pos.z, sx: g.shuttle.state.pos.x, vy: g.shuttle.state.vel.y, inPlay: g.shuttle.inPlay, hitter: g.shuttle.lastHitter, flow: g.flow.state, mode: g.mode.kind, server: g.flow.rules.server, locked: document.pointerLockElement === g.canvas, toast: document.querySelector('.jb-toast').textContent }; });
  const until = async (ok, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end;) { const s = await st(); if (ok(s)) return s; await p.waitForTimeout(25); } throw new Error('Quá giờ: ' + JSON.stringify(await st())); };
  const shot = n => p.screenshot({ path: out(`${part}-${n}.png`) });
  const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('badminton.profile.default') ?? 'null')?.academy ?? {});
  if (part === 'bo-qua') {
    await p.academy(); await p.press1('Hướng dẫn tân thủ'); await p.view('play'); await p.waitForTimeout(500);
    await p.tapOn('.jb-pause'); await p.view('pause'); await p.press1('Về menu'); await p.view('main'); seen.skipped = await save();
    await p.academy(); await prepare(p); await p.choose(3); seen.samples = [];
    for (let i = 0; i < 2; i++) { await p.press1('Xem mẫu đường cầu'); await p.view('play'); await begin(p); seen.samples.push((await play(p, { wrong: 'idle' })).hits, await p.panel()); }
    await p.press1('Thử / thử lại'); await p.view('play'); await begin(p); await play(p, { wrong: 'net' }); seen.wrong = await p.panel(); await shot('01-lam-thu-sai');
    await p.press1('Thử / thử lại'); await p.view('play'); await begin(p); seen.cleared = await p.evaluate(() => window.__qa.game.lessons.snapshot().latest); await play(p); seen.retry = await p.panel();
    await p.choose(1); seen.lessonOne = await p.panel();
    const saved = await p.evaluate(() => localStorage.getItem('badminton.profile.default')); seen.starsAfterSampleAndPractice = await save(); assert.deepEqual(seen.starsAfterSampleAndPractice, {}); void saved;
    // C04-05: bỏ cả 10 quả thì 0 sao, hết lượt 11, tập tự do vẫn mở. Bài 1 là bài duy nhất mở với khách mới.
    await p.press1('Bắt đầu bài chính thức'); await p.view('play'); await begin(p);
    await p.evaluate(() => { for (let t = 0; t < 60; t++) window.__dev.runSimulation(1); window.__qa.game.render(1, 1 / 60); });
    seen.zero = { line: (await st()).text, stars: await save() }; await p.tapOn('.jb-pause'); await p.press1('Về menu'); await p.view('main');
    await p.evaluate(() => window.__qa.game.loop.start()); await p.press1('Tập luyện'); await p.press1('Tập luyện').catch(() => {});
    await p.locator('dialog[open] button', { hasText: 'Tập luyện' }).tap().catch(() => {}); await p.view('play'); await p.waitForTimeout(800); const free = await st(); seen.free = { mode: free.mode, view: free.view, lessonLineHidden: free.hidden }; await shot('02-tap-tu-do');
    seen.errors = p.errors; return;
  }
  // ---- Bốn bước tân thủ, mỗi bước sai trước rồi đúng.
  const [stickAt, open2] = left ? [[694, 250], [230, 170]] : [[150, 250], [600, 170]];
  const swipe = async (dx, dy) => { await p.touch('touchStart', [2, ...open2]); for (const f of [.25, .5, .75, 1]) { await p.waitForTimeout(30); await p.touch('touchMove', [2, open2[0] + dx * f, open2[1] + dy * f]); } await p.waitForTimeout(60); await p.touch('touchEnd', [2, open2[0] + dx, open2[1] + dy]); await p.waitForTimeout(80); };
  let mouse = [683, 384]; const look = async (dx, dy) => { for (let i = 0; i < 4; i++) { mouse = [mouse[0] + dx / 4, mouse[1] + dy / 4]; await p.mouse.move(...mouse); await p.waitForTimeout(20); } await p.waitForTimeout(80); };
  const aimTo = async (x, z) => { for (let i = 0; i < 6; i++) { const s = await st(); if (Math.hypot(x - s.ax, z - s.az) < .12) return; touch ? await swipe((x - s.ax) / .017, (z - s.az) / .024) : await look((x - s.ax) / .016, (z - s.az) / .022); } };
  const keys = new Set(), hold = async (k, on) => { if (on !== keys.has(k)) { on ? keys.add(k) : keys.delete(k); await p.keyboard[on ? 'down' : 'up'](k); } };
  const walkTo = async (x, z, ms = 5000) => { let down = false;
    for (const end = Date.now() + ms; Date.now() < end;) { const s = await st(), dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d < .15) break;
      if (touch) { const pull = Math.min(48, 14 + d * 60), at = [1, stickAt[0] + dx / d * pull, stickAt[1] + dz / d * pull]; if (!down) await p.touch('touchStart', [1, ...stickAt]); down = at; await p.touch('touchMove', at); }
      else { await hold('KeyD', dx > .1); await hold('KeyA', dx < -.1); await hold('KeyS', dz > .1); await hold('KeyW', dz < -.1); }
      await p.waitForTimeout(16); }
    if (down) await p.touch('touchEnd', down); for (const k of [...keys]) await hold(k, false); };
  const note = async (step, wrong, name) => { const s = await st(); assert.equal(s.step, step, `sau thao tác sai phải còn ở bước ${step}`); await shot(name); seen.steps.push({ step, text: s.text, wrong, stillOnStep: true }); };
  seen.starsBefore = await save(); await p.academy(); await shot('0-hoc-vien'); await p.press1('Hướng dẫn tân thủ'); await until(s => s.view === 'play' && s.step === 'move'); await p.waitForTimeout(400);
  if (!touch) { seen.pointerLocked = (await st()).locked; assert.ok(seen.pointerLocked); }
  await walkTo(-1.2, 3.4); await note('move', 'đi sang trái, ra xa vòng vàng', '1-di-chuyen'); await walkTo(.95, 3); await until(s => s.step === 'aim');
  await aimTo(1.6, -2.5); await note('aim', 'ngắm sang phải, ngoài vòng xanh', '2-ngam'); await aimTo(-1.3, -4.15); await until(s => s.step === 'serve'); await p.waitForTimeout(300);
  touch ? await swipe(30, 10) : await p.mouse.click(...mouse, { button: 'right' }); await p.waitForTimeout(900); const served = await st(); assert.ok(!served.inPlay);
  await note('serve', touch ? 'chỉ vuốt ngắm, không chạm Giao cầu' : 'bấm chuột phải', '3-giao');
  touch ? await p.tapOn('.jb-pad [data-role=serve]') : await p.mouse.click(...mouse); await until(s => s.step === 'return');
  await p.waitForTimeout(150); await until(s => s.inPlay && s.hitter === 'far'); await until(s => !s.inPlay || s.y < .1, 9000); await p.waitForTimeout(250);
  await note('return', 'đứng yên, để cầu rơi; máy cấp quả khác', '4-tra');
  for (let i = 0; i < 4 && (await st()).view === 'play'; i++) {
    const s = await until(s => s.view !== 'play' || s.inPlay && s.hitter === 'far' && s.vy < 0 && s.sz > 0 && s.y > 1.6); if (s.view !== 'play') break;
    if (touch) await p.tapOn2('.jb-pad [data-role=hit]'); else await p.mouse.click(...mouse, { button: 'right', delay: 60 });
    await until(s => s.view !== 'play' || !s.inPlay || s.y < .1, 9000);
  }
  await p.view('academy'); seen.done = await p.panel(); await shot('5-xong'); assert.match(seen.done, /Hướng dẫn hoàn tất/);
  // ---- Trận bot đầu tiên.
  await p.press1('Vào trận đầu'); await until(s => s.view === 'play' && s.mode === 'match'); await p.waitForTimeout(700);
  const ready = await st(); await shot('6-cho-giao'); seen.match = { server: ready.server, flow: ready.flow, lessonLineHidden: ready.hidden, toast: ready.toast };
  assert.ok(ready.hidden && ready.server === 'near' && ready.flow === 'serving');
  const from = await p.evaluate(() => window.__qa.game.events.lastSeq); touch ? await p.tapOn2('.jb-pad [data-role=serve]') : await p.mouse.click(...mouse);
  await until(s => s.flow === 'rally'); await p.waitForTimeout(500); await shot('7-dang-danh'); const lines = new Set();
  for (let i = 0; i < 40; i++) { const s = await st(); lines.add(s.hidden ? 'ẩn' : s.text); await p.waitForTimeout(60); }
  const log = await p.evaluate(from => window.__qa.game.events.recent.filter(e => e.seq > from && ['shuttleHit', 'shuttleLanded', 'rallyEnded'].includes(e.type)).slice(0, 3).map(e => ({ type: e.type, owner: e.data.owner ?? e.data.lastHitter, shot: e.data.shot, call: e.data.result?.call, fault: e.data.result?.fault, pos: e.data.pos && [e.data.pos.x, e.data.pos.z].map(v => +v.toFixed(2)) })), from);
  Object.assign(seen.match, { lessonLineDuringRally: [...lines], events: log }); assert.deepEqual([...lines], ['ẩn']);
  assert.ok(log[0].shot.startsWith('serve') && (log[1]?.type === 'shuttleHit' && log[1].owner === 'far' || log.some(e => e.call === 'in')), 'giao không hợp lệ');
  seen.starsAfter = await save(); seen.errors = p.errors;
}).finally(() => writeFile(out(`${part}.json`), JSON.stringify(seen, null, 1) + '\n'));
console.log(JSON.stringify(seen, null, 1));
