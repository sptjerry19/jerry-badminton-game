// A06-03: 10 tư thế trong game thật, cùng camera. Bốn cú đánh dừng ở tick vợt chạm cầu. ROOT chọn cây mã, OUT chọn thư mục ảnh.
import { mkdir, writeFile } from 'node:fs/promises';
import { withGame, out } from './harness.mjs';
const dir = process.env.OUT ?? 'poses'; await mkdir(out(dir), { recursive: true });
// Giữ vòng lặp đứng yên: chỉ vẽ khi gọi __frame, nên ảnh khớp đúng tick đã chọn.
const freeze = () => { const q = []; window.__hold = false; const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = f => window.__hold ? (q.push(f), 0) : raf(t => { window.__t = t; f(t); });
  window.__frame = () => { q.splice(0).forEach(f => f(window.__t)); // cùng mốc thời gian: vẽ mà không chạy thêm tick
  }; };
await withGame(async (open, browser) => {
  const p = await open({ width: 700, height: 520 }, freeze), rows = [];
  await p.getByRole('button', { name: 'Học viện' }).click();
  await p.getByRole('button', { name: 'Tập luyện', exact: true }).click();
  await p.waitForFunction(() => window.__dev.state().view === 'play');
  await p.evaluate(() => { window.__dev.forceRun(true); window.__hold = true; });
  await p.waitForTimeout(100);
  await p.addStyleTag({ content: 'body>div:not(#app){display:none!important}' });
  for (const kind of ['dung', 'chay-toi', 'lui', 'ngang-trai', 'ngang-phai', 'nhoai', 'giao', 'tat', 'dap', 'do']) {
    const row = await p.evaluate(kind => {
      const d = window.__dev, { game: g, THREE } = window.__qa, T = 1 / 120;
      const key = (t, code) => window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true }));
      for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'KeyQ']) key('keyup', c);
      key('keydown', kind === 'giao' ? 'Digit4' : 'Digit5'); d.runSimulation(1.5); d.teleportKai(0, 4);
      d.aimAt(0, -5); d.runSimulation(1); d.teleportKai(0, 4); d.runSimulation(.5);
      const hold = { 'chay-toi': ['KeyW', 'ShiftLeft'], lui: ['KeyS'], 'ngang-trai': ['KeyA'], 'ngang-phai': ['KeyD'] }[kind];
      let ticks = 0, hit = null; const seq = d.events().at(-1)?.seq ?? 0;
      if (hold) { hold.forEach(c => key('keydown', c)); d.runSimulation(35 * T); ticks = 35; }
      else if (kind === 'nhoai') { key('keydown', 'KeyW'); key('keydown', 'KeyQ'); d.runSimulation(30 * T); ticks = 30; }
      else if (kind !== 'dung') {
        const feed = { dap: [[0, 1.2, -5.5], [.3, 0, 4.4], 'lift'], do: [[0, 2.6, -3], [.35, 0, 4.6], 'smash'] }[kind];
        if (feed) g.training.feeder.feed(feed[2], new THREE.Vector3(...feed[1]));
        if (kind === 'tat') d.dropShuttle(.45, 1.55, .4, 0, -.2, 9); // dropShuttle: cầu do bên kia đánh sang
        d.press(kind === 'do' ? 'soft' : 'power', kind === 'giao' ? 0 : .05);
        for (; ticks < 420 && !hit; ticks++) { d.runSimulation(T); hit = d.events(seq).find(e => e.type === 'shuttleHit' && e.data.owner === 'near') ?? null; }
      }
      const f = g.figure.near; f.root.updateMatrixWorld(true);
      const soles = {}, joints = {}, v = new THREE.Vector3(); let low = Infinity;
      f.root.traverse(o => { const a = o.geometry?.attributes?.position; if (!a || !o.visible) return; let m = Infinity;
        for (let i = 0; i < a.count; i++) { o.isSkinnedMesh ? o.getVertexPosition(i, v) : v.fromBufferAttribute(a, i); m = Math.min(m, v.applyMatrix4(o.matrixWorld).y); }
        low = Math.min(low, m); if (/shin|shoe|sole|leg/i.test(o.name + o.parent?.name)) soles[o.name || o.parent.name] = +m.toFixed(5); });
      f.root.traverse(o => { if (!o.isMesh && o.name) joints[o.name] = o.quaternion.toArray().map(x => +x.toFixed(9)); });
      return { kind, ticks, shot: hit?.data.shot ?? null, grade: hit?.data.grade ?? null, contactY: hit?.data.pos.y ?? null, action: g.kai.lungeDive.state, speed: Math.hypot(g.kai.vel.x, g.kai.vel.z),
        feetY: g.kai.pos.y, pos: g.kai.pos.toArray(), lowestY: +low.toFixed(5), soles, joints, swing: f.swing.state };
    }, kind);
    for (const view of ['canh', 'sau']) {
      await p.evaluate(view => { const [x, , z] = window.__dev.state().kai.pos;
        const g = window.__qa.game; if (g.figure.far) g.figure.far.root.visible = false; g.zones.visible = g.feeder.visible = false;
        view === 'canh' ? window.__dev.lookFrom(x + 2.5, 1, z, x, .85, z) : window.__dev.lookFrom(x, 1, z + 2.5, x, .85, z);
        window.__qa.game.camera.updateMatrixWorld(); window.__frame(); }, view);
      await p.screenshot({ path: out(`${dir}/${kind}-${view}.png`) });
    }
    rows.push(row); console.log(kind, row.ticks, row.shot, row.grade, row.contactY?.toFixed(2), row.action, row.speed.toFixed(2), 'feet', row.feetY.toFixed(4), 'low', row.lowestY, JSON.stringify(row.soles));
  }
  await writeFile(out(`${dir}.json`), JSON.stringify({ browser, errors: p.errors, rows }, null, 1) + '\n');
  if (p.errors.length) throw new Error(p.errors.join());
});
