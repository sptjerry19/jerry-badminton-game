/**
 * Shows a built game to phones in the home network with a button that measures thirty seconds of play.
 * Usage: node tools/phone-fps/serve.mjs <dist folder> <address of this computer> [port 5185] [folder for results]
 * Results are written as JSON, one file a measurement. It serves files only: no online play, no proxy, nothing leaves the network.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const [folder, address = '127.0.0.1', port = '5185', results = 'phone-results'] = process.argv.slice(2), dist = resolve(folder ?? 'dist'), out = resolve(results), BASE = '/badminton/', LARGEST = 20_000;
if (!existsSync(join(dist, 'index.html'))) throw new Error('no index.html in ' + dist);
const TYPES = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const page = () => readFileSync(join(dist, 'index.html'), 'utf8').replace('</body>', `<script>${readFileSync(join(import.meta.dirname, 'meter.js'), 'utf8')}</script></body>`);

http.createServer((q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname), end = (code, text = '') => { r.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }); r.end(text); };
  if (path === '/') { r.writeHead(302, { location: BASE }); return r.end(); }
  if (q.method === 'POST' && path === BASE + 'phone-fps') {
    let body = ''; q.on('data', c => { body += c; if (body.length > LARGEST) q.destroy(); });
    q.on('end', () => {
      let data; try { data = JSON.parse(body); } catch { return end(400); }
      const at = new Date().toISOString(), file = join(out, `fps-${at.replace(/[:.]/g, '-')}.json`), agent = String(q.headers['user-agent']);
      mkdirSync(out, { recursive: true }); writeFileSync(file, JSON.stringify({ at, agent, ...data }, null, 1) + '\n'); console.log(`${at}  ${data.fps} FPS  p50 ${data.p50} ms  p95 ${data.p95} ms  ${agent}`); end(200, 'ok');
    });
    return;
  }
  if (!path.startsWith(BASE) || q.method !== 'GET' && q.method !== 'HEAD') return end(404);
  const file = resolve(dist, path.slice(BASE.length) || 'index.html');
  if (file !== dist && !file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) return end(404);
  r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  if (file === join(dist, 'index.html')) return r.end(page()); createReadStream(file).pipe(r);
}).listen(Number(port), address, () => console.log(`http://${address}:${port}${BASE}`));
