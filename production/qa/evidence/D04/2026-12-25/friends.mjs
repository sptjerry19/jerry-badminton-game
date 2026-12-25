// D04-01: ba tài khoản, ba phiên trình duyệt riêng, mọi thao tác bấm trên giao diện. Cách chạy: README.md.
import { check, DRAWER, lobby, notice, picture, run, same, sheet, signIn, signOut } from './harness.mjs';

// Rút ngắn khoảng im lặng để khỏi chờ 90 giây; bản thật là 30 và 90.
const BEAT = 2, SILENCE = 8;
const shots = [], shot = async (page, text) => { shots.push([text, await picture(page, DRAWER)]); };
const friends = async page => { if (!await page.locator('.jb-community').isVisible()) await page.locator('.jb-friends').click(); await page.locator('[data-tab=friends]').waitFor(); };
/** Các dòng trong một thẻ của ngăn Bạn bè, đọc lại từ máy chủ. */
async function rows(page, tab) {
  await friends(page); await page.locator(`[data-tab=${tab}]`).click(); await page.locator('.jb-social-busy').first().waitFor({ state: 'detached' }); await page.waitForTimeout(400);
  return page.evaluate(() => [...document.querySelectorAll('.jb-person')].map(row => +row.dataset.key));
}
async function find(page, text) {
  await friends(page); await page.locator('[data-tab=find]').click(); await page.locator('.jb-community input[type=search]').fill(text);
  await page.locator('.jb-person, .jb-community-empty', { hasNotText: 'Tìm bạn trên Jbam' }).first().waitFor(); await page.waitForTimeout(300);
  return page.evaluate(() => [...document.querySelectorAll('.jb-person')].map(row => +row.dataset.key));
}
const press = (page, name) => page.locator('.jb-person').first().getByRole('button', { name, exact: true }).click();
const status = page => page.locator('.jb-person .jb-online').first();

