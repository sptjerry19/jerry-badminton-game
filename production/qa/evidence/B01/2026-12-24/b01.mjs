// B01-01..03 trên sảnh thật (Chrome, điện thoại là GIẢ LẬP). node b01.mjs; PLAYWRIGHT_CORE như README của B03.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { withGame, world } from '../../B03/2026-12-24/harness.mjs';
const out = n => fileURLToPath(new URL(n, import.meta.url)), log = { ways: [], entries: [], fit: [] };
const phone = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), pc = (width, height) => ({ viewport: { width, height } });
// Nút đang hiện trọn trong khung nhìn và nhận được chạm ở giữa.
const inView = l => l.evaluate(e => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth && e.contains(document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)); });
await withGame(async (open, browser) => {
  log.browser = browser;
  const button = (p, name) => p.getByRole('button', { name, exact: true }).and(p.locator(':visible'));
  const primary = p => p.locator('.jb-match .jb-primary');
  // Bấm đúng chỗ đang thấy, không tự cuộn: người chơi cũng chỉ bấm được thứ họ thấy.
  const press = async (p, l, touch) => { assert.ok(await inView(l), 'nút ngoài khung nhìn: ' + await l.textContent()); const b = await l.boundingBox(), at = [b.x + b.width / 2, b.y + b.height / 2]; await (touch ? p.touchscreen.tap(...at) : p.mouse.click(...at)); };
  for (const [name, options] of [['pc-1366x768', pc(1366, 768)], ['dt-844x390', phone(844, 390)], ['dt-667x375', phone(667, 375)]]) {
    const p = await open(options), touch = !!options.hasTouch; let taps = 0; await p.waitForTimeout(500);
    await press(p, p.locator('.jb-play-entry'), touch); taps++; await p.waitForTimeout(300);
    await p.screenshot({ path: out(`${name}-choi-ngay.png`) }); const asked = await world(p);
    for (const [mode, set] of Object.entries({ don: async () => {}, doi: () => p.locator('.jb-team button').nth(1).click(), phong: () => p.getByLabel('Chế độ').selectOption('room') })) {
      await set(); await p.waitForTimeout(100); log.fit.push([name, mode, await inView(primary(p))]); if (touch && mode !== 'don') await p.screenshot({ path: out(`${name}-${mode}.png`) });
    }
    await p.getByLabel('Chế độ').selectOption('bot'); await p.waitForTimeout(100);
    await press(p, primary(p), touch); taps++;
    const go = button(p, 'Vào sân'); await p.waitForFunction(() => window.__qa.game.view === 'play' || [...document.querySelectorAll('.jb-character-load button')].some(b => b.textContent === 'Vào sân' && b.getClientRects().length), null, { timeout: 15000 });
    if (await go.count()) { await press(p, go, touch); taps++; }
    await p.waitForFunction(() => window.__qa.game.view === 'play'); await p.waitForTimeout(500); await p.screenshot({ path: out(`${name}-vao-tran.png`) });
    const w = await world(p); log.ways.push({ name, taps, shown: asked.summary, options: asked.lobby, mode: w.mode, court: w.court, errors: p.errors });
    assert.ok(taps <= 3); assert.deepEqual([w.mode.difficulty, String(w.mode.points), w.mode.doubles, w.court], [asked.lobby['Độ khó'], asked.lobby['Điểm thắng'], false, 'jerry-outdoor']); await p.context().close();
  }
  for (const [name, options] of [['1920x1080', pc(1920, 1080)], ['844x390', phone(844, 390)]]) {
    const p = await open(options), row = { name }; await p.waitForTimeout(500);
    const clear = async label => { await p.waitForTimeout(250); const w = await world(p); row[label] = [w.view, w.dialogs, await inView(p.locator('.jb-play-entry')), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)]; assert.deepEqual(row[label], ['main', 0, true, true], label); };
    await p.locator('.jb-dock button', { hasText: 'Tập luyện' }).click(); await button(p, 'Bài học và thử thách').click(); await p.waitForTimeout(300); row.academy = (await world(p)).view; await p.screenshot({ path: out(name + '-hoc-vien.png') });
    await p.evaluate(() => { const b = [...document.querySelectorAll('.jb-menu:not([hidden]) button')].find(b => /Quay lại|Về menu|Về sảnh|về hồ sơ/.test(b.textContent) && b.getClientRects().length); if (!b) throw new Error('không có nút quay lại'); b.click(); }); await clear('sau học viện');
    await p.locator('.jb-dock button', { hasText: 'Nhân vật' }).click(); await button(p, 'Đóng').click(); await clear('sau nhân vật');
    for (const [label, view] of [['Trang bị', 'wardrobe'], ['Cài đặt', 'settings']]) {
      await p.getByRole('button', { name: label, exact: true }).and(p.locator(':visible')).click(); await p.waitForTimeout(300); row[view] = (await world(p)).view; await p.screenshot({ path: out(`${name}-${view}.png`) });
      await p.evaluate(() => { const b = [...document.querySelectorAll('.jb-menu:not([hidden]) button')].find(b => b.matches('.jb-return') && b.getClientRects().length); if (!b) throw new Error('không có nút quay lại'); b.click(); }); await clear('sau ' + label);
    }
    for (const s of ['.jb-profile', '.jb-friends', '.jb-messages']) { await p.locator(s).click(); await p.waitForTimeout(500); if (s === '.jb-friends') await p.screenshot({ path: out(`${name}-ban-be.png`) });
      row[s] = await p.evaluate(() => document.querySelectorAll('.jb-home aside, .jb-home .jb-community-drawer').length); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      const x = p.locator('.jb-home :is(aside,.jb-community-drawer) button:visible', { hasText: /^(×|✕|Đóng)$/ }).first(); if (await x.count()) await x.click();
      const back = button(p, 'Quay lại'); if ((await world(p)).view !== 'main') { row['màn ' + s] = (await world(p)).view; await back.click(); } await clear('sau ' + s); }
    // Bị từ chối đăng nhập (chưa có Jbam ở máy chủ thử) ghi một dòng console, không phải lỗi trang.
    row.errors = p.errors.filter(e => !/api|status of (401|5\d\d|404)|WebSocket/.test(e)); assert.deepEqual(row.errors, []); log.entries.push(row); await p.context().close();
  }
  { // B01-03
    const p = await open(pc(1366, 768)); await p.waitForTimeout(400);
    await p.locator('.jb-court').click(); await p.locator('dialog label', { hasText: 'Training Center' }).click(); await p.locator('.jb-play-entry').click();
    await p.getByLabel('Độ khó').selectOption('hard'); await p.getByLabel('Điểm thắng').selectOption('11'); await p.waitForTimeout(200); await p.screenshot({ path: out('tom-tat.png') });
    const seen = async () => { const w = await world(p); return [w.summary, w.lobby['Chế độ'], w.lobby['Độ khó'], w.lobby['Điểm thắng'], w.courtLabel]; }, want = ['Kai · Training Center', 'bot', 'hard', '11', 'Training Center'];
    assert.deepEqual(await seen(), want); await button(p, 'Đóng').click(); await p.locator('.jb-court').click(); await p.waitForTimeout(200);
    assert.equal(await p.locator('dialog .jb-court-picker input:checked').inputValue(), 'training-center'); await button(p, 'Đóng').click(); await p.locator('.jb-play-entry').click(); await p.waitForTimeout(200);
    assert.deepEqual(await seen(), want); log.kept = want;
  }
  assert.ok(log.fit.every(f => f[2]), JSON.stringify(log.fit));
}).catch(e => { console.error(e); process.exitCode = 1; });
await writeFile(out('b01.json'), JSON.stringify(log, null, 1) + '\n'); console.log(JSON.stringify(log, null, 1));
