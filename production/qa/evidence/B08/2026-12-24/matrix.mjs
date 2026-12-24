// B08-01: 12 cặp nhân vật × sân, bộ A và B xen kẽ, từ sảnh thật. Mỗi sân một trang, ba trang chạy song song.
// Mô phỏng chỉ chạy khi script gọi sim(), phím và chuột là của trình duyệt. Cầu bổng cho cú nhảy đập và điểm cuối trận là do script đặt.
import { writeFile } from 'node:fs/promises';
import { withGame, world, out, NAMES, COURTS, button, shot, saveB, wear, pickCharacter, pickCourt, start, enter, toLobby, dressed, equipped } from './common.mjs';
const chars = ['jerry', 'bona', 'kai', 'mai'], courts = Object.keys(COURTS), rival = { jerry: 'bona', bona: 'kai', kai: 'mai', mai: 'jerry' };
const only = process.argv[2]; // ví dụ mai-training-center để chạy một ô
const install = p => p.evaluate(() => { const g = __qa.game, { THREE } = __qa, real = g.step.bind(g); window.__free = true; g.step = dt => { if (window.__free) real(dt); };
  window.__sim = n => { for (let i = 0; i < n; i++) real(1 / 120); };
  window.__mark = () => { window.__seq = __dev.events().at(-1)?.seq ?? 0; }; window.__since = () => __dev.events(window.__seq).map(e => ({ type: e.type, ...JSON.parse(JSON.stringify(e.data)) }));
  // Cảnh nền chắn giữa máy quay và một điểm? Bỏ qua thảm và lưới dùng chung.
  window.__blocked = to => { g.scene.updateMatrixWorld(true); const from = g.camera.position.clone(), d = to.clone().sub(from), ray = new THREE.Raycaster(from, d.clone().normalize(), .02, d.length() - .02); ray.camera = g.camera;
    return ray.intersectObjects(g.courtScene.root.children.filter(c => c !== g.courtScene.playable), true).filter(h => h.object.visible).map(h => h.object.name || h.object.parent?.name || h.object.type).slice(0, 3); };
  window.__view = () => { const k = g.kai, head = new THREE.Vector3(k.pos.x, k.pos.y + 1, k.pos.z); return { x: +k.pos.x.toFixed(2), y: +k.pos.y.toFixed(2), z: +k.pos.z.toFixed(2), camera: g.camera.position.toArray().map(v => +v.toFixed(2)), playerBehind: window.__blocked(head), shuttleBehind: window.__blocked(g.shuttle.state.pos.clone()) }; }; });
const sim = (p, n) => p.evaluate(n => __sim(n), n), since = p => p.evaluate(() => __since()), view = async p => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); return p.evaluate(() => __view()); };
/** Chờ tới lượt giao rồi giao thật bằng máy chơi tự động, trả về cú giao. */
const serve = p => p.evaluate(() => { const g = __qa.game, d = __dev; d.autoplayer(true); __mark(); for (let i = 0; i < 400 && g.flow.state !== 'rally'; i++) __sim(6); return { server: g.flow.rules.server, hit: __since().find(e => e.type === 'shuttleHit') }; });

