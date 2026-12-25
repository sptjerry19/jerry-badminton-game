// F05-01/F05-05 trong trận online: hai trình duyệt, máy chủ trận thật và Jbam thật trên cơ sở dữ liệu tạm (scripts/jbam-stack.mjs, cần BACKEND).
// Người A bật ba công tắc, người B tắt; cả hai mặc đủ phụ kiện. Hai bên do BotBrain của game điều khiển qua đúng đường nhập liệu của người chơi.
import { pathToFileURL } from 'node:url';
import { saved, control, sheet, png, EVERYTHING } from './common.mjs';
const { jbamStack, signIn } = await import('../../../../../../scripts/jbam-stack.mjs');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const POINTS = 3, OFF = { showTrail: false, showSmash: false, showCelebration: false };
const stack = await jbamStack({ backend: process.env.BACKEND, root: process.env.ROOT, users: ['An', 'Binh'], workers: 2 }); let b;
const problems = [], expect = (ok, text) => { if (!ok) problems.push(text); }, report = {};
try {
  b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome', args: (process.env.CHROME_ARGS ?? '--use-angle=d3d11 --enable-gpu').split(' ') }); report.browser = b.version();
  const open = async (user, character, settings) => {
    const c = await b.newContext({ viewport: { width: 1000, height: 600 }, serviceWorkers: 'block' }); await signIn(c, user); const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await saved({ character, outfit: EVERYTHING, settings, id: 'jbam-' + user.id })(p);
    // Phơi Game ra window như harness của B03, chỉ để quan sát.
    await p.route(/\/src\/game\/Game\.ts/, async route => { const r = await route.fetch(), code = await r.text(); if (!code.includes('this.loop.start();')) throw new Error('Game.ts: không tìm thấy điểm gắn'); await route.fulfill({ response: r, body: code.replace('this.loop.start();', 'window.__qa={game:this};this.loop.start();') }); });
    await p.goto(stack.url); await p.waitForFunction(() => window.__qa?.game.figure.near); await control(p); return p;
  };
  const [first, second] = Object.values(stack.users), A = await open(first, 'mai', {}), B = await open(second, 'jerry', OFF), pages = { bat: A, tat: B };
  const button = (p, name) => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
  for (const p of [A, B]) { await p.locator('.jb-play-entry').click(); await p.locator('.jb-mode select').selectOption('room'); await button(p, 'Mở phòng').click(); await button(p, 'Tạo phòng').waitFor(); }
  await button(A, 'Tạo phòng').click(); await A.waitForFunction(() => /^[A-Z0-9]{6}$/.test(document.querySelector('output.jb-online-code')?.textContent ?? ''));
  await B.locator('#jb-online-code').fill(await A.locator('output.jb-online-code').textContent()); await button(B, 'Vào phòng').click();
  for (const p of [A, B]) await button(p, 'Sẵn sàng').click();
  await Promise.all([A, B].map(p => p.waitForFunction(() => __qa.game.view === 'play' && __qa.game.online.match?.client)));
  const play = async ([outfit, points]) => {
    const g = __qa.game, id = g.profiles.current().profile.id, side = g.controlSide(), key = 'badminton.wardrobe.' + id, kept = JSON.parse(localStorage.getItem(key) ?? '{}').equipped;
    // Đồng bộ và kho đồ của phụ kiện thuộc nhánh khác: mặc lại nếu bản đồng bộ cũ đã bỏ chúng.
    localStorage.setItem(key, JSON.stringify({ version: 1, equipped: outfit, purchased: Object.values(outfit), presets: [] })); g.syncWardrobe();
    let hitter = null, wait = 0; const { shuttle } = g;
    g.buildIntent = dt => { const serving = g.localServes(), now = shuttle.lastHitter; if (now !== hitter) { hitter = now; if (now && now !== side) (side === 'near' ? g.senseNear : g.senseFar).onShuttleHit(shuttle.state, 0); }
      const i = g.bot(dt, side, serving); if (serving) { wait += dt; i.powerPressed = wait > 1; i.softPressed = false; if (wait > 1) wait = 0; i.aim.set(0, 0, side === 'near' ? -5.5 : 5.5); } return i; };
    const seen = { side, keptAccessories: Object.keys(kept ?? {}).filter(k => !['racket', 'shoes', 'pants', 'shirt'].includes(k)), line: 0, ribbon: 0, swooshOnSmash: 0, sparksOnSmash: 0, sparksOnOther: 0, confetti: 0, smashes: 0, hits: 0, points: 0, frames: 0 };
    const isSmash = s => /Smash/.test(s ?? ''), P = g.particles, burst = P.burst.bind(P), { fx } = g.online.match, list = fx.listeners; let shot = '';
    P.burst = (pos, kind) => { if (kind === 'confetti') seen.confetti++; if (kind === 'spark') seen[isSmash(shot) ? 'sparksOnSmash' : 'sparksOnOther']++; burst(pos, kind); };
    list.set('shuttleHit', [e => { shot = e.shot; seen.hits++; if (isSmash(shot)) seen.smashes++; }, ...list.get('shuttleHit')]);
    const total = () => { const s = g.online.match?.scene.score; return s ? s.near + s.far : seen.points; }; let quiet = 0;
    for (const end = performance.now() + 100_000; performance.now() < end && quiet < 90;) { await __frames(1); seen.frames++; const e = __effects(); seen.line += e.line; seen.ribbon += e.ribbon; if (e.swoosh && isSmash(g.figure[side].swing.shot)) seen.swooshOnSmash++; seen.points = total(); if (seen.points >= points && seen.smashes > 1) quiet++; }
    return seen;
  };
  const shots = Object.fromEntries(Object.keys(pages).map(k => [k, []]));
  // Chụp trong lúc đánh: khung có vệt cầu của mình (người bật), khung đầu trận (cả hai).
  const running = Object.entries(pages).map(async ([name, p]) => { report[name] = await p.evaluate(play, [EVERYTHING, POINTS]); });
  await A.waitForFunction(() => __effects().ribbon, null, { polling: 'raf', timeout: 60_000 }).then(async () => { shots.bat.push({ label: 'Online · A bật, vệt cầu của mình', png: await png(A) }); shots.tat.push({ label: 'Online · B tắt, cùng lúc', png: await png(B) }); });
  await A.waitForFunction(() => __qa.game.online.match?.scene.phase === 'pointEnd', null, { polling: 'raf', timeout: 60_000 }).catch(() => {}); shots.bat.push({ label: 'Online · A sau một điểm', png: await png(A) }); shots.tat.push({ label: 'Online · B sau một điểm', png: await png(B) });
  await Promise.all(running);
  const { bat, tat } = report; for (const s of [bat, tat]) expect(s.points >= POINTS && s.smashes > 0, 'thiếu điểm hoặc cú đập');
  expect(bat.line && bat.ribbon && bat.swooshOnSmash && bat.sparksOnSmash && bat.confetti, 'A bật mà thiếu hiệu ứng'); expect(!tat.line && !tat.ribbon && !tat.swooshOnSmash && !tat.sparksOnSmash && !tat.confetti, 'B tắt mà vẫn vẽ');
  problems.push(...A.errors, ...B.errors); await sheet(A, 'online.jpg', [...shots.bat, ...shots.tat], 2, 640, 384);
  console.log(JSON.stringify({ ...report, problems }, null, 1)); if (problems.length) process.exitCode = 1;
} catch (error) { console.log('LỖI', error.stack, JSON.stringify(report)); for (const [i, c] of (b?.contexts() ?? []).entries()) for (const p of c.pages()) { console.log(i, p.errors, await p.evaluate(() => [window.__qa?.game.view, document.body.innerText.slice(0, 200)]).catch(String)); if (process.env.DEBUG_DIR) await p.screenshot({ path: `${process.env.DEBUG_DIR}/looks-online-${i}.png` }).catch(() => {}); } process.exitCode = 1; } finally { await b?.close(); await stack.stop(); }
