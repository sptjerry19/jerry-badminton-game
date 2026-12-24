// C06-07, C06-08, C06-09 bằng ngón chạm giả lập. Chạy từ gốc repo: node .../lo-trinh.mjs moi 1 2 3 | 4 5 6 | 7 8 9 | 10 11 12 | choi-lai | tap-loi
// moi: xóa tiến độ, khách mới. Các số: chơi tiếp từ hồ sơ của lần chạy trước (lo-trinh.json), bài 1–6 đúng 6/10, bài 7–12 đúng 8/10.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { withGame, phone, guest, outFor } from '../../C04/2026-12-24/harness.mjs';
import { begin, play } from '../../C04/2026-12-24/touchPlayer.mjs';
import { playFirst, playLesson, options, faults, profile, saved, shot, prepare } from '../../C04/2026-12-24/lessons.mjs';
const out = outFor(import.meta.url), args = process.argv.slice(2), write = (name, d) => writeFile(out(name), JSON.stringify(d, null, 1) + '\n');
const enter = async p => { await p.academy(); await prepare(p); };
const reload = async p => { await p.reload(); await p.waitForFunction(() => window.__dev?.state().ready && window.__qa); await enter(p); };
await withGame(async open => {
  if (args[0] === 'choi-lai') {
    // C06-08: hồ sơ có sẵn bài 7: 2 sao, 8/10, 170 km/h.
    const start = { ...guest({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2 }), academyBest: { 7: { correct: 8, smashKmh: 170 } } }, p = await open(phone, start), seen = {}; await enter(p);
    seen.truoc = await saved(p); const a = await playLesson(p, 7, { wrong: { 2: 'idle', 4: 'ground', 6: 'idle', 8: 'ground' } }); seen.sauLan6 = { panel: a.panel, luu: await saved(p) }; await shot(p, out('choi-lai-6-tren-10.png'));
    const b = await playLesson(p, 7); seen.sauLan10 = { panel: b.panel, luu: await saved(p) }; await reload(p); await p.choose(7); seen.taiLai = { panel: await p.panel(), luu: await saved(p) }; await shot(p, out('choi-lai-10-tren-10.png')); seen.errors = p.errors; await write('choi-lai.json', seen); console.log(JSON.stringify(seen, null, 1)); return;
  }
  if (args[0] === 'tap-loi') {
    // C06-09. Cài đặt "Hỗ trợ khi tập" tắt: khi bật, trò chơi gần như luôn nâng cầu qua lưới nên khó tạo lỗi này.
    const p = await open(phone, guest(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(n => [n, 1])), { practiceAssist: false })), seen = { hoTroKhiTap: false }; await enter(p);
    // Độ tản của cú đánh là ngẫu nhiên: ở các lượt chẵn, đánh vội và trễ cho tới khi có đúng một quả thật sự không qua lưới, rồi thôi.
    const r = await playLesson(p, 8, { wrong: (i, log) => i === 3 ? 'far' : i % 2 === 0 && !log.some(x => /không qua lưới/.test(x.panel)) ? 'late' : undefined });
    seen.cacLuot = r.log.map(x => ({ wrong: x.wrong, hits: x.hits, lands: x.lands, panel: x.panel })); seen.tongKet = { panel: r.panel, loi: r.faults, luu: await saved(p) }; await shot(p, out('tap-loi-1-tong-ket.png'));
    seen.sua = [];
    for (let i = 0; i < r.faults.length; i++) {
      await p.press1(i ? 'Tập lỗi tiếp theo' : 'Tập lại lỗi'); await p.view('play'); await begin(p); let n = 0;
      const x = await play(p, { onState: async s => { if (s.shuttle.inPlay && ++n === 4) await shot(p, out(`tap-loi-${i + 2}-sua.png`)); } }); seen.sua.push({ hint: x.texts, hits: x.hits, lands: x.lands, panel: await p.panel(), loi: await faults(p) });
    }
    await shot(p, out('tap-loi-4-sau-khi-sua.png')); seen.luuSau = await saved(p); seen.errors = p.errors; await write('tap-loi.json', seen); console.log(JSON.stringify(seen, null, 1)); assert.deepEqual(seen.luuSau, seen.tongKet.luu); return;
  }
  const fresh = args[0] === 'moi', before = fresh ? { bai: {} } : JSON.parse(await readFile(out('lo-trinh.json'), 'utf8')), p = await open(phone, fresh ? undefined : before.hoSo); await enter(p);
  if (fresh) before.dau = await options(p);
  for (const n of args.filter(a => a !== 'moi').map(Number)) {
    const bad = n <= 6 ? [2, 5, 7, 9] : [3, 8];
    const r = n === 1 ? await playFirst(p, { skip: bad }) : await playLesson(p, n, { wrong: Object.fromEntries(bad.map(i => [i, 'idle'])) });
    before.bai[n] = { panel: r.panel ?? r.line, luu: (await saved(p)).academy[n] }; console.log(n, JSON.stringify(before.bai[n]));
    if (n === 6 || n === 12) { await reload(p); await p.choose(n); before['taiLaiSau' + n] = { danhSach: await options(p), panel: await p.panel(), luu: await saved(p), tong: Object.values((await saved(p)).academy).reduce((a, b) => a + b, 0) }; await shot(p, out(`lo-trinh-sau-bai-${n}.png`)); console.log(JSON.stringify(before['taiLaiSau' + n])); }
  }
  before.hoSo = await profile(p); before.errors = [...before.errors ?? [], ...p.errors]; await write('lo-trinh.json', before); console.log('lỗi trang:', p.errors);
});
