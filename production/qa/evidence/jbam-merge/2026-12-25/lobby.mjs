// Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như ../../G01/2026-12-24. Jbam giả giữ ví trong bộ nhớ, không có máy chủ trận.
import { createServer as http } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const out = name => ({ path: 'production/qa/evidence/jbam-merge/2026-12-25/' + name + '.jpg', type: 'jpeg', quality: 80 }), API = Number(process.env.PORT) + 100, report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + (API + 1);
const now = Date.now() / 1000 | 0, sign = id => ['e30', Buffer.from(JSON.stringify({ sub: id, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.'), iso = ms => new Date(Date.now() + ms).toISOString();
const users = Object.fromEntries([1, 2].map(id => [sign(id), { id, name: id === 1 ? 'Ánh' : 'Bình', email: id + '@test', member: { avatar: null } }])), wallets = {}, seen = [];
const wallet = id => wallets[id] ??= { balance: 2450, items: [], outfit: null, quest: false, mail: false, joined: false };
const view = w => ({ now: iso(0), balance: w.balance, xp: 40, level: 1, items: w.items, outfit: w.outfit, catalogue: { version: 1, prices: PRICES },
  quests: [{ id: 'daily', wins: 1, goal: 1, coins: 50, resetsAt: iso(3.6e7), claimed: w.quest }, { id: 'weekly', wins: 1, goal: 5, coins: 200, resetsAt: iso(3e8), claimed: false }],
  mails: [{ id: 7, title: 'Quà khai mạc', body: 'Chúc bạn chơi vui.', coins: 100, sentAt: iso(-6e4), claimed: w.mail }], events: [{ id: 'tet', title: 'Giải mùa đông', text: 'Thắng ba trận.', opensAt: iso(-1e6), closesAt: iso(1e8), joined: w.joined }] });
let PRICES = {};
const api = http(async (q, r) => {
  let text = ''; for await (const part of q) text += part;
  const user = users[(q.headers.authorization ?? '').slice(7)], send = (status, data) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: status < 400, message: '', data })); };
  if (!user) return send(401, null);
  const url = q.url.replace(/^\/api/, ''), w = wallet(user.id), body = text ? JSON.parse(text) : {};
  if (url.startsWith('/badminton/')) {
    seen.push(q.method + ' ' + url);
    if (url.endsWith('/purchases')) { w.balance -= body.price; w.items = [...w.items, body.item]; } else if (url.endsWith('/outfit')) w.outfit = body.outfit;
    else if (url.includes('/quests/')) { w.quest = true; w.balance += 50; } else if (url.includes('/mails/')) { w.mail = true; w.balance += 100; } else if (url.includes('/join')) w.joined = true;
    return send(200, view(w));
  }
  send(200, url === '/me/game-progress' ? { version: 0, data: null } : url.startsWith('/me') ? user : url.includes('/people/') ? { data: [], has_more: false } : []);
}).listen(API, '127.0.0.1');
const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
/** Visible, enabled buttons of the lobby that something else covers, or that leave the screen. */
const blocked = p => p.evaluate(() => [...document.querySelectorAll('.jb-home button, .jb-home select')].filter(b => b.offsetParent && !b.disabled && !b.closest('dialog')).filter(b => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 || !(b.contains(t) || b.closest('label')?.contains(t)); }).map(b => b.ariaLabel || b.textContent));
const run = async (open, size, options, id) => {
  const p = await open(options), press = l => options.hasTouch ? l.tap() : l.click(), tag = `${size}: `;
  check(tag + 'khách: mọi nút sảnh bấm được', !(await blocked(p)).length, await blocked(p)); await p.screenshot(out('sanh-khach-' + size));
  await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [sign(id), users[sign(id)]]);
  await p.reload(); await p.waitForFunction(() => window.__dev?.state().ready && window.__game?.social.session.user && window.__game.social.economy.state, null, { timeout: 60000 }); p.errors.length = 0;
  const prices = await p.evaluate(async () => { const m = await import('/badminton/src/wardrobe/WardrobeCatalog.ts'); return Object.fromEntries(Object.values(m).flatMap(v => Array.isArray(v) ? v : []).filter(i => i && i.id && i.price > 0).map(i => [i.id, i.price])); });
  PRICES = prices; await p.evaluate(() => window.__game.social.economy.refresh()); await p.waitForTimeout(500);
  check(tag + 'có giá bán', Object.keys(prices).length > 5, prices);
  const purse = () => p.locator('.jb-money').innerText(); check(tag + 'sảnh hiện 2.450 xu của Jbam', (await purse()).includes('2.450'), await purse());
  check(tag + 'thành viên: mọi nút sảnh bấm được', !(await blocked(p)).length, await blocked(p)); await p.screenshot(out('sanh-' + size));
  // Quests, events, letters.
  await press(p.locator('.jb-events')); const box = p.locator('dialog .jb-rewards'); await box.getByText('Nhiệm vụ', { exact: false }).first().waitFor(); await p.waitForTimeout(300); await p.screenshot(out('nhiem-vu-' + size));
  await press(box.locator('[data-key=quest-daily]')); await box.getByText('Đã nhận 50 xu').waitFor();
  await press(box.locator('[data-key=tab-mails]')); await press(box.locator('[data-key=mail-7]')); await box.getByText('Đã nhận 100 xu').waitFor(); await p.screenshot(out('hop-thu-' + size));
  await press(box.locator('[data-key=tab-events]')); await press(box.locator('[data-key=join-tet]')); await box.getByText('Đã ghi danh').waitFor();
  await press(p.locator('dialog').getByRole('button', { name: 'Đóng', exact: true })); await p.waitForTimeout(200);
  check(tag + 'nhận nhiệm vụ và thư: 2.600 xu', (await purse()).includes('2.600'), await purse());
  // Shop: buy the first thing on sale and wear it.
  await press(p.locator('.jb-money')); await p.waitForFunction(() => window.__game.view !== 'main'); await p.waitForFunction(() => document.querySelector('.jb-wardrobe')?.dataset.ready === 'true', null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(500);
  await p.screenshot(out('cua-hang-' + size));
  await press(p.locator('.jb-wardrobe .jb-fit-choices button').last()); await p.waitForTimeout(400); await press(p.locator('.jb-checkout .jb-primary')); await p.waitForTimeout(1000);
  await press(p.locator('dialog[open]').getByRole('button', { name: 'Xác nhận' })); await p.getByText('Đã mua. Chọn Thử đồ').waitFor();
  await p.screenshot(out('da-mua-' + size)); const w = wallet(id);
  check(tag + 'mua một món: Jbam trừ đúng giá, đúng một lần', w.items.length === 1 && w.balance === 2600 - prices[w.items[0]] && seen.filter(s => s.includes('purchases')).length >= 1, [w, seen]);
  check(tag + 'túi đồ trên máy theo Jbam', await p.evaluate(([id, items, coins]) => { const s = window.__game.wardrobeStore.open('jbam-' + id); return s.coins === coins && items.every(i => s.purchased.includes(i)); }, [id, w.items, w.balance]));
  await p.evaluate(() => window.__game.show('main')); await p.waitForTimeout(400);
  // The hub over the same lobby, without a match server.
  await press(p.locator('.jb-hub-open')); await p.locator('.jb-hub nav button').first().waitFor(); await p.waitForTimeout(700); await p.screenshot(out('khu-online-khong-may-chu-' + size));
  check(tag + 'khu online có đúng ba mục', JSON.stringify(await p.locator('.jb-hub nav button:visible').allInnerTexts()) === JSON.stringify(['Hồ sơ online', 'Xếp hạng', 'Câu lạc bộ']), await p.locator('.jb-hub nav button').allInnerTexts());
  const card = await p.locator('.jb-hub .jb-online-card').boundingBox(), wide = p.viewportSize().width; check(tag + 'khung online ở giữa màn hình', Math.abs(card.x + card.width / 2 - wide / 2) < 2, card);
  await p.keyboard.press('Escape'); await p.locator('.jb-hub').waitFor({ state: 'detached' });
  check(tag + 'Escape về sảnh, tiêu điểm ở nút Khu online', await p.evaluate(() => document.activeElement?.classList.contains('jb-hub-open')));
  const noise = p.errors.filter(e => !/^50\d .*\/badminton\//.test(e)); check(tag + 'không lỗi trang', !noise.length, noise);
};
try { await withGame(async open => { await Promise.all([run(open, '1280x720', desktop, 1), run(open, '844x390', phone, 2)]); }); }
catch (error) { wrong.push('dừng'); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); } finally { api.close(); api.closeAllConnections(); }
console.log(JSON.stringify(report, null, 1)); process.exit(wrong.length ? 1 : 0);
