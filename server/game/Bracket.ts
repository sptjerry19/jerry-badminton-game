/** Where a side of a match comes from: straight from the list of entries, or out of an earlier match. Seeds and matches count from 1. */
export type From = { readonly seed: number } | { readonly winnerOf: number };
export interface BracketMatch { readonly no: number; readonly round: number; readonly sides: readonly [From, From] }

const sizeFor = (entries: number) => 2 ** Math.ceil(Math.log2(entries));
/** Entries that go straight to the second round: always the best seeds. */
export const byes = (entries: number): number => sizeFor(entries) - entries;
/** Seeds from top to bottom of a full bracket of 2^n places, such as 1 8 4 5 2 7 3 6. The best ones meet as late as possible, 1 and 2 only in the final. */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) { const sum = order.length * 2 + 1; order = order.flatMap(seed => [seed, sum - seed]); }
  return order;
}
/** Every match of a single-elimination bracket, each after the ones it waits for; the last is the final. A bye makes no match. */
export function bracket(entries: number): BracketMatch[] {
  const matches: BracketMatch[] = [];
  let places = seedOrder(sizeFor(entries)).map((seed): From | null => seed <= entries ? { seed } : null);
  for (let round = 1; places.length > 1; round++) {
    places = Array.from({ length: places.length / 2 }, (_, n) => {
      const a = places[n * 2], b = places[n * 2 + 1];
      if (!a || !b) return a ?? b;
      matches.push({ no: matches.length + 1, round, sides: [a, b] });
      return { winnerOf: matches.length };
    });
  }
  return matches;
}
/**
 * Who stands on a side: a seed, null when nobody comes out of the match before, undefined while that one is open.
 * Always worked out from `winners` and never stored, so a winner is in exactly one next match, also after a result was changed.
 */
export const standing = (from: From, winners: ReadonlyMap<number, number | null>): number | null | undefined => 'seed' in from ? from.seed : winners.get(from.winnerOf);
