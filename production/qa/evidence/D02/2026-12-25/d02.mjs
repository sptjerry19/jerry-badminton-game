// D02-03 and D02-04 on the real Jbam backend: importing a guest's progress, and playing while Jbam is down. See README.md.
import { evidence, goOnline, press, until, wait } from '../../../../../scripts/jbam-play.mjs';

const TEXT = '.jb-social-body.jb-account-body', STARS = { 1: 2 }, SHIRT = 'shirt-b';
/** Progress and wardrobe one local profile has on a device, read by the game's own stores. */
const local = (page, id) => page.evaluate(async id => {
  const [{ GuestProfileStore }, { WardrobeStore }] = await Promise.all([import('/badminton/src/profile/GuestProfileStore.ts'), import('/badminton/src/wardrobe/WardrobeStore.ts')]);
  const { academy, recent } = new GuestProfileStore(() => localStorage).open(id).profile, { purchased, equipped } = new WardrobeStore(() => localStorage).open(id);
  return { academy, recent, purchased, equipped };
}, id);
/** Sign in with the game's own form. */
async function signInByForm(page, user) {
  await page.locator('.jb-login').click(); await page.fill('input[name=email]', user.email); await page.fill('input[name=password]', user.password); await page.locator('.jb-account-form .jb-primary').click();
  await until('signed in', async () => (await page.locator('.jb-profile').textContent()).includes(user.name));
}
const reload = async page => { await page.reload(); await page.locator('.jb-play-entry').waitFor({ timeout: 30_000 }); };

