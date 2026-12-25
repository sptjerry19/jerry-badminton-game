// F04-05 với máy chủ trận thật: hai người chơi do máy điều khiển đánh đủ 11 điểm qua WebSocket, Jbam tắt lúc trận kết thúc, máy chủ trận khởi động lại hai lần.
// node production/qa/evidence/F04/2026-12-25/tran-that.mjs <backend>
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { copyFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { jbamFixture } from '../../../../../scripts/jbam-fixture.mjs';
import { jbamStack } from '../../../../../scripts/jbam-stack.mjs';

const [backend] = process.argv.slice(2), root = path.resolve(fileURLToPath(import.meta.url), '../../../../../..');
const { module: { OnlineSession } } = await runnerImport(path.join(root, 'src/online/OnlineSession.ts'), { root, configFile: false, logLevel: 'error' });
const fixture = await jbamFixture(backend), stack = await jbamStack({ backend, root, env: fixture.env, users: ['A', 'B'] }).catch(async error => { await fixture.dispose(); throw error; });
const { users: { A, B }, call, query } = stack, wait = ms => new Promise(done => setTimeout(done, ms));
const until = async (what, test, seconds = 20) => { for (let i = 0; i < seconds * 10; i++) { if (await test()) return; await wait(100); } throw new Error(`${what}: quá ${seconds} s`); };
const wallet = async () => (await Promise.all([A, B].map(async user => (await call('GET', '/badminton/economy', null, user)).body.data))).map(s => `${s.xp} XP, ${s.balance} xu`).join(' | ');
const rewards = async match => (await query(`select user_id, xp, coins from badminton_match_rewards where match_id = '${match}'`)).length;
const log = event => stack.logs.match.split('\n').filter(line => line.includes(`"event":"${event}"`)).map(line => JSON.parse(line));
const t0 = Date.now(), say = text => console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s  ${text}`);
const sessions = [];
try {
  await fixture.config({ badminton_economy: { opening_coins: 10 } });
  await wallet(); await stack.mysql('update badminton_profiles set xp = 100');
  say(`trước trận: ${await wallet()}`);

  const play = async () => {
    const [a, b] = [A, B].map(user => { const s = new OnlineSession({ url: `${stack.match}/badminton/ws`, token: async () => user.token }); sessions.push(s); return s; });
    a.create({ points: 11, court: 'jerry-outdoor', character: 'kai' }); await until('phòng', () => a.state.room);
    b.join(a.state.room.code, 'mai'); await until('đủ hai người', () => a.state.room.players.length === 2 && b.state.room);
    a.setReady(true); b.setReady(true); await until('vào trận', () => a.client?.latest && b.client?.latest);
    // Both only serve, so every serve in court is a point.
    const serve = setInterval(() => { for (const s of [a, b]) { const now = s.client?.latest; if (now?.phase === 'serving' && now.server === s.state.side) { s.client.press('powerPressed'); setTimeout(() => s.client?.press('powerReleased'), 120); } } }, 400);
    return { a, b, stop: () => clearInterval(serve) };
  };
  const first = await play(), score = () => first.a.client?.latest?.score ?? {};
  say('trận M bắt đầu trên máy chủ thật');
  await until('gần xong', () => Math.max(score().near ?? 0, score().far ?? 0) >= 9, 150);
  await stack.stopApi(); say(`tỷ số ${score().near}–${score().far}: tắt Jbam`);
  await until('trận M xong', () => log('result').length, 60); first.stop();
  const m = log('result')[0]; say(`M xong: end=${m.end}, ${m.players.map(p => p.score).join('–')}, ${m.seconds} s, thắng ${m.winner === A.id ? 'A' : 'B'}`);
  await until('báo lỗi', () => log('report-failed').length);
  const unpaid = `${stack.historyFile}.unpaid`; assert.deepEqual(JSON.parse(await readFile(unpaid, 'utf8')).map(r => r.match), [m.match]);
  await copyFile(unpaid, `${unpaid}.copy`);
  for (const s of sessions.splice(0)) s.leave();
  await stack.stopMatch(); await stack.startMatch(); say('khởi động lại máy chủ trận, Jbam vẫn tắt');
  await stack.startApi(); await until('Jbam nhận báo cáo', async () => (await readFile(unpaid, 'utf8')) === '[]', 40);
  const paid = await wallet(); say(`Jbam bật lại, báo cáo tới nơi: ${paid}`);
  assert.equal(paid, '150 XP, 30 xu | 150 XP, 30 xu'); assert.equal(await rewards(m.match), 2);

  await stack.stopMatch(); await copyFile(`${unpaid}.copy`, unpaid); await stack.startMatch();
  await until('gửi lại', async () => (await readFile(unpaid, 'utf8')) === '[]');
  say(`khởi động lại, máy chủ trận gửi lại M: ${await wallet()}, ${await rewards(m.match)} dòng thưởng (A, B)`);
  assert.equal(await wallet(), paid); assert.equal(await rewards(m.match), 2);

  const second = await play(); await wait(4000); second.stop(); await stack.stopMatch(); await stack.startMatch(); await wait(1500);
  say(`tắt máy chủ giữa trận sau: ${await wallet()}`); assert.equal(await wallet(), paid);
  const cancelled = { ...m, match: randomUUID(), end: 'service', winner: null, gone: null }, body = JSON.stringify(cancelled);
  const answer = await fetch(`${stack.api}/badminton/match-reports`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-badminton-signature': createHmac('sha256', 'jbam-stack-server-key').update(body).digest('hex') } });
  say(`bản ghi trận hủy ký đúng gửi thẳng tới Jbam: HTTP ${answer.status}, ${await wallet()}, ${await rewards(cancelled.match)} dòng thưởng`);
  assert.equal(await wallet(), paid); assert.equal(await rewards(cancelled.match), 0);
  const lines = await query(`select source, amount from badminton_ledger where user_id = ${A.id}`); say(`sổ của A: ${lines.map(l => `${l.source.replace(m.match, 'M')} ${l.amount}`).join(', ')}`);
  assert.equal(lines.length, 2);
  console.log('ĐẠT');
} finally { for (const s of sessions) s.leave(); await stack.stop(); await fixture.dispose(); }
process.exit(0);
