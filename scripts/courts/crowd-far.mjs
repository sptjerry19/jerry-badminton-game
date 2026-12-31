// Pictures of seated guests for the far stands: public/models/human/crowd-far.webp, 8 × 5 places of 1.25 × 2 m, the last four empty.
// PLAYWRIGHT_CORE=<playwright-core/index.mjs> node scripts/courts/crowd-far.mjs   (draws with the game's own crowd in Chrome)
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href);
const server = await createServer({ configFile: path.resolve('vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: 5207, strictPort: true, hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl'] });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:5207${server.config.base}`);
const picture = await page.evaluate(async base => {
  const [{ seatSpectators }, { seatShell }, T] = await Promise.all(['src/court/Spectators.ts', 'src/court/Stands.ts', 'node_modules/.vite/deps/three.js'].map(f => import(base + f)));
  const scene = new T.Scene(), renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(1024, 1024); renderer.setClearColor(0, 0);
  const seats = Array.from({ length: 40 }, (_, i) => ({ x: i * 5, y: 0, z: 0, yaw: ((i * 7) % 11 - 5) * .12 }));
  await new Promise(done => scene.add(seatSpectators(seats.slice(0, 36), done)));
  const shells = new T.InstancedMesh(seatShell(), new T.MeshStandardMaterial({ color: 0x5a6070, roughness: .6, side: T.DoubleSide }), 40);
  seats.forEach((s, i) => shells.setMatrixAt(i, new T.Matrix4().makeScale(1.12, 1.12, 1.12).setPosition(s.x, 0, 0)));
  const top = new T.DirectionalLight(0xffffff, 2.2); top.position.set(1, 4, 3);
  scene.add(shells, top, new T.HemisphereLight(0xffffff, 0x555566, 1.5));
  await new Promise(done => setTimeout(done, 1500));
  // From a little below: the far stands rise above the camera.
  const camera = new T.OrthographicCamera(-.625, .625, 1.5, -.5, .1, 20);
  renderer.setScissorTest(true); renderer.autoClear = false;
  seats.forEach((s, i) => {
    renderer.setViewport((i % 8) * 128, 1024 - (Math.floor(i / 8) + 1) * 204.8, 128, 204.8); renderer.setScissor((i % 8) * 128, 1024 - (Math.floor(i / 8) + 1) * 204.8, 128, 204.8);
    camera.position.set(s.x, -.6, 6); camera.rotation.x = .1; camera.updateMatrixWorld(); renderer.render(scene, camera);
  });
  return renderer.domElement.toDataURL('image/webp', .86);
}, server.config.base);
await writeFile('public/models/human/crowd-far.webp', Buffer.from(picture.split(',')[1], 'base64'));
await browser.close(); await server.close();
