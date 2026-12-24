// node play.mjs desktop|touch — cần PLAYWRIGHT_CORE và máy chủ dev ở URL_GAME.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE);
const URL = process.env.URL_GAME ?? 'http://127.0.0.1:5181', part = process.argv[2], here = import.meta.dirname;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--enable-unsafe-swiftshader'] });
const c = await b.newContext(part === 'touch' ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
const p = await c.newPage(), errors = [], out = {};
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
p.on('response', r => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
const click = text => p.locator('button:visible').filter({ hasText: text }).first().evaluate(e => e.click());
const shot = name => p.screenshot({ path: `${here}/${part}-${name}.png` });
const view = () => p.evaluate(() => __dev.state().view);
const enter = async () => {
  await click(/Chơi ngay/i);
  await p.waitForFunction(() => document.querySelector('.jb-character-load')?.dataset.stage === 'ready' || __dev.state().view !== 'main', null, { timeout: 30000 });
  await p.waitForTimeout(500);
  if (await view() === 'modelLoad') await click('Vào sân');
};
try {
  await p.goto(URL); await p.waitForFunction(() => window.__dev?.state().ready, null, { timeout: 30000 });
  if (part === 'desktop') {
    // Ảnh đại diện đã lưu.
    await click('Khách'); await p.locator('label:has-text("Ảnh đại diện") select').selectOption('bona');
    await click('Lưu diện mạo'); await click('Quay lại'); await p.waitForTimeout(1500);
    out.avatar = await p.locator('.jb-profile img').getAttribute('src'); await shot('sanh');
    // Đổi bài bằng phím mũi tên liên tiếp.
    await click('Khách'); await click('Học viện');
    const lesson = p.locator('label:has-text("Bài học") select'); await lesson.focus();
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
    out.lesson = [await lesson.inputValue(), await lesson.evaluate(e => e === document.activeElement)];
    await click('Bỏ qua'); await click('Quay lại');
    // Kho đồ giữ focus sau Enter.
    await click('Trang bị'); await p.waitForTimeout(1500);
    await p.locator('[data-slot=racket]').focus(); await p.keyboard.press('Enter');
    out.tabFocus = await p.evaluate(() => document.activeElement?.dataset.slot);
    await p.locator('[data-item=racket-b]').focus(); await p.keyboard.press('Enter');
    out.itemFocus = await p.evaluate(() => document.activeElement?.dataset.item); await shot('trang-bi');
    await p.locator('.jb-wardrobe .jb-return').evaluate(e => e.click());
    // Trình duyệt từ chối khóa chuột, rồi cho phép lại.
    await p.evaluate(() => { const real = Element.prototype.requestPointerLock; window.__deny = true;
      Element.prototype.requestPointerLock = function (...a) { if (!window.__deny) return real.apply(this, a);
        setTimeout(() => document.dispatchEvent(new Event('pointerlockerror'))); return Promise.reject(new DOMException('denied', 'NotAllowedError')); }; });
    await enter(); await p.waitForTimeout(1000);
    const notice = () => p.evaluate(() => { const n = document.querySelector('.jb-menu:not([hidden]) [role=alert]'); return n && !n.hidden ? n.textContent : ''; });
    out.refused = [await view(), await notice()]; await shot('khoa-chuot-bi-tu-choi');
    await p.evaluate(() => { window.__deny = false; });
    await p.locator('button:visible').filter({ hasText: 'Tiếp tục' }).click(); await p.waitForTimeout(800);
    out.allowed = [await view(), await p.evaluate(() => !!document.pointerLockElement)]; await shot('vao-tran');
    await p.evaluate(() => document.exitPointerLock()); await p.waitForTimeout(500);
    out.plainPause = [await view(), await notice()];
  } else {
    await click('Đánh đôi'); await enter(); await p.waitForTimeout(1500);
    out.calls = {};
    // Chạm thật trên màn hình, không gọi click() bằng mã.
    for (const label of ['Để tôi', 'Tôi thủ', 'Lên lưới']) {
      const button = p.locator('.jb-calls button').filter({ hasText: label });
      const r = await button.boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(150);
      out.calls[label] = await button.getAttribute('aria-pressed');
    }
    await shot('goi-dong-doi');
    out.flow = await p.evaluate(() => __dev.state().flow);
  }
} catch (e) { out.failed = String(e); await shot('loi'); }
console.log(JSON.stringify({ ...out, errors }, null, 1)); await b.close();
