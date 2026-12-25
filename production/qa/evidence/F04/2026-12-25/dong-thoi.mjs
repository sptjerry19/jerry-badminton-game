// F04-01, F04-02, F04-03 (phía máy chủ) và F05-03 với yêu cầu song song thật: 3 tiến trình PHP trên MySQL.
// node production/qa/evidence/F04/2026-12-25/dong-thoi.mjs <backend>
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { jbamFixture } from '../../../../../scripts/jbam-fixture.mjs';
import { jbamStack } from '../../../../../scripts/jbam-stack.mjs';

const [backend] = process.argv.slice(2), names = ['A', 'B', 'C', 'D'];
const fixture = await jbamFixture(backend), stack = await jbamStack({ backend, client: false, env: fixture.env, users: names }).catch(async error => { await fixture.dispose(); throw error; });
const { users, call, query } = stack, all = names.map(name => users[name]);
const count = list => Object.entries(list.reduce((sum, key) => ({ ...sum, [key]: (sum[key] ?? 0) + 1 }), {})).sort().map(([key, n]) => `${key} ×${n}`).join(', ');
const told = answers => count(answers.map(({ status, body }) => status === 200 ? '200' : `${status} ${body?.errors?.code ?? body?.message}`));
const login = async user => (await call('POST', '/login', { email: user.email, password: user.password })).body.data.access_token;
const state = async user => (await call('GET', '/badminton/economy', null, user)).body.data;
const buy = (as, item, price, request = randomUUID()) => call('POST', '/badminton/purchases', { request, item, price }, as);
const ledger = user => query(`select source, amount, balance, item from badminton_ledger where user_id = ${user.id} order by id`);
const reset = () => stack.mysql(['wallets', 'ledger', 'items', 'match_rewards', 'mails'].map(table => `delete from badminton_${table}`).join(';'));
const prices = (opening_coins, items, more = {}) => fixture.config({ badminton_economy: { opening_coins, catalogue: { items: Object.fromEntries(Object.entries(items).map(([id, price]) => [id, { price }])) }, ...more } });
try {
  const second = await Promise.all(all.map(login));

  console.log('F04-01 · 300 xu, V1 giá 300, cùng phiếu M1 gửi 6 lần song song từ hai phiên (ví cũng mở lần đầu trong lúc đó)');
  await prices(300, { 'racket-c': 300 });
  for (const [i, user] of all.entries()) {
    const m1 = randomUUID(), answers = await Promise.all(Array.from({ length: 6 }, (_, n) => buy(n % 2 ? second[i] : user, 'racket-c', 300, m1)));
    const again = await buy(second[i], 'racket-c', 300, m1), other = await buy(user, 'racket-c', 300), now = await state(user), lines = await ledger(user);
    console.log(`  ${user.name}: ${told(answers)}; phiếu cũ ${told([again])}, phiếu mới ${told([other])}; ví ${now.balance}, kho ${now.items}, sổ ${lines.map(l => l.amount)}`);
    assert.equal(new Set([...answers, again].map(a => a.body.data.transaction.id)).size, 1);
    assert.deepEqual([other.status, other.body.errors.code], [409, ['owned']]);
    assert.deepEqual([now.balance, now.items, lines.map(l => l.amount)], [0, ['racket-c'], ['300', '-300']]);
  }

  console.log('F04-02 · 299 xu: giày 300 bị từ chối, rồi áo 200 và quần 200 song song');
  await reset(); await prices(299, { 'shoes-c': 300, 'shirt-c': 200, 'pants-c': 200 });
  for (const [i, user] of all.entries()) {
    const shoes = await buy(user, 'shoes-c', 300), before = await state(user), pair = await Promise.all([buy(user, 'shirt-c', 200), buy(second[i], 'pants-c', 200)]), now = await state(user), lines = await ledger(user);
    console.log(`  ${user.name}: giày ${told([shoes])}, ví ${before.balance}; áo+quần ${told(pair)}; ví ${now.balance}, kho ${now.items}, sổ ${lines.map(l => l.amount)}`);
    assert.deepEqual([shoes.body.errors.code, before.balance, before.items], [['insufficient'], 299, []]);
    assert.equal(told(pair), '200 ×1, 409 insufficient ×1');
    assert.deepEqual([now.balance, now.items.length, lines.map(l => l.amount)], [99, 1, ['299', '-200']]);
  }

  console.log('F04-03 · nhập đồ khách: V1 miễn phí, A1 ngừng dùng, G1 chưa sở hữu, Q1 được phép; hai thiết bị nhập song song');
  await reset(); await fixture.config({ badminton_economy: { catalogue: { version: 2, items: { 'shirt-b': { retired: true } } } } });
  for (const [i, user] of all.entries()) {
    const outfit = { racket: 'racket-b', shirt: 'shirt-b', shoes: 'shoes-c', pants: 'pants-b' }, put = as => call('PUT', '/badminton/outfit', { outfit, guest: true }, as);
    const answers = await Promise.all([put(user), put(second[i]), put(second[i])]), now = await state(user);
    if (!i) console.log(`  ${user.name}: ${JSON.stringify(now.outfit)}, ví ${now.balance}, kho [${now.items}], sổ ${(await ledger(user)).map(l => l.source)}`);
    for (const { body } of answers) assert.deepEqual(body.data.outfit, { racket: 'racket-b', shoes: 'shoes-a', pants: 'pants-b', shirt: 'shirt-a' });
    assert.deepEqual([now.items, now.balance, (await ledger(user)).length], [[], 2450, 1]);
  }

  console.log('F05-03 · số dư 0, đủ điều kiện 10 xu ngày, 30 xu tuần, 100 xu thư mùa; mỗi phần bấm nhận 3 lần song song từ hai phiên');
  await reset(); await prices(0, {}, { match: { coins: 0 }, quests: { daily: { coins: 10 }, weekly: { coins: 30 } } });
  await stack.artisan('badminton:mail', 'season-1', 'Quà mùa 1', 'Cảm ơn bạn.', '100');
  for (const [i, user] of all.entries()) {
    for (let n = 0; n < 3; n++) {
      const body = JSON.stringify({ match: randomUUID(), end: 'score', winner: user.id, gone: null, seconds: 90, endedAt: fixture.now().toISOString(), players: [{ id: user.id }, { id: all[(i + 1) % all.length].id }] });
      const answer = await fetch(`${stack.api}/badminton/match-reports`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-badminton-signature': createHmac('sha256', 'jbam-stack-server-key').update(body).digest('hex') } });
      assert.equal(answer.status, 200);
    }
    const mail = (await state(user)).mails[0].id, claim = (as, what) => call('POST', `/badminton/${what}/claim`, {}, as);
    const answers = await Promise.all(['quests/daily', 'quests/weekly', `mails/${mail}`].flatMap(what => [claim(user, what), claim(second[i], what), claim(second[i], what)]));
    const fresh = await login(user), again = await claim(fresh, `mails/${mail}`), now = await state(fresh), lines = (await ledger(user)).filter(l => l.amount !== '0');
    console.log(`  ${user.name}: ${told(answers)}; đăng nhập lại rồi nhận lại thư ${told([again])}; ví ${now.balance}, đã nhận ${now.quests.map(q => q.claimed)} và ${now.mails[0].claimed}, sổ ${lines.map(l => `${l.source.split(':').slice(0, 2).join(':')} +${l.amount}`).sort().join(', ')}`);
    assert.equal(told(answers), '200 ×9');
    assert.deepEqual([now.balance, now.quests.map(q => q.claimed), now.mails[0].claimed, lines.map(l => l.amount).sort()], [140, [true, true], true, ['10', '100', '30']]);
  }

  console.log('Mã thưởng trận gửi 6 lần song song');
  await reset(); await fixture.config({});
  const [a, b] = all, body = JSON.stringify({ match: randomUUID(), end: 'score', winner: a.id, gone: null, seconds: 90, endedAt: new Date().toISOString(), players: [{ id: a.id }, { id: b.id }] });
  const xp = (await state(a)).xp, sent = await Promise.all(Array.from({ length: 6 }, () => fetch(`${stack.api}/badminton/match-reports`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-badminton-signature': createHmac('sha256', 'jbam-stack-server-key').update(body).digest('hex') } }).then(r => r.status)));
  const after = await Promise.all([state(a), state(b)]);
  console.log(`  ${count(sent)}; A +${after[0].xp - xp} XP, ví ${after.map(s => s.balance)}`);
  assert.deepEqual([count(sent), after[0].xp - xp, after.map(s => s.balance)], ['200 ×6', 50, [2470, 2470]]);
  const errors = Object.values(stack.logs).join('').match(/\.ERROR.*/g) ?? [];
  assert.deepEqual(errors, []);
  console.log('ĐẠT');
} finally { await stack.stop(); await fixture.dispose(); }
