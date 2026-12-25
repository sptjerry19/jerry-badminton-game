// Chạy từ gốc repo; PLAYWRIGHT_CORE, CHROME_ARGS và PORT như README. Ảnh gần của từng phụ kiện và hiệu ứng, không cần máy chủ trận.
// OUT: thư mục ghi ảnh, mặc định là thư mục này.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const OUT = process.env.OUT ?? 'production/qa/evidence/F05/2026-12-24';
const { withGame, desktop } = await import(pathToFileURL(path.resolve('production/qa/evidence/G01/2026-12-24/harness.mjs')).href);
await withGame(async launch => {
  const p = await launch(desktop);
  await p.evaluate(() => { const g = window.__game; g.wardrobeMenu.shop = false; g.show('wardrobe'); });
  await p.waitForFunction(() => document.querySelector('.jb-wardrobe').dataset.ready === 'true', null, { timeout: 60000 });
  /** Một tờ ảnh: mỗi hàng một nhân vật, mỗi cột một góc máy. Vẽ bằng chính khung thử đồ của trò chơi. */
  const sheet = (name, columns, outfit) => p.evaluate(async ([columns, outfit]) => {
    const g = window.__game, v = g.wardrobeMenu.viewer, base = g.wardrobeMenu.access.equipped, W = 260, H = 240, people = [['kai', 1], ['mai', -1], ['jerry', 1], ['bona', 1]];
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d'); canvas.width = W * columns.length; canvas.height = H * people.length;
    cancelAnimationFrame(v.frame); v.frame = -1;
    for (const [row, [id, hand]] of people.entries()) {
      const { CHARACTERS } = await import('/badminton/src/player/CharacterCatalog.ts');
      await v.load(await g.roster.template(CHARACTERS[id].model), hand);
      v.look.apply({ ...base, ...outfit });
      for (const [col, { yaw, part, y, off = [0, 0, 0], far }] of columns.entries()) {
        v.parent.rotation.y = yaw * Math.PI / 180; v.parent.updateMatrixWorld(true);
        const target = v.camera.position.clone(), node = v.parent.getObjectByName(part === 'hand' ? 'pivot_wrist' : part);
        node.getWorldPosition(target); target.x += off[0]; target.y += off[1]; target.z += off[2]; if (y !== undefined) target.y = y;
        v.renderer.setSize(W, H, false); v.camera.aspect = W / H; v.camera.updateProjectionMatrix();
        const at = v.camera.position.clone(); v.camera.position.set(target.x, target.y + far * .12, target.z - far); v.camera.lookAt(target);
        v.renderer.setClearColor(0x3a6ea5, 1); v.renderer.render(v.scene, v.camera); c.drawImage(v.canvas, col * W, row * H, W, H);
        v.camera.position.copy(at);
      }
      c.fillStyle = '#fff'; c.font = 'bold 18px sans-serif'; c.fillText(id + (hand < 0 ? ' (tay trái)' : ''), 8, row * H + 22);
    }
    return canvas.toDataURL('image/jpeg', .82).split(',')[1];
  }, [columns, outfit]).then(data => writeFile(path.join(OUT, name), Buffer.from(data, 'base64')));
  const head = yaw => ({ yaw, part: 'pivot_head', off: [0, .09, 0], far: .75 }), feet = yaw => ({ yaw, part: 'pivot_kneeR', y: .12, far: .8 }), wrist = yaw => ({ yaw, part: 'hand', far: .55 });
  await sheet('bang-dau-bon-nhan-vat.jpg', [head(0), head(90), head(180), head(-90)], { headband: 'headband-b' });
  await sheet('bang-tay-va-tat.jpg', [wrist(0), wrist(90), wrist(180), feet(0), feet(130)], { wristband: 'wristband-b', socks: 'socks-b' });
  await sheet('mau-con-lai.jpg', [head(20), wrist(0), feet(20), { yaw: 0, part: 'pivot_head', y: .62, far: 2.3 }], { headband: 'headband-c', wristband: 'wristband-c', socks: 'socks-c' });
  // Hiệu ứng: hai món mỗi loại, bằng chính phần xem trước của cửa hàng, dừng ở giữa.
  const fx = await p.evaluate(async () => {
    const v = window.__game.wardrobeMenu.viewer, base = window.__game.wardrobeMenu.access.equipped, W = 340, H = 340, canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.width = W * 3; canvas.height = H * 2;
    const { CHARACTERS } = await import('/badminton/src/player/CharacterCatalog.ts'); v.frame = -1;
    await v.load(await window.__game.roster.template(CHARACTERS.kai.model), 1);
    for (const [col, kind] of ['trail', 'smash', 'celebration'].entries()) for (const [row, id] of ['b', 'c'].entries()) {
      v.fit({ ...base, [kind]: kind + '-' + id }, kind); for (let n = 0; n < (kind === 'trail' ? 60 : kind === 'smash' ? 8 : 24); n++) v.showFx(1 / 60);
      v.renderer.setSize(W, H, false); v.camera.aspect = 1; v.camera.updateProjectionMatrix(); v.renderer.setClearColor(0x3a6ea5, 1); v.renderer.render(v.scene, v.camera); c.drawImage(v.canvas, col * W, row * H, W, H);
    }
    return canvas.toDataURL('image/jpeg', .82).split(',')[1];
  });
  await writeFile(path.join(OUT, 'sau-hieu-ung.jpg'), Buffer.from(fx, 'base64'));
  if (p.errors.length) console.log('LỖI', p.errors);
});
