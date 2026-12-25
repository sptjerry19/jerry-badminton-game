import type { GuestProfileStore } from '../profile/GuestProfileStore';
import type { WardrobeStore } from '../wardrobe/WardrobeStore';
import { progress } from './mergeProgress';
import type { LocalProgress } from './ProgressSync';

/** Read and write the synced parts of a local profile. Its name, settings and presets stay on the device. */
export function localProgress(profiles: Pick<GuestProfileStore, 'open' | 'save'>, wardrobe: Pick<WardrobeStore, 'open'>): LocalProgress {
  return {
    read(localId) {
      const { academy, academyBest, recent } = profiles.open(localId).profile;
      return progress({ academy, academyBest, equipped: wardrobe.open(localId).equipped, recent: recent.map(match => ({ ...match, at: 0 })) });
    },
    write(localId, data) {
      const { profile } = profiles.open(localId);
      profiles.save({ ...profile, academy: data.academy, academyBest: data.academyBest,
        recent: data.recent.map(({ id, for: won, against }) => ({ id, for: won, against })) });
    },
  };
}
