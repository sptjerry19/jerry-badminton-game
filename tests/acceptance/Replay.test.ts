import { beforeAll, describe, expect, it } from 'vitest';
import { readReplay, replayLineup, type Replay } from '../../src/replay/Replay';
import { checksum, REPLAY_VERSION } from '../../src/replay/ReplayFormat';
import { ReplayPlayer } from '../../src/replay/ReplayPlayer';
import { matchD, matchH, matchR, matchS, OUTFIT, screen, type Recorded } from './replayMatch';

const open = (r: Recorded): Replay => readReplay(JSON.parse(r.text));
/** Why a recording is refused. */
const refusal = (data: unknown) => { try { readReplay(data); return null; } catch (e) { return (e as { reason?: string }).reason; } };

describe.each([
  { name: 'S', make: matchS, seats: 2, points: 21, score: { near: 21, far: 19 }, characters: ['kai', 'mai'] },
  { name: 'D', make: matchD, seats: 4, points: 11, score: { near: 15, far: 14 }, characters: ['kai', 'jerry', 'mai', 'bona'] },
])('G02-01 · trận $name', ({ make, seats, points, score, characters }) => {
  let recorded: Recorded, replay: Replay;
  beforeAll(async () => { recorded = await make(); replay = open(recorded); }, 60_000);

  it('đúng số người, sân, trang bị, đội, thứ tự giao và điểm từng pha', () => {
    const { head } = replay;
    expect(head).toEqual(recorded.head);
    expect(head).toMatchObject({ points, court: 'sunset-park', seed: 7 });
    expect(head.seats.map(s => s.character)).toEqual(characters); expect(head.seats).toHaveLength(seats);
    expect(head.seats[0]!.outfit).toEqual(OUTFIT); expect(head.seats[1]!.outfit).toBeUndefined();
    expect(replay.points.map(({ score, server }) => ({ score, server }))).toEqual(recorded.truth.points);
    expect(replay.points).toHaveLength(score.near + score.far);
    expect(replay.score).toEqual(score);
  });

  it('mỗi ghế có một nhân vật trên sân; người mặc đồ đã lưu dùng nhân vật chính của bên', () => {
    const { picks, seats: line } = replayLineup(replay), [near, mate] = characters.length > 2 ? characters : [characters[0]], far = characters.slice(characters.length / 2);
    expect(picks).toEqual({ near, far: far[0], ...(mate && { partners: { near: mate, far: far[1] } }) });
    expect(line.map(({ seat, main }) => [seat.id, main])).toEqual(characters.length > 2 ? [['s1', true], ['s2', false], ['s3', true], ['s4', false]] : [['s1', true], ['s2', true]]);
    if (!mate) return;
    const swapped = { ...replay, head: { ...replay.head, seats: replay.head.seats.map((s, n) => ({ ...s, outfit: n === 1 ? OUTFIT : undefined })) } };
    expect(replayLineup(swapped).seats.map(s => s.main)).toEqual([false, true, true, false]);
    expect(replayLineup(swapped).picks.near).toBe('jerry');
  });

  it('phát tới cuối hai lần: từng pha đúng điểm, kết thúc đúng tỷ số, không báo gì về trò chơi', async () => {
    const stage = await screen(replay);
    for (let round = 0; round < 2; round++) {
      const player = new ReplayPlayer(replay, stage), seen: string[] = [];
      player.playing = true;
      for (let n = 0; player.playing; n++) {
        if (n > 1e6) throw new Error('never ends');
        player.frame(1 / 30);
        const { score, server, point } = player.scene, line = `${point}:${score.near}-${score.far}:${server}`;
        if (player.scene.phase === 'serving' && seen.at(-1) !== line) seen.push(line);
      }
      expect(seen).toEqual(recorded.truth.points.map((p, n) => `${n}:${p.score.near}-${p.score.far}:${p.server}`));
      expect(player.scene.score).toEqual(score); expect(player.scene.phase).toBe('gameOver');
      player.dispose();
    }
    expect(stage.heard()).toBe(0);
  }, 60_000);

  it('người và cầu ở đúng chỗ của trận gốc tại mọi nhịp', async () => {
    const stage = await screen(replay), player = new ReplayPlayer(replay, stage);
    let people = 0, shuttle = 0;
    for (let tick = 1; tick < 6000; tick++) {
      player.seek(tick, 0);
      const { places } = recorded.truth, truth = places.get(tick)!;
      stage.seats.forEach((s, n) => { people = Math.max(people, s.player.pos.distanceTo(truth.seats[n]!)); });
      // The scripted end of a rally takes the shuttle out of the air at once.
      if (truth.phase === 'rally' && places.get(tick + 6)?.phase === 'rally') shuttle = Math.max(shuttle, stage.shuttle.state.pos.distanceTo(truth.shuttle));
    }
    expect(people).toBeLessThan(.06); expect(shuttle).toBeLessThan(.12);
  }, 60_000);
});

