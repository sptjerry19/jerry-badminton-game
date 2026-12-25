import { ChannelApi } from './ChannelApi';
import { JbamClient } from './JbamClient';
import { JbamRealtime, realtimeConfig } from './JbamRealtime';
import { JbamSession } from './JbamSession';
import { MessageSound } from './MessageSound';
import { PlayerProfile } from './PlayerProfile';
import { Presence } from './Presence';
import { ProgressSync, type LocalProgress } from './ProgressSync';
import { SessionVault } from './SessionVault';
import { SocialApi } from './SocialApi';
import { Economy } from '../economy/Economy';
import type { WardrobeStore } from '../wardrobe/WardrobeStore';

export interface Social {
  client: JbamClient;
  /** The match server, which knows members by the same token. */
  matches: JbamClient;
  session: JbamSession; api: SocialApi; realtime: JbamRealtime; sync: ProgressSync;
  /** The member's game profile: name, picture, level, privacy. */
  player: PlayerProfile;
  sound: MessageSound; channel: ChannelApi;
  /** Coins, items, quests, letters and events of the member. */
  economy: Economy;
  /** Pick up the stored session. Never rejects, and the game does not have to wait for it. */
  start(): Promise<void>;
  dispose(): void;
}
/** Everything Jbam-related for this page. Nothing calls the network before `start()`, or while signed out. `guestId` names the guest whose progress may be imported. */
export function createSocial(local: LocalProgress, wardrobe: WardrobeStore, guestId?: () => string): Social {
  const vault = new SessionVault(), client = new JbamClient({ vault }), session = new JbamSession({ client, vault, events: window });
  // Without `refused`: a match server that wrongly refuses a token must not sign the member out of Jbam.
  const matches = new JbamClient({ vault, base: '/badminton' });
  matches.recover = token => session.renew(token);
  matches.shown = () => session.user?.id ?? null;
  const realtime = new JbamRealtime({ client, session, events: window, config: realtimeConfig(import.meta.env, window.location) });
  const economy = new Economy({ client, session, wardrobe, events: window });
  const sync = new ProgressSync({ client, session, local, events: window, dress: outfit => economy.wearGuest(outfit), ...(guestId && { guestId }) });
  const api = new SocialApi(client), player = new PlayerProfile({ api, session, events: window }), presence = new Presence({ api, session });
  const sound = new MessageSound(realtime);
  return {
    client, matches, session, api, realtime, sync, economy, player, sound, channel: new ChannelApi(client), start: () => session.start(),
    dispose() { presence.dispose(); player.dispose(); economy.dispose(); sync.dispose(); sound.dispose(); realtime.dispose(); session.dispose(); },
  };
}
export { accountProfileId } from './ProgressSync';
