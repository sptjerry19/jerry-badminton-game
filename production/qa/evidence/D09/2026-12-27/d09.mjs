// D09 trong Chrome: bốn người, mỗi người một mình ở một hàng chờ, gặp bot và đánh tới hết. Jbam thật trên MySQL tạm, máy chủ trận là bản build.
// Chạy từ gốc repo, xem README. Mất khoảng mười phút vì các trận chạy theo giờ thật. `ONLY=A,Binh` thì chỉ đánh hai trận đấu thường, mất khoảng năm phút.
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { evidence, goOnline, look, onCourt, play, press, until, wait } from '../../../../../scripts/jbam-play.mjs';

const dir = await mkdtemp(path.join(tmpdir(), 'd09-')), file = path.join(dir, 'bots.json'), db = path.join(dir, 'game.db');
const only = process.env.ONLY?.split(','), QUEUES = [['A', 'quick', false], ['Binh', 'quick', true], ['Chi', 'ranked', false], ['Dung', 'ranked', true]].filter(([name]) => !only || only.includes(name));

await evidence(only ? 'd09-' + only.join('-') : 'd09', { users: QUEUES.map(([name]) => name) }, async ({ stack, device, check, shot }) => {
  // --- tài khoản bot trong Jbam ---
  const members = async () => Number((await stack.query('select count(*) as n from members'))[0].n), before = await members();
  const [first, second] = [await stack.artisan('badminton:bots'), await stack.artisan('badminton:bots')], bots = JSON.parse(first), isBot = id => bots.some(b => b.id === id);
  check('D09-09', 'lệnh tạo tài khoản chạy hai lần: 60 tài khoản, cùng danh sách, số thành viên shop không đổi', first === second && bots.length === 60 && await members() === before, { bots: bots.length, members: before });
  const mail = (await stack.query(`select email from users where id = ${bots[0].id}`))[0].email;
  const signedIn = await stack.call('POST', '/login', { email: mail, password: 'password' });
  check('D09-09', 'không đăng nhập được bằng tài khoản bot', signedIn.status >= 400, signedIn.status);
  const card = (await stack.call('GET', `/badminton/players/${bots[0].id}`, null, stack.users.A)).body, person = (await stack.call('GET', `/badminton/players/${stack.users.Binh.id}`, null, stack.users.A)).body;
  check('D09-09', 'hồ sơ Jbam của bot có cùng các trường như của người thật', JSON.stringify(Object.keys(card.data)) === JSON.stringify(Object.keys(person.data)) && !/bot|\.invalid/i.test(JSON.stringify(card)), card.data);

  // --- khởi động ---
  await writeFile(file, first);
  const boot = env => spawnSync(process.execPath, ['dist-server/main.js'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1', ...env }, timeout: 15_000, encoding: 'utf8' });
  await writeFile(path.join(dir, 'broken.json'), '[{"id":1}]');
  const refused = [{ ONLINE_BOTS: 'on' }, { ONLINE_BOTS: 'on', BOT_ACCOUNTS_FILE: path.join(dir, 'none.json') }, { ONLINE_BOTS: 'on', BOT_ACCOUNTS_FILE: path.join(dir, 'broken.json') }].map(boot);
  check('D09-08', 'bật bot mà thiếu tệp, sai đường dẫn hoặc tệp hỏng thì máy chủ không khởi động và nói rõ', refused.every(r => r.status === 1 && /BOT_ACCOUNTS_FILE|none\.json|Bot account 1/.test(r.stderr)), refused.map(r => r.stderr.split('\n').find(l => /^\w*Error/.test(l))?.trim()));
  await stack.stopMatch();
  const on = { RANKED: 'on', ONLINE_BOTS: 'on', BOT_ACCOUNTS_FILE: file, GAME_DB_FILE: db, OPERATOR_IDS: String(stack.users.A.id) };
  await stack.startMatch(on);

  // One part that breaks is a failed check, and the others still run.
  const part = (what, run) => run().catch(error => check('-', what + ': chạy tới hết', false, error.message.slice(0, 300)));

  // --- bốn hàng chờ cùng lúc ---
  const devices = [];
  for (const [n, [name]] of QUEUES.entries()) devices.push(await device(name, { seed: 5 + n, viewport: n === 0 ? { width: 1280, height: 720 } : n === 1 ? { width: 844, height: 390 } : { width: 800, height: 450 } }));
  await Promise.all(QUEUES.map(([name, mode, doubles], n) => part(name, async () => {
    const { page, door } = devices[n], size = doubles ? 4 : 2, label = `${mode === 'ranked' ? 'Xếp hạng' : 'Đấu thường'} ${doubles ? 'đôi' : 'đơn'}`;
    await goOnline(page, mode, doubles);
    const queued = await until(label + ': vào hàng chờ', () => door.of('queued')[0]);
    const offer = await until(label + ': có đề nghị trận', () => door.of('offer')[0], 25_000), waited = (offer.at - queued.at) / 1000;
    check('D09-01', `${label}: một mình tìm trận, có đề nghị sau 8–20 giây`, waited > 7.7 && waited < 20.5 && offer.offer.of === size, `${waited.toFixed(1)} giây, ${offer.offer.of} người`);
    await wait(700); if (n < 2) await shot(page, ['nhan-tran-1280x720', 'nhan-tran-doi-844x390'][n]);
    await press(page, 'Nhận trận'); const { room } = await onCourt(page);
    const others = room.players.filter(p => p.id !== stack.users[QUEUES[n][0]].id);
    check('D09-05', `${label}: phòng đủ ghế, người kia mang tên và ID tài khoản thật`, room.players.length === size && others.every(p => isBot(p.id) && bots.find(b => b.id === p.id).name === p.name && !('bot' in p)), others.map(p => p.name));
    await play(page, 'auto');
    await until(label + ': đã có điểm', async () => { const s = (await look(page)).latest?.score; return s && s.near + s.far >= 2; }, 120_000); if (n < 2) await shot(page, ['trong-tran-1280x720', 'trong-tran-doi-844x390'][n]);
    const { result } = await until(label + ': hết trận', () => door.of('result')[0], 14 * 60_000), points = mode === 'ranked' ? 21 : 11;
    check('D09-01', `${label}: đánh tới điểm cuối`, result.end === 'score' && Math.max(...result.players.map(p => p.score)) >= points && door.of('result').length === 1, { score: result.players.map(p => p.score), seconds: result.seconds, rally: result.longestRally });
    if (n < 2) { await page.getByRole('button', { name: /^(Đấu lại|Tìm trận mới)$/ }).and(page.locator(':visible')).first().waitFor({ timeout: 10_000 }); await wait(400); await shot(page, ['ket-qua-1280x720', 'ket-qua-doi-844x390'][n]); }
    const after = await until(label + ': bot đồng ý đấu lại hoặc rời phòng', () => door.of('closed')[0] ?? door.of('room').find(m => m.room.state === 'over' && m.room.players.some(p => p.id !== stack.users[QUEUES[n][0]].id && p.rematch)), 12_000);
    check('D09-08', `${label}: sau trận bot ${after.type === 'closed' ? 'rời phòng' : 'muốn đấu lại'}`, mode === 'quick' || after.type === 'closed', after.reason ?? 'đấu lại');
    // Everything this device was told about the match, apart from play itself.
    const told = JSON.stringify(door.said);
    check('D09-05', `${label}: không tin nào có dấu bot, ID 0 hay "Máy"`, !/"bot"|"id":0\b|Máy|"level"|"strength"/.test(told), `${door.said.length} tin`);
    devices[n].result = result;
  })));

  // --- lịch sử, hồ sơ, bảng, điểm ---
  const [a] = devices, api = async (who, url) => (await fetch(new URL('/badminton/api' + url, stack.url), { headers: { authorization: 'Bearer ' + stack.users[who].token } })).json();
  const sql = (text, ...values) => { const game = new DatabaseSync(db, { readOnly: true }); try { return game.prepare(text).all(...values); } finally { game.close(); } };
  await part('lịch sử', async () => {
  await a.page.reload(); await a.page.locator('.jb-hub-open').click(); await a.page.locator('.jb-online-history li').first().waitFor();
  const history = await a.page.locator('.jb-online-history li').allInnerTexts(), foe = bots.find(b => b.id === a.result.players.find(p => p.id !== stack.users.A.id).id); await shot(a.page, 'lich-su-1280x720');
  check('D09-01', 'lịch sử của A có trận đó đúng một lần, ghi tên đối thủ', history.length === 1 && history[0].includes(foe.name) && !/máy|bot/i.test(history[0].replace(foe.name, '')), history);
  });
  await part('điểm và bảng', async () => {
  const changes = sql('SELECT account, before, change FROM rating_changes');
  check('D09-04', 'chỉ người đánh xếp hạng có biến động điểm', changes.length === QUEUES.filter(q => q[1] === 'ranked').length && changes.every(c => !isBot(c.account)), changes);
  check('D09-04', 'bot không có dòng điểm hay tốc độ đập', !sql('SELECT account FROM ratings UNION ALL SELECT account FROM smashes').some(r => isBot(r.account)));
  const boards = await Promise.all(['rating', 'smash'].flatMap(by => ['singles', 'doubles'].map(format => api('A', `/ranking?by=${by}&format=${format}`))));
  check('D09-04', 'bốn bảng xếp hạng không có bot', boards.every(b => Array.isArray(b.rows) && !b.rows.some(r => isBot(r.id))), boards.map(b => b.rows?.length));
  const metrics = (await api('A', '/operator/metrics')).rows.filter(r => r.label).map(r => [r.label, r.count]);
  check('D09-08', 'người vận hành thấy đủ số trận ghép, trận nào cũng có bot', metrics.length === 2 && metrics.every(m => m[1] === QUEUES.length), metrics);
  check('D09-08', 'người thường không đọc được số liệu đó', !(await api('Binh', '/operator/metrics')).rows);
  const paid = await until('Jbam trả thưởng', async () => { const rows = await stack.query(`select user_id, xp, coins from badminton_match_rewards where match_id = '${a.result.match}'`); return rows.length === 2 && rows; });
  check('D09-04', 'Jbam trả XP và xu cho A như trận với người thật', paid.some(r => Number(r.user_id) === stack.users.A.id && Number(r.xp) > 0), paid);
  });

  // --- tắt ---
  await stack.stopMatch(); await stack.startMatch({ ...on, ONLINE_BOTS: 'off' });
  const last = devices.at(-1); await last.page.reload(); await last.page.locator('.jb-play-entry').waitFor(); const from = last.door.said.length;
  await goOnline(last.page, 'quick');
  await until('vào hàng chờ', () => last.door.said.slice(from).some(m => m.type === 'queued')); await wait(24_000);
  check('D09-08', 'tắt bot: 24 giây không có đề nghị nào', !last.door.said.slice(from).some(m => m.type === 'offer'));
  check('-', 'không trang nào báo lỗi', devices.every(d => !d.page.problems.length), devices.flatMap(d => d.page.problems));
});
await rm(dir, { recursive: true, force: true, maxRetries: 5 });
