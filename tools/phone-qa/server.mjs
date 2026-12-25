// Serves the kit's build to the phones, keeps their results and is the only one to decide what counts.
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789', TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', webmanifest: 'application/manifest+json', glb: 'model/gltf-binary', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' };
const SQUEEZE = /\.(html|js|css|svg|json|webmanifest|glb)$/, MAX_JSON = 4e6, MAX_PHOTO = 2e6, MAX_PHOTOS = 80;
export const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const plain = ip => (ip ?? '').replace(/^::ffff:/, '');
/** The request comes from this very computer, over whichever of its addresses. */
export const isOwnAddress = (ip, own = Object.values(networkInterfaces()).flat().map(n => n.address)) => { const a = plain(ip); return a === '::1' || a.startsWith('127.') || own.includes(a); };
const slug = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 80);
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const save = (file, text) => { writeFileSync(file + '.tmp', text); renameSync(file + '.tmp', file); };

/** Results on disk, one folder per phone. Real and emulated phones never share a folder. */
export class Results {
  constructor(judge, { real, emulated }, log = () => {}) { this.judge = judge; this.dirs = { real, emulated }; this.log = log; this.runs = new Map(); this.said = new Map();
    for (const [kind, dir] of Object.entries(this.dirs)) for (const name of existsSync(dir) ? readdirSync(dir) : []) {
      const file = path.join(dir, name, 'results.json'); if (!existsSync(file)) continue;
      try { const { run } = JSON.parse(readFileSync(file, 'utf8')); if (judge.isReal(run) === (kind === 'real')) this.runs.set(run.id, run); else log(`bỏ qua ${file}: nằm sai thư mục`); } catch (error) { log(`không đọc được ${file}: ${error.message}`); }
    } }
  /** The run a phone goes on with, or a new one. A run never changes between real and emulated: such a page gets a run of its own. */
  hello({ id, facts }, ownAddress, build, fast) {
    const signs = this.judge.emulationSigns(facts, ownAddress); if (fast) signs.push('chế độ thử nhanh');
    const known = this.runs.get(id); let run = known && this.judge.isReal(known) === !signs.length && this.judge.platformOf(known.facts.ua) === this.judge.platformOf(facts?.ua ?? '') ? known : null;
    if (!run) { const now = new Date().toISOString(); run = { id: randomUUID().slice(0, 8), kit: 1, build, started: now, updated: now, emulated: signs, facts: { ...facts }, cases: {}, errors: [] }; this.runs.set(run.id, run); }
    // What the tester typed stays; the rest follows the page, which may by now be the installed game.
    else { for (const [key, value] of Object.entries(facts ?? {})) if (value !== undefined && !(run.facts[key] && ['model', 'os', 'browser', 'battery', 'heat', 'ua'].includes(key))) run.facts[key] = value; if (run.build !== build) run.build = [...new Set([...run.build.split(' → '), build])].join(' → '); }
    this.write(run); return run;
  }
  /** What a page sends about its cases. The installed game and the browser tab share a run, so an older copy never replaces a newer one. */
  take(run, cases) {
    for (const { id } of this.judge.CASES) { const entry = cases?.[id]; if (!entry || typeof entry.data !== 'object' || (run.cases[id]?.at ?? '') > (entry.at ?? '')) continue; const { data, gaveUp, at, past } = entry;
      run.cases[id] = { data: id === 'D08-01' ? run.cases[id]?.data ?? {} : data, ...typeof gaveUp === 'string' && { gaveUp }, ...Array.isArray(past) && { past }, at }; }
  }
  folder(run) { return path.join(this.dirs[this.judge.isReal(run) ? 'real' : 'emulated'], `${localDate(new Date(run.started))}-${this.judge.platformOf(run.facts.ua)}-${run.id}`); }
  write(run) {
    const { judge } = this, real = judge.isReal(run), dir = this.folder(run); run.updated = new Date().toISOString(); mkdirSync(dir, { recursive: true });
    const verdicts = Object.fromEntries(judge.CASES.map(c => { const v = judge.verdictOf(run, c.id); return [c.id, { result: judge.label(v.state, real), why: v.why }]; }));
    save(path.join(dir, 'results.json'), JSON.stringify({ realPhone: real, verdicts, run }, null, 1) + '\n'); save(path.join(dir, 'tom-tat.md'), judge.phoneSummary(run));
    for (const [id, { result, why }] of Object.entries(verdicts)) { const key = run.id + id, line = `${result} ${why.join('; ')}`; if (judge.verdictOf(run, id).state !== 'open' && this.said.get(key) !== line) { this.said.set(key, line); this.log(`[${run.facts.model ?? run.id}] ${id}: ${result} · ${why.join('; ')}`); } }
    const phones = [...this.runs.values()]; if (real) save(path.join(this.dirs.real, 'TONG-HOP.md'), judge.overallSummary(phones));
  }
}

