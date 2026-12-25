// F05-01, phần hiển thị: bốn phụ kiện trên bốn nhân vật, ở sảnh và trong trận (trước, sau, nhảy, đập). Ghi bang-<nhân vật>.jpg.
// Máy chơi tự động đánh cho cả hai bên; script dừng nhịp mô phỏng để chụp và đặt máy quay quanh nhân vật.
import { withGame, saved, control, sheet, png, NAMES, ACCESSORIES } from './common.mjs';
const only = process.argv[2]?.split(',') ?? Object.keys(NAMES);
/** Đặt máy quay cách nhân vật `d` mét, lệch `deg` độ so với phía trước mặt. */
const around = (p, deg, d = 2.5, lift = .35, look = .85) => p.evaluate(([deg, d, lift, look]) => { const k = __qa.game.kai, a = k.facingYaw + deg * Math.PI / 180, y = k.pos.y;
  __dev.lookFrom(k.pos.x - Math.sin(a) * d, y + look + lift, k.pos.z - Math.cos(a) * d, k.pos.x, y + look, k.pos.z); }, [deg, d, lift, look]);
await withGame(async (open, browser) => {
  const problems = [];
  await Promise.all(only.map(async (id, i) => {
    const p = await open({ viewport: { width: 1000, height: 760 } }, saved({ character: id, outfit: ACCESSORIES }));
    const cells = [], clip = { x: 280, y: 60, width: 440, height: 640 };
    const take = async (label, area = clip) => { await p.evaluate(() => __frames?.(2)); cells.push({ label: `${NAMES[id]} · ${label}`, png: await png(p, area) }); };
    await control(p);
    // Sảnh: kéo chuột trên nhân vật để xoay, chờ quả cầu đang bay vòng.
    await p.waitForFunction(() => document.querySelector('.jb-preview-live')); 
    const flying = () => p.waitForFunction(() => { const t = performance.now() * .001 % 4; return t > .9 && t < 1.2; }, null, { polling: 30 });
    const lobby = { x: 340, y: 160, width: 380, height: 553 };
    await flying(); await take('sảnh, trước', lobby);
    await p.evaluate(() => { const v = __qa.game.menu.viewer; v.rotate.value = '180'; }); await flying(); await take('sảnh, sau', lobby);
    // Trận với bot.
    await p.evaluate(() => { __dev.autoplayer(true); __free = false; document.querySelectorAll('.jb-hud').forEach(e => { e.style.visibility = 'hidden'; }); });
    await p.waitForFunction(() => __dev.state().view === 'play');
    await p.evaluate(() => __sim(40)); await around(p, 0); await take('trận, trước'); await around(p, 180); await take('trận, sau'); await around(p, 90); await take('trận, ngang');
    // Chạy tới khi nhân vật nhảy đập: chụp lúc bật lên, lúc vung và lúc cầu vừa rời vợt.
    const until = test => p.evaluate(source => { const g = __qa.game, ok = new Function('g', 's', 'return ' + source); for (let n = 0; n < 60000; n++) { __sim(1); if (ok(g, g.figure.near.swing)) return true; if (g.view === 'result') return false; } return false; }, test);
    const smashing = 's.shot === "jumpSmash" && s.state === "swinging"';
    if (!await until('g.kai.pos.y > .45 && g.kai.vel.y > 0 && !g.kai.grounded')) problems.push(id + ': không nhảy');
    await around(p, 35, 2.6, .1); await take('nhảy, trước'); await around(p, 160, 2.6, .5); await take('nhảy, sau');
    if (!await until(smashing + ' && s.elapsed / s.duration > .3')) problems.push(id + ': không đập nhảy');
    await around(p, 25, 2.6, .1); await take('vung đập, trước'); await around(p, 150, 2.7, .5); await take('vung đập, sau');
    await p.evaluate(async () => { const g = __qa.game; g.runtime.freeCam = false; let hit = false; const off = g.events.on('shuttleHit', e => { hit ||= e.owner === 'near'; }); for (let n = 0; n < 60 && !hit; n++) __sim(1); off(); for (let n = 0; n < 7; n++) { __sim(1); await __frames(1); } });
    await take('đập xong, máy quay thật', { x: 150, y: 0, width: 520, height: 757 });
    const fx = await p.evaluate(() => __effects()); if (!fx.ribbon) problems.push(id + ': không thấy vệt cầu sau cú đập'); if (!fx.particles) problems.push(id + ': không thấy tia lửa');
    console.log(await sheet(p, `bang-${id}.jpg`, cells, 5, 300, 436), JSON.stringify(fx), p.errors.length ? p.errors : ''); if (p.errors.length) problems.push(...p.errors);
  }));
  console.log(JSON.stringify({ browser, problems })); if (problems.length) process.exitCode = 1;
});
