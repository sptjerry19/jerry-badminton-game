// Dùng chung cho các ca D02, D04, D08 ngày 2026-12-25. Chạy từ gốc repo.
// PLAYWRIGHT_CORE: index.mjs của playwright-core. BACKEND: cây mã Jbam đã có vendor/. OUT: nơi ghi ảnh (mặc định cạnh script).
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { jbamStack } from '../../../../../scripts/jbam-stack.mjs';

export const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
export const stack = options => jbamStack({ backend: process.env.BACKEND, root: process.cwd(), ...options });
let failed = 0;
/** Ghi một dòng đạt/hỏng; dữ kiện in kèm để đọc lại được. */
export function check(what, ok, seen = '') { if (!ok) failed++; console.log(`${ok ? 'ĐẠT ' : 'HỎNG'} ${what}${seen === '' ? '' : ' · ' + (typeof seen === 'string' ? seen : JSON.stringify(seen))}`); }
export const same = (what, seen, wanted) => check(what, JSON.stringify(seen) === JSON.stringify(wanted), seen);
/** Chạy phần thân với hệ thống thử, luôn dọn dẹp, mã thoát 1 nếu có mục hỏng. */
export async function run(options, body) {
  const started = Date.now(), s = await stack(options), browsers = [];
  // Bộ nhớ đệm trên đĩa của backend còn khóa hàng đợi sự kiện của lần chạy trước, trong khi ID lại bắt đầu từ 1.
  await s.artisan('cache:clear');
  const open = async channel => { const b = await chromium.launch({ channel }); browsers.push(b); return b; };
  try { await body(s, open); } catch (error) { failed++; console.log('LỖI', error.stack, JSON.stringify(s.logs).slice(-1200)); } finally { await Promise.all(browsers.map(b => b.close())); await s.stop(); }
  console.log(failed ? `${failed} mục hỏng` : 'Tất cả đạt', `· ${Math.round((Date.now() - started) / 1000)} giây`);
  process.exit(failed ? 1 : 0);
}
/** Mở sảnh trong một phiên riêng, chưa đăng nhập. */
export async function lobby(browser, url, options = { viewport: { width: 1280, height: 720 } }) {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', error => check('không có lỗi trên trang', false, error.message));
  await page.goto(url); await page.locator('.jb-play-entry').waitFor();
  return page;
}
/** Đăng nhập bằng biểu mẫu của game. */
export async function signIn(page, user) {
  await page.locator('.jb-login').click();
  await page.locator('input[name=email]').fill(user.email); await page.locator('input[name=password]').fill(user.password);
  await page.locator('.jb-account-form .jb-primary').click();
  await page.locator('.jb-player-faces').waitFor();
}
export async function signOut(page) {
  if (!await page.locator('.jb-account-body').isVisible()) await page.locator('.jb-profile').click();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.locator('.jb-account-card .jb-social-danger').click();
  await page.locator('.jb-login').waitFor();
}
/** Phần bên phải màn máy tính, nơi có ngăn Tài khoản và Bạn bè. */
export const DRAWER = { x: 760, y: 0, width: 520, height: 720 };
export const picture = async (page, clip) => (await page.screenshot({ type: 'jpeg', quality: 80, clip })).toString('base64');
/** Ghép nhiều ảnh thành một tấm, mỗi ảnh có một dòng chú thích. */
export async function sheet(browser, folder, name, pictures, columns, width) {
  const page = await browser.newPage({ viewport: { width, height: 200 } });
  await page.setContent(`<body style="margin:0;display:grid;gap:6px;background:#fff;font:600 15px 'Segoe UI';grid-template-columns:repeat(${columns},1fr)">${pictures.map(([text, data]) => `<div>${text}<br><img style="width:100%" src="data:image/jpeg;base64,${data}"></div>`).join('')}`);
  await page.screenshot({ path: path.join(process.env.OUT ?? folder, name + '.jpg'), type: 'jpeg', quality: 76, fullPage: true });
}
export const notice = (page, text) => page.locator('.jb-social-notice:visible', { hasText: text }).waitFor({ timeout: 8000 }).then(() => true, () => false);
