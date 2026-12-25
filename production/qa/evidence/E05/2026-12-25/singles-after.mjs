// E05-05 trong Chrome: một trang chơi trọn trận đôi online, rồi trong cùng trang đó sang trận đơn online và 12 bài Học viện.
// Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README; MAY_CHU là máy chủ trận đã build. Ba người kia là phiên online thật chạy trong Node.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { account, table, token } from './players.mjs';
const PORT = Number(process.env.PORT || 5751), MATCH = PORT + 10, out = name => path.join(import.meta.dirname, name), COURT = 'professional-arena';
process.env.PORT = String(PORT); process.env.JBAM_API_TARGET = `http://127.0.0.1:${MATCH + 1}`; process.env.MATCH_SERVER_TARGET = `ws://127.0.0.1:${MATCH}`;
const { withGame, desktop } = await import(pathToFileURL(path.join(import.meta.dirname, '../../G01/2026-12-24/harness.mjs')).href);
const report = {}, wrong = [], check = (name, ok, seen) => { report[name] = ok ? 'đạt' : { hỏng: seen ?? null }; if (!ok) wrong.push(name); console.log(ok ? 'đạt ' : 'HỎNG', name, ok ? '' : JSON.stringify(seen)); };
const { Person, records, until, close } = await table(MATCH);
try {
  await withGame(async (open, version) => {
    report.chrome = version;
    const p = await open(desktop), on = (fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
    await p.evaluate(([t, u]) => { localStorage.setItem('bm_token', t); localStorage.setItem('bm_user', JSON.stringify(u)); }, [token(1), account(1)]);
    await p.reload(); await on(() => window.__dev?.state().ready && window.__game?.social.session.user); p.errors.length = 0;
    const mate = new Person(2), rivals = [new Person(3), new Person(4)];
    // Đối thủ chỉ giao, không đỡ: mỗi pha vài giây mà vẫn là trận 11 điểm thật.
    for (const r of rivals) r.idle = true;
    const room = async (format, others) => {
      await p.evaluate(([format, court]) => { window.__game.online.open(); window.__game.online.session.create({ format, points: 11, court, character: 'kai' }); }, [format, COURT]);
      await on(format => { const { room } = window.__game.online.session.state; return room?.state === 'waiting' && room.format === format; }, format);
      const code = await p.evaluate(() => window.__game.online.session.state.room.code);
      for (const [n, o] of others.entries()) { o.session.join(code, o.character); await until(() => 'vào phòng', () => o.state.room?.players.length === n + 2, 20); }
      await on(n => window.__game.online.session.state.room.players.length === n, others.length + 1);
      for (const o of others) o.session.setReady(true);
      await p.evaluate(() => window.__game.online.session.setReady(true));
      await on(() => window.__game.view === 'play' && window.__game.online.match && window.__game.online.session.client?.latest);
      await p.evaluate(async () => {
        const { AutoPlayer } = await import('/badminton/prototypes/match-server/AutoPlayer.ts'), g = window.__game, { client, state } = g.online.session;
        const bot = new AutoPlayer(client, state.side, 7, state.room.format === 'doubles' ? state.seat : undefined); g.stepOnline = () => bot.think();
      });
    };
    /** Những gì chỉ trận đôi mới có, như người chơi thấy. */
    const seen = () => p.evaluate(() => {
      const g = window.__game, figures = g.scene.children.filter(o => o.userData.characterId && o.visible), shown = e => Boolean(e) && !e.hidden && e.getClientRects().length > 0;
      return { người: figures.length, 'trận đôi': Boolean(g.doubles), 'nút gọi đồng đội': shown(document.querySelector('.jb-calls')), 'vòng dưới chân': [...g.seatMarkers.rings.values()].filter(r => r.visible).length,
        'dòng chat trong trận': [...document.querySelectorAll('.jb-chat.is-court .jb-chat-feed p')].map(l => l.textContent), 'chọn nhắn cho đội': [...document.querySelectorAll('.jb-chat.is-court .jb-chat-to')].some(b => !b.hidden), tên: Object.values(g.rosterLabels() ?? {}) };
    });
    // Tin trên sân tự mất sau 6 giây; ở đây giữ 10 phút, để tin đội cũ chỉ có thể mất vì đổi trận.
    await p.evaluate(async () => { (await import('/badminton/src/ui/QuickChat.ts')).quickChatConfig.lineMs = 600000; });
    await room('doubles', [mate, ...rivals]); await p.waitForTimeout(1500);
    mate.session.chat('defend', 'team'); await on(() => document.querySelectorAll('.jb-chat.is-court .jb-chat-feed p').length > 0);
    const pair = await seen(); report['lúc đánh đôi'] = pair;
    check('trận đôi: bốn người, có nút gọi, vòng và tin đội', pair.người === 4 && pair['trận đôi'] && pair['nút gọi đồng đội'] && pair['vòng dưới chân'] === 4 && pair['dòng chat trong trận'].length > 0 && pair['chọn nhắn cho đội'], pair);
    await p.screenshot({ path: out('dang-danh-doi.jpg'), type: 'jpeg', quality: 82 });
    await on(() => { const { near, far } = window.__game.online.match.scene.score; return near + far >= 4; }, null, 120000);
    const kept = await seen(); check('tin đội còn trên sân sau bốn điểm (tin không tự mất trong lần đo này)', kept['dòng chat trong trận'].some(t => t.includes('(đội)')), kept);
    await on(() => window.__game.online.session.state.room?.state === 'over', null, 300000);
    const [first] = records(); check('trận đôi kết thúc theo điểm', first?.end === 'score' && first.players.length === 4, first); report['tỷ số đôi'] = first?.players.map(q => `${q.seat} ${q.score}`).join(', ');
    for (const o of [mate, ...rivals]) o.session.leave();
    await p.evaluate(() => window.__game.online.session.leave()); await on(() => !window.__game.online.session.state.room);

    // Cùng trang, không tải lại: trận đơn với người vừa là đồng đội.
    mate.idle = true; await room('singles', [mate]);
    const start = await seen(); report['vào trận đơn ngay sau đó'] = start;
    check('trận đơn: đúng hai người, không nút gọi, không vòng, không tin đội cũ', start.người === 2 && !start['trận đôi'] && !start['nút gọi đồng đội'] && start['vòng dưới chân'] === 0 && !start['dòng chat trong trận'].length && !start['chọn nhắn cho đội'], start);
    await on(() => { const { near, far } = window.__game.online.match.scene.score; return near + far >= 2; }, null, 90000);
    const later = await seen(); check('trận đơn sau hai điểm vẫn chỉ hai người', later.người === 2 && !later['nút gọi đồng đội'] && !later['dòng chat trong trận'].length, later);
    await p.screenshot({ path: out('don-ngay-sau-doi.jpg'), type: 'jpeg', quality: 82 });
    mate.session.leave(); await p.evaluate(() => { delete window.__game.stepOnline; window.__game.online.leave(); window.__game.runtime.forceRun = true; });

    const lessons = [];
    for (let n = 1; n <= 12; n++) {
      await p.evaluate(n => { const g = window.__game; g.lessons.select(n); g.enterAcademy('sample'); }, n);
      await on(() => window.__game.view === 'play' && window.__game.lessons.active); await p.waitForTimeout(1200);
      lessons.push({ bài: n, ...await seen() });
      if (n === 12) await p.screenshot({ path: out('bai-12-sau-doi.jpg'), type: 'jpeg', quality: 82 });
    }
    report['12 bài'] = lessons.map(l => `bài ${l.bài}: ${l.người} người`).join(', ');
    check('12 bài sau trận đôi: không người thứ ba, không gì của trận đôi', lessons.every(l => l.người === (l.bài === 12 ? 2 : 1) && !l['trận đôi'] && !l['nút gọi đồng đội'] && l['vòng dưới chân'] === 0), lessons);
    const errors = [...new Set(p.errors)].filter(e => e !== '401 /api/me'); check('không lỗi trang', !errors.length, errors);
  });
} catch (error) { check('chạy hết kịch bản', false, String(error).slice(0, 900)); }
finally { await close(); }
await writeFile(out('singles-after.json'), JSON.stringify(report, null, 1));
console.log(wrong.length ? 'HỎNG: ' + wrong.join('; ') : 'đạt tất cả'); process.exit(wrong.length ? 1 : 0);
