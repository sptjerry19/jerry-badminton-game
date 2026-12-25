// E05-01: mười trận đôi thường, bốn người chơi tự động qua WebSocket thật với máy chủ trận đã build. Chạy từ gốc repo.
//   CACH=hang  tìm trận qua hàng chờ (F02); CACH=phong cũng bốn người đó nhưng vào bằng mã phòng, để thử chính kịch bản này.
//   NHANH=6    cả máy chủ lẫn người chơi chạy nhanh gấp 6 bằng đồng hồ của tiến trình; NHANH=1 là thời gian thật.
//   MAY_CHU    thư mục máy chủ đã build (mặc định dist-server); PORT cổng còn trống; TRAN số trận mỗi kiểu (mặc định 5).
import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { table } from './players.mjs';
const K = Number(process.env.NHANH || 6), ROUNDS = Number(process.env.TRAN || 5), QUEUE = process.env.CACH !== 'phong', COURT = 'professional-arena', began = performance.now();
const wrong = [], check = (name, ok, seen) => { if (!ok) { wrong.push(name); console.log('HỎNG', name, JSON.stringify(seen)?.slice(0, 600)); } return ok; };
const { Person, health, records, readReplay, replays, until, close } = await table(Number(process.env.PORT || 5761), K);
const people = [1, 2, 3, 4, 5, 6, 7, 8].map(id => new Person(id));
const inRoom = (p, n) => () => p.state.room?.state === 'waiting' && p.state.room.players.length === n;

