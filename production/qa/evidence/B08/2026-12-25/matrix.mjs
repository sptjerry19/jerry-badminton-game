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
  window.__view = () => { const k = g.kai, head = new THREE.Vector3(k.pos.x, k.pos.y + 1, k.pos.z); return { x: +k.pos.x.toFixed(2), y: +k.pos.y.toFixed(2), z: +k.pos.z.toFixed(2), camera: g.camera.position.toArray().map(v => +v.toFixed(2)), playerBehind: window.__blocked(head), shuttleBehind: window.__blocked(g.shuttle.state.pos.clone()) }; };
  // Khoảng hở giữa thân người (đo từng đỉnh) và vật cảnh gần nhất theo hướng chạy; số âm là cắt xuyên. Vợt có thể vươn qua phía trên bảng quảng cáo, nên bắn tia từ cán tới các đỉnh vợt: chạm vật cảnh mới là cắt xuyên.
  window.__gap = (axis, sign) => { g.scene.updateMatrixWorld(true); const body = new THREE.Box3(), racket = new THREE.Box3(), v = new THREE.Vector3(), held = new Set(), tips = []; let o = g.figure.near.root.getObjectByName('Strings'); while (o && !/racket/i.test(o.name)) o = o.parent; o?.traverse(m => held.add(m));
    g.figure.near.root.traverse(m => { if (!m.isMesh || !m.visible) return; const n = m.geometry.getAttribute('position').count; for (let i = 0; i < n; i++) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); if (held.has(m)) { racket.expandByPoint(v); tips.push(v.clone()); } else body.expandByPoint(v); } });
    const mid = body.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(); dir[axis] = sign; let near = Infinity, name = null;
    for (let y = .1; y < body.max.y; y += .1) { const ray = new THREE.Raycaster(new THREE.Vector3(mid.x, y, mid.z), dir, 0, 30); ray.camera = g.camera; const h = ray.intersectObjects(g.courtScene.root.children.filter(c => c !== g.courtScene.playable), true).find(h => h.object.visible); if (h && h.distance < near) { near = h.distance; name = h.object.name || h.object.parent?.name; } }
    const scenery = g.courtScene.root.children.filter(c => c !== g.courtScene.playable), hand = tips.reduce((a, b) => a[axis] * sign < b[axis] * sign ? a : b), cut = new Set();
    for (let i = 0; i < tips.length; i += 7) { const d = tips[i].clone().sub(hand), l = d.length(); if (l < .01) continue; const ray = new THREE.Raycaster(hand, d.normalize(), 0, l); ray.camera = g.camera; for (const h of ray.intersectObjects(scenery, true)) if (h.object.visible) cut.add(h.object.name || h.object.parent?.name || h.object.type); }
    const reach = b => +(near - (sign < 0 ? mid[axis] - b.min[axis] : b.max[axis] - mid[axis])).toFixed(3); return { wall: +(mid[axis] + sign * near).toFixed(2), name, body: reach(body), racket: reach(racket), racketPoints: tips.length, racketCuts: [...cut] }; };
  // Vợt có được vẽ không, nằm ở đâu trên màn hình và có bị chính người chơi che không.
  window.__racket = () => { g.scene.updateMatrixWorld(true); const m = []; g.figure.near.root.getObjectByName('Strings').traverse(o => o.isMesh && m.push(o)); const at = new THREE.Box3().setFromObject(m[0]).getCenter(new THREE.Vector3()), s = at.clone().project(g.camera), from = g.camera.position.clone(), d = at.clone().sub(from);
    const ray = new THREE.Raycaster(from, d.clone().normalize(), .02, d.length() - .05); ray.camera = g.camera; let visible = true; for (let o = m[0]; o; o = o.parent) visible &&= o.visible; return { visible, x: Math.round((s.x + 1) * 640), y: Math.round((1 - s.y) * 360), aheadOfBody: +(g.kai.pos.z - at.z).toFixed(2), coveredBy: [...new Set(ray.intersectObject(g.figure.near.root, true).filter(h => h.object !== m[0]).map(h => h.object.name))].slice(0, 3) }; }; });
const sim = (p, n) => p.evaluate(n => __sim(n), n), since = p => p.evaluate(() => __since()), view = async p => { const settled = await p.evaluate(async () => { const c = __qa.game.camera, frame = () => new Promise(r => requestAnimationFrame(r)); await frame(); await frame(); const end = performance.now() + 5000;
  for (let still = 0; performance.now() < end;) { const at = c.position.clone(); await frame(); still = at.distanceTo(c.position) < .001 ? still + 1 : 0; if (still >= 10) return true; } return false; }); return { ...await p.evaluate(() => __view()), settled }; }; // máy quay bám theo người, chờ đứng yên rồi mới đo và chụp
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
    await p.keyboard.down(key); await sim(p, 150); row.edges[name] = { ...await view(p), gap: await p.evaluate(([a, s]) => __gap(a, s), { trai: ['x', -1], phai: ['x', 1], sau: ['z', 1] }[name]) }; await shot(p, `${code}-bien-${name}`); await p.keyboard.up(key); await sim(p, 6);
  }
  expect(row.edges.trai.x < -2.5 && row.edges.phai.x > 2.5, 'không chạy tới biên'); for (const [k, v] of Object.entries(row.edges)) expect(v.gap.body > 0 && v.gap.racketPoints > 0 && !v.gap.racketCuts.length, `cắt xuyên cảnh ở biên ${k}: ${JSON.stringify(v.gap)}`);
  for (const [k, v] of Object.entries({ dau: row.view, pha: row.rallyView, ...row.edges })) expect(v.settled, `máy quay chưa đứng yên ở ${k}`), expect(!v.playerBehind.length && !v.shuttleBehind.length, `cảnh nền che ở ${k}: ${v.playerBehind}/${v.shuttleBehind}`);
  // Nhảy đập: Space cùng E khi cầu bổng đang rơi; thử nhiều nhịp như người chơi.
  row.smash = [];
  for (let wait = 95; wait <= 175 && !row.smash.some(s => s.shots[0] === 'jumpSmash'); wait += 8) {
    await p.evaluate(() => { const g = __qa.game; g.kai.stamina.reset(); g.figure.near.swing.reset(); __dev.dropShuttle(0, 3, 3, 0, 0, 0); __dev.teleportKai(0, 4.6); g.training.feeder.feed('lift', g.kai.pos.clone().set(.35, 0, 4.6)); __dev.aimAt(1, -4.5); __mark(); });
    await sim(p, wait); await p.keyboard.down('Space'); await p.keyboard.down('KeyE'); let air = 0, hits = [];
    for (let i = 0; i < 40 && !hits.length; i++) { await sim(p, 2); air = Math.max(air, (await p.evaluate(() => __qa.game.kai.pos.y))); hits = (await since(p)).filter(e => e.type === 'shuttleHit' && e.owner === 'near'); }
    if (hits[0]?.shot === 'jumpSmash') { row.smashView = { ...await view(p), racket: await p.evaluate(() => __racket()) }; row.smashShot = await shot(p, code + '-dap'); }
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
