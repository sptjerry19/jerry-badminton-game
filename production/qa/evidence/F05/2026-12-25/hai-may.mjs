// F05-01 (phần mua), F05-02, F05-03, F05-04: cùng tài khoản trên máy tính và điện thoại giả lập ở UTC+7, Jbam thật trên MySQL, đồng hồ máy chủ do lượt chạy đặt.
// PLAYWRIGHT_CORE=<index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/F05/2026-12-25/hai-may.mjs <backend> [01] [02] [03] [04]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import { jbamFixture } from '../../../../../scripts/jbam-fixture.mjs';
import { jbamStack } from '../../../../../scripts/jbam-stack.mjs';
import { closeAll, device, header, kept, PC, PHONE, press, reload, shot, until } from '../../F04/2026-12-25/may.mjs';

const [backend, ...picked] = process.argv.slice(2);
const t0 = Date.now(), say = text => console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s  ${text}`), wait = ms => new Promise(done => setTimeout(done, ms));
const PRICES = { 'wristband-a': 10, 'headband-a': 20, 'socks-a': 30, 'trail-a': 40 }, SLOTS = ['wristband', 'headband', 'socks', 'trail'];
const event = (id, title, opens_at, closes_at) => ({ id, title, text: 'Sự kiện thử của lượt kiểm tra.', opens_at, closes_at });
const economy = opening_coins => ({ badminton_economy: { opening_coins, catalogue: { items: Object.fromEntries(Object.entries(PRICES).map(([id, price]) => [id, { price }])) },
  quests: { daily: { coins: 10 }, weekly: { coins: 30 } }, events: [event('cu', 'Giao hữu đã qua', '2026-12-20T02:00:00Z', '2026-12-21T02:00:00Z'), event('thu', 'Giao hữu thứ Bảy', '2026-12-26T09:00:00Z', '2026-12-26T10:00:00Z')] } });
const fixture = await jbamFixture(backend); await fixture.config(economy(100));
const stack = await jbamStack({ backend, env: fixture.env, users: ['An', 'Binh', 'Chi'] }).catch(async error => { await fixture.dispose(); throw error; });
const { users, call, query } = stack, { An, Binh, Chi } = users;
/** Đặt giờ máy chủ. Vé đăng nhập cũ có thể hết hạn khi giờ nhảy, nên lấy vé mới. */
const at = async time => { await fixture.at(time); for (const user of Object.values(users)) user.token = (await call('POST', '/login', { email: user.email, password: user.password })).body.data.access_token; };
const state = async user => (await call('GET', '/badminton/economy', null, user)).body.data;
const ledger = user => query(`select source, amount, balance from badminton_ledger where user_id = ${user.id} order by id`);
/** Một trận đã xong, ký như máy chủ trận ký. */
const win = async (winner, loser) => {
  const body = JSON.stringify({ match: randomUUID(), end: 'score', winner: winner.id, gone: null, seconds: 300, endedAt: fixture.now().toISOString(), players: [{ id: winner.id }, { id: loser.id }] });
  const answer = await fetch(`${stack.api}/badminton/match-reports`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-badminton-signature': createHmac('sha256', 'jbam-stack-server-key').update(body).digest('hex') } });
  assert.equal(answer.status, 200);
};
// Bốn phụ kiện do nhánh close/looks vẽ. Khi danh mục ở đây chưa có, trình duyệt nhận danh mục của nhánh đó; phần còn lại của game giữ nguyên.
const own = await readFile('src/wardrobe/WardrobeCatalog.ts', 'utf8'), borrowed = !own.includes('wristband-a');
const catalogue = borrowed && (await transformWithOxc(execFileSync('git', ['show', 'close/looks:src/wardrobe/WardrobeCatalog.ts'], { encoding: 'utf8' }), 'WardrobeCatalog.ts')).code;
const looks = context => catalogue && context.route(/WardrobeCatalog\.ts/, route => route.fulfill({ contentType: 'text/javascript', body: catalogue }));
/** Mở lại trang với vé mới: Jbam không đổi vé đã hết hạn (quá 60 phút), mà ở đây giờ máy chủ nhảy hàng giờ. */
const reopen = async (page, user) => { await page.evaluate(token => localStorage.setItem('bm_token', token), user.token); await reload(page); };
let pages = []; const open = async (kind, user, before) => { const page = await device(stack.url, kind, user, before); pages.push(page); return page; };
const tab = (page, id) => press(page, `.jb-rewards [data-key=tab-${id}]`), row = (page, id) => page.locator(`.jb-rewards [data-row="${id}"]`);
const text = async (page, id) => (await row(page, id).innerText()).replace(/\s*\n+\s*/g, ' | '), leave = page => press(page, '.jb-home dialog[open]>button');
const signOut = async page => { await press(page, '.jb-profile'); await press(page, page.getByRole('button', { name: 'Đăng xuất' })); await press(page, page.getByRole('button', { name: 'Đăng xuất' })); await page.locator('.jb-login').filter({ visible: true }).waitFor(); };
const signIn = async (page, user) => { const form = page.locator('.jb-account-form'); if (!await form.isVisible()) await press(page, '.jb-login'); await form.locator('input').nth(0).fill(user.email); await form.locator('input').nth(1).fill(user.password); await press(page, form.locator('.jb-primary')); await page.locator('.jb-account-who').waitFor(); await press(page, '.jb-social-drawer:not([hidden]) .jb-community-heading>button:last-child'); };
let failed = 0;
const part = async (id, run) => {
  if (picked.length && !picked.includes(id)) return;
  try { await run(); assert.deepEqual(pages.flatMap(page => page.problems), [], 'lỗi trang'); }
  catch (error) { failed++; console.log(`HỎNG F05-${id}`, error.stack.slice(0, 1500)); await Promise.all(pages.map((page, n) => shot(page, `hong-${id}-${n}`).catch(() => {}))); console.log(pages.flatMap(page => page.problems)); }
  await Promise.all(pages.map(page => page.context().close())); pages = [];
};
try {
  await part('01', async () => {
    const pc = await open(PC, An, looks), phone = await open(PHONE, An, looks), about = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.jb-fit-choices button')].map(b => [b.dataset.item, b.innerText.replace(/\s*\n+\s*/g, ' | ')])));
    for (const page of [pc, phone]) {
      await header(page, 'Cửa hàng'); const seen = [];
      for (const [i, slot] of SLOTS.entries()) {
        const id = slot + '-a', price = String(PRICES[id]);
        await press(page, `.jb-wardrobe [data-slot=${slot}]`); const tile = (await about(page))[id]; assert.ok(tile.endsWith(`| ${price}`), tile);
        assert.match(await page.locator('.jb-checkout .jb-primary').innerText(), new RegExp(`Mua\\s+${price}$`, 'i'));
        await press(page, '.jb-checkout .jb-primary'); const question = await page.locator('.jb-wardrobe dialog[open] p').innerText();
        assert.equal(question, `Mua ${tile.split(' | ')[0]} với ${price} xu trong game?`); seen.push(question);
        if (i === 2) await shot(page, page === pc ? 'f05-01-hoi-may-tinh' : 'f05-02-hoi-dien-thoai');
        await press(page, 'dialog[open] button:has-text("Hủy")');
      }
      const now = await state(An); assert.deepEqual([now.balance, now.items, (await ledger(An)).length], [100, [], 1]);
      say(`F05-01 bước 1 ${page === pc ? 'máy tính' : 'điện thoại'}: ${seen.join(' ')} Hủy cả bốn: ví 100, kho trống, sổ 1 dòng`);
    }
    for (const slot of SLOTS) { await press(phone, `.jb-wardrobe [data-slot=${slot}]`); await press(phone, '.jb-checkout .jb-primary'); await press(phone, 'dialog[open] button:has-text("Xác nhận")'); await until('mua ' + slot, async () => (await phone.locator('.jb-fit-status').innerText()).startsWith('Đã mua')); }
    await shot(phone, 'f05-03-mua-du-dien-thoai'); await press(phone, '.jb-wardrobe .jb-return'); await header(phone, 'Trang bị'); await phone.locator('.jb-wardrobe[data-ready=true]').waitFor();
    for (const slot of SLOTS) { await press(phone, `.jb-wardrobe [data-slot=${slot}]`); await press(phone, `.jb-wardrobe [data-item=${slot}-a]`); }
    await press(phone, '[data-action=apply]'); await shot(phone, 'f05-04-mac-dien-thoai');
    await until('đồ mặc tới máy chủ', async () => (await state(An)).outfit?.trail === 'trail-a');
    const now = await state(An), lines = await ledger(An), sold = lines.filter(line => line.amount < 0).map(line => Number(line.amount));
    assert.deepEqual([now.balance, now.items.toSorted(), sold], [0, Object.keys(PRICES).toSorted(), [-10, -20, -30, -40]]);
    await press(pc, '.jb-wardrobe .jb-return'); await reload(pc); assert.deepEqual(SLOTS.map(slot => slot + '-a'), await kept(pc, An).then(({ equipped }) => SLOTS.map(slot => equipped[slot]))); await shot(pc, 'f05-05-mac-may-tinh');
    // Bỏ một món.
    await header(pc, 'Trang bị'); await pc.locator('.jb-wardrobe[data-ready=true]').waitFor(); await press(pc, '.jb-wardrobe [data-slot=trail]'); await shot(pc, 'f05-06-khong-dung'); await press(pc, '.jb-wardrobe [data-item=""]'); await press(pc, '[data-action=apply]');
    await until('bỏ vệt cầu', async () => { const { outfit } = await state(An); return !outfit.trail && outfit.socks; });
    say(`F05-01 bước 2: ví ${now.balance}, kho ${now.items}, giao dịch mua ${sold}; máy tính nhận đủ bốn món; bỏ vệt cầu bằng "Không dùng" được${borrowed ? ' (danh mục mượn từ close/looks, hình trên nhân vật chưa có ở nhánh này)' : ''}`);
  });
  await part('04', async () => {
    await at('2026-12-26T08:59:40Z');
    const pc = await open(PC, An), phone = await open(PHONE, Binh);
    for (const page of [pc, phone]) { await header(page, 'Sự kiện'); await tab(page, 'events'); await row(page, 'event-thu').waitFor(); }
    const join = page => row(page, 'event-thu').locator('button');
    const before = await text(phone, 'event-thu'); assert.match(before, /Sắp diễn ra · 16:00–17:00 26\/12\/2026/);
    await until('08:59:59', () => fixture.now() >= new Date('2026-12-26T08:59:59Z'), 60); assert.ok(await join(phone).isDisabled() && await join(pc).isDisabled()); await shot(phone, 'f05-07-chua-mo-dien-thoai');
    const opened = await Promise.all([pc, phone].map(async page => { while (await join(page).isDisabled()) await wait(20); return fixture.now(); }));
    for (const time of opened) assert.ok(time >= new Date('2026-12-26T09:00:00Z') && time < new Date('2026-12-26T09:00:01.500Z'), time.toISOString());
    say(`F05-04 bước 1: "${before}"; nút bật lúc ${opened.map(time => time.toISOString().slice(11, 23))} UTC, hai máy không tải lại trang`); await shot(pc, 'f05-08-dang-mo-may-tinh');
    await at('2026-12-26T09:59:48Z'); await Promise.all([reopen(pc, An), reopen(phone, Binh)]);
    for (const page of [pc, phone]) { await header(page, 'Sự kiện'); await tab(page, 'events'); await row(page, 'event-thu').waitFor(); }
    await until('09:59:59', () => fixture.now() >= new Date('2026-12-26T09:59:59Z'), 60); await press(pc, join(pc));
    await until('An đã tham gia', async () => await join(pc).innerText() === 'Đã tham gia'); const [entry] = await query(`select * from badminton_event_entries where user_id = ${An.id}`);
    await until('Bình thấy đã kết thúc', async () => (await text(phone, 'event-thu')).includes('Đã kết thúc')); assert.ok(await join(phone).isDisabled());
    const late = await call('POST', '/badminton/events/thu/join', {}, Binh); assert.deepEqual([late.status, late.body.errors.code], [409, ['event_over']]);
    assert.equal((await query('select user_id from badminton_event_entries')).length, 1); await shot(phone, 'f05-09-da-ket-thuc-dien-thoai');
    say(`F05-04 bước 2: An ghi danh (${JSON.stringify(entry)}); Bình thấy "${await text(phone, 'event-thu')}", gửi thẳng tới Jbam lúc ${fixture.now().toISOString().slice(11, 19)} bị từ chối event_over, không ghi danh`);
  });
  await part('02', async () => {
    await at('2026-12-26T23:59:00Z'); await win(An, Chi);
    const ahead = fixture.now() - Date.now() + 7 * 86_400_000, week = context => context.addInitScript(by => { const Real = Date; window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + by); } static now() { return Real.now() + by; } }; }, ahead);
    const pc = await open(PC, An, week), quests = async page => [await text(page, 'daily'), await text(page, 'weekly')];
    await signOut(pc); await signIn(pc, An); await header(pc, 'Sự kiện'); await tab(pc, 'quests'); await row(pc, 'daily').waitFor();
    const first = await quests(pc); await shot(pc, 'f05-10-nhiem-vu-may-tinh');
    say(`F05-02 bước 1: giờ máy ${await pc.evaluate(() => new Date().toISOString().slice(0, 16))}, giờ máy chủ ${fixture.now().toISOString().slice(0, 16)}: ${first.join(' || ')}`);
    assert.match(first[0], /Đã thắng 1\/1 · Làm mới lúc 07:00 27\/12\/2026/); assert.match(first[1], /Đã thắng 1\/3 · Làm mới lúc 07:00 28\/12\/2026/);
    const passes = async (midnight, daily, weekly) => {
      await until('qua mốc ' + midnight, () => fixture.now() >= new Date(midnight), 90);
      await until('bảng tự làm mới', async () => { const [d, w] = await quests(pc); return d.includes(daily) && w.includes(weekly); }, 12);
      say(`  máy chủ ${fixture.now().toISOString().slice(0, 19)}, bảng tự đổi: ${(await quests(pc)).map(t => t.split(' | ').find(part => part.startsWith('Đã thắng'))).join(' || ')}`);
    };
    await at('2026-12-26T23:59:45Z'); await reopen(pc, An); await header(pc, 'Sự kiện'); await tab(pc, 'quests'); await row(pc, 'daily').waitFor(); assert.match((await quests(pc))[0], /1\/1/);
    await passes('2026-12-27T00:00:00Z', 'Đã thắng 0/1 · Làm mới lúc 07:00 28/12/2026', 'Đã thắng 1/3 · Làm mới lúc 07:00 28/12/2026');
    await win(An, Chi); await reload(pc); await header(pc, 'Sự kiện'); await tab(pc, 'quests'); await row(pc, 'daily').waitFor(); const sunday = await quests(pc); assert.match(sunday[0], /1\/1/); assert.match(sunday[1], /2\/3/); say('  Chủ nhật thắng thêm một trận: 1/1 và 2/3, không bị làm mới lần nữa');
    await at('2026-12-27T23:59:45Z'); await reopen(pc, An); await header(pc, 'Sự kiện'); await tab(pc, 'quests'); await row(pc, 'daily').waitFor(); assert.match((await quests(pc))[1], /2\/3/);
    await passes('2026-12-28T00:00:00Z', 'Đã thắng 0/1 · Làm mới lúc 07:00 29/12/2026', 'Đã thắng 0/3 · Làm mới lúc 07:00 04/01/2027'); say('F05-02 bước 2: Chủ nhật 0/1 và 1/3, thứ Hai 0/1 và 0/3');
  });
  await part('03', async () => {
    await stack.mysql(['wallets', 'ledger', 'items', 'match_rewards', 'event_entries'].map(table => `delete from badminton_${table}`).join(';')); await fixture.config(economy(0)); await at('2026-12-30T05:00:00Z'); for (let i = 0; i < 3; i++) await win(Binh, Chi);
    // Thưởng trận không thuộc ca này: đưa ví về 0 như phần chuẩn bị yêu cầu.
    await state(Binh); await stack.mysql(`update badminton_wallets set balance = 0 where user_id = ${Binh.id}; delete from badminton_ledger where user_id = ${Binh.id} and source like 'match:%'`);
    await stack.artisan('badminton:mail', 'mua-thu', 'Quà mùa thử', 'Cảm ơn bạn đã chơi mùa thử.\nHẹn gặp lại ở mùa sau.', '100', `--user=${Binh.id}`);
    const pair = [await open(PC, Binh), await open(PHONE, Binh)], posts = []; for (const page of pair) page.on('request', r => { if (r.method() === 'POST' && /claim/.test(r.url())) posts.push(r.url().split('/badminton/').at(-1)); });
    await shot(pair[1], 'f05-11-huy-hieu-dien-thoai');
    for (const [list, id, key] of [['quests', 'daily', 'quest-daily'], ['quests', 'weekly', 'quest-weekly'], ['mails', 'mail-', 'mail-']]) {
      for (const page of pair) { if (!await page.locator('.jb-rewards').isVisible()) await header(page, list === 'mails' ? 'Hộp thư' : 'Sự kiện'); await tab(page, list); await page.locator(`.jb-rewards [data-key^="${key}"]`).first().waitFor(); }
      await Promise.all(pair.map(page => press(page, page.locator(`.jb-rewards [data-row^="${id}"] button`).first())));
      await until('cả hai máy đã nhận ' + id, async () => (await Promise.all(pair.map(page => page.locator(`.jb-rewards [data-row^="${id}"] button`).first().innerText()))).every(label => label === 'Đã nhận'));
      await shot(pair[list === 'mails' ? 1 : 0], list === 'mails' ? 'f05-13-thu-dien-thoai' : 'f05-12-da-nhan-may-tinh');
    }
    const lines = await ledger(Binh), money = () => Promise.all(pair.map(async page => (await page.locator('.jb-rewards-money').innerText()).trim()));
    await wait(5200); for (const page of pair) await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await until('140 trên hai máy', async () => (await money()).every(value => value === '140'));
    assert.equal(posts.length, 6); assert.deepEqual(lines.filter(line => Number(line.amount) > 0).map(line => [line.source.split(':')[0], Number(line.amount)]), [['quest', 10], ['quest', 30], ['mail', 100]]);
    say(`F05-03 bước 1: ${posts.length} yêu cầu nhận từ hai máy (${posts}); sổ ${lines.map(line => `${line.source} ${line.amount}`).join(', ')}; ví trên hai máy ${await money()}`);
    const [, phone] = pair; await leave(phone); await signOut(phone); await signIn(phone, Binh); await header(phone, 'Hộp thư'); await row(phone, 'mail-1').waitFor(); const letter = row(phone, 'mail-1').locator('button'); assert.deepEqual([await letter.innerText(), await letter.isDisabled()], ['Đã nhận', true]);
    await tab(phone, 'quests'); for (const id of ['daily', 'weekly']) assert.equal(await row(phone, id).locator('button').innerText(), 'Đã nhận'); assert.equal((await phone.locator('.jb-rewards-money').innerText()).trim(), '140'); assert.equal((await ledger(Binh)).length, lines.length);
    say('F05-03 bước 2: đăng nhập lại, thư và hai nhiệm vụ vẫn "Đã nhận", ví 140');
    // Màn dọc và khách, để nhìn bố cục.
    await leave(phone); await phone.setViewportSize({ width: 390, height: 844 }); await wait(800); await shot(phone, 'f05-14-doc-sanh'); await header(phone, 'Sự kiện'); await wait(300); await shot(phone, 'f05-15-doc-nhiem-vu');
    const guest = await open(PC, null); await header(guest, 'Hộp thư'); assert.match(await guest.locator('.jb-rewards-list').innerText(), /Đăng nhập Jbam để/); await shot(guest, 'f05-16-khach'); await press(guest, '.jb-rewards [data-key=sign-in]'); await guest.locator('.jb-account-form').waitFor();
  });
  const errors = Object.values(stack.logs).join('').match(/\.ERROR.*/g) ?? []; if (errors.length) { failed++; console.log(errors.slice(0, 3)); }
  console.log(failed ? 'HỎNG' : 'ĐẠT'); process.exitCode = failed ? 1 : 0;
} finally { await closeAll(); await stack.stop(); await fixture.dispose(); }
