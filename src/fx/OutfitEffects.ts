import type { Vector3 } from 'three';
import type { ShotType } from '../game/types';
import { wardrobeItem, type effectSlots, type Outfit } from '../wardrobe/WardrobeCatalog';
import type { Particles } from './Particles';
import type { ShuttleTrail } from './ShuttleTrail';

type Effect = (typeof effectSlots)[number];

/**
 * The effects of the outfit on court: the shuttle's trail after the wearer's strokes, their smashes, and their points.
 * Only drawn; nothing in here reaches the rally.
 */
export class OutfitEffects {
  /** What the figure with the effects wears; null while nobody does. */
  outfit: Outfit | null = null;
  private shown: Record<Effect, boolean> = { trail: true, smash: true, celebration: true };
  private won: number | null = null;
  /** `still`: whether the device asks for less motion. */
  constructor(private readonly trail: ShuttleTrail, private readonly particles: Particles, private readonly still: () => boolean) {}
  /** Turn kinds on or off, whoever wears them. Without trails the shuttle has none at all. */
  show(shown: Record<Effect, boolean>): void { this.shown = shown; this.trail.shown = shown.trail; }
  /** The wearer struck. Call it after the usual feedback, which gives the trail its usual colour. */
  hit({ pos, shot }: { pos: Vector3; shot: ShotType }): void {
    const trail = this.colors('trail'), smash = shot === 'jumpSmash' || shot === 'halfSmash' ? this.colors('smash') : undefined;
    if (trail) this.trail.tint(trail[0]!, trail[1]);
    if (smash) this.particles.itemBurst(pos, 'smash', smash);
  }
  /** Tell the points of the wearer's side as shown, each frame; null outside a match. One more than before is celebrated `above` them. */
  points(won: number | null, above: Vector3): void {
    const colors = this.won !== null && won === this.won + 1 ? this.colors('celebration') : undefined;
    this.won = won;
    if (colors) this.particles.itemBurst(above, 'celebration', colors);
  }
  /** Another match, or another moment of it: the next score is no news. */
  reset(): void { this.won = null; }
  private colors(kind: Effect): readonly number[] | undefined {
    return this.outfit && this.shown[kind] && !this.still() ? wardrobeItem(kind, this.outfit[kind])?.colors : undefined;
  }
}
