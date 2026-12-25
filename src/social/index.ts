import { JbamClient } from './JbamClient';
import { JbamRealtime, realtimeConfig } from './JbamRealtime';
import { JbamSession } from './JbamSession';
import { ProgressSync, type LocalProgress } from './ProgressSync';
import { SessionVault } from './SessionVault';
import { SocialApi } from './SocialApi';

export interface Social {
  client: JbamClient;
  /** The match server, which knows members by the same token. */
  matches: JbamClient;
  session: JbamSession; api: SocialApi; realtime: JbamRealtime; sync: ProgressSync;
  /** Pick up the stored session. Never rejects, and the game does not have to wait for it. */
  start(): Promise<void>;
  dispose(): void;
}
/** Everything Jbam-related for this page. Nothing calls the network before `start()`, or while signed out. `guestId` names the guest whose progress may be imported. */
export function createSocial(local: LocalProgress, guestId?: () => string): Social {
  const vault = new SessionVault(), client = new JbamClient({ vault }), session = new JbamSession({ client, vault, events: window });
  // Without `refused`: a match server that wrongly refuses a token must not sign the member out of Jbam.
  const matches = new JbamClient({ vault, base: '/badminton' });
  matches.recover = token => session.renew(token);
  matches.shown = () => session.user?.id ?? null;
  const realtime = new JbamRealtime({ client, session, events: window, config: realtimeConfig(import.meta.env, window.location) });
  const sync = new ProgressSync({ client, session, local, events: window, ...(guestId && { guestId }) });
  return {
    client, matches, session, api: new SocialApi(client), realtime, sync, start: () => session.start(),
    dispose() { sync.dispose(); realtime.dispose(); session.dispose(); },
  };
}
export { accountProfileId } from './ProgressSync';