async function cell(p, id, court, set, code, problems) {
  const expect = (ok, text) => { if (!ok) problems.push(code + ': ' + text); };
  await wear(p, set); await pickCharacter(p, id); await pickCourt(p, court); await start(p, rival[id]);
  const row = { code, set, start: await world(p), outfit: await dressed(p), equipped: await equipped(p) };
  await p.evaluate(() => { window.__free = false; }); await sim(p, 30);
  row.view = await view(p); row.shot = await shot(p, code);
  expect(row.start.court === court && row.start.courtRoots.length === 2, 'sai sân'); expect(row.start.picks.near === id && row.start.picks.far === rival[id], 'sai người'); expect(row.start.hudVisible === 1, 'HUD');
  // Giao cầu bằng chuột thật.
  await p.evaluate(() => { const b = __qa.game.flow.rules.receiverBox(); __dev.aimAt((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2 * 1.15); __mark(); });
  await p.mouse.down(); await sim(p, 24); await p.mouse.up(); await sim(p, 90);
  row.serve = (await since(p)).filter(e => e.type === 'shuttleHit').map(e => ({ owner: e.owner, shot: e.shot }))[0]; expect(row.serve?.owner === 'near', 'không giao được');
  // Pha cầu: hai bên đánh qua lại tới khi người chơi trả ít nhất hai quả.
  row.rally = await p.evaluate(() => { __dev.autoplayer(true); __mark(); let hits = [], points = 0; for (let i = 0; i < 700 && hits.filter(h => h.owner === 'near' && !/^serve/.test(h.shot)).length < 2; i++) { __sim(6); const e = __since(); hits = e.filter(x => x.type === 'shuttleHit'); points = e.filter(x => x.type === 'rallyEnded').length; } return { hits: hits.map(h => h.owner + ':' + h.shot), points }; });
  expect(row.rally.hits.filter(h => /^near:(?!serve)/.test(h)).length >= 2, 'không trả được cầu');
  row.rallyView = await view(p); await p.evaluate(() => __dev.autoplayer(false));
  // Chạy sát biên bằng phím thật; quả cầu bay cao để pha không kết thúc.
  row.edges = {};
  for (const [name, key, x, z] of [['trai', 'KeyA', -1.6, 5.4], ['phai', 'KeyD', 1.6, 5.4], ['sau', 'KeyS', 0, 5.4]]) {
    await p.evaluate(([x, z]) => { __qa.game.kai.stamina.reset(); __dev.dropShuttle(x, 3, 2, 0, 9, 0); __dev.teleportKai(x, z); }, [x, z]);
    await p.keyboard.down(key); await sim(p, 150); row.edges[name] = await view(p); if (name === 'trai') row.edgeShot = await shot(p, code + '-bien'); await p.keyboard.up(key); await sim(p, 6);
  }
  expect(row.edges.trai.x < -2.5 && row.edges.phai.x > 2.5, 'không chạy tới biên');
  for (const [k, v] of Object.entries({ dau: row.view, pha: row.rallyView, ...row.edges })) expect(!v.playerBehind.length && !v.shuttleBehind.length, `cảnh nền che ở ${k}: ${v.playerBehind}/${v.shuttleBehind}`);
  // Nhảy đập: Space cùng E khi cầu bổng đang rơi; thử nhiều nhịp như người chơi.
  row.smash = [];
  for (let wait = 95; wait <= 175 && !row.smash.some(s => s.shots[0] === 'jumpSmash'); wait += 8) {
    await p.evaluate(() => { const g = __qa.game; g.kai.stamina.reset(); g.figure.near.swing.reset(); __dev.dropShuttle(0, 3, 3, 0, 0, 0); __dev.teleportKai(0, 4.6); g.training.feeder.feed('lift', g.kai.pos.clone().set(.35, 0, 4.6)); __dev.aimAt(1, -4.5); __mark(); });
    await sim(p, wait); await p.keyboard.down('Space'); await p.keyboard.down('KeyE'); let air = 0, hits = [];
    for (let i = 0; i < 40 && !hits.length; i++) { await sim(p, 2); air = Math.max(air, (await p.evaluate(() => __qa.game.kai.pos.y))); hits = (await since(p)).filter(e => e.type === 'shuttleHit' && e.owner === 'near'); }
    if (hits[0]?.shot === 'jumpSmash') { row.smashView = await view(p); row.smashShot = await shot(p, code + '-dap'); }
    await p.keyboard.up('Space'); await p.keyboard.up('KeyE'); await sim(p, 120); row.smash.push({ wait, air: +air.toFixed(2), shots: hits.map(h => h.shot), speedKmh: hits[0] && Math.round(hits[0].speed * 3.6) });
  }
  expect(row.smash.at(-1).shots[0] === 'jumpSmash', 'không nhảy đập được');
  // Kết thúc 11 điểm: đặt 10–6, giao thật, rồi cho cầu rơi đúng chỗ để bên gần thắng điểm cuối.
  row.finish = await p.evaluate(() => { const g = __qa.game, d = __dev; d.setScore(10, 6); d.autoplayer(true); for (let i = 0; i < 400 && g.flow.state !== 'rally'; i++) __sim(6);
    const server = g.flow.rules.server, b = g.flow.rules.receiverBox(), outer = Math.abs(b.minX) > Math.abs(b.maxX) ? b.minX : b.maxX, s = Math.sign(outer), back = Math.abs(b.minZ) > Math.abs(b.maxZ) ? b.minZ : b.maxZ;
    d.dropShuttle(outer + s * (server === 'near' ? -.3 : .6), .3, back - Math.sign(back) * .3, 0, -6, 0); for (let i = 0; i < 600 && d.state().view !== 'result'; i++) __sim(6); d.autoplayer(false); return { view: d.state().view, score: d.state().score }; });
  expect(row.finish.view === 'result' && row.finish.score.near === 11, 'không kết thúc được trận: ' + JSON.stringify(row.finish));
  await p.evaluate(() => { window.__free = true; }); await button(p, 'Đấu lại').click(); await enter(p); await p.evaluate(() => { window.__free = false; }); await sim(p, 30);
  row.rematch = await world(p); row.rematchOutfit = await dressed(p); await view(p); row.rematchShot = await shot(p, code + '-dau-lai');
  const same = k => JSON.stringify(row.rematch[k]) === JSON.stringify(row.start[k]);
  expect(row.rematch.score.near === 0 && row.rematch.score.far === 0 && ['court', 'mode', 'picks', 'characters'].every(same), 'đấu lại đổi cấu hình'); expect(JSON.stringify(row.rematchOutfit) === JSON.stringify(row.outfit), 'đấu lại đổi đồ');
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = rgb(row.outfit.near.shirt), b = rgb(row.outfit.far.shirt); row.shirtDistance = Math.round(Math.hypot(...a.map((v, i) => v - b[i]))); expect(row.shirtDistance > 120, 'áo hai bên quá giống');
  await p.evaluate(() => { window.__free = true; }); await toLobby(p); return row;
}
await withGame(async (open, browser) => {
  const rows = [], problems = [], errors = [];
  await Promise.all(courts.map(async (court, c) => {
    const p = await open({ viewport: { width: 1280, height: 720 } }); await install(p); await saveB(p);
    for (const [r, id] of chars.entries()) { const code = `${id}-${court}`; if (only && only !== code) continue;
      try { rows.push(await cell(p, id, court, (r + c) % 2 ? 'B' : 'A', code, problems)); console.log(code, 'xong'); } catch (e) { problems.push(`${code}: ${e.message.split('\n')[0]}`); await shot(p, code + '-loi'); break; } }
    errors.push(...p.errors);
  }));
  // Bốn mẫu dùng chung thân, nên cùng một bộ phải ra cùng số đo trên mọi nhân vật.
  const sign = r => { const { character, ...o } = r.outfit.near; return JSON.stringify(o); };
  for (const set of ['A', 'B']) { const ref = rows.find(r => r.set === set && r.outfit.near.character === 'kai'); for (const r of rows) if (ref && r.set === set && sign(r) !== sign(ref)) problems.push(`${r.code}: không mặc bộ ${set}`); }
  rows.sort((a, b) => a.code.localeCompare(b.code)); const report = { browser, cells: rows.length, problems, errors, rows };
  if (!only) await writeFile(out(process.env.REPORT ?? 'matrix.json'), JSON.stringify(report, null, 1) + '\n');
  console.log(JSON.stringify({ browser, cells: rows.length, problems, errors }, null, 1)); if (problems.length || errors.length) process.exitCode = 1;
});
