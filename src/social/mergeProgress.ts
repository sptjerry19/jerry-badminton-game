import type { LessonBest } from '../profile/GuestProfileStore';
import { clothingSlots, defaultOutfit, type Outfit } from '../wardrobe/WardrobeCatalog';

/** A finished match; `at` is when it was first seen, in Unix milliseconds. */
export interface SyncedMatch { readonly id: string; readonly for: number; readonly against: number; readonly at: number }
/** What an account keeps on Jbam. Written by clients, so it must never feed a ranking. */
export interface ProgressData {
  readonly v: 1;
  readonly academy: Readonly<Record<string, number>>;
  readonly academyBest: Readonly<Record<string, LessonBest>>;
  /** Newest first. */
  readonly recent: readonly SyncedMatch[];
  /** From before the match server kept items and outfits. Older games still write these three; this one only passes them on. */
  readonly purchased: readonly string[];
  /** Null when the member never changed an outfit. */
  readonly equipped: Outfit | null;
  readonly outfitAt: number;
}
const MAX_RECENT = 20, MAX_PURCHASED = 500;
const byKey = <T>(record: Readonly<Record<string, T>>): Record<string, T> =>
  Object.fromEntries(Object.entries(record).sort(([a], [b]) => a < b ? -1 : 1));
const whole = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(value);
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const isLesson = (key: string) => /^([1-9]|1[0-2])$/.test(key);

/** Fill in missing parts, with a fixed order so equal progress is equal JSON. */
export function progress(part: Partial<ProgressData>): ProgressData {
  const { academy = {}, academyBest = {}, recent = [], purchased = [], equipped = null, outfitAt = 0 } = part;
  return {
    v: 1, academy: byKey(academy),
    academyBest: byKey(Object.fromEntries(Object.entries(academyBest).map(([id, { correct, smashKmh }]) => [id, { correct, smashKmh }]))),
    recent: recent.map(match => ({ id: match.id, for: match.for, against: match.against, at: match.at ?? 0 })),
    purchased: [...new Set(purchased)].sort(),
    equipped: equipped && Object.fromEntries(clothingSlots.map(slot => [slot, equipped[slot]])) as Outfit, outfitAt,
  };
}
export const sameProgress = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Read a stored copy, dropping each damaged part alone. Null when a newer game wrote it. */
export function parseProgress(value: unknown): ProgressData | null {
  const source = record(value);
  if (source.v !== undefined && source.v !== 1) return null;
  const lessons = <T>(raw: unknown, valid: (v: any) => boolean) =>
    Object.fromEntries(Object.entries(record(raw)).filter(([id, v]) => isLesson(id) && valid(v))) as Record<string, T>;
  const ids = new Set<string>(), equipped = record(source.equipped);
  const dressed = clothingSlots.every(slot => isId(equipped[slot]));
  return progress({
    academy: lessons<number>(source.academy, stars => whole(stars, 3)),
    academyBest: lessons<LessonBest>(source.academyBest, best => whole(best?.correct, 10) && whole(best?.smashKmh, 400)),
    recent: (Array.isArray(source.recent) ? source.recent : []).filter(match => {
      if (!isId(match?.id) || ids.has(match.id) || !whole(match.for, 30) || !whole(match.against, 30)) return false;
      ids.add(match.id);
      return whole(match.at ?? 0, Number.MAX_SAFE_INTEGER);
    }).slice(0, MAX_RECENT),
    purchased: (Array.isArray(source.purchased) ? source.purchased : []).filter(isId).slice(0, MAX_PURCHASED),
    equipped: dressed ? equipped as Outfit : null,
    outfitAt: dressed && whole(source.outfitAt, Number.MAX_SAFE_INTEGER) ? source.outfitAt : 0,
  });
}

/** Best of each lesson, every purchase, the 20 newest matches and the newest outfit. Order of the arguments does not matter. */
export function mergeProgress(a: ProgressData, b: ProgressData): ProgressData {
  const academy: Record<string, number> = { ...a.academy }, academyBest: Record<string, LessonBest> = { ...a.academyBest };
  for (const [id, stars] of Object.entries(b.academy)) academy[id] = Math.max(stars, academy[id] ?? 0);
  for (const [id, best] of Object.entries(b.academyBest)) {
    const mine = academyBest[id];
    academyBest[id] = mine ? { correct: Math.max(mine.correct, best.correct), smashKmh: Math.max(mine.smashKmh, best.smashKmh) } : best;
  }
  const matches = new Map<string, SyncedMatch>();
  for (const match of [...a.recent, ...b.recent]) {
    const known = matches.get(match.id);
    // The first device to see a match knows best when it was played.
    if (!known || match.at < known.at) matches.set(match.id, match);
  }
  const rank = (side: ProgressData) => side.equipped ? JSON.stringify(side.equipped) : '';
  const outfit = a.outfitAt !== b.outfitAt ? (a.outfitAt > b.outfitAt ? a : b) : rank(a) >= rank(b) ? a : b;
  return progress({
    academy, academyBest, purchased: [...a.purchased, ...b.purchased],
    recent: [...matches.values()].sort((x, y) => y.at - x.at || (x.id < y.id ? 1 : -1)).slice(0, MAX_RECENT),
    equipped: outfit.equipped, outfitAt: outfit.outfitAt,
  });
}
export const isDefaultOutfit = (outfit: Outfit | null): boolean => {
  const basic = defaultOutfit();
  return !outfit || clothingSlots.every(slot => outfit[slot] === basic[slot]);
};
/** Whether there is anything worth saving or importing. */
export const hasProgress = (data: ProgressData): boolean => Object.keys(data.academy).length > 0 || Object.keys(data.academyBest).length > 0
  || data.recent.length > 0 || data.purchased.length > 0 || data.outfitAt > 0 || !isDefaultOutfit(data.equipped);
