// D08-02 bước 1: đọc mục riêng và đổi avatar của B bằng phiên A rồi phiên B, qua HTTP với backend Jbam thật. Cách chạy: README.md.
import { check, run, same } from '../../D04/2026-12-25/harness.mjs';

await run({ client: false, users: ['A', 'B', 'C'] }, async s => {
  const { A, B, C } = s.users, game = '/badminton/players/' + B.id, jbam = '/profiles/' + B.id;
  const row = async () => (await s.query(`SELECT p.avatar, p.hide_presence, u.username, m.avatar AS jbam FROM badminton_profiles p JOIN users x ON x.id = p.user_id JOIN members m ON m.id = x.member_id LEFT JOIN user_profiles u ON u.user_id = p.user_id WHERE p.user_id = ${B.id}`))[0];
  await s.call('PATCH', '/me/privacy', { about: 'only_me', email: 'only_me', phone: 'only_me', friends: 'only_me', equipment: 'only_me' }, B);
  await s.call('PATCH', '/me/profile', { bio: 'Ghi chú riêng của B', city: 'Huế' }, B);
  await s.call('PUT', game, { username: 'B_Rieng', avatar: 'mai', hide_presence: true }, B);
  await s.call('PUT', '/badminton/presence', null, B);
  const before = await row();

  console.log('\nPhiên A đọc hồ sơ của B');
  const secret = ['friend_code', 'xp', 'hide_presence', 'last_seen_at', 'email', 'phone', 'bio', 'city', 'privacy', 'total_cost', 'friend_count'];
  for (const [name, url] of [['hồ sơ trong game', game], ['hồ sơ Jbam', jbam]]) {
    const { status, body } = await s.call('GET', url, null, A), text = JSON.stringify(body);
    same(`${name}: chỉ có phần công khai`, [status, secret.filter(key => key in body.data), ['B_Rieng', B.email, 'Ghi chú riêng'].filter(word => text.includes(word))], [200, [], []]);
  }
  same('danh sách bạn, trang bị của B', [(await s.call('GET', jbam + '/people/friends', null, A)).status, (await s.call('GET', jbam + '/equipment', null, A)).status], [403, 403]);
  same('trạng thái online của người không phải bạn: không được cho biết', (await s.call('GET', game, null, A)).body.data.online, null);

  console.log('\nPhiên A đổi avatar của B');
  same('đổi thẳng hồ sơ B: bị từ chối', (await s.call('PUT', game, { avatar: 'bona', username: 'Chiem_Quyen', hide_presence: false }, A)).status, 403);
  same('không đăng nhập, và mã đăng nhập hỏng: bị từ chối', [(await s.call('PUT', game, { avatar: 'bona' })).status, (await s.call('PUT', game, { avatar: 'bona' }, A.token.slice(0, -4) + 'AAAA')).status], [401, 401]);
  await s.call('PUT', '/badminton/players/' + A.id, { user_id: B.id, id: B.id, avatar: 'jerry' }, A);
  await s.call('PATCH', '/me/profile', { user_id: B.id, id: B.id, username: 'Cua_A' }, A);
  same('nhét ID của B vào lệnh sửa hồ sơ A: hồ sơ B không đổi', await row(), before);
  same('  còn hồ sơ A đổi theo A', (await s.call('GET', '/badminton/players/' + A.id, null, A)).body.data.character, 'jerry');

  console.log('\nPhiên B');
  const own = (await s.call('GET', game, null, B)).body.data;
  same('B đọc được mục riêng của mình', [own.username, own.hide_presence, own.friend_code.length, own.character], ['B_Rieng', true, 8, 'mai']);
  same('B đổi avatar', (await s.call('PUT', game, { avatar: 'kai' }, B)).status, 200);
  same('giá trị cuối là lựa chọn của B, tên và ảnh Jbam giữ nguyên', await row(), { ...before, avatar: 'kai' });
  same('người khác thấy avatar B chọn', [(await s.call('GET', game, null, A)).body.data.character, (await s.call('GET', game, null, C)).body.data.character], ['kai', 'kai']);
  await s.call('POST', '/logout', null, B);
  same('phiên B đã đăng xuất thì không sửa được nữa', (await s.call('PUT', game, { avatar: 'bona' }, B)).status, 401);
  check('hồ sơ B sau cùng', (await row()).avatar === 'kai', await row());
});