it('giao lại và cú chạm phạm lỗi không thành pha hay cú đập của trận', async () => {
  const { text, truth } = await matchR(), replay = readReplay(JSON.parse(text));
  expect(replay.events.filter(e => e.type === 'serve')).toHaveLength(4);
  expect(replay.points.map(p => p.score)).toEqual([{ near: 0, far: 0 }, { near: 1, far: 0 }, { near: 1, far: 1 }]);
  expect(replay.score).toEqual({ near: 1, far: 1 }); expect(replay.longest?.hits).toBe(truth.longestRally);
  expect(replay.events.filter(e => e.type === 'hit' && e.foul)).toHaveLength(1);
  expect(replay.smash?.kmh ?? 0).toBeLessThan(400);
});

describe('G02-02 · tua, đổi góc và highlight', () => {
  let recorded: Recorded, replay: Replay;
  beforeAll(async () => { recorded = await matchH(); replay = open(recorded); }, 60_000);

  it('pha dài nhất là pha 3 với 17 chạm, đập nhanh nhất ở pha 7, 210 km/h, của B2', () => {
    expect(replay.longest).toEqual({ point: 2, hits: 17 });
    expect(recorded.truth.longestRally).toBe(17);
    expect(replay.smash).toEqual({ point: 6, seat: 's4', kmh: 210 });
  });

  it('tua ngược về pha 3 rồi sang pha 7: đúng điểm, người giao và vị trí cầu theo mốc', async () => {
    const stage = await screen(replay), player = new ReplayPlayer(replay, stage), { points, places } = recorded.truth;
    player.seek(Infinity);
    for (const point of [2, 6, 2, 6]) {
      player.toPoint(point);
      expect(player.scene).toMatchObject({ point, score: points[point]!.score, server: points[point]!.server, phase: 'serving' });
      const truth = places.get(Math.round(player.tick))!;
      expect(stage.shuttle.state.pos.distanceTo(truth.shuttle)).toBeLessThan(.02);
      expect(stage.shuttle.held).toBe(true);
      stage.seats.forEach((s, n) => expect(s.player.pos.distanceTo(truth.seats[n]!)).toBeLessThan(.02));
    }
    // Paused, a picture changes nothing: that is all a new camera angle asks for.
    const { tick, scene } = player;
    for (let n = 0; n < 40; n++) player.frame(1 / 60);
    expect(player.tick).toBe(tick); expect(player.scene).toEqual(scene);
  });
});

describe('G02-04 · bản ghi không tương thích hoặc thiếu dữ liệu', () => {
  let text: string;
  beforeAll(async () => { text = (await matchH()).text; }, 60_000);
  const file = () => JSON.parse(text) as { v: number; head: any; log: any[]; sum: number };

  it('R1: phiên bản khác bị từ chối trước khi đọc phần còn lại, dữ liệu gốc giữ nguyên', () => {
    for (const v of [REPLAY_VERSION - 1, REPLAY_VERSION + 1]) {
      const r1 = { ...file(), v }, before = JSON.stringify(r1);
      expect(refusal(r1)).toBe('version'); expect(JSON.stringify(r1)).toBe(before);
    }
    expect(refusal({ v: 99, anything: true })).toBe('version');
  });
  it('sân hoặc nhân vật mà bản này không có cũng là không tương thích', () => {
    const court = file(); court.head.court = 'moon'; court.sum = checksum(court.head, court.log);
    const character = file(); character.head.seats[0].character = 'nobody'; character.sum = checksum(character.head, character.log);
    expect([refusal(court), refusal(character)]).toEqual(['version', 'version']);
  });
  it('R2: thiếu một đoạn giữa hai mốc thì từ chối, kể cả khi tổng kiểm tra đã được tính lại', async () => {
    const r2 = file(), serves = r2.log.flatMap((l, n) => l.type === 'serve' ? [n] : []);
    r2.log.splice(serves[2]! + 5, serves[3]! - serves[2]! - 10);
    expect(refusal(r2)).toBe('damaged');
    r2.sum = checksum(r2.head, r2.log);
    expect(refusal(r2)).toBe('damaged');
    // Only frames are missing.
    const gap = file(), at = gap.log.findIndex((l, n) => n > 50 && Array.isArray(l) && Array.isArray(gap.log[n + 1]));
    gap.log.splice(at, 2); gap.sum = checksum(gap.head, gap.log);
    expect(refusal(gap)).toBe('damaged');
    // An event that does not say when, or belongs to a frame that is over.
    for (const tick of [undefined, 1]) {
      const lost = file(); lost.log.filter(l => l.type === 'rally').at(-1).tick = tick; lost.sum = checksum(lost.head, lost.log);
      expect(refusal(lost)).toBe('damaged');
    }
    // A valid one still opens afterwards.
    expect(refusal(file())).toBeNull();
  });
  it('sửa tỷ số, cắt đuôi, hay thứ không phải bản ghi đều không phát', async () => {
    const score = file(); score.log.find(l => l.type === 'rally').score.near = 9;
    expect(refusal(score)).toBe('damaged');
    score.sum = checksum(score.head, score.log); expect(refusal(score)).toBe('damaged');
    const cut = file(); cut.log.length -= 1; expect(refusal(cut)).toBe('damaged');
    const { v } = file();
    for (const data of [null, 5, 'x', [], {}, { v }, { v, head: {}, log: [], sum: 0 }, { ...file(), log: 5 }, { ...file(), head: null }, { ...file(), log: [] }]) expect(refusal(data)).toBe('damaged');
  });
});
