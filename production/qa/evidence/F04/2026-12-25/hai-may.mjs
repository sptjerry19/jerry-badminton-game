// F04-04 và phần giao diện của F04-02, F04-03: cùng tài khoản trên máy tính và điện thoại giả lập, Jbam thật trên MySQL.
// PLAYWRIGHT_CORE=<index.mjs> OUT=<thư mục ảnh> node production/qa/evidence/F04/2026-12-25/hai-may.mjs <backend>
import assert from 'node:assert/strict';
import { jbamFixture } from '../../../../../scripts/jbam-fixture.mjs';
import { jbamStack } from '../../../../../scripts/jbam-stack.mjs';
import { closeAll, device, drawn, header, kept, lobby, PC, PHONE, press, reload, shot, until } from './may.mjs';

const [backend] = process.argv.slice(2), t0 = Date.now(), say = text => console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s  ${text}`);
const fixture = await jbamFixture(backend);
await fixture.config({ badminton_economy: { opening_coins: 4000, catalogue: { items: { 'shirt-c': { retired: true } } } } });
const stack = await jbamStack({ backend, env: fixture.env, users: ['An', 'Binh'] }).catch(async error => { await fixture.dispose(); throw error; });
const { users: { An, Binh }, call, query } = stack;
const X = { racket: 'racket-b', shoes: 'shoes-b', pants: 'pants-b', shirt: 'shirt-b' }, Y = { racket: 'racket-c', shoes: 'shoes-c', pants: 'pants-c', shirt: 'shirt-preview' };
const state = async user => (await call('GET', '/badminton/economy', null, user)).body.data;
const ledger = user => query(`select source, amount, item from badminton_ledger where user_id = ${user.id} order by id`);
const same = (what, a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, what);
const status = page => page.locator('.jb-fit-status').innerText();
const fitting = async page => { await header(page, 'Trang bị'); await page.locator('.jb-wardrobe[data-ready=true]').waitFor({ timeout: 40_000 }); };
const choose = async (page, outfit) => { for (const [slot, id] of Object.entries(outfit)) { await press(page, `.jb-wardrobe [data-slot=${slot}]`); await press(page, `.jb-wardrobe [data-item=${id}]`); } };
const home = async page => { await press(page, '.jb-wardrobe .jb-return'); await lobby(page); };
const look = async page => { await page.evaluate(() => window.dispatchEvent(new Event('focus'))); };
let pages = [];
try {
  const pc = await device(stack.url, PC, An), phone = await device(stack.url, PHONE, An); pages = [pc, phone];
  await until('ví trên hai máy', async () => (await Promise.all(pages.map(p => p.locator('.jb-money').innerText()))).every(text => text.includes('4.000')));

  // Mua áo trong cửa hàng: hủy trước, rồi mua. Ba món còn lại của bộ Y mua qua API.
  await header(pc, 'Cửa hàng'); await press(pc, '.jb-wardrobe [data-slot=shirt]'); await press(pc, '[data-item=shirt-preview]');
  assert.equal(await pc.locator('[data-item=shirt-c]').count(), 0, 'món ngừng bán không hiện trong cửa hàng');
  await press(pc, '.jb-checkout .jb-primary'); await press(pc, 'dialog[open] button:has-text("Hủy")');
  assert.equal((await ledger(An)).length, 1);
  await press(pc, '.jb-checkout .jb-primary'); say('hỏi mua: ' + await pc.locator('.jb-wardrobe dialog[open] p').innerText()); await press(pc, 'dialog[open] button:has-text("Xác nhận")');
  await until('mua xong', async () => (await status(pc)).startsWith('Đã mua')); await shot(pc, 'f04-01-mua-may-tinh');
  // Máy khác vừa tiêu gần hết: màn hình này vẫn hiện số dư cũ, máy chủ từ chối và số dư được sửa lại.
  for (const [item, price] of [['racket-c', 1200], ['shoes-c', 900], ['pants-c', 600]]) assert.equal((await call('POST', '/badminton/purchases', { request: crypto.randomUUID(), item, price }, An)).status, 200);
  await press(pc, '.jb-wardrobe [data-slot=racket]'); await press(pc, '[data-item=racket-d]');
  assert.match(await pc.locator('.jb-wardrobe .jb-account').innerText(), /3\.150/);
  await press(pc, '.jb-checkout .jb-primary'); await press(pc, 'dialog[open] button:has-text("Xác nhận")');
  await until('báo thiếu xu', async () => await status(pc) === 'Không đủ xu.'); await shot(pc, 'f04-02-thieu-xu');
  assert.match(await pc.locator('.jb-wardrobe .jb-account').innerText(), /^\s*450/); say('F04-02 giao diện: máy chủ từ chối, máy tính báo "Không đủ xu.", ví hiện 450');
  await home(pc);

  // Đang mặc X trên cả hai máy.
  await fitting(pc); await choose(pc, X); await press(pc, '[data-action=apply]');
  await until('X tới máy chủ', async () => (await state(An)).outfit?.shirt === X.shirt); await home(pc);
  await look(phone); await reload(phone); same('X trên điện thoại', (await kept(phone, An)).equipped, X);
  const wearsX = await drawn(pc, 'lobby'), phoneX = await drawn(phone, 'lobby'); same('cùng màu X', phoneX, wearsX); await shot(phone, 'f04-03-x-dien-thoai');

  // F04-04 bước 1: thử Y, hoàn tác, tải lại.
  const before = [await state(An), await ledger(An)];
  await fitting(pc); await choose(pc, Y); await shot(pc, 'f04-04-thu-y'); const tried = await drawn(pc, 'fitting');
  await press(pc, '[data-action=undo]'); say('hoàn tác: ' + await status(pc)); same('phòng thử về X', await drawn(pc, 'fitting'), wearsX);
  await reload(pc); await reload(phone);
  for (const page of pages) { same('sau hủy vẫn X', (await kept(page, An)).equipped, X); same('vẽ X', await drawn(page, 'lobby'), wearsX); }
  const after = [await state(An), await ledger(An)]; same('không trừ xu', [after[0].balance, after[0].outfit, after[1]], [before[0].balance, X, before[1]]);
  say(`F04-04 bước 1: hủy xong cả hai máy vẫn X, ví ${after[0].balance}, sổ ${after[1].length} dòng như cũ`);

  // Bước 2: mặc Y, lưu bộ, sang điện thoại vào một trận với máy.
  await fitting(pc); await choose(pc, Y); await press(pc, '[data-action=apply]'); await pc.getByLabel('Tên bộ mới').fill('Bộ Y'); await press(pc, '[data-action=save]');
  await until('đã lưu bộ', async () => (await status(pc)) === 'Đã lưu bộ.'); await shot(pc, 'f04-05-luu-y'); await home(pc);
  // Điện thoại đang mở sẵn ở sảnh và chỉ được nhìn lại, không tải lại trang.
  await phone.waitForTimeout(5200); await look(phone);
  await until('Y tới điện thoại', async () => (await kept(phone, An)).equipped.shirt === Y.shirt);
  await until('sảnh vẽ Y', async () => JSON.stringify(await drawn(phone, 'lobby')) === JSON.stringify(tried)); await shot(phone, 'f04-06-y-sanh-dien-thoai');
  await press(phone, '.jb-play-entry'); await press(phone, 'dialog[open] .jb-match .jb-primary');
  await phone.waitForFunction(() => window.__dev?.state().view === 'play', null, { timeout: 40_000 }); await phone.waitForTimeout(1500);
  const match = await drawn(phone, 'match'); await shot(phone, 'f04-07-y-tran-dien-thoai');
  for (const slot of Object.keys(Y)) {
    assert.notDeepEqual(tried[slot], wearsX[slot], slot + ' của X và Y phải khác nhau');
    for (const color of tried[slot]) assert.ok(match[slot].includes(color), `${slot}: trận vẽ ${match[slot]}, cần ${color}`);
    for (const color of wearsX[slot]) assert.ok(!match[slot].includes(color), `${slot}: trận còn vẽ X`);
  }
  say('F04-04 bước 2: sảnh và trận trên điện thoại vẽ Y ở cả bốn ô ' + JSON.stringify(match));
  const fresh = await device(stack.url, PHONE, { ...An, ...(await call('POST', '/login', { email: An.email, password: An.password })).body.data, token: (await call('POST', '/login', { email: An.email, password: An.password })).body.data.access_token }); pages.push(fresh);
  await until('Y sau đăng nhập lại', async () => (await kept(fresh, An)).equipped.shirt === Y.shirt); await until('vẽ Y', async () => JSON.stringify(await drawn(fresh, 'lobby')) === JSON.stringify(tried));
  say('đăng nhập lại trên máy trống: vẫn Y'); await fresh.context().close(); await phone.context().close(); pages = [pc];

  // F04-03: khách mặc vợt miễn phí, áo đã ngừng dùng (mua bằng ví khách), giày mua bằng ví khách, quần được phép; hai máy cùng nhập vào Bình.
  const dress = context => context.addInitScript(() => { if (!localStorage.getItem('badminton.wardrobe.default')) localStorage.setItem('badminton.wardrobe.default', JSON.stringify({ version: 1, purchased: ['shirt-c', 'shoes-c'], equipped: { racket: 'racket-b', shirt: 'shirt-c', shoes: 'shoes-c', pants: 'pants-b' }, presets: [] })); });
  for (const [n, kind] of [PC, PHONE].entries()) {
    const page = await device(stack.url, kind, Binh, dress); pages.push(page);
    await page.locator('.jb-account-card', { hasText: 'Chép tiến trình khách' }).waitFor();
    if (!n) say('lời mời chép: ' + (await page.locator('.jb-account-card', { hasText: 'Chép tiến trình khách' }).innerText()).replace(/\n+/g, ' | '));
    await shot(page, `f04-0${8 + n}-nhap-khach-${n ? 'dien-thoai' : 'may-tinh'}`);
    await press(page, page.getByRole('button', { name: 'Chép vào tài khoản' }));
    await until('đã nhập', async () => (await kept(page, Binh)).equipped.pants === 'pants-b' && (await state(Binh)).outfit);
    const now = await state(Binh), lines = await ledger(Binh), want = { racket: 'racket-b', shoes: 'shoes-a', pants: 'pants-b', shirt: 'shirt-a' };
    same('bộ đồ sau nhập', { ...now.outfit }, want); same('trên máy', (await kept(page, Binh)).equipped, want); same('không cấp món hay xu', [now.items, now.balance, lines.length], [[], 4000, 1]);
    say(`F04-03 máy ${n + 1}: ${JSON.stringify(now.outfit)}, kho trống, ví ${now.balance}, sổ ${lines.length} dòng`);
  }
  same('lỗi trang', pages.flatMap(p => p.problems), []); same('lỗi máy chủ', Object.values(stack.logs).join('').match(/\.ERROR.*/g) ?? [], []);
  console.log('ĐẠT');
} catch (error) {
  console.log('HỎNG', error.stack.slice(0, 1500)); process.exitCode = 1;
  await Promise.all(pages.map((page, n) => shot(page, 'hong-' + n).catch(() => {}))); console.log(pages.flatMap(p => p.problems), Object.values(stack.logs).join('').match(/\.ERROR.*/g)?.slice(0, 3));
} finally { await closeAll(); await stack.stop(); await fixture.dispose(); }
