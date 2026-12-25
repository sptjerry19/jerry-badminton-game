// Dùng chung cho queue-doubles.mjs và singles-after.mjs: API Jbam giả, máy chủ trận đã build, và người chơi tự động là phiên online thật của game chạy trong Node.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { createServer as http } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';

export const CAST = ['kai', 'mai', 'jerry', 'bona'], TICK = 1000 / 120;
const stamp = Date.now() / 1000 | 0;
export const token = id => ['e30', Buffer.from(JSON.stringify({ sub: id, iat: stamp, exp: stamp + 86400 })).toString('base64url'), 'x'].join('.');
export const account = id => ({ id, name: 'Người ' + id, email: `u${id}@test` });

/** API giả ở cổng `port` + 1, máy chủ trận ở `port`; `speed` làm cả tiến trình máy chủ chạy nhanh hơn. */
export async function table(port, speed = 1) {
  const api = http((q, r) => {
    const id = [1, 2, 3, 4, 5, 6, 7, 8].find(n => q.headers.authorization === 'Bearer ' + token(n));
    r.writeHead(id ? 200 : 401, { 'content-type': 'application/json' }); r.end(JSON.stringify({ success: Boolean(id), message: '', data: id && q.url.startsWith('/api/me') ? account(id) : [] }));
  }).listen(port + 1, '127.0.0.1');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'e05-')), replays = path.join(dir, 'replays'); await mkdir(replays);
  const server = spawn(process.execPath, ['--import', path.join(import.meta.dirname, 'fast-clock.mjs'), path.resolve(process.env.MAY_CHU || 'dist-server', 'main.js')], { stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, NHANH: String(speed), PORT: String(port), HOST: '127.0.0.1', JBAM_API_URL: `http://127.0.0.1:${port + 1}/api`, MATCH_HISTORY_FILE: path.join(dir, 'matches.jsonl'), MATCH_REPLAY_DIR: replays, GAME_DB_FILE: '' } });
  let logs = ''; server.stdout.on('data', d => { logs += d; });
  for (let n = 0; !logs.includes('listening'); n++) { if (n > 100) throw new Error('máy chủ trận không chạy: ' + logs); await new Promise(r => setTimeout(r, 100)); }
  const vite = await createServer({ logLevel: 'error', appType: 'custom', server: { middlewareMode: true, watch: null, ws: false } });
  const { OnlineSession } = await vite.ssrLoadModule('/src/online/OnlineSession.ts'), { AutoPlayer } = await vite.ssrLoadModule('/prototypes/match-server/AutoPlayer.ts');
  const { readReplay } = await vite.ssrLoadModule('/src/replay/Replay.ts');
  const now = () => performance.now() * speed, later = (ms, run) => { const id = setTimeout(run, ms / speed); return () => clearTimeout(id); }, people = [];

  /** Một người ở một máy; ghi lại điểm và người giao của từng pha như máy của họ biết. */
  class Person {
    constructor(id) {
      this.id = id; this.character = CAST[(id - 1) % 4]; this.phone = this.idle = false; this.memory = new Map(); this.drawnAt = 0; this.clear(); people.push(this);
      this.session = new OnlineSession({ url: `ws://127.0.0.1:${port}/badminton/ws`, token: async () => token(id), now, later, open: url => new WebSocket(url),
        memory: { getItem: k => this.memory.get(k) ?? null, setItem: (k, v) => void this.memory.set(k, v), removeItem: k => void this.memory.delete(k) } });
    }
    clear() { this.rallies = []; this.match = null; this.waitedMs = 0; this.serving = null; }
    get state() { return this.session.state; }
    /** Máy tính vẽ 120 khung mỗi giây; điện thoại 60, và nhả nút là tự chọn cú như màn cảm ứng. `idle`: chỉ giao cầu, không đỡ. */
    frame() {
      const { client, state } = this.session, at = now();
      if (at - this.drawnAt < (this.phone ? 2 : 1) * TICK * .9) return;
      this.drawnAt = at;
      if (!client?.latest || !state.side) return;
      if (client !== this.client) {
        this.client = client; this.bot = new AutoPlayer(client, state.side, this.id * 31 + state.matchNo, state.room.format === 'doubles' ? state.seat : undefined);
        if (this.phone) { const press = client.press.bind(client); client.press = b => { press(b); if (b.endsWith('Released')) press('autoStroke'); }; }
      }
      const { score, serverSeat, server, phase } = client.latest, line = `${score.near}-${score.far} ${serverSeat ?? server}`;
      if (!this.idle || phase === 'serving') this.bot.think(); else client.set({ moveX: 0, moveY: 0, buttons: 0 });
      this.session.pump(); this.match = state.room?.match ?? null;
      if (phase !== 'serving') { this.serving = null; return; }
      if (this.rallies.at(-1) !== line) this.rallies.push(line);
      this.serving ??= at; this.waitedMs = Math.max(this.waitedMs, at - this.serving);
    }
  }
  const pace = setInterval(() => people.forEach(p => p.frame()), 1);
  return { Person, readReplay, replays, speed,
    /** Số người trong hàng, lời ghép và phòng mà máy chủ đang giữ. */
    health: async () => (await fetch(`http://127.0.0.1:${port}/healthz`)).json(),
    /** Kết quả máy chủ đã ghi ra log. */
    records: () => logs.split('\n').filter(l => l.includes('"event":"result"')).map(l => JSON.parse(l)),
    until: async (what, done, seconds) => { for (const end = now() + seconds * 1000; !done();) { if (now() > end) throw new Error('Chờ quá lâu: ' + what()); await new Promise(r => setTimeout(r, 5)); } },
    async close() { clearInterval(pace); for (const p of people) p.session.dispose(); server.kill(); api.close(); await vite.close(); } };
}