await evidence('d02', { users: ['A', 'Binh', 'Chi'] }, async ({ stack, device, check, shot }) => {
  const B = stack.users['Binh'], C = stack.users['Chi'], rows = () => stack.query(`SELECT user_id, version, data FROM game_progress`), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const saved = async () => (await stack.call('GET', '/me/game-progress', null, B)).body.data;
  /** The shirt Jbam keeps for B; a member who never chose wears the first one. */
  const worn = async () => (await stack.call('GET', '/badminton/economy', null, B)).body.data.outfit?.shirt ?? 'shirt-a';

  // --- D02-03 ---
  const guest = await device(null), other = await device('Binh', { channel: 'msedge' }), { page } = guest;
  await page.evaluate(async ({ STARS, SHIRT }) => {
    const [{ GuestProfileStore }, { WardrobeStore }] = await Promise.all([import('/badminton/src/profile/GuestProfileStore.ts'), import('/badminton/src/wardrobe/WardrobeStore.ts')]);
    const store = new GuestProfileStore(() => localStorage); store.save({ ...store.open('default').profile, academy: STARS }); const wardrobe = new WardrobeStore(() => localStorage); wardrobe.apply('default', { ...wardrobe.open('default').equipped, shirt: SHIRT });
  }, { STARS, SHIRT });
  await reload(page);
  const before = await local(page, 'default');
  check('D02-03', 'chuẩn bị: khách có bài 1 hai sao và mặc áo tặng; tài khoản B chưa có gì', same(before.academy, STARS) && before.equipped.shirt === SHIRT && (await rows()).length === 0);
  const puts = []; let lose = true;
  await page.route('**/api/me/game-progress', async route => {
    if (route.request().method() !== 'PUT') return route.continue();
    const answer = await route.fetch(), dropped = lose; lose = false; puts.push({ sent: route.request().postDataJSON().version, status: answer.status(), dropped });
    if (dropped) await route.abort('connectionreset'); else await route.fulfill({ response: answer });
  });
  await signInByForm(page, B);
  await page.getByText('Chép tiến trình khách vào tài khoản?').waitFor();
  const lines = await page.locator('.jb-account-card li').allInnerTexts();
  check('D02-03', 'bản xem trước nêu bài học và áo', lines.includes('Bài 01: 2 sao') && lines.includes('Áo B · Xanh ngọc'), lines);
  await shot(page, 'D02-03-xem-truoc');
  await page.keyboard.press('Escape'); await page.locator(TEXT).waitFor({ state: 'hidden' }); await wait(2500);
  const afterCancel = await local(page, 'jbam-' + B.id);
  check('D02-03', 'đóng bản xem trước: khách, B trên máy này và B trên máy chủ đều nguyên', same(await local(page, 'default'), before) && same(afterCancel.academy, {}) && afterCancel.equipped.shirt === 'shirt-a' && (await worn()) === 'shirt-a' && (await rows()).length === 0 && (await saved()).version === 0 && puts.length === 0);

  await page.locator('.jb-profile').click(); await press(page, 'Chép vào tài khoản');
  await page.getByText('Chưa lưu được lên tài khoản.').waitFor();
  const once = await rows();
  check('D02-03', 'mất phản hồi: máy chủ đã ghi, game báo chưa lưu được và giữ dữ liệu', once.length === 1 && once[0].version === '1' && same(puts, [{ sent: 0, status: 200, dropped: true }]) && (await local(page, 'jbam-' + B.id)).equipped.shirt === SHIRT, puts);
  await shot(page, 'D02-03-mat-phan-hoi');
  // The network comes back: the game sends the same request again by itself.
  await guest.context.setOffline(true); await wait(300); await guest.context.setOffline(false);
  await page.getByText('Tiến trình đã lưu vào tài khoản.').waitFor();
  const [row, ...more] = await rows(), data = JSON.parse(row.data);
  check('D02-03', 'gửi lại: một bản ghi, đúng một áo, bài 1 hai sao', !more.length && row.user_id === String(B.id) && row.version === '1' && (await worn()) === SHIRT && same(data.academy, { 1: 2 }) && puts.length === 2 && puts[1].status === 409, { rows: 1 + more.length, version: row.version, shirt: await worn(), academy: data.academy, puts });
  await reload(page); await wait(1500);
  check('D02-03', 'tải lại trang: không hỏi lại, không ghi thêm', !await page.getByText('Chép tiến trình khách vào tài khoản?').isVisible() && await page.locator('.jb-profile b').isHidden() && (await rows())[0].version === '1');
  await reload(other.page);
  const onOther = await until('B on the other device', async () => { const v = await local(other.page, 'jbam-' + B.id); return v.equipped.shirt === SHIRT && v; });
  check('D02-03', 'máy thứ hai của B nhận đúng một áo và bài 1 hai sao', onOther.equipped.shirt === SHIRT && same(onOther.purchased, []) && same(onOther.academy, STARS));
  await page.locator('.jb-profile').click(); await press(page, 'Đăng xuất'); await press(page, 'Đăng xuất');
  await until('signed out', () => page.locator('.jb-login').isVisible()); await page.keyboard.press('Escape');
  await signInByForm(page, C); await wait(1500);
  check('D02-03', 'tài khoản khác trên cùng máy không được mời chép nữa', !await page.getByText('Chép tiến trình khách vào tài khoản?').isVisible() && (await rows()).length === 1);

  // --- D02-04 ---
  const state = async () => ({ member: (await stack.query(`SELECT points, matches, wins FROM members WHERE email = '${B.email}'`))[0], rankings: (await stack.call('GET', '/rankings')).body.data, online: await (await fetch(`${stack.match.replace('ws', 'http')}/badminton/matches`, { headers: { authorization: `Bearer ${B.token}` } })).json() });
  const rank = await state(); await stack.stopApi();
  const alone = await device(null), p = alone.page;
  for (const [mode, name] of [['room', 'Phòng bạn bè'], ['quick', 'Đấu thường']]) {
    await p.locator('.jb-play-entry').click(); await p.locator('.jb-mode select').selectOption(mode);
    const about = await until('answer', async () => { const text = await p.locator('.jb-online-about').innerText(); return text.includes('Chưa') && text; }, 7000).catch(() => p.locator('.jb-online-about').innerText());
    check('D02-04', `Jbam ngừng, khách chọn ${name}: sảnh báo chưa chơi online được`, about.includes('Chưa kiểm tra được tài khoản') && about.includes('đấu máy'), about);
    if (mode === 'room') await shot(p, 'D02-04-sanh');
    await p.locator('dialog .jb-match .jb-primary').click();
    await until('online screen', async () => (await p.locator('.jb-online-message').innerText().catch(() => '')).includes('đấu máy'), 7000).catch(() => {});
    check('D02-04', 'màn chơi online nói rõ lý do, không đòi đăng nhập', (await p.locator('.jb-online-message').innerText().catch(() => p.locator('.jb-online-card').innerText())).includes('Chưa kiểm tra được tài khoản'), (await p.locator('.jb-online-card').innerText()).slice(0, 160));
    await p.locator('.jb-online-back').click();
  }
  await p.locator('.jb-play-entry').click(); await p.locator('.jb-mode select').selectOption('bot'); await p.locator('select[aria-label="Điểm thắng"]').selectOption('11'); await press(p, 'Vào sân');
  await until('on court', () => p.evaluate(() => { const s = window.__dev.state(); return s.view === 'play' && s.ready; }));
  const scores = await p.evaluate(async () => {
    const dev = window.__dev, seen = []; dev.forceRun(true); dev.autoplayer(true);
    for (let n = 0; n < 200 && dev.state().view !== 'result'; n++) { dev.runSimulation(5); const { near, far } = dev.state().score; if (seen.at(-1) !== `${near}-${far}`) seen.push(`${near}-${far}`); await new Promise(requestAnimationFrame); }
    return seen;
  });
  const result = await p.locator('.jb-menu:visible p').first().innerText(), last = scores.at(-1).split('-').map(Number);
  check('D02-04', 'đủ trận 11 điểm với bot khi Jbam vẫn ngừng, có màn kết quả', Math.max(...last) >= 11 && last.reduce((a, b) => a + b) >= 11 && result.includes(`${last[0]} : ${last[1]}`) && !(await stack.call('GET', '/news').then(r => r.status < 500, () => false)), { result, scores: scores.length });
  await shot(p, 'D02-04-ket-qua');
  check('D02-04', 'trận được lưu vào hồ sơ khách', (await local(p, 'default')).recent.length === 1);
  await stack.startApi(); await p.locator('.jb-menu:visible').getByRole('button', { name: 'Về menu' }).click();
  await signInByForm(p, B);
  check('D02-04', 'Jbam chạy lại: đăng nhập B được', (await p.locator('.jb-profile').textContent()).includes('Binh'));
  check('D02-04', 'điểm, số trận, bảng xếp hạng và lịch sử online của B không đổi', same(await state(), rank), rank.member);
  await shot(p, 'D02-04-dang-nhap-lai');
  await p.keyboard.press('Escape'); await goOnline(p, 'room');
  check('D02-04', 'chơi online dùng lại được', await p.getByRole('button', { name: 'Tạo phòng' }).isEnabled());
  check('D02-04', 'không có lỗi trên các trang', [guest, other, alone].every(d => !d.page.problems.length), [guest, other, alone].flatMap(d => d.page.problems));
});
