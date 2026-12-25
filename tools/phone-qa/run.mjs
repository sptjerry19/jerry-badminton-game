// The phone test kit's one command; see HUONG-DAN.md. It listens on this computer only unless --lan is given.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { buildGame, buildJudge, ROOT } from './build.mjs';
import { makeCert } from './cert.mjs';
import { newCode, Results, startKit } from './server.mjs';

const { values: o } = parseArgs({ options: { lan: { type: 'boolean' }, ip: { type: 'string' }, https: { type: 'boolean' }, online: { type: 'boolean' }, backend: { type: 'string' }, report: { type: 'boolean' }, fast: { type: 'boolean' }, port: { type: 'string', default: '5196' }, work: { type: 'string', default: path.join(tmpdir(), 'jerry-phone-qa') }, 'emulated-out': { type: 'string' } } });
const port = Number(o.port), secure = port + 1; if (!(port >= 1024 && port < 65535)) throw new Error('--port không hợp lệ');
// Virtual switches of Docker, WSL and VirtualBox are not the home network.
const lan = Object.entries(networkInterfaces()).filter(([name]) => !/vethernet|virtual|vmware|wsl|docker|loopback|tailscale|zerotier|vpn/i.test(name)).flatMap(([name, list]) => list.filter(n => n.family === 'IPv4' && !n.internal && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(n.address)).map(n => ({ name, ip: n.address })));
let ip = '127.0.0.1';
if (o.lan || o.ip) { if (!o.ip && lan.length !== 1) { console.error(lan.length ? `Máy có nhiều mạng. Chạy lại với --lan --ip=<địa chỉ>:\n${lan.map(n => `  ${n.ip}  ${n.name}`).join('\n')}` : 'Không thấy mạng nội bộ nào. Hãy nối máy tính vào cùng Wi-Fi với điện thoại.'); process.exit(1); } ip = o.ip ?? lan[0].ip; }
const at = name => path.join(o.work, name), readJson = file => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
mkdirSync(o.work, { recursive: true });
await buildJudge(at('judge')); const judge = await import(pathToFileURL(at('judge/judge.mjs')).href);
const time = () => new Date().toLocaleTimeString('vi-VN'), log = text => console.log(`${time()}  ${text}`), dirs = { real: path.join(ROOT, 'production/qa/evidence/phones'), emulated: o['emulated-out'] ? path.resolve(o['emulated-out']) : at('gia-lap') };
const results = new Results(judge, dirs, o.report ? undefined : log);
if (o.report) { console.log(judge.overallSummary([...results.runs.values()])); process.exit(0); }

console.log('Đang dựng bản game…'); await buildGame(at('site'));
// Kept between two starts, so a phone that is already paired and trusts the certificate goes on by itself.
const codes = readJson(at('codes.json')) ?? { phone: newCode(), pc: newCode() }; writeFileSync(at('codes.json'), JSON.stringify(codes));
let certs = null; if (o.https) { certs = readJson(at('https.json')); if (certs?.ip !== ip || Date.parse(certs.until) < Date.now() + 86_400_000) { certs = makeCert(ip); writeFileSync(at('https.json'), JSON.stringify(certs), { mode: 0o600 }); } }
let stack = null;
if (o.online) {
  const backend = o.backend && path.resolve(o.backend); if (!backend || !existsSync(path.join(backend, 'artisan'))) { console.error('--online cần --backend=<thư mục mã nguồn backend Jbam đã chạy composer install>'); process.exit(1); }
  console.log('Đang mở Jbam thử nghiệm và máy chủ trận…'); const { jbamStack } = await import('../../scripts/jbam-stack.mjs'); stack = await jbamStack({ backend, root: ROOT, users: ['PC', 'Android', 'iPhone'] });
}
let kit; const stop = async () => { await kit?.stop(); await stack?.stop(); process.exit(0); };
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, stop); process.on('message', m => { if (m === 'stop') void stop(); });
try {
  const hosts = [...new Set(['127.0.0.1', ip])]; kit = await startKit({ dir: at('site'), judge, results, codes, certs, fast: o.fast, stack, log, listen: [...hosts.map(host => ({ host, port })), ...o.https ? hosts.map(host => ({ host, port: secure, tls: true })) : []] });
} catch (error) { console.error(error.code === 'EADDRINUSE' ? `Cổng ${port} đang bận. Thêm --port=5198.` : error); await stack?.stop(); process.exit(1); }
console.log(['', `Bản game ${kit.build}`, ip === '127.0.0.1' ? 'Chỉ mở trên máy tính này. Thêm --lan để điện thoại vào được.' : `Android:  http://${ip}:${port}/${codes.phone}`, ...ip !== '127.0.0.1' && certs ? [`iPhone:   http://${ip}:${port}/ca  (cài chứng chỉ, một lần), rồi  https://${ip}:${secure}/${codes.phone}`] : ip !== '127.0.0.1' ? [`iPhone:   http://${ip}:${port}/${codes.phone}  (thêm --https cho ca cài đặt C03-03)`] : [],
  ...stack ? [`D08-01:   mở http://127.0.0.1:${port}/${codes.pc} trong Chrome trên máy tính này và giữ cửa sổ hiện trên màn hình`] : [], `Kết quả:  ${dirs.real}`, 'Dừng: Ctrl+C', ''].join('\n'));
if (o.fast) console.log('CHẾ ĐỘ THỬ NHANH: mọi kết quả đều tính là giả lập.');
if (process.send) process.send({ ready: true, port, secure, codes, dirs });
