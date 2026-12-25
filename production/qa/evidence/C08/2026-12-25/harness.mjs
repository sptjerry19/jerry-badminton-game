// Phần dùng chung cho C08. Biến môi trường: GAME_URL (bản production, ví dụ http://localhost:5210/badminton/), PLAYWRIGHT_CORE (index.mjs của playwright-core),
// STACK (json có users.{Tên}.{token,user}, chỉ cần cho phần online).
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
export const out = name => fileURLToPath(new URL(name, import.meta.url));
export const PADS = { xbox: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', playstation: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)' };
export const phone = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, desktop = { viewport: { width: 1366, height: 768 } };
const BUTTONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right'];

/** Tay cầm giả ở đúng chỗ trình duyệt đưa ra; game không biết khác gì tay cầm thật. */
function install({ id, buttons }) {
  const pad = window.__pad = { id, plugged: true, axes: [0, 0, 0, 0], held: new Map() };
  navigator.getGamepads = () => pad.plugged ? [{ id: pad.id, index: 0, mapping: 'standard', connected: true, timestamp: performance.now(), axes: [...pad.axes], buttons: [...buttons, 'home'].map(b => ({ pressed: pad.held.has(b), touched: pad.held.has(b), value: pad.held.get(b) ?? 0 })) }, null, null, null] : [null, null, null, null];
  const frame = window.__frame = (n = 1) => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); });
  window.__press = async (b, frames = 2) => { pad.held.set(b, 1); await frame(frames); pad.held.delete(b); await frame(2); };
}
/** Người chơi giả: hỏi bộ não của bot nên làm gì, rồi chỉ dùng cần và nút của tay cầm để làm. Không gọi hàm nào điều khiển trận. */
function pilot() {
  const g = window.__g, pad = window.__pad, hold = new Map(), seen = window.__seen = {}; let on = true, wait = 0;
  window.__stopPilot = () => { on = false; pad.axes = [0, 0, 0, 0]; pad.held.clear(); };
  const tap = (b, frames) => hold.set(b, Math.max(hold.get(b) ?? 0, frames)), count = k => { seen[k] = (seen[k] ?? 0) + 1; };
  const tick = () => {
    if (!on) return; requestAnimationFrame(tick);
    if (g.view !== 'play') { pad.axes = [0, 0, 0, 0]; pad.held.clear(); hold.clear(); return; }
    const serving = g.flow.state === 'serving' && g.flow.rules.server === 'near', charge = { rt: false, lt: false }; let i, jump = false, dive = false, smash = false;
    // Người chơi giao bằng một lần bấm RT; bot có nhịp tung cầu riêng nên không theo bot ở đây.
    if (serving) { const b = g.flow.rules.receiverBox(), x = (b.minX + b.maxX) / 2, z = b.minZ + 1; pad.held.clear(); wait++; if (wait % 90 > 60 && wait % 90 < 64) { pad.held.set('rt', 1); if (wait % 90 === 61) count('serve'); }
      pad.axes = [0, 0, Math.max(-1, Math.min(1, x - g.courtAim.x)), Math.max(-1, Math.min(1, z - g.courtAim.z))]; return; } wait = 0;
    for (let n = 0; n < 2; n++) { i = g.bot(1 / 120, 'near', serving); if (i.powerPressed) { tap('rt', 2); count('rt'); } if (i.softPressed) { tap('lt', 2); count('lt'); } charge.rt ||= i.powerHeld; charge.lt ||= i.softHeld; jump ||= i.jumpPressed; dive ||= i.lungePressed; smash ||= Boolean(i.smashPressed); }
    if (jump) { tap('a', 2); count('a'); } if (dive) { tap('b', 2); count('b'); } if (smash) { tap('x', 2); count('x'); }
    for (const [b, held] of Object.entries(charge)) if (held) tap(b, 1);
    pad.held.clear(); for (const [b, n] of hold) { pad.held.set(b, 1); if (n > 1) hold.set(b, n - 1); else hold.delete(b); }
    if (i.sprint) pad.held.set('lb', 1);
    const c = Math.cos(i.facingYaw), s = Math.sin(i.facingYaw), lim = v => Math.max(-1, Math.min(1, v));
    // Vùng chết .18: cộng phần đó vào để lệch nhỏ vẫn có tác dụng.
    const reach = v => Math.abs(v) < .02 ? 0 : lim(v + Math.sign(v) * .18);
    pad.axes = [reach(i.moveX * c - i.moveY * s), reach(-i.moveX * s - i.moveY * c), reach((i.aim.x - g.courtAim.x) * .9), reach((i.aim.z - g.courtAim.z) * .9)];
    if (Math.hypot(pad.axes[0], pad.axes[1]) > .3) count('run'); if (Math.hypot(pad.axes[2], pad.axes[3]) > .2) count('aim');
  };
  tick();
}
export async function withBrowser(run) {
  const browser = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  try {
    return await run(async ({ pad = 'xbox', who = null, url = process.env.GAME_URL, ...options } = {}) => {
      const context = await browser.newContext({ ...desktop, locale: 'vi-VN', serviceWorkers: 'block', ...options }), p = await context.newPage(); p.setDefaultTimeout(20000);
      // Chỉ để quan sát: cho script nhìn thấy đối tượng Game của bản production. Không sửa gì khác trong gói.
      p.observed = false;
      await p.route('**/assets/index-*.js', async route => { const r = await route.fetch(), code = await r.text(), next = code.replace(/new ([\w$]+)\(([\w$]+),([\w$]+)\)\.start\(\)/, '(globalThis.__g=new $1($2,$3)).start()'); p.observed ||= next !== code; await route.fulfill({ response: r, body: next }); });
      await p.addInitScript(install, { id: PADS[pad], buttons: BUTTONS });
      if (who) await p.addInitScript(({ token, user }) => { localStorage.setItem('bm_token', token); localStorage.setItem('bm_user', JSON.stringify(user)); }, who);
      p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('response', r => { if (r.status() >= 400 && !/\/api\/me$/.test(r.url())) p.errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
      p.on('console', m => { if (m.type() === 'error' && !/401 \(Unauth/.test(m.text())) p.errors.push('console: ' + m.text()); });
      p.press = (b, frames) => p.evaluate(([b, n]) => __press(b, n), [b, frames]);
      p.stick = (...axes) => p.evaluate(a => { __pad.axes = a; }, axes);
      p.hold = (b, on = true) => p.evaluate(([b, on]) => { if (on) __pad.held.set(b, 1); else __pad.held.delete(b); }, [b, on]);
      p.view = view => p.waitForFunction(v => __g.view === v, view, { timeout: 40000 });
      p.pilot = () => p.evaluate(pilot); p.shot = name => p.screenshot({ path: out(name + '.jpg'), type: 'jpeg', quality: 80 });
      p.at = () => p.evaluate(() => { const e = document.activeElement; return (e?.ariaLabel || e?.closest('label')?.textContent || e?.textContent || e?.tagName || '').trim().replace(/\s+/g, ' ').slice(0, 60); });
      /** Như người chơi: nhìn xem nút cần tới ở phía nào rồi bấm D-pad về phía đó. */
      p.walk = async (target, limit = 30) => {
        const to = typeof target === 'string' ? p.locator(target).and(p.locator(':visible')).first() : target.first(); await to.waitFor({ state: 'attached' }); const tried = [];
        for (let n = 0; n < limit; n++) {
          const way = await to.evaluate((el, tried) => { const at = document.activeElement; if (at === el) return null; const box = e => (e.matches('input[type=radio],input[type=checkbox]') ? e.closest('label') ?? e : e).getBoundingClientRect(), a = box(at), b = box(el);
            const x = (b.left + b.right - a.left - a.right) / 2, y = (b.top + b.bottom - a.top - a.bottom) / 2, over = (p, q, r, s) => Math.min(q, s) > Math.max(p, r), ways = [];
            const h = x > 0 ? 'right' : 'left', v = y > 0 ? 'down' : 'up'; if (over(a.top, a.bottom, b.top, b.bottom)) ways.push(h, v); else ways.push(v, h); const key = `${Math.round(a.left)},${Math.round(a.top)}`;
            const keep = at.matches('select,input[type=range]'); return { key, ways: [...ways, h === 'right' ? 'left' : 'right', v === 'down' ? 'up' : 'down'].filter(w => !(keep && (w === 'left' || w === 'right'))).filter(w => !tried.includes(key + w)) }; }, tried);
          if (!way) return n; if (!way.ways.length) break; tried.push(way.key + way.ways[0]); await p.press(way.ways[0]);
        }
        throw new Error(`Không đi tới được ${target} bằng D-pad, đang ở "${await p.at()}"`);
      };
      p.choose = async target => { const n = await p.walk(target); await p.press('a'); return n; };
      p.button = name => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
      await p.goto(url, { timeout: 60000 }); await p.waitForFunction(() => window.__g?.view === 'main' && document.querySelector('.jb-play-entry')?.checkVisibility(), null, { timeout: 60000 });
      if (!p.observed) throw new Error('Không thấy điểm gắn quan sát trong gói production');
      return p;
    }, browser.version());
  } finally { await browser.close(); }
}
