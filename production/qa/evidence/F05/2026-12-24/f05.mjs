// Chạy từ gốc repo sau `npm run build:server`; PLAYWRIGHT_CORE, CHROME_ARGS, PORT và SERVER_DIR như README.
// Hai trình duyệt của một tài khoản, máy chủ trận thật và API Jbam giả. Cảm ứng là giả lập của Chrome.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const out = name => ({ path: path.join(process.env.OUT ?? 'production/qa/evidence/F05/2026-12-24', name), type: 'jpeg', quality: 82 });
const API = 5791, MATCH = 5792, dir = await mkdtemp(path.join(tmpdir(), 'f05-')), file = path.join(dir, 'game.db'), report = {}, wrong = ['chưa chạy hết kịch bản'];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;

const now = Date.now() / 1000 | 0, token = ['e30', Buffer.from(JSON.stringify({ sub: 1, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.'), user = { id: 1, name: 'Nguyễn Ánh', email: 'a@test' }, saved = { version: 0, data: null };
const api = http(async (q, r) => {
  let text = ''; for await (const part of q) text += part;
  const send = (status, data) => { r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: status < 400, message: '', data })); };
  if (q.url === '/api/login') return send(200, { access_token: token, user });
  if (q.headers.authorization !== 'Bearer ' + token) return send(401, null);
  if (q.url === '/api/me/game-progress') { if (q.method === 'PUT') { saved.version++; saved.data = JSON.parse(text).data; return send(200, { version: saved.version }); } return send(200, saved); }
  send(200, q.url.startsWith('/api/me') ? user : []);
}).listen(API, '127.0.0.1');
let logs = '';
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(process.env.SERVER_DIR ?? 'dist-server', 'main.js')], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: file }, stdio: ['ignore', 'pipe', 'inherit'] });
server.stdout.on('data', d => { logs += d; });
for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
const sql = (text, ...values) => { const db = new DatabaseSync(file); try { return db.prepare(text).all(...values).map(row => ({ ...row })); } finally { db.close(); } };
const ledger = () => sql('SELECT source, coins FROM ledger ORDER BY id').map(r => r.source.split(':')[0] + ' ' + r.coins);

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const click = l => l.click(), tap = l => l.tap();
const signIn = async (p, press, from = p.locator('.jb-login')) => {
  await press(from);
  const drawer = p.locator('.jb-community-drawer:not([hidden])');
  await drawer.locator('input[type=email]').fill('a@test'); await drawer.locator('input[type=password]').fill('secret-1');
  await p.keyboard.press('Enter'); await p.waitForFunction(() => window.__game.profiles.onAccount);
  await p.evaluate(() => { const g = window.__game; g.menu.social.close(); g.show('main'); });
};
const wardrobe = async (p, shop) => { await p.evaluate(shop => { const g = window.__game; g.wardrobeMenu.shop = shop; g.sectionBack = 'main'; g.show('wardrobe'); }, shop); await p.waitForFunction(() => document.querySelector('.jb-wardrobe').dataset.ready === 'true', null, { timeout: 30000 }); await p.waitForTimeout(300); };
const pick = async (p, press, item) => { await press(p.locator(`.jb-fit-tabs [data-slot=${item.split('-')[0]}]`)); await press(p.locator(`.jb-fit-choices [data-item=${item}]`)); };
/** Thứ đang thật sự có trên mẫu 3D hoặc sân của khung thử đồ, sảnh hay trận. */
const shown = (p, where) => p.evaluate(where => {
  const g = window.__game, viewer = where === 'lobby' ? g.menu.viewer : g.wardrobeMenu.viewer, look = where === 'match' ? g.wardrobeLook.look : viewer.look;
  const dyed = slot => look.parts[slot].map(part => [...part.variants].find(([, v]) => v.geometry === part.mesh.geometry)?.[0] ?? null)[0];
  return { wristband: dyed('wristband'), socks: dyed('socks'), headband: look.band?.parent?.name ?? null, fx: where === 'match' ? null : viewer.fxShown };
}, where);
/** Nút bị che, ra ngoài màn hình, hoặc chữ bị cắt. */
const covered = (p, area) => p.evaluate(area => [...document.querySelectorAll(`${area} button, ${area} summary`)].filter(b => b.offsetParent && !b.closest('.jb-fit-choices')).flatMap(b => {
  b.scrollIntoView({ block: 'nearest' });
  const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const bad = r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1 || !(top === b || b.contains(top)) ? 'che' : b.scrollWidth > b.clientWidth + 1 ? 'cắt chữ' : '';
  return bad ? [bad + ': ' + (b.textContent || b.ariaLabel)] : [];
}), area);
const hub = async (p, id) => { await p.evaluate(id => { const g = window.__game; g.show('hub'); g.hub.show(id); }, id); await p.waitForFunction(() => document.querySelector('.jb-hub-body h2'), null, { timeout: 15000 }); };
const row = (p, text) => p.locator('.jb-hub-body li', { hasText: text });
/** Hàng nhãn của kho đồ: chiều cao và cỡ chữ nhỏ nhất, số hàng, và nhãn đang chọn có nằm trọn trong khung không. */
const tabs = p => p.evaluate(() => {
  const row = document.querySelector('.jb-fit-tabs'), all = [...row.children], box = b => b.getBoundingClientRect(), frame = box(row), chosen = box(row.querySelector('[aria-pressed=true]'));
  return { height: Math.min(...all.map(b => box(b).height)), text: Math.min(...all.map(b => parseFloat(getComputedStyle(b).fontSize))), rows: new Set(all.map(b => Math.round(box(b).top))).size,
    inView: chosen.left >= frame.left - 1 && chosen.right <= frame.right + 1 && chosen.top >= frame.top - 1 && chosen.bottom <= frame.bottom + 1, chosen: row.querySelector('[aria-pressed=true]').textContent, focus: document.activeElement.textContent };
});
const good = t => t.height >= 40 && t.text >= 13 && t.rows === 1 && t.inView;
/** Vào khu online bằng một nút của sảnh; trả về tiêu đề đầu tiên hoặc câu mời đăng nhập. */
const enter = async (p, press, name) => {
  await p.evaluate(() => window.__game.show('main'));
  const entry = p.locator('.jb-home .jb-tools').getByRole('button', { name });
  if (!await entry.count() || await entry.isDisabled()) return name + ' không bấm được';
  await press(entry); await p.waitForSelector('.jb-hub-body :is(h2, .jb-primary)', { timeout: 5000 }).catch(() => {});
  return p.evaluate(() => (document.querySelector('.jb-hub-body :is(h2, .jb-online-message p)') ?? document.querySelector('dialog[open]'))?.textContent ?? null);
};
const FOUR = [['wristband-b', 'Băng tay Đỏ', 300], ['headband-b', 'Băng đầu Đỏ', 400], ['socks-c', 'Tất Xanh Lá', 350], ['trail-c', 'Vệt Hoàng Hôn', 900]], SUM = FOUR.reduce((n, [, , price]) => n + price, 0);

