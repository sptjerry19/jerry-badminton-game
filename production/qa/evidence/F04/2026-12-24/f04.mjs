// Chạy từ gốc repo sau `npm run build:server`; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README.
// Hai trình duyệt của một tài khoản, máy chủ trận thật (SERVER_DIR, mặc định dist-server) và API Jbam giả. Cảm ứng là giả lập của Chrome.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/F04/2026-12-24', out = name => ({ path: path.join(HERE, name), type: 'jpeg', quality: 82 });
const API = 5891, MATCH = 5892, dir = await mkdtemp(path.join(tmpdir(), 'f04-')), file = path.join(dir, 'game.db'), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;

// Jbam giả: đăng nhập, hồ sơ và bản tiến trình có số phiên bản như API thật.
const now = Date.now() / 1000 | 0, member = (id, name, email) => ({ user: { id, name, email }, saved: { version: 0, data: null }, token: ['e30', Buffer.from(JSON.stringify({ sub: id, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.') });
// Trang đăng nhập luôn vào A; B chỉ đăng nhập từ một thẻ khác.
const A = member(1, 'Nguyễn Ánh', 'a@test'), B = member(2, 'Trần Bình', 'b@test');
const api = http(async (q, r) => {
  let text = ''; for await (const part of q) text += part;
  const login = q.url === '/api/login', who = login ? A : [A, B].find(m => q.headers.authorization === 'Bearer ' + m.token), sync = q.url === '/api/me/game-progress';
  const send = (status, data) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: status < 400, message: '', data })); };
  if (!who) return send(401, null);
  const { user, saved, token } = who;
  if (login) return send(200, { access_token: token, user });
  if (sync && q.method === 'PUT') { const body = JSON.parse(text); if (body.version !== saved.version) return send(409, saved); saved.version++; saved.data = body.data; return send(200, { version: saved.version }); }
  send(200, sync ? saved : q.url.startsWith('/api/me') ? user : []);
}).listen(API, '127.0.0.1');
let server;
const boot = async () => {
  let logs = '';
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(process.env.SERVER_DIR ?? 'dist-server', 'main.js')], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: file }, stdio: ['ignore', 'pipe', 'inherit'] });
  server.stdout.on('data', d => { logs += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
};
const halt = () => new Promise(done => { server.once('exit', done); server.kill('SIGTERM'); });
const sql = (text, ...values) => { const db = new DatabaseSync(file); try { return db.prepare(text).all(...values).map(row => ({ ...row })); } finally { db.close(); } };
const ledger = () => sql('SELECT source, coins FROM ledger ORDER BY id').map(r => r.source.split(':')[0] + ' ' + r.coins);
await boot();

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const X = { racket: 'racket-b', shoes: 'shoes-a', pants: 'pants-b', shirt: 'shirt-a' }, Y = { racket: 'racket-a', shoes: 'shoes-b', pants: 'pants-a', shirt: 'shirt-c' };
const same = (a, b) => ['racket', 'shoes', 'pants', 'shirt'].every(slot => a[slot] === b[slot]);
/** Bộ đồ mà trò chơi đang dùng cho hồ sơ hiện tại. */
const worn = p => p.evaluate(() => { const g = window.__game, { id } = g.profiles.current().profile; return { ...g.wardrobe(id).open(id).equipped }; });
/** Hình được vẽ thật sự ở từng ô, đọc từ vật liệu của một mẫu 3D. */
const drawn = (p, where) => p.evaluate(where => {
  const look = where === 'match' ? window.__game.wardrobeLook.look : window.__game.menu.viewer.look, items = {};
  for (const [slot, parts] of Object.entries(look.parts)) items[slot] = [...new Set(parts.map(part => [...part.variants].find(([, v]) => v.geometry === part.mesh.geometry && v.material === part.mesh.material)?.[0] ?? slot + '-a'))].join('+');
  return items;
}, where);
const balance = p => p.locator('.jb-home .jb-money').innerText();
const lobby = async p => { await p.evaluate(() => window.__game.show('main')); await p.waitForTimeout(500); };
const signIn = async (p, press) => {
  await press(p.locator('.jb-login'));
  const drawer = p.locator('.jb-community-drawer:not([hidden])');
  await drawer.locator('input[type=email]').fill('a@test'); await drawer.locator('input[type=password]').fill('secret-1');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.__game.profiles.onAccount);
};
const status = p => p.locator('.jb-wardrobe .jb-fit-status').innerText();
const shows = (p, text) => p.waitForFunction(t => document.querySelector('.jb-wardrobe .jb-fit-status').textContent.includes(t), text);
const open = async (p, shop) => { await p.evaluate(shop => { const g = window.__game; g.wardrobeMenu.shop = shop; g.sectionBack = 'main'; g.show('wardrobe'); }, shop); await p.waitForFunction(() => document.querySelector('.jb-wardrobe').dataset.ready === 'true', null, { timeout: 30000 }); await p.waitForTimeout(400); };
const pick = async (p, press, item) => { const slot = item.split('-')[0]; await press(p.locator(`.jb-fit-tabs [data-slot=${slot}]`)); await press(p.locator(`.jb-fit-choices [data-item=${item}]`)); };
const buyButton = p => p.locator('.jb-checkout .jb-primary');
const covered = p => p.evaluate(() => [...document.querySelectorAll('.jb-wardrobe button, .jb-wardrobe select, .jb-wardrobe input')].filter(b => b.offsetParent && !b.closest('.jb-fit-choices')).filter(b => {
  const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || !(top === b || b.contains(top));
}).map(b => b.textContent || b.ariaLabel));

