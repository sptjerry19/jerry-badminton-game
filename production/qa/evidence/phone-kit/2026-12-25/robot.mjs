// Người thử tự động cho bộ kiểm thử điện thoại: Chrome/Edge GIẢ LẬP điện thoại, ngón chạm thật qua CDP, làm đúng điều dòng chữ trên màn hình yêu cầu.
// PLAYWRIGHT_CORE: index.mjs của playwright-core.
import { fork } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const KIT = fileURLToPath(new URL('../../../../../tools/phone-qa/run.mjs', import.meta.url));
export const DEVICES = {
  chrome: { channel: 'chrome', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, userAgent: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' },
  edge: { channel: 'msedge', viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1' },
};
export const wait = ms => new Promise(r => setTimeout(r, ms));
/** Mở lệnh của bộ kiểm thử trong một tiến trình riêng, rồi luôn dừng nó. */
export async function withKit(args, run) {
  const kit = fork(KIT, args, { silent: true }); let out = ''; for (const s of [kit.stdout, kit.stderr]) s.on('data', b => { out += b; });
  const gone = new Promise(done => kit.once('exit', done));
  try {
    const info = await Promise.race([new Promise(done => kit.on('message', m => { if (m.ready) done(m); })), gone.then(() => { throw new Error('bộ kiểm thử không mở được:\n' + out); })]);
    return await run({ ...info, url: `http://127.0.0.1:${info.port}`, output: () => out });
  } finally { if (kit.exitCode === null) { kit.send('stop'); await Promise.race([gone, wait(15_000).then(() => kit.kill())]); } }
}
/** Trình duyệt có bộ nhớ riêng trên đĩa, nên lần chạy sau đi tiếp được như điện thoại thật. */
export async function openPhone(device, store, { args = [], insets } = {}) {
  const { channel, ...look } = DEVICES[device], context = await chromium.launchPersistentContext(path.join(store, device), { channel, headless: true, hasTouch: true, isMobile: true, ...look, args: ['--use-angle=d3d11', '--enable-gpu', ...args] });
  const p = context.pages()[0] ?? await context.newPage(), cdp = await context.newCDPSession(p); p.setDefaultTimeout(10_000); p.device = device; p.problems = []; p.cdp = cdp;
  p.on('pageerror', e => p.problems.push(e.message)); if (insets) await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
  p.touch = (type, ...points) => Promise.race([cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) }), wait(1000)]);
  p.centre = async target => { const l = typeof target === 'string' ? p.locator(target).first() : target; await l.waitFor(); const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  p.tapOn = async (target, ...hold) => { const l = typeof target === 'string' ? p.locator(target).first() : target; await l.waitFor(); await l.evaluate(e => e.scrollIntoView({ block: 'center' })); const at = [9, ...await p.centre(l)]; await p.touch('touchStart', ...hold, at); await wait(30); await p.touch('touchEnd', at); };
  p.role = role => p.centre(`.jb-pad [data-role=${role}]`);
  p.key = key => p.tapOn(`.pq-card [data-key=${key}]`);
  p.card = text => p.locator('.pq-card', { hasText: text }).waitFor();
  p.said = (text, timeout = 15_000) => p.waitForFunction(t => new RegExp(t).test(document.querySelector('.pq-strip:not([hidden])')?.textContent ?? ''), text, { timeout, polling: 30 });
  p.strip = () => p.evaluate(() => document.querySelector('.pq-strip:not([hidden])')?.textContent ?? '');
  p.look = () => p.evaluate(() => { const { game: g } = globalThis.__phoneQa, v = g.shuttle.state; return { view: g.view, x: g.kai.pos.x, y: g.kai.pos.y, z: g.kai.pos.z, aim: [g.courtAim.x, g.courtAim.z], bird: v.pos.toArray(), vy: v.vel.y, live: g.shuttle.inPlay, hitter: g.shuttle.lastHitter, flow: g.flow.state, server: g.flow.rules.server, score: { ...g.flow.rules.score }, court: g.courtScene?.id }; });
  /** Dừng mô phỏng giữa hai lần chạm: máy đang chạy nhiều việc nên thời gian thật không đủ đều để đánh đúng nhịp. */
  p.hold = () => p.evaluate(() => { const g = globalThis.__phoneQa.game; if (window.__real) return; window.__real = g.step; g.step = () => {}; window.__sim = n => { for (let i = 0; i < n; i++) window.__real.call(g, 1 / 120); }; });
  p.release = () => p.evaluate(() => { if (window.__real) { globalThis.__phoneQa.game.step = window.__real; window.__real = null; } });
  p.sim = async n => { await p.evaluate(n => window.__sim(n), n); return p.look(); };
  /** Vuốt nhiều đoạn tới khi tâm ngắm về đích. */
  p.aimTo = async (x, z, open = [Math.round(look.viewport.width * .6), 150]) => { for (let n = 0; n < 14; n++) { const { aim } = await p.look(), dx = x - aim[0], dz = z - aim[1]; if (Math.hypot(dx, dz) < .08) return; const px = Math.max(-110, Math.min(110, dx / .017)), py = Math.max(-80, Math.min(120, dz / .024)), [sx, sy] = open; await p.touch('touchStart', [2, sx, sy]); await p.touch('touchMove', [2, sx + px / 2, sy + py / 2]); await wait(20); await p.touch('touchMove', [2, sx + px, sy + py]); await wait(40); await p.touch('touchEnd', [2, sx + px, sy + py]); await wait(40); } };
  const stick = [1, 150, 250];
  p.walkTo = async (x, z, near = .2) => { await p.touch('touchStart', stick); for (let n = 0; n < 120; n++) { const s = await p.look(), dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d < near) break; const pull = Math.min(48, 14 + d * 60); await p.touch('touchMove', [1, 150 + dx / d * pull, 250 + dz / d * pull]); await wait(20); } await p.touch('touchEnd', stick); };
  p.stick = stick; return p;
}
/** Trang mới của điện thoại này: nhập địa chỉ ngắn, trả lời biểu mẫu nếu được hỏi. */
export async function pair(p, kit, { base = kit.url, resume = false } = {}) {
  await p.goto(`${base}/${kit.codes.phone}`); await p.locator('.pq-card').waitFor({ timeout: 40_000 });
  if (await p.locator('.pq-form').isVisible()) { const i = p.locator('.pq-form input'); if (!await i.nth(0).inputValue()) await i.nth(0).fill('Máy giả lập'); await p.key('ok'); await wait(300); await p.locator('.pq-card').waitFor(); }
  if (!resume && await p.locator('.pq-card', { hasText: 'Đang làm dở' }).isVisible()) { await p.key('later'); await p.card('Kiểm thử Jerry Badminton'); }
}
/** Chọn một ca trong danh sách rồi bấm Bắt đầu. */
export async function start(p, id) { await p.tapOn(`.pq-list [data-case="${id}"]`); if (id !== 'measure') await p.card('Ca ' + id); await p.key('go'); }
