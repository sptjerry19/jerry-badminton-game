import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { config } from '../../src/game/GameConfig';
import { botLevels } from '../../server/botLevels';
import { botConfig, Bots, readBots, type BotAccount } from '../../server/Bots';
import { historyConfig, MatchHistory } from '../../server/MatchHistory';
import type { MatchResult } from '../../src/net/MatchResult';
import { match } from './rankedServer';

const bot = (id: number, level: number): BotAccount => ({ id, name: 'Bot ' + id, character: 'kai', level });
/** Six accounts for each level: 101–106 play level 1, 111–116 level 2, … */
const ALL = botLevels.flatMap((_, n) => Array.from({ length: 6 }, (_, k) => bot(100 + n * 10 + k + 1, n + 1)));
const ratingOf = (id: number) => botLevels[ALL.find(b => b.id === id)!.level - 1].rating;
const startOf = (id: number) => { const own = ALL.find(b => b.id === id); return own ? botLevels[own.level - 1].rating : null; };
const NOBODY = new Set<number>();

/** Bots with a history the test writes; `random` 0 adds nothing to what the opponents should have. */
function setup(accounts = ALL, random = () => 0) {
  const history = new MatchHistory(null, undefined, startOf);
  let n = 0;
  const play = (near: number[], far: number[], won: 'near' | 'far', change: Partial<MatchResult> = {}) => history.add(match('m' + ++n, near, far, { won, ...change }), [...near, ...far].map(id => ({ id, name: 'N' + id })));
  return { history, play, bots: new Bots(accounts, { history, random }) };
}
const strengths = (picked: Map<string, BotAccount> | null) => [...picked!].map(([seat, b]) => [seat, ratingOf(b.id)]);

describe('D09-06 · bảng mức bot', () => {
  it('có mười mức, điểm tăng dần, mức 6 bằng 1500 và không ai chạy nhanh hơn người chơi', () => {
    expect(botLevels).toHaveLength(10);
    for (const [n, l] of botLevels.entries()) { expect(l.params.speedMul).toBeLessThanOrEqual(1); if (n) expect(l.rating).toBeGreaterThan(botLevels[n - 1].rating); }
    expect(botLevels[5]).toMatchObject({ rating: historyConfig.startSkill, style: 'normal', params: { reaction: config.bot.normal.reaction, speedMul: config.bot.normal.speedMul, skills: config.bot.normal.skills } });
  });
});

describe('danh sách tài khoản bot', () => {
  it('đọc đúng danh sách và không nhận dòng sai', () => {
    expect(readBots(JSON.stringify([bot(5, 1), { ...bot(6, 10), extra: 1 }]))).toEqual([bot(5, 1), bot(6, 10)]);
    for (const wrong of ['', '{}', '[]', 'null', JSON.stringify([bot(5, 0)]), JSON.stringify([bot(5, 11)]), JSON.stringify([bot(0, 1)]), JSON.stringify([bot(1.5, 1)]), JSON.stringify([bot(5, 1), bot(5, 2)]),
      JSON.stringify([{ ...bot(5, 1), name: ' ' }]), JSON.stringify([{ ...bot(5, 1), character: 'nobody' }])]) expect(() => readBots(wrong), wrong).toThrow(/bot/i);
  });
});