try {
  await withGame(async launch => {
    const pc = await launch(desktop), click = l => l.click(), tap = l => l.tap();
    // Khách: ví và cửa hàng trên máy như trước.
    check('khách: ví 2.450 xu trên máy', (await balance(pc)).includes('2.450'), await balance(pc));
    await open(pc, true); await pick(pc, click, 'shirt-preview'); await click(buyButton(pc)); await click(pc.getByRole('button', { name: 'Xác nhận' })); await shows(pc, 'Đã mua');
    await open(pc, false);
    for (const item of ['shirt-preview', 'racket-b', 'pants-b']) await pick(pc, click, item);
    await click(pc.locator('[data-action=apply]')); await shows(pc, 'Đã áp dụng'); await lobby(pc);
    check('khách: mua và mặc được, ví còn 1.600', (await balance(pc)).includes('1.600') && same(await worn(pc), { ...X, shirt: 'shirt-preview' }), [await balance(pc), await worn(pc)]);

    // F04-03: liên kết hồ sơ khách.
    await signIn(pc, click); await pc.getByText('Chép tiến trình khách vào tài khoản?').waitFor();
    await click(pc.getByRole('button', { name: 'Chép vào tài khoản' }));
    await pc.waitForFunction(() => window.__game.accountWardrobe.open('jbam-1').equipped.racket === 'racket-b');
    await pc.keyboard.press('Escape'); await lobby(pc);
    check('F04-03 giữ vợt và quần miễn phí, áo đã mua bằng ví khách về mặc định', same(await worn(pc), X), await worn(pc));
    check('F04-03 không cấp xu hay món nào', (await balance(pc)).trim() === '0' && !ledger().length && !sql('SELECT * FROM purchases').length, [await balance(pc), ledger()]);
    await pc.reload(); await pc.waitForFunction(() => window.__game?.profiles.onAccount && window.__game.menu.viewer?.look, null, { timeout: 60000 });
    await open(pc, false); const told = [await status(pc)];
    await pc.screenshot(out('nhap-do-khach-1280x720.jpg'));
    await lobby(pc); await open(pc, false); told.push(await status(pc));
    check('F04-03 tải lại rồi mở kho đồ: nói rõ đồ mua bằng ví cũ không chuyển sang và ô nào về mặc định, chỉ một lần', told[0].includes('không chuyển sang tài khoản') && told[0].includes('mặc định: Áo') && !told[1], told);
    const ph = await launch(phone); await signIn(ph, tap); await lobby(ph); await ph.waitForTimeout(500);
    check('F04-03 máy thứ hai cùng bộ đồ, không thêm giao dịch', same(await worn(ph), X) && !ledger().length, await worn(ph));

    // Mua: xu do bài thử ghi thẳng vào sổ.
    sql("INSERT INTO ledger (account, source, coins, xp, at) VALUES (1, 'test:start', 1000, 0, 0)");
    await lobby(pc); await pc.waitForFunction(() => document.querySelector('.jb-home .jb-money').textContent.includes('1.000'));
    check('mở sảnh thấy số dư mới của máy chủ', true);
    await open(pc, true); await pick(pc, click, 'shirt-c');
    await buyButton(pc).focus(); await pc.keyboard.press('Enter'); await pc.locator('.jb-wardrobe dialog[open]').waitFor();
    await pc.screenshot(out('xac-nhan-mua-1280x720.jpg'));
    await pc.keyboard.press('Escape'); await pc.waitForTimeout(200);
    check('hủy xác nhận không trừ xu', ledger().length === 1 && await pc.evaluate(() => window.__game.view === 'wardrobe' && document.activeElement.closest('.jb-checkout') !== null), ledger());
    // Hai máy cùng xác nhận một món.
    await open(ph, true); await pick(ph, tap, 'shirt-c');
    for (const [p, press] of [[pc, click], [ph, tap]]) { await press(buyButton(p)); await p.locator('.jb-wardrobe dialog[open]').waitFor(); }
    await Promise.all([pc.keyboard.press('Tab').then(() => pc.keyboard.press('Enter')), tap(ph.getByRole('button', { name: 'Xác nhận' }))]);
    await pc.waitForTimeout(800);
    const said = [await status(pc), await status(ph)].sort();
    check('F04-01 hai máy cùng mua: một máy mua được, máy kia báo đã sở hữu, trừ một lần', said[0].startsWith('Bạn đã sở hữu') && said[1].startsWith('Đã mua') && ledger().join() === 'test 1000,purchase -850', [said, ledger()]);
    check('cả hai máy hiện 150 xu và "Đã mua"', (await Promise.all([pc, ph].map(p => p.locator('.jb-wardrobe .jb-account').innerText()))).every(t => t.includes('150')) && await buyButton(pc).textContent() === 'Đã mua' && await buyButton(ph).textContent() === 'Đã mua');
    check('mua xong tiêu điểm ở "Thử đồ"', await pc.evaluate(() => document.activeElement.textContent) === 'Thử đồ', await pc.evaluate(() => document.activeElement.textContent));
    await ph.screenshot(out('da-mua-844x390.jpg'));
    for (const [name, p] of [['1280x720', pc], ['844x390', ph]]) check(`${name}: cửa hàng không có nút bị che`, !(await covered(p)).length, await covered(p));
    // F04-02: máy này còn thấy số dư cũ.
    await pick(pc, click, 'pants-c'); check('F04-02 biết thiếu xu thì nút mua tắt và nói rõ', await buyButton(pc).textContent() === 'Thiếu xu' && await buyButton(pc).isDisabled());
    sql("INSERT INTO ledger (account, source, coins, xp, at) VALUES (1, 'test:more', 500, 0, 0)");
    await lobby(pc); await open(pc, true); await pick(pc, click, 'pants-c');
    sql("INSERT INTO ledger (account, source, coins, xp, at) VALUES (1, 'test:gone', -100, 0, 0)");
    await click(buyButton(pc)); await click(pc.getByRole('button', { name: 'Xác nhận' })); await shows(pc, 'Không đủ xu'); await pc.waitForTimeout(400);
    check('F04-02 máy chủ từ chối: báo thiếu xu, số dư sửa thành 550, không có dòng trừ', (await status(pc)).startsWith('Không đủ xu') && (await pc.locator('.jb-wardrobe .jb-account').innerText()).includes('550') && ledger().length === 4, [await status(pc), ledger()]);
    await pc.screenshot(out('thieu-xu-1280x720.jpg'));

    // F04-04 bước 1: thử Y rồi hủy.
    await open(pc, false); for (const item of Object.values(Y)) await pick(pc, click, item);
    check('F04-04 đang thử Y', await pc.evaluate(() => document.querySelector('.jb-wardrobe').dataset.trial) === 'true');
    await click(pc.locator('[data-action=undo]'));
    check('F04-04 hủy thì mẫu mặc lại X', same(await pc.evaluate(() => window.__game.wardrobeMenu.draft), X));
    await pc.reload(); await pc.waitForFunction(() => window.__game?.profiles.onAccount && window.__game.menu.viewer?.look, null, { timeout: 60000 }); await pc.waitForTimeout(1000);
    await lobby(ph); await ph.waitForFunction(() => window.__game.menu.viewer?.look);
    check('F04-04 tải lại: sảnh hai máy đều vẽ X, không trừ xu', same(await drawn(pc), X) && same(await drawn(ph), X) && ledger().length === 4, [await drawn(pc), await drawn(ph)]);
    // Bước 2: lưu Y thành bộ mặc sẵn, điện thoại đang ở sảnh cũ.
    await open(pc, false); for (const item of Object.values(Y)) await pick(pc, click, item);
    await click(pc.locator('[data-action=apply]')); await shows(pc, 'Đã áp dụng');
    await pc.locator('.jb-fit-presets input').fill('Bộ Y'); await click(pc.locator('[data-action=save]')); await shows(pc, 'Đã lưu bộ');
    await pc.screenshot(out('luu-bo-y-1280x720.jpg'));
    // Vào trận thẳng từ sảnh cũ: đồng bộ lúc mở trận.
    await ph.evaluate(() => window.__game.enter({ kind: 'match', difficulty: 'normal', points: 11 }, false));
    await ph.waitForFunction(() => window.__game.view === 'play' && window.__game.accountWardrobe.open('jbam-1').equipped.shirt === 'shirt-c', null, { timeout: 30000 }); await ph.waitForTimeout(300);
    check('F04-04 điện thoại vào trận: vẽ Y ở đủ bốn ô', same(await drawn(ph, 'match'), Y), await drawn(ph, 'match'));
    await ph.screenshot(out('tran-bo-y-844x390.jpg'));
    await lobby(ph); await ph.waitForTimeout(1000);
    check('F04-04 sảnh điện thoại vẽ Y', same(await drawn(ph), Y), await drawn(ph)); await ph.screenshot(out('sanh-bo-y-844x390.jpg'));
    await ph.evaluate(() => window.__game.social.session.logout()); await ph.waitForFunction(() => !window.__game.profiles.onAccount);
    check('đăng xuất thì về ví khách của máy', (await balance(ph)).includes('2.450'), await balance(ph));
    await signIn(ph, tap); await ph.waitForTimeout(1000);
    check('F04-04 đăng nhập lại vẫn là Y', same(await worn(ph), Y));
    await open(ph, false); check('bộ mặc sẵn có ở điện thoại', (await ph.locator('[data-wardrobe-presets]').innerText()).includes('Bộ Y'));
    await ph.locator('[data-wardrobe-presets]').selectOption('starter-a'); await tap(ph.locator('[data-action=restore]')); await shows(ph, 'Đã mặc bộ đã lưu');
    await ph.locator('[data-wardrobe-presets]').selectOption({ label: 'Bộ Y' }); await tap(ph.locator('[data-action=restore]')); await ph.waitForFunction(() => window.__game.wardrobeMenu.access.equipped.shirt === 'shirt-c');
    check('844x390: kho đồ không có nút bị che', !(await covered(ph)).length, await covered(ph)); await ph.screenshot(out('kho-do-844x390.jpg'));

    // Máy chủ ngừng.
    await halt(); await open(ph, true); await shows(ph, 'Không kết nối được máy chủ');
    sql("INSERT INTO ledger (account, source, coins, xp, at) VALUES (1, 'test:back', 1000, 0, 0)");
    await ph.screenshot(out('mat-may-chu-844x390.jpg'));
    const before = ledger();
    await ph.evaluate(() => { const g = window.__game; g.wardrobeMenu.access = { ...g.wardrobeMenu.access, coins: 5000 }; g.wardrobeMenu.render(); });
    await pick(ph, tap, 'pants-c'); await tap(buyButton(ph)); await tap(ph.getByRole('button', { name: 'Xác nhận' })); await shows(ph, 'Chưa làm được lúc này');
    check('mất máy chủ: vẫn thấy bộ Y, mua thì báo chưa được, không trừ gì', same(await worn(ph), Y) && ledger().join() === before.join() && await ph.evaluate(() => window.__game.accountWardrobe.open('jbam-1').coins) === 550, [await status(ph), ledger()]);
    await ph.evaluate(() => window.__game.enter({ kind: 'match', difficulty: 'normal', points: 11 }, false)); await ph.waitForFunction(() => window.__game.view === 'play', null, { timeout: 30000 });
    check('mất máy chủ: vẫn đấu máy với bộ gần nhất', same(await drawn(ph, 'match'), Y), await drawn(ph, 'match'));
    await boot(); await open(ph, true); await ph.waitForFunction(() => window.__game.wardrobeMenu.access.coins === 1550);
    await pick(ph, tap, 'pants-c'); await tap(buyButton(ph)); await tap(ph.getByRole('button', { name: 'Xác nhận' })); await shows(ph, 'Đã mua');
    check('máy chủ chạy lại: mua được, trừ một lần', ledger().filter(l => l === 'purchase -600').length === 1, ledger());
    check('bản tiến trình ở Jbam không nhận món mua ở máy chủ trận', JSON.stringify(A.saved.data?.purchased ?? []) === '[]', A.saved.data);

    // Đổi tài khoản ở thẻ khác khi hộp xác nhận đang mở. B có 3.000 xu, ví khách trên máy còn 1.600.
    sql("INSERT OR IGNORE INTO members (id, name) VALUES (2, 'Trần Bình')"); sql("INSERT INTO ledger (account, source, coins, xp, at) VALUES (2, 'test:start', 3000, 0, 0)");
    const tab = await pc.context().newPage(); await tab.goto(new URL('/badminton/manifest.webmanifest', pc.url()).href);
    const use = (m, profile) => tab.evaluate(m => { if (m) { localStorage.setItem('bm_user', JSON.stringify(m.user)); localStorage.setItem('bm_token', m.token); } else { localStorage.removeItem('bm_token'); localStorage.removeItem('bm_user'); } }, m)
      .then(() => pc.waitForFunction(id => window.__game.profiles.current().profile.id === id && window.__game.wardrobeMenu.owner === id, profile)).then(() => pc.waitForTimeout(500));
    const bought = async () => [sql('SELECT account, item FROM purchases ORDER BY rowid').map(r => r.account + ' ' + r.item).join(), JSON.parse(await pc.evaluate(() => localStorage.getItem('badminton.wardrobe.default'))).purchased.join()];
    for (const [name, item, next, profile] of [['sang B', 'shoes-c', B, 'jbam-2'], ['rồi đăng xuất', 'pants-c', null, 'default']]) {
      await open(pc, true); await pick(pc, click, item); await click(buyButton(pc)); await pc.locator('.jb-wardrobe dialog[open]').waitFor();
      const before = await bought(); await use(next, profile);
      const left = await pc.locator('.jb-wardrobe dialog[open]').count();
      if (left) { await click(pc.getByRole('button', { name: 'Xác nhận' })); await pc.waitForTimeout(800); }
      check(`đổi tài khoản khi đang xác nhận, ${name}: hộp đóng, không ai bị trừ`, !left && (await bought()).join() === before.join(), [left, before, await bought()]);
    }
    // Món đầu của ô vừa ngừng bán.
    await use(B, 'jbam-2'); await open(pc, true);
    const retire = on => pc.evaluate(async on => { const { wardrobeItems } = await import('/badminton/src/wardrobe/WardrobeCatalog.ts'), item = wardrobeItems.find(i => i.id === 'shirt-preview'); if (on) item.retired = true; else delete item.retired; }, on);
    await retire(true); await click(pc.locator('.jb-fit-tabs [data-slot=shirt]'));
    check('ô có món ngừng bán: cửa hàng chọn món còn bán', await pc.evaluate(() => window.__game.wardrobeMenu.selected.id) === 'shirt-c' && !await pc.locator('[data-item=shirt-preview]').count(), await pc.evaluate(() => window.__game.wardrobeMenu.selected.id));
    await retire(false);
    for (const [name, p] of [['1280x720', pc], ['844x390', ph]]) { const noise = p.errors.filter(e => !e.includes('/badminton/api/wallet') && !e.includes('/api/')); check(`${name}: không lỗi trang`, !noise.length, noise); }
  });
} catch (error) { wrong.push(String(error)); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); }
finally { if (server.exitCode === null) await halt(); api.close(); await rm(dir, { recursive: true }); }
console.log(JSON.stringify(report, null, 1));
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }
