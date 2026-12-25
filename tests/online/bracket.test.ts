import { describe, expect, it } from 'vitest';
import { bracket, byes, seedOrder, standing, type BracketMatch } from '../../server/game/Bracket';

const sizes = Array.from({ length: 13 }, (_, n) => n + 4);
/** Play the whole bracket; `win` picks the seed that goes on. */
function play(matches: BracketMatch[], win: (a: number, b: number) => number) {
  const winners = new Map<number, number | null>(), met: [number, number][] = [];
  for (const { no, sides } of matches) {
    const [a, b] = sides.map(side => standing(side, winners));
    if (typeof a !== 'number' || typeof b !== 'number') throw new Error(`Match ${no} has no two sides`);
    met.push([a, b]); winners.set(no, win(a, b));
  }
  return { met, champion: winners.get(matches.length) };
}
/** Seeds that can come out of a side. */
const reach = (matches: BracketMatch[], side: BracketMatch['sides'][number]): number[] => 'seed' in side ? [side.seed] : matches[side.winnerOf - 1].sides.flatMap(s => reach(matches, s));

describe('G04-02 nhánh loại trực tiếp', () => {
  it('G04-02 sáu người: hai suất miễn cho 1 và 2, 2 trận vòng đầu, 2 bán kết, 1 chung kết', () => {
    expect(byes(6)).toBe(2);
    expect(bracket(6)).toEqual([
      { no: 1, round: 1, sides: [{ seed: 4 }, { seed: 5 }] }, { no: 2, round: 1, sides: [{ seed: 3 }, { seed: 6 }] },
      { no: 3, round: 2, sides: [{ seed: 1 }, { winnerOf: 1 }] }, { no: 4, round: 2, sides: [{ seed: 2 }, { winnerOf: 2 }] },
      { no: 5, round: 3, sides: [{ winnerOf: 3 }, { winnerOf: 4 }] },
    ]);
  });
  it('G04-03 tám cặp: 4 tứ kết, 2 bán kết, 1 chung kết, không có suất miễn', () => {
    expect(byes(8)).toBe(0);
    expect(bracket(8).map(m => m.round)).toEqual([1, 1, 1, 1, 2, 2, 3]);
  });
  it.each(sizes)('G04-02 %i suất: ai cũng vào nhánh một lần, thua một trận là hết, có một người vô địch', n => {
    const matches = bracket(n);
    expect(matches.map(m => m.no)).toEqual(Array.from({ length: n - 1 }, (_, i) => i + 1));
    expect(matches.flatMap(m => m.sides).flatMap(s => 'seed' in s ? [s.seed] : []).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    // Every match but the final feeds exactly one later match.
    expect(matches.flatMap(m => m.sides.flatMap(s => 'winnerOf' in s ? [s.winnerOf] : [])).sort((a, b) => a - b)).toEqual(Array.from({ length: n - 2 }, (_, i) => i + 1));
    for (const m of matches) for (const s of m.sides) if ('winnerOf' in s) expect(matches[s.winnerOf - 1].round).toBe(m.round - 1);
    for (const win of [Math.min, Math.max]) {
      const { met, champion } = play(matches, win), lost = met.map(([a, b]) => a + b - win(a, b));
      expect(new Set(lost).size).toBe(n - 1);
      expect(lost).not.toContain(champion);
    }
  });
  it.each(sizes)('G04-02 %i suất: miễn vòng đầu cho hạt giống cao nhất; 1 và 2 ở hai nửa', n => {
    const matches = bracket(n), first = matches.filter(m => m.round === 1).flatMap(m => m.sides.map(s => (s as { seed: number }).seed));
    expect(Array.from({ length: n }, (_, i) => i + 1).filter(seed => !first.includes(seed))).toEqual(Array.from({ length: byes(n) }, (_, i) => i + 1));
    const [left, right] = matches.at(-1)!.sides.map(s => reach(matches, s));
    expect(left).toContain(1); expect(right).toContain(2);
  });
  it('hạt giống cao hơn luôn thắng thì 1 gặp 2 ở chung kết, 1–4 vào bán kết', () => {
    for (const n of sizes) {
      const { met } = play(bracket(n), Math.min);
      expect(met.at(-1)).toEqual([1, 2]);
      expect(met.slice(-3, -1).flat().sort()).toEqual([1, 2, 3, 4]);
    }
  });
  it('khung chỉ nhận lũy thừa của hai và xếp 1, 2 xa nhau', () => { expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]); });
  it('một bên chưa biết, đã biết hoặc bỏ trống', () => {
    expect(standing({ seed: 3 }, new Map())).toBe(3);
    expect(standing({ winnerOf: 1 }, new Map())).toBeUndefined();
    expect(standing({ winnerOf: 1 }, new Map([[1, null]]))).toBeNull();
    expect(standing({ winnerOf: 1 }, new Map([[1, 5]]))).toBe(5);
  });
});
