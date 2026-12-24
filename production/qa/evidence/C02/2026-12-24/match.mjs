// C02-04 bước 1 (điện thoại GIẢ LẬP), C02-05 (Chrome PC 1280×720) và trang prototypes/touch-controls. node match.mjs
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withGame, phone } from './harness.mjs';
const out = n => fileURLToPath(new URL(n, import.meta.url)), log = {};
await withGame(async open => {
  const low = q => q.evaluate(() => { const i = [...document.querySelectorAll('.jb-config button')].find(b => b.textContent === 'Thấp'); i.click(); });
  const view = (q, v) => q.waitForFunction(v => window.__game.view === v, v);
  { // Điện thoại: giao bằng chạm, hai bot đánh nốt tới 11 bằng luật thật, rồi về sảnh bằng chạm.
    const p = await open(phone); await low(p); await p.tapOn('.jb-play-entry'); await p.waitForTimeout(200); await p.tapOn('.jb-match .jb-primary'); await p.waitForTimeout(500);
    for (let i = 0; i < 20 && await p.evaluate(() => window.__game.view) !== 'play'; i++) { if (await p.locator('.jb-character-load button:has-text("Vào sân")').isVisible()) await p.tapOn('.jb-character-load button:has-text("Vào sân")'); await p.waitForTimeout(400); }
    await view(p, 'play'); await p.waitForSelector('[data-role=serve]:visible'); await p.screenshot({ path: out('tran-giao.png') });
    await p.tapOn('[data-role=serve]'); await p.waitForFunction(() => window.__dev.events().some(e => e.type === 'shuttleHit' && e.data.owner === 'near'));
    log.touchServe = true;
    log.match = await p.evaluate(() => { const g = window.__game, d = window.__dev; d.forceRun(true); d.autoplayer(true); let n = 0; while (g.view === 'play' && n++ < 400) d.runSimulation(5); d.autoplayer(false); d.forceRun(false); return { view: g.view, score: g.flow.rules.score, points: g.mode.points }; });
    assert.equal(log.match.view, 'result'); await p.waitForTimeout(300); await p.screenshot({ path: out('ket-qua.png') });
    await p.tapOn('.jb-menu:not([hidden]) button:has-text("Về menu")'); await view(p, 'main'); log.backToLobby = true; assert.deepEqual(p.errors, []); await p.context().close();
  }
  { // PC: khóa con trỏ, 1–5, B, T, R, rồi trận với phím và chuột.
    const p = await open({ viewport: { width: 1280, height: 720 } }); await low(p);
    await p.locator('.jb-dock button', { hasText: 'Tập luyện' }).click(); await p.locator('.jb-home dialog button', { hasText: 'Tập luyện' }).click(); await p.waitForTimeout(800);
    const go = p.locator('.jb-menu:not([hidden]) button', { hasText: 'Vào sân' }); if (await go.count()) await go.click();
    await view(p, 'play'); await p.waitForTimeout(500);
    const mode = () => p.evaluate(() => window.__game.training.mode); log.pc = { locked: await p.evaluate(() => !!document.pointerLockElement), drills: [] };
    for (const k of '123451') { await p.keyboard.press('Digit' + k); log.pc.drills.push(await mode()); }
    assert.deepEqual(log.pc.drills, ['smash', 'defense', 'net', 'serve', 'free', 'smash']);
    await p.evaluate(() => { const g = window.__game, l = g.shuttle.launch.bind(g.shuttle); window.__feeds = 0; g.shuttle.launch = (...a) => { window.__feeds++; return l(...a); }; g.training.stats.miss(); });
    await p.keyboard.press('KeyB'); await p.keyboard.press('KeyT'); await p.waitForTimeout(200); await p.keyboard.press('KeyR');
    log.pc.feeds = await p.evaluate(() => window.__feeds); log.pc.misses = await p.evaluate(() => window.__game.training.stats.snapshot().misses); assert.deepEqual([log.pc.feeds, log.pc.misses], [1, 0]);
    log.pc.touchUi = await p.evaluate(() => document.querySelectorAll('.jb-pad,.jb-drills,.jb-rotate').length); assert.equal(log.pc.touchUi, 0);
    await p.keyboard.press('Digit5'); await p.screenshot({ path: out('pc-tap.png') });
    await p.evaluate(() => { const g = window.__game, b = g.buildIntent.bind(g); window.__seen = {}; g.buildIntent = dt => { const i = b(dt); for (const k of ['jumpPressed', 'lungePressed', 'smashPressed', 'powerPressed', 'powerReleased', 'softPressed', 'softReleased']) if (i[k]) window.__seen[k] = true; if (i.moveX) window.__seen['x' + i.moveX] = true; if (i.moveY) window.__seen['y' + i.moveY] = true; return i; }; });
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyQ']) { await p.keyboard.down(k); await p.waitForTimeout(200); await p.keyboard.up(k); }
    for (const button of ['left', 'right']) { await p.mouse.down({ button }); await p.waitForTimeout(200); await p.mouse.up({ button }); await p.waitForTimeout(200); }
    const aim = () => p.evaluate(() => window.__game.courtAim.toArray()), a = await aim(); await p.mouse.move(700, 380); await p.mouse.move(780, 400); await p.waitForTimeout(200); log.pc.aimMoved = JSON.stringify(a) !== JSON.stringify(await aim());
    log.pc.seen = Object.keys(await p.evaluate(() => window.__seen)).sort(); assert.equal(log.pc.seen.length, 11); assert.ok(log.pc.aimMoved);
    await p.keyboard.press('Escape'); await view(p, 'pause'); log.pc.escPauses = true;
    await p.evaluate(() => window.__game.openSettings()); await p.locator('.jb-config nav button', { hasText: 'Điều khiển' }).click(); await p.waitForTimeout(200); await p.screenshot({ path: out('pc-cai-dat.png') });
    log.pc.touchRows = await p.locator('.jb-config [data-touch]:visible').count(); assert.equal(log.pc.touchRows, 0); assert.deepEqual(p.errors, []); await p.context().close();
  }
  { const p = await open(phone, 'prototypes/touch-controls/index.html?play=1&drill=free'); await p.waitForSelector('body.touch-match', { timeout: 30000 }); await p.waitForTimeout(4000);
    log.prototypeShortcutsHidden = !(await p.locator('.jb-shortcuts').isVisible()); await p.screenshot({ path: out('ban-thu-cam-ung.png') }); assert.ok(log.prototypeShortcutsHidden); log.prototypeErrors = p.errors; }
}).catch(e => { console.error(e); process.exitCode = 1; });
await writeFile(out('match.json'), JSON.stringify(log, null, 1)); console.log(JSON.stringify(log));