try {
  await withGame(async launch => {
    const pc = await launch(desktop), ph = await launch(phone);
    // Sảnh: chưa đăng nhập thì thư và sự kiện dẫn tới lời mời đăng nhập của khu online, đăng nhập xong vào đúng mục.
    await ph.evaluate(() => window.__game.show('main')); await ph.waitForFunction(() => window.__game.menu.viewer?.look, null, { timeout: 30000 }); await ph.waitForTimeout(700); await ph.screenshot(out('sanh-844x390.jpg'));
    check('844x390: sảnh không có nút bị che hay cắt chữ', !(await covered(ph, '.jb-home')).length, await covered(ph, '.jb-home'));
    for (const name of ['Sự kiện', 'Hộp thư']) { const seen = await enter(ph, tap, name); check(`sảnh, chưa đăng nhập: ${name} dẫn tới lời mời đăng nhập`, seen?.startsWith('Đăng nhập Jbam'), seen); }
    const invite = ph.locator('.jb-hub-body').getByRole('button', { name: 'Đăng nhập' });
    if (await invite.count()) {
      await tap(invite); const drawer = ph.locator('.jb-community-drawer:not([hidden])');
      await drawer.locator('input[type=email]').fill('a@test'); await drawer.locator('input[type=password]').fill('secret-1'); await ph.keyboard.press('Enter');
      await ph.waitForSelector('.jb-hub-body h2'); check('sảnh: đăng nhập từ đó thì vào thẳng hộp thư', await ph.locator('.jb-hub-body h2').first().innerText() === 'Hộp thư', await ph.locator('.jb-hub-body').innerText());
      await ph.evaluate(() => { const g = window.__game; g.menu.social.close(); g.show('main'); });
    } else await signIn(ph, tap);
    await signIn(pc, click); await pc.waitForTimeout(500);
    for (const name of ['Hộp thư', 'Sự kiện']) {
      const seen = await enter(pc, async l => { await l.focus(); await pc.keyboard.press('Enter'); }, name); check(`sảnh, đã đăng nhập: ${name} mở đúng mục bằng bàn phím`, seen === name, seen);
      await pc.keyboard.press('Escape'); const back = await pc.evaluate(() => [window.__game.view, document.activeElement.ariaLabel]); check(`sảnh: Esc từ ${name} trả tiêu điểm về nút đã bấm`, back.join() === 'main,' + name, back);
    }

    // F05-01. Xu do bài thử ghi thẳng vào sổ; giá là giá thử của danh mục thật.
    sql("INSERT INTO ledger (account, source, coins, xp, at) VALUES (1, 'test:start', ?, 0, 0)", SUM);
    await wardrobe(pc, true); await pc.waitForFunction(sum => window.__game.wardrobeMenu.access.coins === sum, SUM);
    for (const [item, name, price] of FOUR) {
      await pick(pc, click, item); await pc.waitForTimeout(item.startsWith('trail') ? 900 : 150);
      const seen = await shown(pc, 'fitting'), slot = item.split('-')[0];
      check(`F05-01 xem trước ${name}`, slot === 'trail' ? seen.fx === item : slot === 'headband' ? seen.headband === 'pivot_head' : seen[slot] === item, seen);
      if (slot === 'trail') await pc.screenshot(out('cua-hang-vet-cau-1280x720.jpg'));
      await click(pc.locator('.jb-checkout .jb-primary')); const asked = await pc.locator('.jb-wardrobe dialog[open] p').innerText();
      check(`F05-01 hộp xác nhận ghi đúng ${name} và giá`, asked.includes(name) && asked.includes(price + ' xu'), asked);
      await click(pc.locator('.jb-wardrobe dialog[open]').getByRole('button', { name: 'Hủy' }));
    }
    check('F05-01 hủy cả bốn lần: ví nguyên, chưa sở hữu món nào', ledger().join() === 'test ' + SUM && !sql('SELECT * FROM purchases').length, ledger());
    for (const [item] of FOUR) {
      await pick(pc, click, item); await click(pc.locator('.jb-checkout .jb-primary')); await click(pc.getByRole('button', { name: 'Xác nhận' }));
      await pc.waitForFunction(item => window.__game.wardrobeMenu.access.purchased.includes(item), item);
    }
    check('F05-01 mua đủ bốn món: ví 0, mỗi món một giao dịch', ledger().slice(1).join() === FOUR.map(([, , price]) => 'purchase -' + price).join() && await pc.evaluate(() => window.__game.wardrobeMenu.access.coins) === 0, ledger());
    await wardrobe(pc, false); for (const [item] of FOUR) await pick(pc, click, item);
    await click(pc.locator('[data-action=apply]')); await pc.waitForFunction(() => window.__game.wardrobeMenu.access.equipped.trail === 'trail-c');
    await pc.screenshot(out('trang-bi-1280x720.jpg'));
    await pc.evaluate(() => window.__game.show('main')); await pc.waitForFunction(() => window.__game.menu.viewer?.look); await pc.waitForTimeout(700);
    await pc.screenshot(out('sanh-deo-phu-kien-1280x720.jpg'));
    const lobby = await shown(pc, 'lobby');
    check('F05-01 sảnh hiện đủ băng tay, băng đầu, tất và vệt cầu', lobby.wristband === 'wristband-b' && lobby.socks === 'socks-c' && lobby.headband === 'pivot_head' && lobby.fx === 'trail-c', lobby);
    await pc.setViewportSize({ width: 420, height: 800 }); await pc.waitForTimeout(400); if (process.env.OUT) await pc.screenshot(out('sanh-doc-420x800.jpg'));
    { const hidden = (await covered(pc, '.jb-home .jb-header')).filter(b => b.startsWith('che')); check('cửa sổ dọc 420x800: đầu sảnh không có nút bị che', !hidden.length, hidden); } await pc.setViewportSize({ width: 1280, height: 720 }); await pc.waitForTimeout(400);
    await wardrobe(ph, true); { const t = await tabs(ph); check('844x390: nhãn cửa hàng một hàng, cao từ 40 px, chữ từ 13 px', good(t), t); }
    await pick(ph, tap, 'celebration-b'); await ph.waitForTimeout(500); await ph.screenshot(out('cua-hang-844x390.jpg'));
    { const t = await tabs(ph); check('844x390: nhãn cuối của cửa hàng nằm trong khung sau khi chọn', good(t) && t.chosen === 'Ăn mừng', t); }
    check('844x390: cửa hàng không có nút bị che hay cắt chữ', !(await covered(ph, '.jb-wardrobe')).length, await covered(ph, '.jb-wardrobe'));
    await wardrobe(ph, false); await ph.waitForTimeout(200);
    { const t = await tabs(ph); check('844x390: nhãn trang bị một hàng, cao từ 40 px, chữ từ 13 px, nhãn đang chọn trong khung', good(t) && t.chosen === 'Áo', t); }
    // Bàn phím: đi hết hàng nhãn rồi chọn nhãn cuối.
    await ph.locator('.jb-fit-tabs button').first().focus(); for (let n = await ph.locator('.jb-fit-tabs button').count(); n > 1; n--) await ph.keyboard.press('Tab');
    await ph.keyboard.press('Enter'); { const t = await tabs(ph); check('844x390: bàn phím tới được nhãn cuối, nhãn ấy trong khung và giữ tiêu điểm', good(t) && t.chosen === 'Ăn mừng' && t.focus === t.chosen, t); }
    await ph.screenshot(out('trang-bi-844x390.jpg'));
    check('844x390: trang bị không có nút bị che hay cắt chữ', !(await covered(ph, '.jb-wardrobe')).length, await covered(ph, '.jb-wardrobe'));
    { await wardrobe(pc, false); const t = await tabs(pc); check('1280x720: nhãn trang bị một hàng, cao từ 40 px, chữ từ 13 px', good(t), t); if (process.env.OUT) await pc.screenshot(out('nhan-1280x720.jpg')); }
    check('1280x720: trang bị không có nút bị che hay cắt chữ', (await wardrobe(pc, false), !(await covered(pc, '.jb-wardrobe')).length), await covered(pc, '.jb-wardrobe'));

    // Trận thật với máy, vợt và áo cũng đổi; cú đập và điểm số trong ảnh do bài thử gọi, để chụp đúng lúc.
    sql("UPDATE wardrobes SET outfit = json_set(outfit, '$.smash', 'smash-b', '$.celebration', 'celebration-b') WHERE account = 1");
    for (const item of ['smash-b', 'celebration-b']) sql('INSERT INTO purchases (ticket, account, item, price, at) VALUES (?, 1, ?, 0, 0)', 'test:' + item, item);
    await pc.evaluate(() => window.__game.enter({ kind: 'match', difficulty: 'normal', points: 11 }, false));
    await pc.waitForFunction(() => window.__game.view === 'play' && window.__game.outfitFx.outfit?.smash === 'smash-b', null, { timeout: 30000 }); await pc.waitForTimeout(500);
    const match = await shown(pc, 'match'); check('trận: vẫn đeo đủ phụ kiện', match.wristband === 'wristband-b' && match.socks === 'socks-c' && match.headband === 'pivot_head', match);
    const staged = kind => pc.evaluate(kind => {
      const g = window.__game, at = g.figure.near.root.position.clone(); g.loop.stop(); g.particles.update(9); g.trail.clear();
      if (kind === 'point') { g.celebrate({ near: 3, far: 0 }, 'near'); g.celebrate({ near: 4, far: 0 }, 'near'); g.particles.update(.05); for (let n = 0; n < 24; n++) g.particles.update(1 / 60); }
      else {
        const from = at.clone(); from.x += .7; from.y = 1.75; from.z -= .3; g.outfitFx.hit({ pos: from, shot: 'jumpSmash' });
        for (let n = 0; n < 18; n++) { from.z -= .1; from.x -= .13; from.y += .035; g.trail.update(from, true); } g.shuttle.state.pos.copy(from); g.shuttleView.sync(1); g.particles.update(1 / 60); for (let n = 0; n < 5; n++) g.particles.update(1 / 60);
      }
      g.renderer.render(g.scene, g.camera);
    }, kind).then(() => pc.screenshot(out(kind === 'point' ? 'an-mung-1280x720.jpg' : 'dap-va-vet-cau-1280x720.jpg')));
    await staged('smash'); await staged('point'); await pc.evaluate(() => { window.__game.loop.start(); window.__game.show('main'); });

    // F05-02 và F05-03: số trận do bài thử ghi thẳng vào sổ đếm của máy chủ; luật đếm có bài kiểm thử riêng.
    const day = new Date(), monday = new Date(day - (day.getUTCDay() + 6) % 7 * 864e5), named = d => d.toISOString().slice(0, 10), yesterday = named(new Date(day - 864e5));
    for (const [every, period, goal, count] of [['day', named(day), 'win', 1], ['day', yesterday, 'win', 1], ['week', named(monday), 'win', 3], ['day', named(day), 'play', 2]]) sql('INSERT INTO quest_counts (account, every, period, goal, count) VALUES (1, ?, ?, ?, ?)', every, period, goal, count);
    sql("INSERT INTO mails (account, key, title, text, coins, xp, item, sent_at, until) VALUES (1, 'season:S1', 'Thưởng mùa S1', 'Bạn đứng đầu bảng xếp hạng mùa S1. Chúc mừng!', 100, 0, NULL, ?, ?)", Date.now(), Date.now() + 30 * 864e5);
    sql("INSERT INTO mails (account, key, title, text, coins, xp, item, sent_at, until) VALUES (1, 'news', 'Chào mừng đến khu online', 'Đấu trận online để làm nhiệm vụ hằng ngày.', 0, 0, NULL, ?, ?)", Date.now() - 1000, Date.now() + 30 * 864e5);
    const soon = Date.now() + 25_000;
    for (const [id, title, starts, ends] of [['gio-vang', 'Giờ vàng', soon, soon + 6000], ['cuoi-tuan', 'Cuối tuần rộn ràng', Date.now() + 2 * 864e5, Date.now() + 3 * 864e5]]) sql('INSERT INTO events (id, title, text, starts, ends, coins) VALUES (?, ?, ?, ?, ?, 20)', id, title, 'Tham gia để nhận quà.', starts, ends);
    // Đồng hồ của máy tính chạy nhanh bảy ngày.
    await pc.evaluate(() => { const real = Date.now; Date.now = () => real() + 7 * 864e5; });
    await hub(pc, 'quests'); await hub(ph, 'quests');
    const texts = p => p.locator('.jb-hub-body').innerText(), body = await texts(pc);
    check('F05-02 đồng hồ máy lệch 7 ngày: vẫn là kỳ của máy chủ, có giờ làm mới', /1\/1/.test(body) && /3\/3/.test(body) && (body.match(/Làm mới lúc \d\d:\d\d/g) ?? []).length === 2, body);
    const local = await pc.evaluate(at => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at), Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1));
    check('F05-02 giờ làm mới là 00:00 UTC theo giờ của máy', body.includes('Làm mới lúc ' + local), [local, body]);
    check('thưởng hôm qua còn nhận được, có hạn', body.includes('Còn nhận được') && body.includes('nhận trước'), body);
    await pc.screenshot(out('nhiem-vu-1280x720.jpg')); await ph.screenshot(out('nhiem-vu-844x390.jpg'));
    check('844x390: nhiệm vụ không có nút bị che hay cắt chữ', !(await covered(ph, '.jb-hub')).length, await covered(ph, '.jb-hub'));
    check('F05-04 trước giờ mở không có nút tham gia', await row(ph, 'Giờ vàng').getByRole('button').count() === 0);
    const before = ledger().length, win = p => row(p, 'Thắng 1 trận').last().getByRole('button', { name: 'Nhận' }), week = p => row(p, 'Thắng 3 trận').getByRole('button', { name: 'Nhận' });
    await Promise.all([click(win(pc)), tap(win(ph))]); await pc.waitForTimeout(500);
    check('nhận xong tiêu điểm còn trong hàng vừa bấm', await pc.evaluate(() => document.activeElement.closest('li')?.textContent.includes('Thắng 1 trận')), await pc.evaluate(() => document.activeElement.outerHTML.slice(0, 200)));
    await Promise.all([week(pc).focus().then(() => pc.keyboard.press('Enter')), tap(week(ph))]); await pc.waitForTimeout(500);
    for (const [name, p] of [['máy tính', pc], ['điện thoại', ph]]) check(`F05-03 ${name}: hai nhiệm vụ đều hiện đã nhận`, (await row(p, 'Thắng 1 trận').last().innerText()).includes('Đã nhận') && (await row(p, 'Thắng 3 trận').innerText()).includes('Đã nhận'), await texts(p));
    await ph.waitForFunction(() => [...document.querySelectorAll('.jb-hub-body li')].some(l => l.textContent.includes('Giờ vàng') && l.querySelector('button')), null, { timeout: 40000 });
    check('F05-04 nút tham gia tự hiện khi đến giờ, không trước', Date.now() >= soon, Date.now() - soon);
    await row(ph, 'Giờ vàng').scrollIntoViewIfNeeded(); await ph.screenshot(out('su-kien-dang-mo-844x390.jpg'));
    await tap(row(ph, 'Giờ vàng').getByRole('button')); await ph.waitForTimeout(400);
    check('F05-04 tham gia một lần, có quà', (await row(ph, 'Giờ vàng').innerText()).includes('Đã tham gia') && ledger().filter(l => l === 'event 20').length === 1, ledger());
    await pc.waitForFunction(() => [...document.querySelectorAll('.jb-hub-body li')].some(l => l.textContent.includes('Giờ vàng') && l.textContent.includes('Đã tham gia')), null, { timeout: 20000 });
    check('F05-04 máy kia tự tải lại khi hết giờ và thấy đã tham gia', true);

    await hub(pc, 'mail'); await hub(ph, 'mail');
    check('hộp thư đếm thư chưa đọc', (await texts(ph)).includes('2 thư chưa đọc'), await texts(ph));
    for (const [p, press] of [[pc, async l => { await l.focus(); await pc.keyboard.press('Enter'); }], [ph, tap]]) await press(row(p, 'Thưởng mùa S1').locator('summary'));
    await pc.waitForTimeout(400); await ph.screenshot(out('hop-thu-844x390.jpg'));
    check('844x390: hộp thư không có nút bị che hay cắt chữ', !(await covered(ph, '.jb-hub')).length, await covered(ph, '.jb-hub'));
    await Promise.all([click(pc.getByRole('button', { name: 'Nhận quà' })), tap(ph.getByRole('button', { name: 'Nhận quà' }))]); await pc.waitForTimeout(600);
    const added = sql('SELECT source, coins FROM ledger ORDER BY id').slice(before).filter(r => !r.source.startsWith('event')).map(r => r.source.split(':')[0] + ' ' + r.coins).sort().join();
    check('F05-03 hai máy cùng nhận: đúng ba dòng 10, 30 và 100', added === 'mail 100,quest 10,quest 30', added);
    for (const [name, p] of [['máy tính', pc], ['điện thoại', ph]]) check(`F05-03 ${name}: thư hiện đã nhận, không còn nút`, (await texts(p)).includes('Đã nhận') && await p.getByRole('button', { name: 'Nhận quà' }).count() === 0, await texts(p));
    await ph.evaluate(() => window.__game.social.session.logout()); await ph.waitForFunction(() => !window.__game.profiles.onAccount); await ph.evaluate(() => window.__game.show('main'));
    await signIn(ph, tap); await hub(ph, 'mail');
    check('F05-03 đăng nhập lại: thư vẫn là đã nhận', (await row(ph, 'Thưởng mùa S1').innerText()).includes('Đã nhận') && await ph.getByRole('button', { name: 'Nhận quà' }).count() === 0, await texts(ph));
    sql("INSERT INTO mails (account, key, title, text, coins, xp, item, sent_at, until) VALUES (1, 'cup', 'Quà cúp', 'Cảm ơn bạn đã tham gia.', 0, 0, 'headband-b', ?, ?)", Date.now(), Date.now() + 864e5);
    await hub(ph, 'mail'); await tap(row(ph, 'Quà cúp').locator('summary')); const had = 'Bạn đã có Băng đầu Đỏ từ trước nên không nhận thêm món này.', told = (await row(ph, 'Quà cúp').innerText()).includes(had);
    await tap(ph.getByRole('button', { name: 'Nhận quà' })); await ph.waitForTimeout(500); const said = await ph.locator('.jb-hub .jb-online-notice').innerText();
    check('quà là món đã có: thư nói trước khi nhận, và không báo là đã nhận món đó', told && said === had, [told, said]);

    await ph.evaluate(() => window.__game.show('main')); await ph.evaluate(() => window.__game.openSettings()); await tap(ph.locator('.jb-config-panel nav button', { hasText: 'Hình ảnh' }));
    await ph.locator('[data-key=fxCelebration]').scrollIntoViewIfNeeded(); await tap(ph.locator('[data-key=fxCelebration]')); await ph.screenshot(out('cai-dat-844x390.jpg'));
    check('cài đặt tắt được từng hiệu ứng', await ph.evaluate(() => { const s = window.__game.outfitFx.shown; return s.trail && s.smash && !s.celebration; }));
    for (const [name, p] of [['máy tính', pc], ['điện thoại', ph]]) check(`${name}: không có lỗi trang hay trả lời hỏng ngoài dự kiến`, !p.errors.filter(e => !e.startsWith('409 ')).length, p.errors);
    wrong.shift();
  });
} finally {
  server.kill('SIGTERM'); api.close(); await rm(dir, { recursive: true });
  console.log(JSON.stringify(report, null, 1)); console.log(wrong.length ? 'HỎNG: ' + wrong.join('; ') : 'TẤT CẢ ĐẠT');
}
process.exit(wrong.length ? 1 : 0);
