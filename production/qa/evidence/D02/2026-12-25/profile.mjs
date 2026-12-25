// D02-01 (Chrome là thiết bị A, Edge là thiết bị B) và D02-02 (hai tài khoản giành cùng một tên). Cách chạy: README.md.
import path from 'node:path';
import { check, lobby, notice, run, same, signIn, signOut } from '../../D04/2026-12-25/harness.mjs';

const OUT = process.env.OUT ?? import.meta.dirname, ROUNDS = 25;
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 72 });
/** Những gì trang đang cho thấy về hồ sơ. */
const seen = page => page.evaluate(() => ({ ten: document.querySelector('.jb-profile>span').textContent, anh: document.querySelector('.jb-profile img')?.src.split('/').pop(),
  cap: document.querySelector('.jb-account-level')?.textContent, chon: document.querySelector('.jb-player-face[aria-pressed=true]')?.textContent ?? null,
  oTen: document.querySelector('.jb-player-name input')?.value, an: document.querySelector('.jb-player-hide input')?.checked }));

await run({ users: ['An', 'Binh', 'Chi'] }, async (s, open) => {
  const { An, Binh, Chi } = s.users, chrome = await open('chrome'), edge = await open('msedge');
  await s.call('GET', '/badminton/players/' + An.id, null, An);
  await s.mysql(`UPDATE badminton_profiles SET xp = 1200 WHERE user_id = ${An.id}`);
  console.log('Thiết bị A: Chrome', chrome.version(), '· Thiết bị B: Edge', edge.version());

  console.log('\nD02-01');
  const a = await lobby(chrome, s.url); await signIn(a, An);
  same('A lúc đầu: tên Jbam, cấp 7, chưa chọn avatar trong game', (({ ten, cap, chon, an }) => [ten, cap, chon, an])(await seen(a)), ['An', 'Cấp 7 · 1.200 XP', null, false]);
  await a.locator('.jb-player-face', { hasText: 'Kai' }).click(); check('A đặt avatar Kai', await notice(a, 'ảnh đại diện thành Kai'));
  await a.locator('.jb-player-name input').fill('LacViet07'); await a.getByRole('button', { name: 'Lưu tên' }).click(); check('A đặt tên LacViet07', await notice(a, 'LacViet07'));
  await a.locator('.jb-player-hide input').check(); check('A ẩn trạng thái', await notice(a, 'thấy bạn offline'));
  const b = await lobby(edge, s.url); await signIn(b, An);
  const wanted = { ten: 'LacViet07', anh: 'kai.webp', cap: 'Cấp 7 · 1.200 XP', chon: 'Kai', oTen: 'LacViet07', an: true };
  same('B thấy đúng tên, avatar, cấp 7 và tùy chọn riêng tư', await seen(b), wanted);
  await shot(b, 'D02-01-may-B-sau-dang-nhap');
  const code = (await b.locator('.jb-friend-code strong').textContent()).trim();

  await signOut(b); await b.reload(); await b.locator('.jb-play-entry').waitFor(); await b.waitForTimeout(1000);
  const secrets = ['LacViet07', An.email, code, code.replace('-', '')], shows = page => page.evaluate(words => words.filter(word => document.body.innerText.includes(word) || document.body.innerHTML.includes(word)), secrets);
  const guest = [await b.locator('.jb-login').isVisible(), await b.locator('.jb-profile>span').textContent()];
  same('B sau khi đăng xuất và tải lại: nút Đăng nhập, hồ sơ Khách', guest, [true, 'Khách']);
  await b.locator('.jb-profile').click(); await b.getByRole('heading', { name: 'Hồ sơ khách' }).waitFor();
  same('Hồ sơ cá nhân trên B không có tên, email, mã của tài khoản cũ', await shows(b), []);
  await shot(b, 'D02-01-may-B-sau-dang-xuat');
  await b.getByRole('button', { name: 'Quay lại' }).last().click(); await b.locator('.jb-friends').click(); await b.getByRole('button', { name: 'Đăng nhập Jbam' }).last().waitFor();
  same('Ngăn Bạn bè trên B chỉ mời đăng nhập', await shows(b), []);
  same('Bộ nhớ trình duyệt B không còn phiên, email, mã', await b.evaluate(words => { const all = JSON.stringify({ ...localStorage, ...sessionStorage }); return ['bm_token', ...words].filter(word => all.includes(word)); }, [An.email, code, code.replace('-', '')]), []);
  await a.reload(); await a.locator('.jb-profile>span', { hasText: 'LacViet07' }).waitFor(); check('A vẫn đăng nhập, vẫn tên LacViet07', true);

  console.log('\nD02-02');
  await signIn(b, Binh); await a.locator('.jb-profile').click(); await a.locator('.jb-player-faces').waitFor();
  const pages = { An: a, Binh: b }, ids = { An: An.id, Binh: Binh.id };
  for (const page of [a, b]) await page.locator('.jb-player-name input').fill('JerryQ123');
  await Promise.all([a, b].map(page => page.evaluate(() => document.querySelector('.jb-player-name').requestSubmit())));
  await Promise.all([a, b].map(page => page.locator('.jb-social-notice:visible,.jb-field-error:visible', { hasText: 'JerryQ123' }).waitFor()));
  const errors = Object.fromEntries(await Promise.all(Object.entries(pages).map(async ([name, page]) => [name, await page.locator('.jb-player .jb-field-error').textContent()])));
  const loser = Object.keys(errors).find(name => errors[name]), winner = Object.keys(errors).find(name => !errors[name]);
  check('Đúng một bên được tên, bên kia được báo', Object.values(errors).filter(Boolean).length === 1, errors);
  const find = async name => (await s.call('GET', '/badminton/people/search?search=' + name, null, Chi)).body.data.data.map(person => person.id);
  same('Tìm JerryQ123 ra đúng ID bên thắng', await find('JerryQ123'), [ids[winner]]);
  await shot(pages[loser], 'D02-02-ben-bi-tu-choi');
  await pages[loser].locator('.jb-player-name input').fill('JerryQ124'); await pages[loser].getByRole('button', { name: 'Lưu tên' }).click();
  check('Bên thua đổi sang JerryQ124', await notice(pages[loser], 'JerryQ124'));
  same('Mỗi tên ra đúng một ID riêng, bên thắng giữ tên', [await find('JerryQ123'), await find('JerryQ124')], [[ids[winner]], [ids[loser]]]);

  // Cùng một tên từ hai tiến trình PHP khác nhau, lặp lại nhiều lần để thật sự chạm nhau ở cơ sở dữ liệu.
  const wins = { An: 0, Binh: 0 }; let overlaps = 0, wrong = 0;
  for (let i = 0; i < ROUNDS; i++) {
    const name = 'Dua_' + i, before = await s.query('SELECT user_id, username FROM user_profiles ORDER BY user_id');
    const answers = await Promise.all([An, Binh].map(async user => { const from = performance.now(), { status } = await s.call('PUT', '/badminton/players/' + user.id, { username: name }, user); return { user, status, from, to: performance.now() }; }));
    const won = answers.filter(answer => answer.status === 200), lost = answers.filter(answer => answer.status === 409);
    const after = await s.query('SELECT user_id, username FROM user_profiles ORDER BY user_id'), owners = after.filter(row => row.username === name);
    const kept = lost.length === 1 && after.find(row => +row.user_id === lost[0].user.id).username === before.find(row => +row.user_id === lost[0].user.id).username;
    if (won.length !== 1 || lost.length !== 1 || owners.length !== 1 || +owners[0].user_id !== won[0].user.id || !kept) { wrong++; console.log(name, answers.map(answer => answer.status), owners); } else wins[won[0].user.name]++;
    if (Math.max(...answers.map(answer => answer.from)) < Math.min(...answers.map(answer => answer.to))) overlaps++;
  }
  check(`${ROUNDS} lượt giành tên qua hai tiến trình PHP trên MySQL: mỗi lượt một 200, một 409, bên thua giữ tên cũ`, wrong === 0, { 'lượt chồng thời gian': overlaps, 'số lượt thắng': wins });
});
