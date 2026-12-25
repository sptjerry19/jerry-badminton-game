// Cách người máy làm từng ca chơi tay của bộ kiểm thử, theo đúng dòng chữ trên màn hình. Dùng bởi gia-lap.mjs.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { wait } from './robot.mjs';
const shots = path.resolve(process.env.SHOTS ?? process.env.WORK);
/** Chụp thẳng qua CDP: page.screenshot() đặt lại kích thước màn hình, tức là xoay máy thêm một lần và làm game tạm dừng. */
export const shot = async (p, name) => { const { data } = await p.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); await writeFile(path.join(shots, `${p.device}-${name}.jpg`), Buffer.from(data, 'base64')); };
const game = (p, f, a) => p.evaluate(f, a);
/** Hai phần tử đang hiện không được đè lên nhau. */
const apart = async (p, a, b) => { const [m, n] = await game(p, list => list.map(s => { const { left, right, top, bottom } = [...document.querySelectorAll(s)].find(e => e.offsetParent || getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().height).getBoundingClientRect(); return { left, right, top, bottom }; }), [a, b]); if (m.left < n.right && n.left < m.right && m.top < n.bottom && n.top < m.bottom) throw new Error(`${a} (${Math.round(m.top)}–${Math.round(m.bottom)}) đè lên ${b} (${Math.round(n.top)}–${Math.round(n.bottom)})`); };
/** Đi từ sảnh vào sân bằng nút thật. */
const play = async (p, court) => { if (court) { await p.tapOn('.jb-court'); await p.tapOn(p.locator('.jb-home dialog[open]').getByText(court, { exact: true })); await wait(300); } await p.tapOn('.jb-play-entry'); await wait(200); await p.tapOn(p.locator('.jb-home dialog[open] button:has-text("Vào sân")')); };
export const serve = async p => { await p.waitForFunction(() => { const { game: g } = globalThis.__phoneQa; return g.view === 'play' && g.flow.state === 'serving'; }, null, { timeout: 30_000 }); if ((await p.look()).server === 'near') await p.tapOn('.jb-pad [data-role=serve]'); };
/** Đánh quả đang bay tới: chờ cầu vào tầm rồi chạm nút. */
export const strike = async (p, role = 'hit', reach = 1.5, height = 1.9) => { const at = await p.role(role); for (let i = 0; i < 500; i++) { const s = await p.sim(1); if (!s.live) return false; if (s.bird[2] > 0 && s.vy < 0 && Math.hypot(s.bird[0] - s.x, s.bird[2] - s.z) < reach && s.bird[1] < height) { await p.touch('touchStart', [3, ...at]); await p.sim(3); await p.touch('touchEnd', [3, ...at]); return true; } } return false; };

