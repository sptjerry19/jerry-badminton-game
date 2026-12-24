// Tìm nguyên nhân mảng tam giác mặt sân bị thiếu (ảnh C05/2026-12-22/03). Chạy hai lần từ gốc repo:
//   node .../san-thieu-mang.mjs        (GPU thật)
//   GPU=0 node .../san-thieu-mang.mjs  (vẽ bằng phần mềm, như lần chụp cũ)
// Dựng lại đúng góc máy của ảnh cũ rồi đếm điểm ảnh của từng tam giác trong bốn cách vẽ.
import { writeFile } from 'node:fs/promises';
import { withGame, desktop, guest, outFor } from '../../C04/2026-12-24/harness.mjs';
const out = outFor(import.meta.url), name = process.env.GPU === '0' ? 'phan-mem' : 'gpu';
await withGame(async (open, browser) => {
  const p = await open(desktop, guest({ 1: 1, 2: 1 }));
  await p.academy(); await p.choose(3); await p.press1('Bắt đầu bài chính thức'); await p.view('play');
  const result = await p.evaluate(() => {
    const { game: g, THREE } = window.__qa, R = g.renderer, gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    g.loop.stop(); g.kai.pos.set(.8022415031134286, 0, 4.0014278991957); window.__dev.look(0, -.08);
    g.render(1, 1 / 60); g.camera.position.set(.7968360423849836, 1.4217099594951872, 7.383806132516419); g.camera.quaternion.set(-.039989334186634105, 0, 0, .999200106660978); g.camera.updateMatrixWorld();
    const flat = (sx, sz, y, colors, seg = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz, seg, seg), colors.map(color => new THREE.MeshBasicMaterial({ color, toneMapped: false })));
      if (colors.length > 1) { m.geometry.addGroup(0, 3, 0); m.geometry.addGroup(3, 3, 1); } else m.geometry.addGroup(0, Infinity, 0); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
    const draw = (camera, ...meshes) => { const s = new THREE.Scene(); s.add(...meshes); R.render(s, camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let a = 0, b = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 240 && px[i + 1] < 15) px[i + 2] > 240 ? a++ : b++; return { tamGiac1: a, tamGiac2: b }; };
    const mat = () => flat(7.2, 15, .004, [0xff00ff, 0xff0000]), clay = () => flat(20, 27.2, 0, [0x00ffff]);
    const turned = g.camera.clone(); turned.rotation.y += .002; turned.updateMatrixWorld();
    const seen = { matSanVaNenDat: draw(g.camera, clay(), mat()), chiMatSan: draw(g.camera, mat()), xoayMay0002Rad: draw(turned, clay(), mat()), chiaLuoi30: draw(g.camera, clay(), flat(7.2, 15, .004, [0xff00ff], 30)) };
    R.render(g.scene, g.camera); return seen;
  });
  await p.screenshot({ path: out(`san-${name}.png`) });
  console.log(name, p.gpu, JSON.stringify(result, null, 1), p.errors);
  await writeFile(out(`san-${name}.json`), JSON.stringify({ browser, gpu: p.gpu, diemAnh: result }, null, 1) + '\n');
});
