// E05-04, phần máy chủ. Chạy từ gốc repo: node --expose-gc production/qa/evidence/E05/2026-12-25/server-load.mjs [phút mô phỏng, mặc định 10]
// Người chơi tự động đánh trước một lượt để ghi lại lệnh; lượt đo chỉ còn máy chủ nên số không lẫn việc của máy khách.
import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const minutes = Number(process.argv[2] || 10), BUDGET = 1000 / 120, SEED = 42, COURT = 'professional-arena';
const out = path.join(import.meta.dirname, 'server-load.json');
if (!globalThis.gc) throw new Error('Cần --expose-gc để đo bộ nhớ');
const vite = await createServer({ logLevel: 'error', appType: 'custom', server: { middlewareMode: true, watch: null, ws: false } });
const load = () => os.loadavg().map(n => +n.toFixed(2));
try {
  const { MatchRoom } = await vite.ssrLoadModule('/server/MatchRoom.ts');
  const { NetClient } = await vite.ssrLoadModule('/src/net/NetClient.ts');
  const { AutoPlayer } = await vite.ssrLoadModule('/prototypes/match-server/AutoPlayer.ts');
  const glb = await readFile('public/models/athlete.glb');
  const { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  const CAST = ['kai', 'mai', 'jerry', 'bona'], SEATS = { singles: ['near', 'far'], doubles: ['s1', 's2', 's3', 's4'] };
  const open = (format, id) => MatchRoom.create(scene, { id, seed: SEED, points: 21, court: COURT, ...(format === 'doubles'
    ? { doubles: SEATS.doubles.map((seat, n) => ({ id: seat, character: CAST[n], name: seat })) } : { characters: { near: 'kai', far: 'mai' } }) });
  const send = (room, format) => room.step().map(({ side, seat, snapshot }) => [format === 'doubles' ? seat : side, JSON.stringify(snapshot)]);
  /** Every packet the people send in one match, by tick. Two ticks each way. */
  async function record(format, ticks) {
    const room = await open(format, 'm'), packets = [], wires = [];
    const people = SEATS[format].map((key, n) => {
      const side = format === 'doubles' ? (n < 2 ? 'near' : 'far') : key;
      const client = new NetClient({ match: 'm', side, ...(format === 'doubles' && { seat: key }), character: CAST[n], send: p => wires.push([key, JSON.stringify(p)]) });
      return { key, client, bot: new AutoPlayer(client, side, SEED + n, format === 'doubles' ? key : undefined) };
    });
    const late = [];
    for (let n = 0; n < ticks && room.winner === null; n++) {
      for (const [key, text] of late.shift() ?? []) people.find(p => p.key === key).client.receive(JSON.parse(text));
      for (const { bot, client } of people) { bot.think(); client.advance(); }
      const due = wires.splice(0); packets.push(due);
      for (const [key, text] of due) room.receive(key, JSON.parse(text));
      late[2] = send(room, format); late[1] ??= []; late[0] ??= [];
    }
    return { packets, end: JSON.stringify([room.score, room.log.length]) };
  }
  /** The same match again with nothing but the server in the loop. */
  async function measure(format, { packets, end }) {
    const room = await open(format, 'm'), step = new Float64Array(packets.length), whole = new Float64Array(packets.length);
    for (let n = 0; n < packets.length; n++) {
      const t0 = performance.now();
      for (const [key, text] of packets[n]) room.receive(key, JSON.parse(text));
      const t1 = performance.now(), sent = room.step(), t2 = performance.now();
      for (const { snapshot } of sent) JSON.stringify(snapshot);
      step[n] = t2 - t1; whole[n] = performance.now() - t0;
    }
    if (end && JSON.stringify([room.score, room.log.length]) !== end) throw new Error('Lượt đo không chơi lại đúng trận đã ghi');
    return { room: new WeakRef(room), score: room.score, hits: room.log.filter(e => e.type === 'hit').length, step, whole };
  }
  const sum = lists => { const all = Float64Array.from(lists.flatMap(l => [...l])).sort(), at = q => +all[Math.min(all.length - 1, Math.floor(all.length * q))].toFixed(3);
    return { ticks: all.length, mean: +(all.reduce((a, b) => a + b, 0) / all.length).toFixed(3), p50: at(.5), p95: at(.95), p99: at(.99), max: at(1), over: all.filter(ms => ms > BUDGET).length }; };
  const heap = () => { gc(); gc(); return +(process.memoryUsage().heapUsed / 1048576).toFixed(1); };

  const report = { máy: os.cpus()[0].model, nhân: os.cpus().length, node: process.version, 'tải máy lúc bắt đầu': load(), 'ngân sách ms': +BUDGET.toFixed(2), 'phút mô phỏng mỗi thể thức': minutes, sân: COURT, seed: SEED };
  const tape = {};
  for (const format of ['singles', 'doubles']) tape[format] = await record(format, 120 * 60 * 6);
  // Warm up both once, so that neither pays for compiling the code.
  for (const format of ['singles', 'doubles']) await measure(format, tape[format]);
  for (const format of ['singles', 'doubles']) {
    const runs = []; let ticks = 0;
    while (ticks < minutes * 7200) { const r = await measure(format, tape[format]); runs.push(r); ticks += r.step.length; }
    report[format] = { 'số trận': runs.length, 'cú đánh mỗi trận': runs[0].hits, 'bước mô phỏng ms': sum(runs.map(r => r.step)), 'cả tick (nhận lệnh, bước, đóng gói) ms': sum(runs.map(r => r.whole)) };
  }
  // Ten changes of format, 30 simulated seconds each.
  const kept = [], turns = [], before = heap();
  for (let n = 0; n < 10; n++) {
    const format = n % 2 ? 'doubles' : 'singles', r = await measure(format, { packets: tape[format].packets.slice(0, 3600) });
    kept.push(r.room); turns.push({ format, p95: sum([r.step]).p95, max: sum([r.step]).max, 'heap MB': heap() });
  }
  await new Promise(r => setTimeout(r, 50));
  report['mười lần đổi thể thức'] = { 'heap MB trước': before, 'heap MB sau': heap(), 'trận còn trong bộ nhớ': kept.filter(r => r.deref()).length, lượt: turns };
  report['tải máy lúc xong'] = load();
  report['máy đang bận lúc đo'] = Math.max(...report['tải máy lúc bắt đầu'].slice(0, 1), report['tải máy lúc xong'][0]) > 2;
  const most = Math.max(report.singles['bước mô phỏng ms'].p95, report.doubles['bước mô phỏng ms'].p95, ...turns.map(t => t.p95));
  report['đạt p95 ≤ 8,33 ms'] = most <= BUDGET;
  await writeFile(out, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1));
  process.exitCode = most <= BUDGET ? 0 : 1;
} finally { await vite.close(); }
