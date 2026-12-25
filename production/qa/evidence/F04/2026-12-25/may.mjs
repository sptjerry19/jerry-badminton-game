// Hai máy cho các lượt chạy trình duyệt của F04 và F05: máy tính (Chrome 1280×720) và điện thoại giả lập (Edge 844×390, cảm ứng), cùng múi giờ UTC+7.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { signIn } from '../../../../../scripts/jbam-stack.mjs';

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'], common = { locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' };
export const PC = { channel: 'chrome', view: { viewport: { width: 1280, height: 720 } } };
export const PHONE = { channel: 'msedge', view: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const browsers = new Map();
export const closeAll = () => Promise.all([...browsers.values()].map(async b => (await b).close()));

/** Một máy có bộ nhớ riêng. `user` rỗng: khách. `before(context)`: việc cần làm trước khi trang mở. */
export async function device(url, { channel, view }, user, before) {
  if (!browsers.has(channel)) browsers.set(channel, chromium.launch({ channel, args }));
  const context = await (await browsers.get(channel)).newContext({ ...common, ...view }), page = await context.newPage();
  page.problems = []; page.on('pageerror', error => page.problems.push(error.message));
  // three.js tự báo mỗi cảnh nó tạo cho công cụ gỡ lỗi, nên đọc được màu đồ đang vẽ thật mà không sửa game.
  await context.addInitScript(() => { window.scenes = []; window.__THREE_DEVTOOLS__ = new EventTarget(); window.__THREE_DEVTOOLS__.addEventListener('observe', e => { if (e.detail.isScene) window.scenes.push(e.detail); }); });
  if (user) await signIn(context, user);
  await before?.(context, page);
  await page.goto(url); await lobby(page);
  return page;
}
export const lobby = page => page.locator('.jb-home:not([hidden]).jb-preview-live').waitFor({ timeout: 40_000 });
export const reload = async page => { await page.reload(); await lobby(page); };
/** Bấm bằng chuột hoặc chạm, tùy máy. */
export const press = (page, target) => { const node = typeof target === 'string' ? page.locator(target).filter({ visible: true }).first() : target; return page.context()._options?.hasTouch ? node.tap() : node.click(); };
export const header = (page, name) => press(page, `.jb-home .jb-tools [aria-label^="${name}"]`);
export async function until(what, test, seconds = 15) {
  for (const end = Date.now() + seconds * 1000; ;) { const value = await test(); if (value) return value; if (Date.now() > end) throw new Error(`${what}: quá ${seconds} s`); await new Promise(done => setTimeout(done, 100)); }
}
/** Bộ đồ và xu máy này đang giữ cho thành viên. */
export const kept = (page, user) => page.evaluate(id => { const { equipped, purchased, coins } = JSON.parse(localStorage.getItem('badminton.wardrobe.jbam-' + id)); return { equipped, purchased, coins }; }, user.id);
/** Màu đang vẽ ở từng ô, trong cảnh có đúng một người (sảnh, phòng thử) hoặc nhiều người (sân đấu). */
export const drawn = (page, place) => page.evaluate(place => {
  const mesh = node => { let found; node.traverse(n => { if (!found && n.isMesh) found = n; }); return found; };
  const look = m => { const c = m.geometry.getAttribute('color'), sum = [0, 0, 0]; if (c) for (let i = 0; i < c.count; i++) { sum[0] += c.getX(i); sum[1] += c.getY(i); sum[2] += c.getZ(i); } return m.material.color.getHexString() + (c ? '/' + sum.map(n => (n / c.count).toFixed(2)) : ''); };
  const all = window.scenes.map(scene => {
    const found = { racket: [], shoes: [], pants: [], shirt: [] }; let people = 0;
    scene.traverse(n => {
      if (n.name === 'Shoe_L') { people++; found.shoes.push(look(mesh(n))); }
      if (n.name === 'Leg_L') found.pants.push(look(mesh(n)));
      if (n.name === 'RacketFrame') found.racket.push(look(mesh(n)));
      if (n.isMesh && n.material.name === 'Jacket') found.shirt.push(look(n));
    });
    return { people, found };
  }).filter(({ people }) => place === 'match' ? people > 1 : people === 1);
  return all.at(place === 'match' ? 0 : -1)?.found;
}, place);
export const shot = (page, name) => page.screenshot({ path: path.join(process.env.OUT, name + '.jpg'), type: 'jpeg', quality: 70 });