/** Hai người thành một đội: phòng đôi riêng, người kia sẵn sàng. Lần đầu lời mời bị từ chối: mã không được dùng, không ai vào phòng. */
async function party(host, mate, declineFirst) {
  host.session.create({ format: 'doubles', points: 11, court: COURT, character: host.character }); await until(() => 'mở phòng đội', inRoom(host, 1), 30);
  if (declineFirst) {
    const refused = await host.session.invite();
    await new Promise(r => setTimeout(r, 1000 / K));
    check('E05-01: từ chối lời mời thì không có đội', refused && host.state.room.players.length === 1 && !mate.state.room, [refused, host.state.room.players.length]);
  }
  const code = await host.session.invite();
  mate.session.join(code, mate.character); await until(() => 'đồng đội vào', inRoom(host, 2), 30); await until(() => 'đồng đội thấy phòng', inRoom(mate, 2), 30);
}
/** Phần duy nhất biết cách xếp hàng của F02. */
async function meetInQueue(four, pairs, first) {
  if (pairs) for (const [host, mate] of [[four[0], four[1]], [four[2], four[3]]]) { await party(host, mate, first && host === four[0]); mate.session.setReady(true); await until(() => 'đồng đội sẵn sàng', () => host.state.room.players.some(p => p.id === mate.id && p.ready), 30); host.session.search(false); }
  else for (const p of four) p.session.quick({ court: COURT, character: p.character, format: 'doubles', ranked: false });
  await until(() => 'được ghép ' + four.map(p => p.state.status), () => four.every(p => p.state.offer), 120);
  for (const p of four) p.session.accept();
}
/** Cũng bốn người đó vào một phòng riêng bằng mã. */
async function meetInRoom(four, pairs, first) {
  const [host, mate, ...others] = four;
  await party(host, mate, first);
  for (const [n, p] of others.entries()) { p.session.join(host.state.room.code, p.character); await until(() => 'đủ người', inRoom(p, 3 + n), 30); }
  await until(() => 'chủ thấy đủ bốn', inRoom(host, 4), 30);
  for (const p of four) p.session.setReady(true);
}
const report = { máy: os.cpus()[0].model, node: process.version, 'vào trận bằng': QUEUE ? 'hàng chờ đôi thường' : 'mã phòng (thử kịch bản)', 'nhanh gấp': K, 'tải máy lúc bắt đầu': +os.loadavg()[0].toFixed(2), trận: [] };
let turn = Promise.resolve();
/** Bốn người chơi liền nhiều trận trong cùng một phiên đang mở. */
async function lane(four, pairs) {
  const kind = pairs ? 'hai đội mời nhau' : 'bốn người lẻ';
  for (let n = 0; n < ROUNDS; n++) {
    four.forEach((p, k) => { p.clear(); p.phone = (k + n) % 2 === 1; });
    // Mỗi lúc một nhóm đứng trong hàng, để hai nhóm không trộn vào nhau.
    const mine = turn.then(async () => { await (QUEUE ? meetInQueue : meetInRoom)(four, pairs, n === 0); await until(() => 'vào trận ' + four.map(p => p.state.status), () => four.every(p => p.session.client?.latest), 60); });
    turn = mine.catch(() => {}); await mine;
    const teams = four.map(p => p.state.seat), id = four[0].state.room.match, name = `${kind}, trận ${n + 1}`;
    await until(() => `${name} đánh xong: ` + four[0].rallies.at(-1), () => four.every(p => p.state.room?.state === 'over'), 1800);
    const file = path.join(replays, id + '.json.gz');
    let replay; await until(() => 'máy chủ ghi trận', () => records().some(r => r.match === id), 30);
    for (let k = 0; !replay; k++) try { replay = readReplay(JSON.parse(gunzipSync(await readFile(file)))); } catch (error) { if (k > 100) throw error; await new Promise(r => setTimeout(r, 50)); }
    const [record] = records().filter(r => r.match === id), order = replay.points.map(p => `${p.score.near}-${p.score.far} ${p.server}`), last = replay.score;
    const seats = JSON.stringify(record.players.map(p => [p.seat, p.id])), top = Math.max(last.near, last.far), gap = Math.abs(last.near - last.far);
    const ok = [
      check(`${name}: một bản ghi, thắng thua theo điểm`, records().filter(r => r.match === id).length === 1 && record.end === 'score' && record.points === 11 && (top === 15 || top >= 11 && gap >= 2), record),
      check(`${name}: máy chủ xếp đủ bốn tài khoản vào hai đội hai người, không máy`, new Set(teams).size === 4 && !record.players.some(p => p.bot) && record.players.filter(p => p.side === 'near').length === 2
        && JSON.stringify(record.players.map(p => p.id).sort()) === JSON.stringify(four.map(p => p.id)), [teams, record.players]),
      check(`${name}: vào trận đúng cách đã chọn`, record.kind === (QUEUE ? 'quick' : 'private'), record.kind),
      check(`${name}: bốn máy thấy cùng mã trận và cùng chỗ như máy chủ`, four.every(p => p.match === id && JSON.stringify(p.state.room.players.map(q => [q.seat, q.id])) === seats), four.map(p => [p.match, p.state.room.players.map(q => [q.seat, q.id])])),
      check(`${name}: người giao và điểm từng pha như máy chủ ở cả bốn máy`, four.every(p => JSON.stringify(p.rallies) === JSON.stringify(order)), [order, ...four.map(p => p.rallies)]),
      check(`${name}: tỷ số và người thắng như máy chủ ở cả bốn máy`, four.every(p => { const { winner, score } = p.state.room.result; return winner === record.won && score.near === last.near && score.far === last.far; }), [record.won, last, ...four.map(p => p.state.room.result)]),
      check(`${name}: không kẹt lượt giao`, four.every(p => p.waitedMs < 20000), four.map(p => p.waitedMs)),
      !pairs || !QUEUE || check(`${name}: cặp mời nhau cùng đội`, (teams[0] > 's2') === (teams[1] > 's2') && (teams[2] > 's2') === (teams[3] > 's2'), teams),
    ].every(Boolean);
    report.trận.push({ kiểu: kind, mã: id, 'ghế của người 1–4': teams, 'người dùng cảm ứng': four.filter(p => p.phone).map(p => p.id), 'tỷ số': `${last.near}–${last.far}`, thắng: record.won, 'số pha': order.length, 'giây trong trận': record.seconds, 'chờ giao lâu nhất (giây)': +(Math.max(...four.map(p => p.waitedMs)) / 1000).toFixed(1), kết: ok ? 'đạt' : 'hỏng' });
    console.log(name, `${last.near}–${last.far}`, order.length, 'pha', ok ? 'đạt' : 'HỎNG');
    for (const p of four) p.session.leave();
    await until(() => 'về sảnh ' + four.map(p => p.state.status), () => four.every(p => !p.state.room && p.state.status === 'lobby'), 30);
  }
}
try {
  const ends = await Promise.allSettled([lane(people.slice(0, 4), false), lane(people.slice(4), true)]);
  for (const e of ends) check('chạy hết kịch bản', e.status === 'fulfilled', String(e.reason?.stack));
  const ids = report.trận.map(t => t.mã); check(`${2 * ROUNDS} mã trận khác nhau, ${2 * ROUNDS} bản ghi`, new Set(ids).size === 2 * ROUNDS && records().length === 2 * ROUNDS, [ids, records().length]);
  const left = report['máy chủ sau cùng'] = await health();
  check('không ai còn trong hàng, lời ghép hay phòng', left.queue === 0 && left.offers === 0 && left.rooms === 0 && people.every(p => p.state.status === 'lobby' && !p.state.search && !p.state.offer), [left, people.map(p => p.state.status)]);
} finally { await close(); }
Object.assign(report, { 'tải máy lúc xong': +os.loadavg()[0].toFixed(2), 'giây thật': Math.round((performance.now() - began) / 1000), kết: wrong.length ? { hỏng: wrong } : 'đạt' });
await writeFile(path.join(import.meta.dirname, QUEUE ? 'queue-doubles.json' : 'queue-doubles-thu.json'), JSON.stringify(report, null, 1));
console.log(wrong.length ? 'HỎNG: ' + wrong.join('; ') : `đạt ${report.trận.length} trận`, `(${report['giây thật']} giây thật)`);
process.exit(wrong.length ? 1 : 0);
