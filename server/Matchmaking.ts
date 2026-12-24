import type { LobbyConfig } from './LobbyConfig';

/** What pairing needs to know of somebody in the queue; null or absent is unknown. */
export interface Candidate {
  readonly skill: number | null;
  readonly client: { readonly conn: { readonly pingMs?: number | null } };
  /** When the search began. */
  since: number;
}
type Limits = Pick<LobbyConfig, 'matchPingGapMs' | 'matchSkillGap' | 'matchAnyoneMs'>;

/**
 * The next two to play each other, longer wait first, or null while nobody fits. `queue` is ordered by waiting time.
 * The longest-waiting player who fits somebody goes first and gets the closest of them.
 */
export function pickPair<T extends Candidate>(queue: readonly T[], now: number, limits: Limits): [T, T] | null {
  for (const [n, a] of queue.entries()) {
    // Only the longer wait counts: if both had to widen, a player far from everybody would start over with every newcomer.
    const left = 1 - (now - a.since) / limits.matchAnyoneMs, allowed = left > 0 ? 1 / left : Infinity;
    let best: T | null = null, closest = Infinity;
    for (const b of queue.slice(n + 1)) {
      const ping = gap(a.client.conn.pingMs, b.client.conn.pingMs, limits.matchPingGapMs), skill = gap(a.skill, b.skill, limits.matchSkillGap);
      // What is unknown never blocks, but ranks like a whole gap, so somebody known to be close is preferred.
      const distance = (ping ?? 1) + (skill ?? 1);
      if ((ping ?? 0) + (skill ?? 0) <= allowed && distance < closest) { best = b; closest = distance; }
    }
    if (best) return [a, best];
  }
  return null;
}

/** Difference as a share of what is allowed at first; null when a side is unknown. */
const gap = (a: number | null | undefined, b: number | null | undefined, unit: number) => a == null || b == null ? null : Math.abs(a - b) / unit;