export const CASES = {
  async 'B01-01'(p) { await p.said('chạm Chơi ngay'); await play(p); },
  async 'C04-01'(p) {
    await p.said('Bước 1, làm SAI'); await p.touch('touchStart', p.stick); await p.touch('touchMove', [1, 105, 250]); await p.waitForFunction(x => Math.abs(globalThis.__phoneQa.game.kai.pos.x - x) > 1.1, (await p.look()).x); await p.touch('touchEnd', [1, 105, 250]); await p.said('vào vòng vàng'); await p.walkTo(.95, 3);
    await p.said('Bước 2, làm SAI'); await p.aimTo(1.6, -5.6); await p.said('vào vùng xanh'); await p.aimTo(-1.3, -4.15);
    await p.said('Bước 3, làm SAI'); await p.aimTo(-1.2, -5.2); await p.said('chạm Giao cầu'); for (let i = 0; i < 6 && !/Bước 4/.test(await p.strip()); i++) { const box = await game(p, () => { const b = globalThis.__phoneQa.game.flow.rules.receiverBox(); return [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2]; }); await p.aimTo(box[0], box[1]); await p.tapOn('.jb-pad [data-role=serve]'); await p.said('Bước 4', 6000).catch(() => {}); }
    await p.said('Bước 4, làm SAI'); await p.said('chạm Đánh khi', 20_000);
    for (let i = 0; i < 12 && !/trận đầu/.test(await p.strip()); i++) { const s = await p.look(); if (s.live && s.hitter === 'far') { await p.hold(); await strike(p); await p.release(); } await wait(300); }
    await p.said('Vào trận đầu'); await p.tapOn('button:visible:has-text("Vào trận đầu")'); await p.said('Chạm Giao cầu', 30_000); await serve(p);
  },
  async 'C01-02'(p) {
    for (const scheme of ['A', 'B']) {
      await p.card(`Cách ngắm ${scheme}`); await p.key('go'); await p.said(`Cách ${scheme} · ô`, 30_000);
      for (let n = 0; n < 12; n++) {
        if (await p.locator('.pq-card').isVisible()) break; const line = await p.strip(); if (!line.startsWith('Cách')) { await wait(150); continue; }
        const box = await game(p, () => { const b = globalThis.__phoneQa.game.getPracticeServeCourt().receiverBox; return (b.minX + b.maxX) / 2; }), z = line.includes('NGẮN') ? -2.5 : -5.6;
        if (scheme === 'A') await p.aimTo(box, z); else { const m = await p.locator('.pq-map').boundingBox(), at = [2, m.x + (box / 2.59 + 1) / 2 * m.width, m.y + (z + 6.7) / 6.2 * m.height]; await p.touch('touchStart', at); await wait(60); await p.touch('touchEnd', at); await wait(60); }
        if (n === 1) { await apart(p, '.jb-toast', '.jb-drills'); await shot(p, `ngam-cach-${scheme}`); } await p.tapOn('.jb-pad [data-role=serve]'); await p.waitForFunction(l => document.querySelector('.pq-strip:not([hidden])')?.textContent !== l || document.querySelector('.pq-card'), line, { timeout: 12_000 }); await wait(1000);
      }
    }
  },
  async 'C01-03'(p) {
    const [ax, ay] = await p.role('smash').catch(() => p.role('smash')), [jx, jy] = await p.role('jump'), [, x, y] = p.stick, go = [1, x + 40, y], press = [4, ax, ay];
    for (let jumpAt = 118; jumpAt < 175; jumpAt += 6) {
      if (await p.locator('.pq-card').isVisible()) break; await p.said('Ngón trái kéo'); await p.hold();
      // Cùng một quả và cùng chỗ đứng cho mỗi lần thử; máy bắn của bài tập vẫn là nơi gọi, để bộ kiểm thử thấy như thật.
      await game(p, () => { const g = globalThis.__phoneQa.game; g.place(g.kai, -.9, 4.2); g.figure.near.swing.reset(); g.training.fire(); g.training.feeder.feed('lift', g.kai.pos.clone().set(.35, 0, 4.6)); });
      await p.touch('touchStart', p.stick); await p.touch('touchMove', go); await wait(40); await p.sim(20); await p.touch('touchStart', go, press); await p.sim(20); let centred = false;
      for (let t = 40; t < jumpAt; t += 5) { const s = await p.sim(5); if (s.x > .2 && !centred) { centred = true; await p.touch('touchMove', p.stick, press); await wait(40); } }
      await p.touch('touchStart', p.stick, press, [5, jx, jy]); await p.sim(2); await p.touch('touchEnd', [5, jx, jy]); await p.sim(14); if (jumpAt === 142) await shot(p, 'nhay-dap'); await p.touch('touchEnd', press); await p.sim(120); await p.touch('touchEnd', p.stick); await p.release(); await wait(2500);
    }
  },
  async 'C01-04'(p) {
    for (let n = 0; n < 14; n++) {
      if (await p.locator('.pq-card').isVisible()) break; const line = await p.strip(); if (!/^Đứng yên|^Cầu sẽ/.test(line)) { await wait(60); continue; } const low = line.startsWith('Đứng'), at = await p.role(low ? 'hit' : 'save');
      await p.waitForFunction(() => { const g = globalThis.__phoneQa.game; if (!g.shuttle.inPlay) return false; window.__real = g.step; g.step = () => {}; window.__sim = n => { for (let i = 0; i < n; i++) window.__real.call(g, 1 / 120); }; return true; }, null, { polling: 5 });
      if (low) { await p.sim(24 + n * 4); await p.touch('touchStart', [3, ...at]); await p.sim(3); await p.touch('touchEnd', [3, ...at]); }
      else { const pull = [1, 210, 250]; await p.sim(20); await p.touch('touchStart', p.stick); await p.touch('touchMove', pull); await wait(40); await p.touch('touchStart', pull, [3, ...at]); await p.sim(3); await p.touch('touchEnd', [3, ...at]); await p.sim(6); await shot(p, 'nhoai'); await p.touch('touchEnd', pull); }
      await p.release(); if (!low) { const up = await p.said('Đứng dậy rồi', 6000).catch(() => null); if (up) { await p.touch('touchStart', p.stick); await p.touch('touchMove', [1, 100, 250]); await wait(500); await p.touch('touchEnd', [1, 100, 250]); } }
      await wait(1500);
    }
  },
  async 'C02-02'(p) {
    const turn = async a => { const { width: w, height: h } = p.size ??= p.viewportSize(), tall = a % 180 === 0; await p.cdp.send('Emulation.setDeviceMetricsOverride', { width: tall ? h : w, height: tall ? w : h, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: { 0: 'portraitPrimary', 90: 'landscapePrimary', 270: 'landscapeSecondary' }[a], angle: a } }); };
    await turn(90); await p.said('Giữ cần chạy', 60_000); const hit = [3, ...await p.role('hit')], move = [1, 180, 250]; await p.touch('touchStart', p.stick); await p.touch('touchMove', move); await p.touch('touchStart', move, hit);
    await p.said('xoay máy DỌC'); await turn(0); await p.said('chiều NGƯỢC'); await apart(p, '.jb-rotate', '.jb-menu:not([hidden]) h1'); await shot(p, 'xoay-doc'); await turn(270); await p.said('Tiếp tục'); await p.touch('touchCancel'); await p.tapOn('.jb-menu:not([hidden]) button:has-text("Tiếp tục")').catch(() => {}); await p.said('Chạm Đánh một cái'); await p.tapOn('.jb-pad [data-role=hit]');
    await p.said('đừng nhấc tay', 60_000); const again = [3, ...await p.role('hit')]; await p.touch('touchStart', again); await p.said('về màn hình chính');
    // Ẩn trang thật như khi chuyển ứng dụng.
    await game(p, () => { const set = v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }; set(true); setTimeout(() => { set(false); delete document.hidden; delete document.visibilityState; }, 2000); });
    await p.said('Tiếp tục'); await p.touch('touchCancel'); await p.tapOn('.jb-menu:not([hidden]) button:has-text("Tiếp tục")').catch(() => {}); await p.said('Chạm Đánh một cái'); await p.tapOn('.jb-pad [data-role=hit]');
  },
  async 'C02-04'(p) {
    const tab = t => p.tapOn(p.locator('.jb-drills button', { hasText: new RegExp(`^${t}`) }).first());
    for (const name of ['Đập', 'Phòng thủ', 'Bỏ nhỏ', 'Giao', 'Tự do']) { await p.said(`chạm ${name}\\.`, 30_000); await tab(name); }
    await p.said('Tự bắn để TẮT'); await tab('Đập'); await wait(300); await tab('Tự bắn'); await p.said('Bắn cầu một lần'); await tab('Bắn cầu'); await p.said('BẬT lại'); await tab('Tự bắn'); await p.said('trúng một quả'); await p.walkTo(-.6, 4.4);
    for (let i = 0; i < 25 && /trúng một quả/.test(await p.strip()); i++) { await p.waitForFunction(() => { const g = globalThis.__phoneQa.game; return g.shuttle.inPlay && g.shuttle.lastHitter === 'far' && g.shuttle.state.vel.y < 1; }, null, { polling: 5 }); await p.hold(); await strike(p, 'hit', 1.6, 2.4); await p.sim(40); await p.release(); await wait(200); }
    await p.said('Đặt lại'); await shot(p, 'bai-tap'); await tab('Đặt lại');
    await p.said('hết trận 11 điểm', 30_000);
    // Người máy chỉ chạm Giao cầu và để rơi các quả khác: thua nhanh. Mô phỏng chạy nhanh gấp 6 giữa các lần chạm.
    await game(p, () => { const g = globalThis.__phoneQa.game, step = g.step; g.step = dt => { for (let i = 0; i < 6; i++) step.call(g, dt); }; });
    for (let i = 0; i < 400; i++) { const s = await p.look(); if (s.view === 'result') break; if (s.flow === 'serving' && s.server === 'near') await p.tapOn('.jb-pad [data-role=serve]').catch(() => {}); await wait(100); }
    await p.said('về sảnh'); await shot(p, 'ket-qua'); await p.tapOn('.jb-menu:not([hidden]) button:has-text("menu"), .jb-menu:not([hidden]) button:has-text("sảnh")');
  },
  async 'G01-01'(p) {
    const point = async () => { for (let i = 0; i < 60; i++) { const s = await p.look(); if (s.score.near + s.score.far > 0) return; if (s.flow === 'serving' && s.server === 'near') await p.tapOn('.jb-pad [data-role=serve]').catch(() => {}); await wait(400); } };
    await p.said('Chạm Giao cầu', 30_000); await point(); await p.said('School Court'); await play(p, 'School Court'); await p.said('Chạm Giao cầu', 30_000); await point(); await p.said('Chọn lại Jerry Outdoor'); await play(p, 'Jerry Outdoor');
  },
  async 'C03-02'(p) { for (const name of ['Thấp', 'Vừa', 'Cao']) { await p.card(`Đồ họa ${name}`); await p.key('yes'); } await p.card('Xong phần nhìn'); await p.key('next'); },
  async 'G01-03'(p) {
    // Lần chạy trước có thể đã xong vài sân, nên đi theo những gì đang hiện.
    for (let taps = 0; !await p.locator('.pq-card', { hasText: 'Ca G01-03' }).isVisible();) {
      if (await p.locator('.pq-card', { hasText: '/16' }).isVisible()) { await p.key('yes'); await wait(200); continue; }
      if (!await p.locator('.pq-pane').count()) { await wait(100); continue; }
      const line = await p.strip(); await wait(110);
      const at = await game(p, () => { const g = globalThis.__phoneQa.game, v = g.shuttleView.root.position.clone().project(g.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }); if (taps++ % 25 === 3) await shot(p, `cham-cau-${taps}`);
      if (at[1] < 0) throw new Error(`cầu ở ngoài màn hình: ${line} ${at}`);
      await p.touch('touchStart', [1, ...at]); await p.touch('touchEnd', [1, ...at]); await p.waitForFunction(l => document.querySelector('.pq-strip')?.textContent !== l || document.querySelector('.pq-card'), line, { timeout: 5000 });
    }
  },
};

