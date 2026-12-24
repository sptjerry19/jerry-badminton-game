// Chạy từ gốc repo sau `npm run build:server`; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README.
// Máy chủ trận thật (dist-server) với API Jbam giả; bản ghi do bộ ghi thật tạo ra từ trận S, D, H của kiểm thử.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
const out = name => path.join('production/qa/evidence/G02/2026-12-24', name);
const API = 5871, MATCH = 5872, dir = await mkdtemp(path.join(tmpdir(), 'g02-')), report = {}, wrong = [];
const check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); };
process.env.JBAM_API_TARGET = 'http://127.0.0.1:' + API; process.env.MATCH_SERVER_TARGET = 'ws://127.0.0.1:' + MATCH;

// --- dữ liệu ---
const { createServer } = await import(pathToFileURL(path.resolve('node_modules/vite/dist/node/index.js')).href);
const loader = await createServer({ root: path.resolve('.'), cacheDir: path.join(dir, 'ssr'), logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom' });
const makers = await loader.ssrLoadModule('/tests/acceptance/replayMatch.ts');
const made = { S: await makers.matchS(), D: await makers.matchD(), H: await makers.matchH() };
await loader.close();
// Bản ghi thứ sáu hết hạn trong lúc chạy.
const LIFE = 45_000, DAY = 86_400_000, start = Date.now(), id = n => `00000000-0000-4000-8000-00000000000${n}`;
const cut = made.S.text.split('\n'); cut.splice(40, 25);
const rows = [
  ['S', 1, made.S.text, start - 1000], ['H', 2, made.H.text, start - 2000], ['D', 3, made.D.text, start - 3000],
  ['Bản mới hơn', 4, made.S.text.replace('{"v":1,', '{"v":999,'), start - 4000], ['Thiếu đoạn', 5, cut.join('\n'), start - 5000],
  ['Sắp hết hạn', 6, made.S.text, start - 14 * DAY + LIFE]];
await mkdir(path.join(dir, 'replays'));
for (const [, n, text] of rows) await writeFile(path.join(dir, 'replays', id(n) + '.json.gz'), gzipSync(text));
await writeFile(path.join(dir, 'matches.jsonl'), rows.map(([name, n, , at]) => JSON.stringify({ result: { v: 1, match: id(n), kind: 'quick', points: 21, court: 'sunset-park', end: 'score', winner: 1, gone: null,
  players: [{ id: 1, side: 'near', character: 'kai', score: 21, smashKmh: 150 }, { id: 2, side: 'far', character: 'mai', score: 19, smashKmh: 140 }], longestRally: 9, seconds: 200,
  startedAt: new Date(at - 200_000).toISOString(), endedAt: new Date(at).toISOString() }, players: [{ id: 1, name: 'Ánh' }, { id: 2, name }] })).sort((a, b) => a.includes(id(6)) ? -1 : b.includes(id(6)) ? 1 : 0).join('\n'));
const token = sub => ['e30', Buffer.from(JSON.stringify({ sub, iat: start / 1000 | 0, exp: (start / 1000 | 0) + 86400 })).toString('base64url'), 'x'].join('.');
const users = { [token(1)]: { id: 1, name: 'Ánh', email: 'a@test' }, [token(3)]: { id: 3, name: 'Chi', email: 'c@test' } };
const api = http((q, r) => {
  const user = users[q.headers.authorization?.slice(7)], me = q.url.startsWith('/api/me');
  r.writeHead(user ? 200 : 401, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: Boolean(user), message: '', data: me ? user : [] }));
}).listen(API, '127.0.0.1');
const server = spawn(process.execPath, ['dist-server/main.js'], { env: { ...process.env, PORT: MATCH, HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${API}/api`, MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl'), MATCH_REPLAY_DIR: path.join(dir, 'replays') }, stdio: ['ignore', 'pipe', 'inherit'] });
let logs = ''; server.stdout.on('data', d => { logs += d; });
for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }

const { withGame, desktop, phone } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
const shown = p => p.evaluate(() => {
  const g = window.__game, w = g.watched, t = s => document.querySelector(s)?.textContent;
  return { view: g.view, score: t('.jb-replay-score strong'), line: t('.jb-replay-line'), tick: w && Math.round(w.player.tick), playing: w?.player.playing,
    shuttle: g.shuttle.state.pos.toArray().map(n => Math.round(n * 100) / 100), held: g.shuttle.held, camera: g.camera.position.toArray(), profile: JSON.stringify(g.profiles.current().profile.recent ?? null) };
});
// Lời từ chối không mang gì của trận.
const empty = text => text.length < 20 && !/head|log|score|S|Ánh/.test(text);
// Bấm highlight rồi đọc và dừng ngay trong cùng một nhịp, trước khi hình kịp chạy tiếp.
const jump = async (p, text) => {
  await p.evaluate(text => { [...document.querySelectorAll('.jb-replay button')].find(b => b.textContent.startsWith(text)).click(); window.__game.watched.player.playing = false; }, text);
  return shown(p);
};
const press = (p, name) => p.locator('.jb-replay').getByRole('button', { name }).click();
try {
  await withGame(async (open, version) => {
    report.chrome = version;
    // --- trận với máy: đơn và đôi, đánh tới hết rồi xem lại từ màn kết quả ---
    const local = async doubles => {
      const p = await open(desktop), label = doubles ? 'trận máy đôi' : 'trận máy đơn';
      await p.evaluate(async doubles => {
        const g = window.__game, d = window.__dev;
        d.autoplayer(true); d.forceRun(true); g.loop.stop();
        g.enter({ kind: 'match', difficulty: 'normal', points: 11, doubles }, false, doubles ? 'night-stadium' : 'jerry-outdoor');
        for (let n = 0; g.view !== 'play'; n++) { if (n > 300) throw new Error('chưa vào trận'); await new Promise(r => setTimeout(r, 100)); }
      }, doubles);
      const { length } = await p.evaluate(async () => {
        const g = window.__game, d = window.__dev;
        for (let n = 0; g.view !== 'result'; n++) { if (n > 900) throw new Error('trận không kết thúc'); d.runSimulation(4); if (n % 10 === 0) await new Promise(r => setTimeout(r)); }
        const text = g.recorder.text(); g.loop.start(); return { length: text.length };
      });
      const before = await p.evaluate(() => ({ score: { ...window.__game.flow.rules.score }, recent: JSON.stringify(window.__game.profiles.current().profile.recent), stored: JSON.stringify(localStorage) }));
      await p.locator('.jb-menu:not([hidden]) .jb-card').getByRole('button', { name: 'Xem lại' }).click();
      await p.waitForFunction(() => window.__game.view === 'replay');
      await p.waitForTimeout(1500); await p.screenshot({ path: out(doubles ? 'may-doi.jpg' : 'may-don.jpg'), type: 'jpeg', quality: 82 });
      const figures = await p.evaluate(() => window.__game.watched.player.seats.map(s => [s.id, s.figure.root.visible, s.figure.root.userData.characterId]));
      check(label + ': đủ người trên sân', figures.length === (doubles ? 4 : 2) && figures.every(f => f[1]), figures);
      await p.evaluate(() => { const { player } = window.__game.watched; player.seek(Infinity, 24); player.playing = false; });
      await p.waitForTimeout(200);
      const end = await shown(p);
      check(label + ': cuối bản ghi đúng tỷ số', end.score === `${before.score.near} – ${before.score.far}` && end.line.includes('Kết thúc'), [end, before.score]);
      await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__game.view === 'result');
      const after = await p.evaluate(() => ({ recent: JSON.stringify(window.__game.profiles.current().profile.recent), stored: JSON.stringify(localStorage) }));
      check(label + ': xem lại không ghi kết quả hay tiến trình', after.recent === before.recent && after.stored === before.stored, [before, after]);
      await p.locator('.jb-menu:not([hidden]) .jb-card').getByRole('button', { name: 'Đấu lại' }).click();
      await p.waitForFunction(() => window.__game.view === 'play' || window.__game.view === 'pause');
      const again = await p.evaluate(() => ({ mode: window.__game.mode, score: window.__game.flow.rules.score, up: window.__game.camera.up.toArray(), partners: Boolean(window.__game.doubles) }));
      check(label + ': đấu lại giữ kiểu trận và bắt đầu 0–0', again.partners === Boolean(doubles) && again.score.near + again.score.far === 0 && again.up[1] === 1, again);
      report[label] = { tỷSố: end.score, ghiMB: +(length / 1e6).toFixed(2) };
      check(label + ': không lỗi trang', !p.errors.length, p.errors); await p.context().close();
    };
    const localDone = Promise.all([local(false), local(true)]);

    // --- lịch sử online ---
    const early = await fetch(`http://127.0.0.1:${MATCH}/badminton/replays?match=${id(6)}`, { headers: { authorization: 'Bearer ' + token(1) } });
    check('trước hạn: người chơi nhận được', early.status === 200 && (await early.text()).includes('"log"'), early.status);
    const member = async (options, who) => {
      const p = await open(options);
      await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [token(who), users[token(who)]]);
      await p.reload(); await p.waitForFunction(() => window.__dev?.state().ready && window.__game?.social.session.user);
      p.errors.length = 0;
      await p.evaluate(() => window.__game.online.open());
      await p.getByRole('button', { name: 'Lịch sử đấu' }).click();
      return p;
    };
    const watch = (p, name) => p.getByRole('button', { name: 'Xem lại trận với ' + name, exact: true }).click();
    const inReplay = p => p.waitForFunction(() => window.__game.view === 'replay', null, { timeout: 30000 });
    // Lời báo phải nằm trong tầm nhìn, dù danh sách đã cuộn xa.
    const inSight = p => p.evaluate(() => { const n = document.querySelector('.jb-online-notice'), r = n.getBoundingClientRect(); return n.contains(document.elementFromPoint(r.x + 20, r.y + r.height / 2)); });
    const notice = p => p.locator('.jb-online-notice').textContent();
    const sized = async (size, options) => {
      const p = await member(options, 1);
      await p.getByRole('button', { name: 'Xem lại trận với S', exact: true }).waitFor();
      await p.screenshot({ path: out(`lich-su-${size}.jpg`), type: 'jpeg', quality: 82 });
      if (size === '1280x720') {
        // G02-01: S và D mở lại hai lần, tới cuối.
        for (const [name, score, points] of [['S', '21 – 19', 40], ['D', '15 – 14', 29], ['S', '21 – 19', 40]]) {
          await watch(p, name); await inReplay(p);
          const course = await p.evaluate(() => { const { player } = window.__game.watched, g = window.__game, seen = []; const n = g.replayScreen.replay.points.length;
            for (let i = 0; i < n; i++) { player.toPoint(i); g.replayScreen.update(); seen.push(document.querySelector('.jb-replay-score strong').textContent + ' ' + document.querySelector('.jb-replay-line').textContent); }
            player.seek(Infinity, 24); return seen; });
          await p.waitForTimeout(150);
          const truth = made[name].truth.points.map((t, i) => `${t.score.near} – ${t.score.far} Pha ${i + 1}/${points} · Giao: ${made[name].head.seats.find(s => s.id === t.server).name}`);
          check(`${name}: từng pha đúng tỷ số và người giao`, JSON.stringify(course) === JSON.stringify(truth), course.filter((c, i) => c !== truth[i]));
          const end = await shown(p); check(`${name}: cuối trận ${score}`, end.score === score, end);
          await press(p, 'Đóng'); await p.getByRole('button', { name: 'Xem lại trận với ' + name, exact: true }).waitFor();
        }
      }
      // G02-02
      await watch(p, 'H'); await inReplay(p); await p.waitForTimeout(700);
      const marks = await p.evaluate(() => { const g = window.__game; return [g.aimRing.root.visible, g.prediction.group.visible, g.impact.group.visible]; });
      check(`H ${size}: không còn vòng ngắm hay điểm rơi trên sân`, marks.every(v => !v), marks);
      const labels = await p.locator('.jb-replay-row').first().innerText();
      check(`H ${size}: hai highlight`, labels.includes('17 chạm') && labels.includes('210 km/h · B2'), labels);
      const at3 = await jump(p, 'Pha dài nhất'), t3 = made.H.truth, places = [], frame = p.locator('.jb-replay');
      check(`H ${size}: pha 3`, at3.line.startsWith('Pha 3/') && at3.score === `${t3.points[2].score.near} – ${t3.points[2].score.far}`, at3);
      await p.evaluate(() => { const { player } = window.__game.watched; player.seek(player.tick + 260); });
      for (let turn = 0; turn < 4; turn++) {
        await p.waitForTimeout(250);
        const s = await shown(p); places.push(s);
        await p.screenshot({ path: out(`goc-${turn + 1}-${size}.jpg`), type: 'jpeg', quality: 82 });
        await press(p, /^Góc/);
      }
      check(`H ${size}: đổi bốn góc không đổi thời điểm, điểm, cầu`, new Set(places.map(s => JSON.stringify([s.tick, s.score, s.line, s.shuttle]))).size === 1 && new Set(places.map(s => String(s.camera))).size === 4, places);
      const truth3 = t3.places.get(places[0].tick).shuttle.toArray();
      check(`H ${size}: cầu đúng chỗ của trận gốc`, places[0].shuttle.every((v, n) => Math.abs(v - truth3[n]) < .1), [places[0].shuttle, truth3]);
      const at7 = await jump(p, 'Đập nhanh nhất'); check(`H ${size}: pha 7`, at7.line.startsWith('Pha 7/') && at7.score === `${t3.points[6].score.near} – ${t3.points[6].score.far}` && at7.held, at7);
      await p.evaluate(() => window.__game.watched.player.toPoint(1));
      const back = p.locator('.jb-replay').getByRole('button', { name: 'Pha trước' }); await back.focus(); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
      check(`H ${size}: ở pha đầu nút Pha trước vẫn giữ tiêu điểm`, await p.evaluate(() => document.activeElement?.textContent.includes('Pha trước')) && (await shown(p)).line.startsWith('Pha 1/'));
      await jump(p, 'Đập nhanh nhất');
      await press(p, 'Pha trước'); check(`H ${size}: pha trước`, (await shown(p)).line.startsWith('Pha 6/'));
      await frame.getByRole('slider').focus(); const from = (await shown(p)).tick; await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(100);
      check(`H ${size}: phím mũi tên tua 5 giây`, from - (await shown(p)).tick === 600, [from, (await shown(p)).tick]);
      await p.keyboard.press('End'); await p.waitForTimeout(100);
      check(`H ${size}: kéo thanh thời gian tới cuối`, (await shown(p)).tick === await p.evaluate(() => window.__game.replayScreen.replay.end));
      const overlap = await p.evaluate(() => [...document.querySelectorAll('.jb-replay button:not([hidden]), .jb-replay input')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || r.width < 24; }).map(b => b.textContent));
      check(`H ${size}: mọi nút nằm trong màn hình`, !overlap.length, overlap);
      await press(p, 'Đóng'); await p.waitForFunction(() => window.__game.view === 'online');
      check(`H ${size}: đóng thì về đúng dòng trong lịch sử`, await p.evaluate(() => document.activeElement?.querySelector('strong')?.textContent) === 'H');
      await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      check(`H ${size}: Enter thừa sau khi đóng không mở lại`, (await shown(p)).view === 'online');
      // G02-04
      const kept = await Promise.all([4, 5].map(n => readFile(path.join(dir, 'replays', id(n) + '.json.gz'))));
      for (const [name, text, file] of [['Bản mới hơn', 'không tương thích', 'khong-tuong-thich'], ['Thiếu đoạn', 'thiếu hoặc hỏng', 'thieu-du-lieu']]) {
        await watch(p, name); await p.waitForFunction(t => document.querySelector('.jb-online-notice').textContent.includes(t), text);
        check(`${name} ${size}: báo lỗi, không phát`, (await shown(p)).view === 'online' && await inSight(p), await notice(p));
        await p.screenshot({ path: out(`${file}-${size}.jpg`), type: 'jpeg', quality: 82 });
      }
      check(`${size}: tệp gốc không đổi`, (await Promise.all([4, 5].map(n => readFile(path.join(dir, 'replays', id(n) + '.json.gz'))))).every((b, n) => b.equals(kept[n])));
      // Hai lần bấm gần nhau, trận bấm trước lại tới sau: chỉ trận bấm sau được mở.
      await p.route(url => url.pathname.endsWith('/replays') && url.searchParams.get('match') === id(3), async r => { await new Promise(done => setTimeout(done, 1500)); await r.continue(); });
      await watch(p, 'D'); await watch(p, 'S'); await inReplay(p); await p.waitForTimeout(2200);
      check(`${size}: bấm hai trận thì trận bấm sau được giữ`, await p.evaluate(() => window.__game.replayScreen.replay.points.length) === 40);
      await press(p, 'Đóng');
      // D, S rồi lại D trong lúc cả hai còn tải: D được bấm sau cùng.
      await p.route(url => url.pathname.endsWith('/replays') && url.searchParams.get('match') === id(1), async r => { await new Promise(done => setTimeout(done, 2500)); await r.continue(); });
      await watch(p, 'D'); await watch(p, 'S');
      await p.evaluate(() => [...document.querySelectorAll('.jb-online-history li')].find(li => li.querySelector('strong').textContent === 'D').querySelector('button').click());
      await inReplay(p); await p.waitForTimeout(3000);
      check(`${size}: bấm lại trận đầu thì trận đó được mở`, await p.evaluate(() => window.__game.replayScreen.replay.points.length) === 29);
      await press(p, 'Đóng');
      check(`${size}: mở được bản hợp lệ sau bản hỏng`, true);
      // G02-03
      const outsider = await fetch(`http://127.0.0.1:${MATCH}/badminton/replays?match=${id(1)}`, { headers: { authorization: 'Bearer ' + token(3) } });
      check('người ngoài không nhận nội dung', outsider.status === 404 && empty(await outsider.text()), outsider.status);
      if (size === '844x390') {
        await p.waitForTimeout(Math.max(0, start + LIFE + 500 - Date.now()));
        await watch(p, 'Sắp hết hạn'); await p.waitForFunction(() => document.querySelector('.jb-online-notice').textContent.includes('hết hạn'));
        check('báo hết hạn nhìn thấy được', await inSight(p));
        await p.screenshot({ path: out('het-han-844x390.jpg'), type: 'jpeg', quality: 82 });
        const late = await fetch(`http://127.0.0.1:${MATCH}/badminton/replays?match=${id(6)}`, { headers: { authorization: 'Bearer ' + token(1) } });
        check('đúng hạn: không trả dữ liệu', late.status === 410 && empty(await late.text()), late.status);
        await p.getByRole('button', { name: 'Quay lại' }).click(); await p.getByRole('button', { name: 'Lịch sử đấu' }).click();
        await p.getByRole('button', { name: 'Xem lại trận với S', exact: true }).waitFor();
        check('sau hết hạn vẫn về được lịch sử, trận cũ không còn nút xem lại', !await p.getByRole('button', { name: 'Xem lại trận với Sắp hết hạn', exact: true }).count());
      }
      report['lỗi mạng của trang ' + size] = [...new Set(p.errors)]; await p.context().close();
    };
    await Promise.all([localDone, sized('1280x720', desktop), sized('844x390', phone)]);
  });
} finally { server.kill(); api.close(); await rm(dir, { recursive: true, force: true }); }
report.kếtLuận = wrong.length ? 'hỏng: ' + wrong.join('; ') : 'đạt tất cả';
await writeFile(out('g02.json'), JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
process.exit(wrong.length ? 1 : 0);
