// An isolated Jbam for end-to-end checks: the real backend code on a throwaway database, the real match server and the game.
// Needs PHP, a checkout of the backend with `composer install` done, and an empty MySQL that nobody else uses:
//   docker run -d --rm --name jb-qa-mysql -p 127.0.0.1:3399:3306 -e MYSQL_ROOT_PASSWORD=qa-only --tmpfs /var/lib/mysql mysql:8.4
// Never point it at a database with real data: `stop()` drops the database it made.
import { spawn, execFile } from 'node:child_process';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const MYSQL = { container: 'jb-qa-mysql', port: '3399', password: 'qa-only' };
const wait = ms => new Promise(done => setTimeout(done, ms));
const freePort = () => new Promise(done => { const s = http.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });

/**
 * @param {{ backend: string, root?: string, client?: boolean, realtime?: boolean, workers?: number, env?: Record<string, string>, matchEnv?: Record<string, string>, users?: string[], seed?: (tools: object) => Promise<void> }} options
 *   `backend`: folder of the Laravel checkout. `root`: folder of the game. `workers`: PHP processes, so that requests really run side by side.
 *   `env` goes to PHP, `matchEnv` to the match server. `users`: names to register; the one called `Admin` becomes an administrator.
 *   `seed` gets `{ mysql, query, artisan, load, dump }` with the database still empty, before the migrations run: for data of an older version. `load(sql)` runs a whole dump.
 */