await run({ realtime: true, users: ['An', 'Binh', 'Chi'], env: { BADMINTON_PRESENCE_BEAT_SECONDS: String(BEAT), BADMINTON_PRESENCE_ONLINE_SECONDS: String(SILENCE) } }, async (s, open) => {
  const { An, Binh, Chi } = s.users, chrome = await open('chrome'), [a, b, c] = await Promise.all([1, 2, 3].map(() => lobby(chrome, s.url)));
  await Promise.all([[a, An], [b, Binh], [c, Chi]].map(([page, user]) => signIn(page, user)));
  const pairs = async () => (await s.query('SELECT user_low, user_high, status FROM friendships')).map(row => Object.values(row).join(' '));
  const empty = async what => same(`${what}: hai bên không còn lời mời, chưa là bạn`, [await rows(a, 'requests'), await rows(a, 'friends'), await rows(b, 'requests'), await rows(b, 'friends'), await pairs()], [[], [], [], [], []]);
  const until = async (page, text) => { const from = Date.now(); await status(page).filter({ hasText: text }).waitFor({ timeout: 25_000 }); return Math.round((Date.now() - from) / 1000) + ' giây'; };

  console.log('\nBước 1');
  await find(b, 'zz'); const code = (await b.locator('.jb-friend-code strong').textContent()).trim();
  await friends(b); await b.locator('[data-tab=friends]').click();
  const byName = await find(a, 'binh'); await press(a, 'Kết bạn'); check('A mời B sau khi tìm bằng tên', await notice(a, 'Đã gửi lời mời kết bạn tới Binh'));
  await b.locator('[data-tab=requests]', { hasText: '(1)' }).waitFor({ timeout: 6000 }); check('B thấy lời mời ngay, không phải tải lại', true);
  same('  C không thấy gì', await rows(c, 'requests'), []);
  await press(a, 'Thu hồi'); check('A hủy lời mời', await notice(a, 'Đã thu hồi')); await empty('Sau khi hủy');
  const byCode = await find(a, code); same('Tìm bằng tên và bằng mã ra cùng ID', [byName, byCode], [[Binh.id], [Binh.id]]);
  await shot(a, 'A tìm B bằng mã');
  await press(a, 'Kết bạn'); await notice(a, 'Đã gửi'); same('A thấy lời mời đã gửi, B thấy lời mời nhận được', [await rows(a, 'requests'), await rows(b, 'requests')], [[Binh.id], [An.id]]);
  await shot(b, 'B nhận lời mời của A');
  await press(b, 'Từ chối'); check('B từ chối', await notice(b, 'Đã từ chối')); await empty('Sau khi từ chối');

  console.log('\nBước 2');
  await find(b, 'an'); await press(b, 'Kết bạn'); await notice(b, 'Đã gửi'); await rows(a, 'requests'); await press(a, 'Đồng ý'); check('B mời A, A chấp nhận', await notice(a, 'đã là bạn bè'));
  await a.waitForTimeout(500); same('Số lời mời trên nút Bạn bè ở sảnh của A đã hết', await a.locator('.jb-friends .jb-count').isVisible(), false);
  same('Mỗi bên đúng một quan hệ bạn bè', [await rows(a, 'friends'), await rows(b, 'friends'), await pairs()], [[Binh.id], [An.id], [`${An.id} ${Binh.id} accepted`]]);
  check('A thấy B online', (await status(a).textContent()) === 'Đang online'); await shot(a, 'A: B đang online');
  await b.locator('.jb-social-drawer:visible .jb-community-heading button').last().click(); await signOut(b);
  check('B đăng xuất: ngăn đang mở của A tự chuyển sang Offline', true, await until(a, 'Offline')); await shot(a, 'A: B đã đăng xuất');
  await signIn(b, Binh); check('B đăng nhập lại: A tự thấy online', true, await until(a, 'Đang online'));
  await b.context().setOffline(true); check(`B rớt mạng, không đăng xuất: offline sau ${SILENCE} giây im lặng`, true, await until(a, 'Offline'));
  await b.context().setOffline(false); check('B có mạng lại: online', true, await until(a, 'Đang online'));
  await b.locator('.jb-player-hide input').check(); await notice(b, 'thấy bạn offline'); check('B ẩn trạng thái: A thấy Offline', true, await until(a, 'Offline'));
  await b.locator('.jb-player-hide input').uncheck(); await notice(b, 'online'); await until(a, 'Đang online');
  await find(c, 'binh'); same('C không phải bạn: không thấy trạng thái của B', await status(c).count(), 0);

  console.log('\nBước 3');
  // B mở sẵn kết quả tìm A từ trước khi bị chặn: nút Kết bạn cũ vẫn còn trên màn hình.
  await rows(a, 'friends'); await a.locator('.jb-person-options').first().click(); await shot(a, 'A xóa bạn B');
  await press(a, 'Hủy kết bạn'); check('A xóa bạn', await notice(a, 'Đã hủy kết bạn'));
  await b.locator('.jb-social-drawer:visible .jb-community-heading button').last().click();
  same('Hai bên hết là bạn; B còn tìm thấy A', [await rows(a, 'friends'), await rows(b, 'friends'), await find(b, 'an'), await pairs()], [[], [], [An.id], []]);
  await find(a, 'binh'); await a.locator('.jb-person-options').first().click(); await press(a, 'Chặn'); check('A chặn B', await notice(a, 'Đã chặn Binh'));
  await press(b, 'Kết bạn'); await b.locator('.jb-social-notice:visible', { hasText: /\S/ }).waitFor();
  const told = await b.locator('.jb-social-notice:visible').textContent(); check('B gửi lại lời mời: không được, và không bị báo là bị chặn', told === 'Không tìm thấy người chơi này.', told);
  await b.waitForTimeout(500); await shot(b, 'B bị chặn, gửi lại lời mời');
  same('A không nhận lời mời, không có thông báo, không còn quan hệ', [await rows(a, 'requests'), await a.locator('.jb-friends .jb-count').isVisible(), await pairs(), await s.query(`SELECT id FROM social_notifications WHERE user_id = ${An.id} AND actor_id = ${Binh.id}`)], [[], false, [], []]);
  const aCode = (await s.call('GET', '/badminton/players/' + An.id, null, An)).body.data.friend_code;
  same('B không tìm thấy A bằng tên hay mã', [await find(b, 'an'), await find(b, aCode)], [[], []]);
  same('  gọi thẳng API: kết bạn, xem hồ sơ, mở trò chuyện để mời đấu', [(await s.call('POST', `/profiles/${An.id}/relationship`, { action: 'request' }, Binh)).status, (await s.call('GET', '/badminton/players/' + An.id, null, Binh)).status, (await s.call('POST', '/conversations', { user_id: An.id }, Binh)).status], [404, 404, 403]);
  await rows(a, 'friends'); await a.getByRole('button', { name: 'Người đã chặn' }).click(); await a.locator('.jb-person').waitFor(); await shot(a, 'A: danh sách chặn');
  await press(a, 'Bỏ chặn'); check('A bỏ chặn từ danh sách', await notice(a, 'Đã bỏ chặn')); same('  B tìm lại được A, chưa là bạn', [await find(b, 'an'), await pairs()], [[An.id], []]);
  await sheet(chrome, import.meta.dirname, 'D04-01', shots, 4, 1600);
});
