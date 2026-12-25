// Ảnh các ngăn Tài khoản và Bạn bè ở 1280×720 và 844×390 (điện thoại GIẢ LẬP), ghép thành hai tấm. Đồng thời kiểm nút không nhỏ hơn 44 px và không tràn ngang.
import { DRAWER, lobby, notice, picture, run, same, sheet, signIn } from './harness.mjs';

await run({ users: ['An', 'Binh', 'Chi', 'Dung'] }, async (s, open) => {
  const { An, Binh, Chi, Dung } = s.users, browser = await open('chrome');
  const relate = (from, to, action) => s.call('POST', `/profiles/${to.id}/relationship`, { action }, from), name = (user, body) => s.call('PUT', '/badminton/players/' + user.id, body, user);
  await name(An, { username: 'LacViet07', avatar: 'kai' }); await name(Binh, { username: 'Binh_Smash', avatar: 'mai' }); await name(Chi, { username: 'Ten_Dai_Hai_Muoi_Chu', avatar: 'bona' });
  await s.mysql(`UPDATE badminton_profiles SET xp = 1210 WHERE user_id = ${An.id}`);
  await relate(Chi, An, 'request'); await relate(An, Dung, 'request');
  for (const [file, options, crop] of [['man-may-tinh', { viewport: { width: 1280, height: 720 } }, DRAWER], ['man-dien-thoai', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }]]) {
    await relate(Binh, An, 'request'); await relate(An, Binh, 'accept'); await s.call('PUT', '/badminton/presence', null, Binh);
    const page = await lobby(browser, s.url, options), shots = [], small = new Set();
    const shot = async text => {
      await page.waitForTimeout(400); shots.push([text, await picture(page, crop)]);
      for (const bad of await page.evaluate(() => { const drawer = document.querySelector('.jb-social-drawer:not([hidden])'); return [...drawer.querySelectorAll('button:not([hidden]),label')].filter(node => { const box = node.getBoundingClientRect(); return box.width && (box.height < 43.5 || box.width < 43.5); }).map(node => 'nhỏ: ' + node.textContent).concat([drawer, ...drawer.querySelectorAll('.jb-social-body,.jb-social-results')].filter(node => node.scrollWidth > node.clientWidth + 1).map(node => 'tràn: ' + node.className)); })) small.add(bad);
    };
    const press = selector => page.locator(selector).first().evaluate(node => node.click());
    await signIn(page, An); await shot('Hồ sơ sau đăng nhập');
    await page.locator('.jb-player-name input').fill('Binh_Smash'); await page.getByRole('button', { name: 'Lưu tên' }).click(); await page.locator('.jb-field-error', { hasText: 'Binh_Smash' }).waitFor(); await shot('Tên đã có người dùng');
    await press('.jb-friends'); await page.locator('.jb-person').first().waitFor(); await shot('Bạn bè');
    await press('.jb-person-options'); await shot('Hỏi trước khi xóa, chặn');
    await press('[data-tab=requests]'); await page.locator('.jb-requests-sent .jb-person').waitFor(); await shot('Lời mời nhận và gửi');
    await press('[data-tab=find]'); await shot('Tìm bạn và mã của mình');
    await page.locator('.jb-community input[type=search]').fill('binh'); await page.locator('.jb-person').waitFor(); await press('.jb-person-options'); await page.getByRole('button', { name: 'Chặn', exact: true }).click(); await notice(page, 'Đã chặn'); await shot('Vừa chặn');
    await press('[data-tab=friends]'); await press('.jb-social-results > .jb-social-more'); await page.locator('.jb-person', { hasText: 'Đã chặn' }).waitFor(); await shot('Người đã chặn');
    await page.getByRole('button', { name: 'Bỏ chặn' }).click(); await notice(page, 'Đã bỏ chặn');
    same(`${file}: nút đủ 44 px, không tràn ngang`, [...small], []);
    await sheet(browser, import.meta.dirname, file, shots, crop ? 4 : 3, crop ? 1600 : 1300);
  }
});