export async function jbamStack({ backend, root = process.cwd(), client = true, realtime = false, workers = 3, env = {}, matchEnv = {}, users = ['A', 'B', 'C', 'Admin'], seed }) {
  root = path.resolve(root).replace(/^[a-z]:/, drive => drive.toUpperCase());
  const db = `jbqa_${process.pid}_${Date.now() % 1e6}`, children = new Set(), work = await mkdtemp(path.join(tmpdir(), 'jbam-stack-')), logs = {};
  const [apiPort, matchPort, reverbPort] = [await freePort(), await freePort(), await freePort()];
  const php = { ...process.env, APP_ENV: 'local', APP_DEBUG: 'true', APP_URL: `http://127.0.0.1:${apiPort}`, APP_KEY: 'base64:nugRhXRzO7LCBYtnyXJletNrpIEnCCvZoRFvg67UhpY=',
    JWT_SECRET: 'jbam-stack-only-signing-key-never-used-in-production-0123456789', DB_CONNECTION: 'mysql', DB_HOST: '127.0.0.1', DB_PORT: MYSQL.port, DB_DATABASE: db, DB_USERNAME: 'root', DB_PASSWORD: MYSQL.password, DATABASE_URL: '',
    CACHE_DRIVER: 'file', CACHE_STORE: 'file', SESSION_DRIVER: 'array', QUEUE_CONNECTION: 'sync', MAIL_MAILER: 'array', SCOUT_DRIVER: 'null', FILESYSTEM_DISK: 'local', PULSE_ENABLED: 'false', TELESCOPE_ENABLED: 'false',
    CONTENT_STUDIO_ENABLED: 'false', CONTENT_AI_ENABLED: 'false', CONTENT_AUTOPUBLISH_ENABLED: 'false', LOG_CHANNEL: 'stderr', BADMINTON_SERVER_KEY: 'jbam-stack-server-key', BCRYPT_ROUNDS: '4',
    BROADCAST_CONNECTION: realtime ? 'reverb' : 'null', BROADCAST_DRIVER: realtime ? 'reverb' : 'null', REVERB_APP_ID: 'qa', REVERB_APP_KEY: 'qa-key', REVERB_APP_SECRET: 'qa-secret',
    REVERB_HOST: '127.0.0.1', REVERB_PORT: String(reverbPort), REVERB_SCHEME: 'http', REVERB_SERVER_HOST: '127.0.0.1', REVERB_SERVER_PORT: String(reverbPort), ...env };
  const start = (name, file, args, options) => {
    const child = spawn(file, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    logs[name] ??= ''; for (const stream of [child.stdout, child.stderr]) stream.on('data', text => { logs[name] = (logs[name] + text).slice(-20_000); });
    children.add(child); child.on('exit', () => children.delete(child)); return child;
  };
  const kill = async child => { if (child && child.exitCode === null) { const gone = new Promise(done => child.once('exit', done)); child.kill(); await gone; } };
  const until = async (what, test) => { for (let i = 0; i < 80; i++) { if (await test().catch(() => false)) return; await wait(250); } throw new Error(`${what} did not start\n${JSON.stringify(logs, null, 1).slice(-3000)}`); };
  const mysql = async (sql, database = db) => (await run('docker', ['exec', '-e', `MYSQL_PWD=${MYSQL.password}`, MYSQL.container, 'mysql', '-h127.0.0.1', '-uroot', '--batch', ...(database ? [database] : []), '-e', sql], { maxBuffer: 1 << 26 })).stdout;
  /** Rows as objects; every value is text. */
  const query = async sql => { const [head, ...rows] = (await mysql(sql)).split('\n').filter(Boolean).map(line => line.split('\t')); return rows.map(row => Object.fromEntries(head.map((key, i) => [key, row[i]]))); };
  const artisan = async (...args) => (await run('php', ['artisan', ...args], { cwd: backend, env: php, maxBuffer: 1 << 26 })).stdout;

  const load = sql => new Promise((done, failed) => {
    const child = spawn('docker', ['exec', '-i', '-e', `MYSQL_PWD=${MYSQL.password}`, MYSQL.container, 'mysql', '-h127.0.0.1', '-uroot', db], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    let errors = ''; child.stderr.on('data', text => { errors += text; }); child.on('exit', code => code ? failed(new Error(errors)) : done()); child.stdin.end(sql);
  });
  /** The whole database as SQL text, for `load` of another stack. */
  const dump = async () => (await run('docker', ['exec', '-e', `MYSQL_PWD=${MYSQL.password}`, MYSQL.container, 'mysqldump', '-h127.0.0.1', '-uroot', '--single-transaction', '--skip-comments', db], { maxBuffer: 1 << 28 })).stdout;

  let apiWorkers = [], next = 0, match, vite, publisher;
  // PHP's own server answers one request at a time, so a small proxy spreads them over several.
  const proxy = http.createServer((request, response) => {
    const target = apiWorkers[next++ % (apiWorkers.length || 1)];
    if (!target) { response.writeHead(503).end(); return; }
    const upstream = http.request({ host: '127.0.0.1', port: target.port, method: request.method, path: request.url, headers: request.headers }, answer => { response.writeHead(answer.statusCode, answer.headers); answer.pipe(response); });
    upstream.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); }); request.pipe(upstream);
  });
  /** `extra` changes PHP's settings from here on, as an operator would before a restart. */
  const startApi = async (extra = {}) => {
    Object.assign(php, extra);
    if (apiWorkers.length) return;
    apiWorkers = await Promise.all(Array.from({ length: workers }, async (_, i) => { const port = await freePort();
      return { port, child: start(`api${i}`, 'php', ['-S', `127.0.0.1:${port}`, path.join(backend, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')], { cwd: path.join(backend, 'public'), env: php }) }; }));
    await until('API', async () => (await fetch(`${api}/news`)).ok);
  };
  const stopApi = async () => { const old = apiWorkers; apiWorkers = []; await Promise.all(old.map(({ child }) => kill(child))); };
  const startMatch = async (extra = {}) => {
    match = start('match', process.execPath, [path.join(work, 'server/main.js')], { cwd: root, env: { ...process.env, PORT: String(matchPort), HOST: '127.0.0.1', JBAM_API_URL: api, BADMINTON_SERVER_KEY: php.BADMINTON_SERVER_KEY, MATCH_HISTORY_FILE: path.join(work, 'history.jsonl'), ...matchEnv, ...extra } });
    await until('match server', async () => (await fetch(`http://127.0.0.1:${matchPort}/healthz`)).ok);
  };
  const stopMatch = () => kill(match);
  const stop = async () => {
    clearInterval(publisher); await vite?.close(); await Promise.all([...children].map(kill)); proxy.closeAllConnections(); proxy.close();
    await mysql(`DROP DATABASE IF EXISTS \`${db}\``, '').catch(() => {}); await rm(work, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  };
  const api = `http://127.0.0.1:${apiPort}/api`;
  /** One API call; `as` is a user of this stack or a token. Returns `{ status, body }` and never throws for an error status. */
  const call = async (method, url, body, as) => {
    const token = typeof as === 'string' ? as : as?.token;
    const response = await fetch(api + url, { method, headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    const text = await response.text(); let json = null; try { json = JSON.parse(text); } catch { json = text; }
    return { status: response.status, body: json };
  };
  try {
    await mysql(`CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4`, '');
    await new Promise(done => proxy.listen(apiPort, '127.0.0.1', done));
    await seed?.({ mysql, query, artisan, load, dump });
    await artisan('migrate', '--force', '--no-interaction');
    await startApi();
    const accounts = {};
    for (const name of users) {
      const email = `${name.toLowerCase()}-${db}@example.test`, password = 'Jbam-stack-1!';
      const { status, body } = await call('POST', '/register', { name, email, password, password_confirmation: password, phone: '0900000000' });
      if (status !== 201) throw new Error(`register ${name}: ${status} ${JSON.stringify(body).slice(0, 500)}`);
      if (name === 'Admin') await mysql(`UPDATE users SET role = 'admin' WHERE email = '${email}'`);
      const { data } = (await call('POST', '/login', { email, password })).body;
      accounts[name] = { id: data.user.id, name, email, password, token: data.token ?? data.access_token, user: data.user };
    }
    if (realtime) { start('reverb', 'php', ['artisan', 'reverb:start', '--host=127.0.0.1', `--port=${reverbPort}`], { cwd: backend, env: php }); await until('Reverb', async () => (await fetch(`http://127.0.0.1:${reverbPort}/up`)).status < 500);
      let busy = false; publisher = setInterval(() => { if (busy) return; busy = true; artisan('social:outbox').catch(error => { logs.outbox = String(error).slice(0, 2000); }).finally(() => { busy = false; }); }, 1000); }
    let url = null;
    if (client) {
      const { build, createServer } = await import('vite');
      await build({ root, configFile: path.join(root, 'vite.server.config.ts'), logLevel: 'error', build: { outDir: path.join(work, 'server'), emptyOutDir: true } });
      await startMatch();
      // The build above left it at `production`, which would switch off the game's development hooks (`window.__dev`).
      process.env.NODE_ENV = 'development';
      Object.assign(process.env, { JBAM_API_TARGET: `http://127.0.0.1:${apiPort}`, MATCH_SERVER_TARGET: `ws://127.0.0.1:${matchPort}` },
        realtime && { VITE_REVERB_APP_KEY: 'qa-key', VITE_REVERB_HOST: '127.0.0.1', VITE_REVERB_PORT: String(reverbPort), VITE_REVERB_SCHEME: 'http' });
      vite = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), cacheDir: path.join(work, 'vite'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
      await vite.listen(); url = `http://127.0.0.1:${vite.httpServer.address().port}/badminton/`;
    }
    return { url, api, match: `ws://127.0.0.1:${matchPort}`, db, users: accounts, call, mysql, query, artisan, dump, startApi, stopApi, startMatch, stopMatch, historyFile: path.join(work, 'history.jsonl'), logs, stop };
  } catch (error) { await stop(); throw error; }
}

/** Put a user's session into a browser context before the game opens, as Jbam's own sign-in would. */
export const signIn = (context, user) => context.addInitScript(({ token, profile }) => {
  if (!sessionStorage.getItem('qa-signed-in')) { localStorage.setItem('bm_token', token); localStorage.setItem('bm_user', JSON.stringify(profile)); sessionStorage.setItem('qa-signed-in', '1'); }
}, { token: user.token, profile: user.user });
