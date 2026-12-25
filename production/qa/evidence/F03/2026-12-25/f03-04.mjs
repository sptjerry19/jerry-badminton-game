// F03-04 trong Chrome. Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS, PORT và SERVER_DIR như README của G04.
// Máy chủ trận thật (bản build), API Jbam giả. Người chơi không đánh lượt nào nên kết quả là 0/10; vòng lặp game được đẩy nhanh.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const HERE = 'production/qa/evidence/F03/2026-12-25', SERVER = path.resolve(process.env.SERVER_DIR || 'dist-server', 'main.js');
const API = Number(process.env.PORT) + 100, MATCH = API + 1, dir = await mkdtemp(path.join(tmpdir(), 'f03-')), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); console.log(ok ? 'đạt ' : 'HỎNG', name, ok ? '' : JSON.stringify(seen)); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;
const now = Date.now() / 1000 | 0, token = ['e30', Buffer.from(JSON.stringify({ sub: 1, iat: now, exp: now + 86400 })).toString('base64url'), 'x'].join('.'), user = { id: 1, name: 'Ánh', email: 'u1@test' };
const api = http((q, r) => {
  const known = q.headers.authorization === 'Bearer ' + token;
  r.writeHead(known ? 200 : 401, { 'content-type': 'application/json' });
  r.end(JSON.stringify({ success: known, message: '', data: q.url === '/api/me/game-progress' ? { version: 0, data: null } : q.url.startsWith('/api/me') ? user : [] }));
}).listen(API, '127.0.0.1');
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', SERVER], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', ACADEMY_BOARD: 'on', JBAM_API_URL: `http://127.0.0.1:${API}/api`, GAME_DB_FILE: path.join(dir, 'game.db') }, stdio: ['ignore', 'pipe', 'inherit'] });
let logs = ''; server.stdout.on('data', d => { logs += d; });
for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
const { withGame, desktop } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const board = async () => (await (await fetch(`http://127.0.0.1:${MATCH}/badminton/api/ranking?by=lesson&lesson=6`, { headers: { authorization: 'Bearer ' + token } })).json()).rows;
/** Mười lượt chính thức của bài 6 mà không đánh. `hold` ms giữa lượt 9 và 10, vì máy chủ không nhận bài xong dưới 30 giây. */
const run = async (p, hold) => {
  await p.evaluate(() => { const g = window.__game; g.show('academy'); g.lessons.select(6); g.lessons.resetOfficial(); });
  for (let n = 0; n < 10; n++) {
    if (n === 9) await p.waitForTimeout(hold);
    await p.evaluate(async () => {
      const g = window.__game; g.enterAcademy('official');
      for (let n = 0; !g.lessons.academyActive; n++) { if (n > 100) throw new Error('lượt không bắt đầu: ' + g.view); await new Promise(r => setTimeout(r, 50)); }
      for (let n = 0; g.lessons.academyActive; n++) { if (n > 600) throw new Error('lượt không kết thúc: ' + g.view); if (g.view === 'paused') g.resume?.(); for (let k = 0; k < 5; k++) g.loop.advance(.05); await new Promise(r => setTimeout(r, 10)); }
    });
  }
};
const local = p => p.evaluate(() => JSON.stringify(window.__game.profiles.current().profile.academyBest?.[6] ?? null));
try {
  await withGame(async open => {
    // --- khách ---
    const guest = await open(desktop), asked = []; guest.on('request', q => { if (q.url().includes('/academy/')) asked.push(q.method()); });
    await run(guest, 0);
    check('khách: học đủ 10 lượt, có kết quả riêng, không gọi máy chủ', asked.length === 0 && await local(guest) !== 'null', [asked, await local(guest)]);
    await guest.context().close();

    // --- thành viên, mất câu trả lời lần đầu ---
    const p = await open(desktop), calls = [];
    await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [token, user]);
    await p.reload(); await p.waitForFunction(() => window.__dev?.state().ready && window.__game?.social.session.user, null, { timeout: 60000 });
    p.on('request', q => { if (q.url().includes('/academy/')) calls.push([q.method(), new URL(q.url()).pathname.split('/').at(-1), q.postData()]); });
    let lost = 0;
    await p.route('**/academy/sessions/*', async r => { if (lost++) return r.continue(); await r.fetch(); await r.abort(); });
    p.errors.length = 0;
    await run(p, 31000);
    for (let n = 0; lost < 2 && n < 100; n++) await p.waitForTimeout(100);
    await p.waitForTimeout(1000);
    const puts = calls.filter(c => c[0] === 'PUT'), rows = await board();
    check('thành viên: mở một phiên, gửi lại đúng mã phiên khi mất câu trả lời', calls.filter(c => c[0] === 'POST').length === 1 && puts.length === 2 && puts[0][1] === puts[1][1] && puts[0][2] === '{"correct":0}', calls);
    check('bảng bài 6 có đúng một dòng 0/10 của người đó', rows.length === 1 && rows[0].id === 1 && rows[0].value === 0, rows);
    await p.evaluate(() => { window.__game.show('hub'); window.__game.hub.open('ranking', { by: 'lesson', lesson: '6' }); });
    await p.locator('.jb-hub-body').getByText('Được máy chủ ghi nhận nghĩa là').waitFor(); await p.locator('.jb-hub-body').getByText('0/10').first().waitFor();
    await p.screenshot({ path: path.join(HERE, 'bang-bai-hoc-1280x720.jpg'), type: 'jpeg', quality: 82 });
    check('không lỗi ngoài lần mất mạng cố ý', !p.errors.length, p.errors);
  });
} catch (error) { wrong.push(String(error)); report['dừng giữa chừng'] = String(error.stack).slice(0, 900); console.log(error.stack); }
finally { server.kill('SIGTERM'); api.close(); await rm(dir, { recursive: true }); }
await writeFile(path.join(HERE, 'f03-04.json'), JSON.stringify(report, null, 1) + '\n');
if (wrong.length) { console.log('HỎNG:', wrong); process.exitCode = 1; }
