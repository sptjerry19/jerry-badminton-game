import type { CourtVisualId } from './CourtRegistry';

/** A frame counts as smooth below this many milliseconds. */
export const RANKED_FRAME_MS = 34;
/** Share of smooth frames a court needs on every device. */
export const RANKED_FRAME_SHARE = 0.95;

/** Frame times in milliseconds per court and device, taken during play with loading left out. */
export type FrameProfiles = Partial<Record<CourtVisualId, Readonly<Record<string, readonly number[] | undefined>>>>;

/** Courts smooth enough for ranked play on every one of `devices`. A court without a profile for one of them does not qualify. */
export function rankedCourts(profiles: FrameProfiles, devices: readonly string[]): CourtVisualId[] {
  if (!devices.length) return [];
  return (Object.keys(profiles) as CourtVisualId[]).filter(court => devices.every(device => {
    const frames = profiles[court]?.[device] ?? [];
    return frames.length > 0 && frames.filter(ms => ms < RANKED_FRAME_MS).length / frames.length >= RANKED_FRAME_SHARE;
  }));
}