/** Start listening. `stack`: what scripts/jbam-stack.mjs returned, for D08-01 only. `listen`: `{ host, port, tls }` for each address. */
export function startKit({ dir, judge, results, codes, certs = null, fast = false, stack = null, listen, log = console.log }) {
  const files = new Map(readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const file = path.join(e.parentPath, e.name), name = path.relative(dir, file).replaceAll('\\', '/'), body = readFileSync(file); return ['/badminton/' + (name === 'index.html' ? '' : name), { name, body, zipped: SQUEEZE.test(name) ? gzipSync(body) : null, tag: `"${createHash('sha256').update(body).digest('hex').slice(0, 20)}"` }]; }));
  const build = /name="app-version" content="(\w+)"/.exec(files.get('/badminton/').body.toString())?.[1] ?? '?', duels = new Map(), seen = new Map(), sockets = new Map();
  const seenKey = (ip, ua) => plain(ip) + ' ' + judge.platformOf(ua ?? '');

  // --- D08-01 ---
  const kindOf = run => judge.platformOf(run.facts.ua) === 'iphone' ? 'quick' : 'private';
  const newDuel = run => { const kind = kindOf(run), users = { pc: stack.users.PC.id, phone: stack.users[kind === 'quick' ? 'iPhone' : 'Android'].id };
    // The host stands near, so both sides change ends; hosts change in another rhythm than the points, so each side plays both lengths at both ends.
    const matches = Array.from({ length: judge.limits.duels }, (_, i) => ({ n: i + 1, kind, points: kind === 'quick' || i % 2 === 0 ? 11 : 21, host: (kind === 'quick' ? i % 2 : i % 4 === 1 || i % 4 === 2) ? 'phone' : 'pc' })); return { run: run.id, kind, started: false, users, matches, dropped: 0 }; };
  const duelOf = run => { let duel = duels.get(run.id); if (!duel) duels.set(run.id, duel = newDuel(run)); return duel; };
  const history = () => { try { return readFileSync(stack.historyFile, 'utf8').split('\n').filter(l => l.trim()).map(l => { try { return JSON.parse(l).result; } catch { return null; } }).filter(Boolean); } catch { return []; } };
  /** Put the match server's own record next to the two others; a match that did not end by score is played again. */
  const settle = duel => {
    const all = history();
    for (const m of duel.matches) if (m.match && !m.server) { const found = all.filter(r => r.match === m.match); if (!found.length) continue; const { match, kind, points, end, winner, players } = found[0]; m.server = { match, kind, points, end, winner, players, copies: found.length };
      if (end !== 'score') { duel.dropped++; const { n, kind, points, host } = m; for (const key of Object.keys(m)) delete m[key]; Object.assign(m, { n, kind, points, host }); } }
    // Counted again at the end: a second copy could come late.
    for (const m of duel.matches) if (m.server) m.server.copies = all.filter(r => r.match === m.match).length;
    return duel;
  };
  const keep = (run, duel) => { run.cases['D08-01'] = { ...run.cases['D08-01'], data: structuredClone(duel), at: new Date().toISOString() }; results.write(run); };

  const readBody = (request, max) => new Promise((done, fail) => { const parts = []; let size = 0; request.on('data', b => { size += b.length; if (size > max) { fail(new Error('quá lớn')); request.destroy(); } else parts.push(b); }); request.on('end', () => done(Buffer.concat(parts))); request.on('error', fail); });
  async function api(request, response, url) {
    const own = isOwnAddress(request.socket.remoteAddress), { method, headers } = request, route = `${method} ${url.pathname.slice(7)}`, code = headers['x-qa'], isPc = own && code === codes.pc;
    const send = (status, body) => { const text = JSON.stringify(body); response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(text); }, ok = body => send(200, body);
    if (route === 'GET /ping') return ok({ ok: true });
    if (route === 'GET /adopt') { const id = seen.get(seenKey(request.socket.remoteAddress, headers['user-agent'])); return id ? ok({ code: codes.phone, run: id }) : send(404, {}); }
    if (code !== codes.phone && !isPc) return send(403, {});
    const json = async () => JSON.parse(await readBody(request, MAX_JSON) || 'null'), run = results.runs.get(url.searchParams.get('run'));
    /** A page may only touch a run that is like itself: an emulated one never reaches a real phone's results. */
    const mine = run => run && !(judge.isReal(run) && (own || fast)) ? run : null;
    if (route === 'POST /hello' && !isPc) {
      const sent = await json(), page = /^\w{1,40}$/.test(sent?.build) ? sent.build : '?', run = results.hello(sent ?? {}, own, page, fast); seen.set(seenKey(request.socket.remoteAddress, headers['user-agent']), run.id);
      // The match server knows the phone's connection by this, to cut it once in D08-01.
      response.setHeader('set-cookie', `phoneqa=${run.id}; Path=/; SameSite=Lax`);
      const all = judge.totals([...results.runs.values()].filter(r => r.id !== run.id)), elsewhere = judge.CASES.filter(c => c.phones === 'one' && all.find(a => a.id === c.id).closed).map(c => c.id);
      return ok({ run, build, real: judge.isReal(run), signs: run.emulated, fast, online: Boolean(stack), elsewhere, https: certs ? certs.ip : null });
    }
    if (route === 'PUT /run' && !isPc) {
      const sent = await json(), run = mine(results.runs.get(sent?.id)); if (!run) return send(409, {});
      results.take(run, sent.cases);
      for (const key of ['model', 'os', 'browser', 'heat']) if (typeof sent.facts?.[key] === 'string') run.facts[key] = sent.facts[key].slice(0, 80);
      if (Array.isArray(sent.errors)) run.errors = [...new Set([...run.errors, ...sent.errors.map(String)])].slice(0, 50);
      results.write(run); return ok({ ok: true });
    }
    if (route === 'POST /photo' && !isPc) { const target = mine(run); if (!target) return send(409, {}); const body = await readBody(request, MAX_PHOTO), folder = path.join(results.folder(target), 'anh'); mkdirSync(folder, { recursive: true }); const name = slug(url.searchParams.get('name') ?? '') + '.jpg';
      if (body.readUInt16BE(0) !== 0xffd8 || !existsSync(path.join(folder, name)) && readdirSync(folder).length >= MAX_PHOTOS) return send(400, {}); writeFileSync(path.join(folder, name), body); return ok({ ok: true }); }
    if (!stack) return send(503, {});
    if (route === 'POST /account') { const { role, run: id } = await json(), target = results.runs.get(id); if (!target || (role === 'pc') !== isPc) return send(403, {}); const { token, user } = stack.users[isPc ? 'PC' : kindOf(target) === 'quick' ? 'iPhone' : 'Android']; return ok({ token, user }); }
    if (route === 'GET /duels' && isPc) return ok({ duels: [...duels.values()].map(settle) });
    if (!run || !isPc && !mine(run)) return send(409, {});
    if (route === 'GET /duel') { const duel = settle(duelOf(run)); return ok(duel); }
    if (route === 'POST /duel') {
      const body = await json(), role = isPc ? 'pc' : 'phone', given = body[role]; let duel = settle(duelOf(run));
      if (body.fresh && !isPc && duel.started) duels.set(run.id, duel = newDuel(run)); if (body.started && !isPc) duel.started = true;
      const m = duel.matches[body.n - 1];
      if (m) { if (typeof body.code === 'string' && m.host === role) m.code = body.code; if (body.queued && m.host === role) m.queued = true; if (typeof body.match === 'string') m.match = body.match; if (body.returned && m.cut) m.returned = (sockets.get(run.id)?.opened ?? 0) > m.openedBefore; if (given && given.match === m.match) m[role] = given; }
      if (Array.isArray(body.history?.[role])) duel.history = { ...duel.history, [role]: body.history[role] };
      settle(duel); keep(run, duel); return ok(duel);
    }
    if (route === 'POST /cut' && !isPc) { const s = sockets.get(run.id), m = duelOf(run).matches[judge.limits.cutAt - 1]; if (!s?.open.size) return send(409, {}); m.openedBefore = s.opened; m.cut = true; for (const socket of s.open) socket.destroy(); log(`[${run.facts.model ?? run.id}] cắt mạng ở trận ${judge.limits.cutAt}`); return ok({ ok: true }); }
    return send(404, {});
  }

  const forward = (request, response, base) => { const to = new URL(base), up = http.request({ host: to.hostname, port: to.port, method: request.method, path: request.url, headers: { ...request.headers, 'accept-encoding': 'identity' } }, answer => { response.writeHead(answer.statusCode, answer.headers); answer.pipe(response); }); up.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); }); request.pipe(up); };
  const web = stack && stack.match.replace(/^ws/, 'http');
  const handler = (request, response) => {
    const url = new URL(request.url, 'http://kit'), { pathname } = url;
    if (pathname.startsWith('/qa-api/')) return void api(request, response, url).catch(error => { log(`lỗi ${pathname}: ${error.message}`); if (!response.headersSent) response.writeHead(400).end('{}'); });
    if (pathname === '/api' || pathname.startsWith('/api/') || pathname === '/badminton/ws' || pathname === '/badminton/matches') return stack ? forward(request, response, pathname.startsWith('/api') ? stack.api : web) : void response.writeHead(503, { 'content-type': 'application/json' }).end('{"message":"off"}');
    if (pathname === `/${codes.phone}`) return void response.writeHead(302, { location: `/badminton/?qa=${codes.phone}`, 'cache-control': 'no-store' }).end();
    if (pathname === `/${codes.pc}` && isOwnAddress(request.socket.remoteAddress)) return void response.writeHead(302, { location: `/badminton/?qa=${codes.pc}&pc=1`, 'cache-control': 'no-store' }).end();
    if (pathname === '/ca' && certs) return void response.writeHead(200, { 'content-type': 'application/x-x509-ca-cert', 'content-disposition': 'attachment; filename="jerry-badminton-thu-nghiem.crt"', 'cache-control': 'no-store' }).end(certs.ca);
    const file = files.get(pathname === '/badminton/index.html' ? '/badminton/' : pathname); if (!file || !['GET', 'HEAD'].includes(request.method)) return void response.writeHead(404).end();
    // As docker/nginx.conf answers in production.
    const head = { 'content-type': TYPES[file.name.split('.').pop()] ?? 'application/octet-stream', etag: file.tag, 'cache-control': file.name.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', vary: 'Accept-Encoding' };
    if (request.headers['if-none-match'] === file.tag) return void response.writeHead(304, head).end();
    const zip = file.zipped && /\bgzip\b/.test(request.headers['accept-encoding'] ?? ''), body = zip ? file.zipped : file.body;
    response.writeHead(200, { ...head, ...zip && { 'content-encoding': 'gzip' }, 'content-length': body.length }).end(request.method === 'HEAD' ? undefined : body);
  };
  const upgrade = (request, socket, head) => {
    socket.on('error', () => {}); if (!stack || new URL(request.url, 'http://kit').pathname !== '/badminton/ws') return socket.destroy();
    const id = /(?:^|; )phoneqa=([\w-]+)/.exec(request.headers.cookie ?? '')?.[1], to = new URL(web), up = connect(Number(to.port), to.hostname, () => { up.write(`${request.method} ${request.url} HTTP/1.1\r\n` + request.rawHeaders.reduce((t, h, i) => t + (i % 2 ? `: ${h}\r\n` : h), '') + '\r\n'); if (head.length) up.write(head); socket.pipe(up).pipe(socket); });
    socket.setNoDelay(true); up.setNoDelay(true); up.on('error', () => socket.destroy()); up.on('close', () => socket.destroy()); socket.on('close', () => up.destroy());
    if (id) { const s = sockets.get(id) ?? { open: new Set(), opened: 0 }; sockets.set(id, s); s.open.add(socket); s.opened++; socket.on('close', () => s.open.delete(socket)); }
  };
  const servers = listen.map(({ host, port, tls }) => { const server = tls ? https.createServer({ key: certs.key, cert: certs.cert }, handler) : http.createServer(handler); server.on('upgrade', upgrade); return new Promise((done, fail) => { server.once('error', fail); server.listen(port, host, () => done(server)); }); });
  return Promise.all(servers).then(open => ({ build, duels, stop: () => Promise.all(open.map(s => { s.closeAllConnections(); return new Promise(done => s.close(done)); })) }));
}
