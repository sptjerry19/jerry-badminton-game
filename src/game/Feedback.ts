import type { Vector3 } from 'three';
import type { AudioManager } from '../core/AudioManager';
import type { GameEvents, GameEventMap } from './GameEvents';
import { config } from './GameConfig';
import type { ShotType } from './types';

const isSmash = (shot: ShotType | null): boolean => shot === 'jumpSmash' || shot === 'halfSmash';
/** Whether the smash effect may be drawn for this stroke; other strokes are not affected by its switch. */
export const smashShown = (shot: ShotType | null): boolean => config.fx.smash || !isSmash(shot);

/** Resolve sound and visual effects for a hit independently of rendering. */
export function feedbackFor(e: GameEventMap['shuttleHit']): { sounds: string[]; hitStop: number; shake: number; trailColor: number } {
  const smash = isSmash(e.shot);
  const soft = ['drop', 'fastDrop', 'netShot', 'block', 'serveShort'].includes(e.shot);
  const perfect = e.grade === 'perfect';
  const sounds = [soft ? 'softTap' : 'racketHit'];
  if (smash) sounds.push('smashBoom');
  if (perfect) sounds.push('ting');
  return { sounds, hitStop: perfect ? (smash ? config.fx.hitStopPerfectSmash : config.fx.hitStopPerfect) : 0,
    shake: smash ? 0.25 : 0, trailColor: smash ? 0xff7a2f : soft ? 0xe8ff4a : 0xffffff };
}
type AudioHooks = Partial<Pick<AudioManager, 'racketHit' | 'smashBoom' | 'softTap' | 'ting' | 'netRustle' | 'floorTap' | 'crowd' | 'squeak'>>;
export interface FeedbackHooks {
  audio?: AudioHooks; hitStop?(seconds: number): void; shake?(pos: Vector3, magnitude: number): void;
  trail?(color: number): void; sparks?(pos: Vector3): void; dust?(pos: Vector3): void;
  confetti?(pos: Vector3): void;
}
/** Translate queued game events into presentation, without scoring or mutating simulation. */
export class Feedback {
  private hits = 0;
  constructor(events: GameEvents, private readonly hooks: FeedbackHooks = {}) {
    events.on('shuttleHit', (e) => {
      const f = feedbackFor(e), a = hooks.audio;
      if (f.sounds.includes('racketHit')) a?.racketHit?.(e.speed, e.grade === 'perfect');
      else { a?.softTap?.(); if (e.grade === 'perfect') a?.ting?.(); }
      if (f.sounds.includes('smashBoom')) a?.smashBoom?.(e.speed);
      if (f.hitStop) hooks.hitStop?.(f.hitStop);
      hooks.trail?.(f.trailColor);
      if (smashShown(e.shot)) { if (f.shake) hooks.shake?.(e.pos, f.shake); hooks.sparks?.(e.pos); }
      if (++this.hits === 11) a?.crowd?.('ooh');
    });
    events.on('shuttleLanded', () => hooks.audio?.floorTap?.());
    events.on('shuttleNet', () => hooks.audio?.netRustle?.());
  }
  /** Reset the crowd cadence at the end of a scored rally, and celebrate over each winner. */
  pointScored(winners: readonly Vector3[] = []): void {
    this.reset(); this.hooks.audio?.crowd?.('cheer');
    if (config.fx.celebration) for (const pos of winners) this.hooks.confetti?.(pos);
  }
  /** Clear rally-scoped feedback without playing a point cue. */
  reset(): void { this.hits = 0; }
  /** Emit dust at a player's ground contact. */
  dust(pos: Vector3): void { this.hooks.dust?.(pos); }
  /** Play a shoe contact cue. */
  squeak(index: number): void { this.hooks.audio?.squeak?.(index); }
}
