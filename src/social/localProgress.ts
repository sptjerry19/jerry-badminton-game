import type { GuestProfileStore } from '../profile/GuestProfileStore';
import type { Outfit } from '../wardrobe/WardrobeCatalog';
import { progress } from './mergeProgress';
import type { LocalProgress } from './ProgressSync';

/** What the sync needs from the wardrobe store. */
export interface WardrobePort {
  open(localId: string): { readonly purchased: readonly string[]; readonly equipped: Outfit };
  /** Replace purchases, and the outfit unless null, without spending coins. Unknown items are left out. */
  adopt(localId: string, purchased: readonly string[], equipped: Outfit | null): void;
}
/** Read and write the synced parts of a local profile. Its name, settings and presets stay on the device. */
export function localProgress(profiles: Pick<GuestProfileStore, 'open' | 'save'>, wardrobe: WardrobePort): LocalProgress {
  return {
    read(localId) {
      const { academy, academyBest, recent } = profiles.open(localId).profile, { purchased, equipped } = wardrobe.open(localId);
      return progress({ academy, academyBest, purchased, equipped, recent: recent.map(match => ({ ...match, at: 0 })) });
    },
    write(localId, data) {
      const { profile } = profiles.open(localId);
      profiles.save({ ...profile, academy: data.academy, academyBest: data.academyBest,
        recent: data.recent.map(({ id, for: won, against }) => ({ id, for: won, against })) });
      wardrobe.adopt(localId, data.purchased, data.equipped);
    },
  };
}
