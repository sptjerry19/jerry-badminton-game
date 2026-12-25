// D02-05 on MySQL 8.4 with Jbam's own migrations: upgrade twice, then restore a backup elsewhere and upgrade that. See README.md.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { evidence, goOnline, until } from '../../../../../scripts/jbam-play.mjs';

/** From here on migrations belong to the game's account features; everything before is the older version. */
const NEW = '2026_12_23', PASSWORD = 'Jbam-stack-1!', NAMES = ['An', 'Binh'];
const work = await mkdtemp(path.join(tmpdir(), 'd02-05-')), history = path.join(work, 'matches.jsonl'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const files = (await readdir(path.join(process.env.JBAM_BACKEND, 'database/migrations'))).filter(f => f.endsWith('.php')).sort(), old = files.filter(f => f < NEW), added = files.filter(f => f >= NEW);
let backup, before, people;

/** Every row of the older tables, and who owns what. */
async function state({ query }) {
  const tables = (await query('SHOW TABLES')).map(row => Object.values(row)[0]), rows = {};
  for (const table of tables) rows[table] = (await query(`CHECKSUM TABLE \`${table}\``))[0].Checksum;
  return { tables, rows, owners: await query('SELECT u.id user_id, u.name, u.member_id, e.id item, e.name item_name, e.category FROM users u JOIN members m ON m.id = u.member_id LEFT JOIN member_equipments e ON e.member_id = m.id ORDER BY u.id, e.id') };
}
/** Rows that point at nothing, over every foreign key, plus the owner of an item, which has no key. */
async function orphans({ query }) {
  const keys = await query("SELECT TABLE_NAME t, COLUMN_NAME c, REFERENCED_TABLE_NAME r, REFERENCED_COLUMN_NAME k FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL");
  keys.push({ t: 'member_equipments', c: 'member_id', r: 'members', k: 'id' }, { t: 'users', c: 'member_id', r: 'members', k: 'id' });
  const found = await query(keys.map(({ t, c, r, k }) => `SELECT '${t}.${c}' k, COUNT(*) n FROM \`${t}\` x LEFT JOIN \`${r}\` y ON y.\`${k}\` = x.\`${c}\` WHERE x.\`${c}\` IS NOT NULL AND y.\`${k}\` IS NULL`).join(' UNION ALL '));
  return { keys: keys.length, found: found.filter(row => row.n !== '0') };
}
const old_ = (now, then) => Object.keys(then.rows).filter(t => t !== 'migrations' && now.rows[t] !== then.rows[t]);

/** The older version: its own schema, two members made by Jbam's own sign-up, three things they own, and one finished match. */
async function older(tools) {
  await tools.artisan('migrate', '--force', '--no-interaction', ...old.map(f => '--path=database/migrations/' + f));
  await tools.artisan('tinker', '--execute', NAMES.map(name => `app(App\\Services\\Auth\\AuthService::class)->register(['name' => '${name}', 'email' => '${name.toLowerCase()}@example.test', 'password' => '${PASSWORD}']);`).join(' '));
  people = await tools.query('SELECT id, member_id, name FROM users ORDER BY id');
  const [an, binh] = people;
  await tools.artisan('tinker', '--execute', [[an, 'Vợt cũ của An', 'racket'], [an, 'Giày của An', 'shoes'], [binh, 'Áo của Bình', 'shirt']]
    .map(([who, name, category]) => `App\\Models\\MemberEquipment::create(['member_id' => ${who.member_id}, 'name' => '${name}', 'category' => '${category}']);`).join(' '));
  const result = { v: 1, match: '3f0c1f7e-2b1f-4b57-9d1a-0d0205000001', kind: 'private', points: 11, court: 'jerry-outdoor', end: 'score', winner: Number(an.id), gone: null, longestRally: 9, seconds: 180, startedAt: '2026-12-20T10:00:00.000Z', endedAt: '2026-12-20T10:03:00.000Z',
    players: [{ id: Number(an.id), side: 'near', character: 'kai', score: 11, smashKmh: 155 }, { id: Number(binh.id), side: 'far', character: 'mai', score: 7, smashKmh: 141 }] };
  await writeFile(history, '\n' + JSON.stringify({ result, players: people.map(p => ({ id: Number(p.id), name: p.name })) }));
  before = await state(tools); backup = await tools.dump();
}
/** Members, items and match of `before`, as the new version serves them to their owners. */
async function readsBack(stack, check, where) {
  const http = stack.match.replace('ws', 'http'), seen = [];
  for (const { id, member_id, name } of people) {
    const login = await stack.call('POST', '/login', { email: name.toLowerCase() + '@example.test', password: PASSWORD }), token = login.body.data?.access_token;
    const items = await stack.call('GET', `/members/${member_id}/custom-equipments`, null, token), matches = await (await fetch(http + '/badminton/matches', { headers: { authorization: `Bearer ${token}` } })).json();
    seen.push({ id: String(login.body.data?.user.id), items: items.body.data?.map(i => i.name).sort(), match: matches.matches?.map(m => [m.match.slice(-3), m.outcome, m.opponent.name, m.score.join('–')].join(' ')) });
  }
  check('D02-05', where + ': đăng nhập cả hai, mỗi người đọc đúng đồ và trận của mình', same(seen, [{ id: people[0].id, items: ['Giày của An', 'Vợt cũ của An'], match: ['001 won Binh 11–7'] }, { id: people[1].id, items: ['Áo của Bình'], match: ['001 lost An 7–11'] }]), seen);
  return seen;
}

try {
  await evidence('d02-05-nang-cap', { users: [], seed: older, matchEnv: { MATCH_HISTORY_FILE: history } }, async ({ stack, check }) => {
    check('D02-05', 'kho cũ: chưa có bảng nào của game, 2 hồ sơ, 3 món, 1 trận', added.length >= 2 && !before.tables.some(t => t === 'game_progress' || t === 'badminton_profiles') && people.length === 2 && before.owners.length === 3, { oldMigrations: old.length, newMigrations: added.map(f => f.slice(0, -4)) });
    const first = await state(stack), again = await stack.artisan('migrate', '--force', '--no-interaction'), second = await state(stack);
    check('D02-05', 'nâng cấp lần 1: thêm bảng mới, không bảng cũ nào đổi một dòng', added.every(f => !f.includes('create_') || first.tables.length > before.tables.length) && !old_(first, before).length && same(first.owners, before.owners), { tables: [before.tables.length, first.tables.length], changed: old_(first, before) });
    check('D02-05', 'nâng cấp lần 2: không còn gì để làm, dữ liệu y hệt lần 1', again.includes('Nothing to migrate') && same(second, first), again.trim());
    const lost = await orphans(stack); check('D02-05', 'không có bản ghi mồ côi', !lost.found.length, lost);
    await readsBack(stack, check, 'kho nâng cấp');
  });
  const failed = process.exitCode;
  const copy = path.join(work, 'restored.jsonl'); await writeFile(copy, await readFile(history));
  await evidence('d02-05-phuc-hoi', { users: [], seed: ({ load }) => load(backup), matchEnv: { MATCH_HISTORY_FILE: copy } }, async ({ stack, device, check, shot }) => {
    const now = await state(stack), lost = await orphans(stack);
    check('D02-05', 'bản sao phục hồi vào kho khác rồi nâng cấp: đúng từng dòng và chủ sở hữu', !old_(now, before).length && same(now.owners, before.owners) && now.tables.includes('badminton_profiles'), { backupBytes: backup.length, database: stack.db, changed: old_(now, before) });
    check('D02-05', 'không có bản ghi mồ côi', !lost.found.length, lost);
    await readsBack(stack, check, 'kho phục hồi');
    // The new parts work for both old members, each apart from the other.
    const codes = await stack.artisan('tinker', '--execute', `foreach ([${people.map(p => p.id)}] as $id) { $a = app(App\\Services\\Badminton\\GameProfile::class); echo $a->of($id)->friend_code.' '.$a->of($id)->friend_code.PHP_EOL; }`);
    const pairs = codes.trim().split(/\r?\n/).map(line => line.trim().split(' '));
    check('D02-05', 'hồ sơ game tạo cho mỗi người một mã, gọi lại không đổi', pairs.length === 2 && pairs.every(([a, b]) => a?.length === 8 && a === b) && pairs[0][0] !== pairs[1][0]);
    for (const [n, { id, name }] of people.entries()) {
      const { page, context } = await device(null, { channel: n ? 'msedge' : 'chrome' });
      await page.locator('.jb-login').click(); await page.fill('input[name=email]', name.toLowerCase() + '@example.test'); await page.fill('input[name=password]', PASSWORD); await page.locator('.jb-account-form .jb-primary').click();
      await until('signed in', async () => (await page.locator('.jb-profile').textContent()).includes(name)); await page.keyboard.press('Escape');
      await goOnline(page, 'room'); await page.getByRole('button', { name: 'Lịch sử đấu' }).click();
      const row = await until('history', async () => (await page.locator('.jb-online-history li').first().innerText().catch(() => '')).replace(/\s+/g, ' '));
      check('D02-05', `${name} đăng nhập trong game và thấy đúng trận cũ`, row.includes(n ? 'Thua An 7 – 11' : 'Thắng Binh 11 – 7') && await page.locator('.jb-online-history li').count() === 1, { id, row });
      await shot(page, 'D02-05-' + name); await context.close();
    }
  });
  process.exitCode ||= failed;
} finally { await rm(work, { recursive: true, force: true }); }