describe('D09-07 · chọn bot theo sức người chơi', () => {
  it('đơn: bot bằng người chơi, hơn tối đa 100 điểm; người mới gặp mức 1500', () => {
    expect(strengths(setup().bots.fill('singles', [{ id: 1, skill: null }], NOBODY))).toEqual([['s2', 1500]]);
    expect(strengths(setup().bots.fill('singles', [{ id: 1, skill: 1250 }], NOBODY))).toEqual([['s2', 1260]]);
    expect(strengths(setup(ALL, () => .999).bots.fill('singles', [{ id: 1, skill: 1530 }], NOBODY))).toEqual([['s2', 1620]]);
    // Beyond both ends the last level is as near as it gets.
    expect(strengths(setup().bots.fill('singles', [{ id: 1, skill: 2600 }], NOBODY))).toEqual([['s2', 1980]]);
    expect(strengths(setup().bots.fill('singles', [{ id: 1, skill: 300 }], NOBODY))).toEqual([['s2', 900]]);
  });
  it('phong độ tám trận gần nhất kéo bot xuống hoặc lên 125 điểm mỗi trận, tính từ trận thứ hai và riêng từng thể thức', () => {
    const after = (results: ('near' | 'far')[], skill = 1510) => { const { play, bots } = setup(); for (const won of results) play([1], [151], won); return strengths(bots.fill('singles', [{ id: 1, skill }], NOBODY))[0][1]; };
    expect(botConfig).toMatchObject({ formStep: 125, formMatches: 8, edge: 100 });
    expect(after(['far'])).toBe(1500); expect(after(['far', 'far', 'far'])).toBe(1260); expect(after(['near', 'near', 'near'])).toBe(1740);
    // 2100 − 125 × 7 = 1225; more losses do not count, and one win does not undo them.
    expect(after(Array(8).fill('far'), 2100)).toBe(1260); expect(after(Array(20).fill('far'), 2100)).toBe(1260); expect(after([...Array(8).fill('far'), 'near'], 2100)).toBe(1500);
    const { play, bots } = setup(); for (let n = 0; n < 5; n++) play([1, 151], [152, 153], 'far');
    expect(strengths(bots.fill('singles', [{ id: 1, skill: 1500 }], NOBODY))[0][1]).toBe(1500);
  });
  it('trận riêng và trận bị hủy không tính vào phong độ', () => {
    const { play, bots } = setup();
    for (let n = 0; n < 5; n++) { play([1], [2], 'far', { kind: 'private' }); play([1], [2], 'far', { end: 'service', won: null, winner: null }); }
    expect(strengths(bots.fill('singles', [{ id: 1, skill: 1500 }], NOBODY))[0][1]).toBe(1500);
  });
  it('tránh năm bot vừa gặp và bot đang bận; không còn ai khác thì vẫn gặp lại', () => {
    const { play, bots } = setup(ALL, Math.random);
    for (const id of [151, 152, 153, 154, 155]) play([1], [id], id % 2 ? 'near' : 'far');
    for (let n = 0; n < 20; n++) expect(['s2', 151, 152, 153, 154, 155]).not.toContain(bots.fill('singles', [{ id: 1, skill: 1450 }], NOBODY)!.get('s2')!.id);
    const few = setup([bot(151, 6), bot(152, 6)]);
    few.play([1], [151], 'near'); few.play([1], [152], 'far');
    expect(few.bots.fill('singles', [{ id: 1, skill: 1500 }], new Set([152]))!.get('s2')!.id).toBe(151);
    expect(few.bots.fill('singles', [{ id: 1, skill: 1500 }], new Set([151, 152]))).toBeNull();
  });
  it('gặp lại bot cũ khi những bot còn lại lệch sức, để người yếu nhất không phải gặp bot mạnh hơn', () => {
    const { play, bots } = setup();
    for (const id of [101, 102, 103, 104, 105]) play([1], [id], id % 2 ? 'near' : 'far');
    // The partner is the only level 1 bot not met lately. The others of that level are nearer than any of level 2.
    expect(strengths(bots.fill('doubles', [{ id: 1, skill: 900 }], NOBODY))).toEqual([['s2', 900], ['s3', 900], ['s4', 900]]);
  });
  it('đôi: đồng đội gần sức người chơi, đội bạn hơn trung bình đội mình tối đa 100 điểm, không ai ngồi hai ghế', () => {
    for (const edge of [0, .5, .999]) for (const skill of [1000, 1510, 1900]) {
      const picked = setup(ALL, () => edge).bots.fill('doubles', [{ id: 1, skill }], NOBODY)!, of = (seat: string) => ratingOf(picked.get(seat as 's2')!.id);
      expect([...picked.keys()]).toEqual(['s2', 's3', 's4']); expect(new Set([...picked.values()].map(b => b.id)).size).toBe(3);
      expect(Math.abs(of('s2') - skill)).toBeLessThanOrEqual(100);
      const ahead = (of('s3') + of('s4')) / 2 - (skill + of('s2')) / 2;
      expect(ahead).toBeGreaterThanOrEqual(-60); expect(ahead).toBeLessThanOrEqual(160);
    }
  });
  it('đôi: hai người chung đội; người thứ ba có đồng đội bù cho chênh lệch', () => {
    const two = setup().bots.fill('doubles', [{ id: 1, skill: 1400 }, { id: 2, skill: 1600 }], NOBODY)!;
    expect([...two.keys()]).toEqual(['s3', 's4']); expect([...two.values()].map(b => ratingOf(b.id))).toEqual([1500, 1500]);
    const three = setup().bots.fill('doubles', [{ id: 1, skill: 1500 }, { id: 2, skill: 1500 }, { id: 3, skill: 1260 }], NOBODY)!;
    expect(strengths(three)).toEqual([['s4', 1740]]);
    expect(setup(ALL.slice(0, 2)).bots.fill('doubles', [{ id: 1, skill: 1500 }], NOBODY)).toBeNull();
  });
});

describe('điểm sức của bot', () => {
  let dir: string | null = null;
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = null; });

  it('đổi tối đa 16 mỗi trận, tách đơn và đôi; người chơi được tính theo điểm đó', () => {
    const { history, play } = setup();
    play([1], [191], 'near');
    // Beating 1980 is worth nearly everything to a new account, and costs the bot half as much.
    expect(history.skill(1)! - 1500).toBeCloseTo(32 * (1 - 1 / (1 + 10 ** (480 / 400))), 6);
    expect(1980 - history.strength(191, 'singles')).toBeCloseTo(16 * (1 - 1 / (1 + 10 ** (480 / 400))), 6);
    expect(history.strength(191, 'doubles')).toBe(1980); expect(history.skill(191)).toBeNull();
  });
  it('biết điểm của bot ngay trước một trận, và cho cùng số khi đọc lại từ tệp', () => {
    dir = mkdtempSync(join(tmpdir(), 'bots-'));
    const file = join(dir, 'history.jsonl'), first = new MatchHistory(file, undefined, startOf), users = [{ id: 1, name: 'A' }, { id: 151, name: 'B' }];
    first.add(match('a', [1], [151], { won: 'near' }), users); first.add(match('b', [1], [151], { won: 'near' }), users);
    expect(first.strength(151, 'singles', 'a')).toBe(1500); expect(first.strength(151, 'singles', 'b')).toBeCloseTo(1492, 6); expect(first.strength(151, 'singles')).toBeLessThan(1492);
    expect(readFileSync(file, 'utf8')).not.toMatch(/bot|strength/i);
    const again = new MatchHistory(file, undefined, startOf);
    expect(again.strength(151, 'singles')).toBe(first.strength(151, 'singles')); expect(again.strength(151, 'singles', 'b')).toBe(first.strength(151, 'singles', 'b')); expect(again.skill(1)).toBe(first.skill(1));
  });
});
