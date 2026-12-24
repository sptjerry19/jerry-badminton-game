import type { ServiceStatus, Switch } from '../net/LobbyProtocol';
import type { OnlineProblem } from './OnlineSession';

/** What is switched off on the match server, or `down` when it cannot be reached. */
export type Service = readonly Switch[] | 'down';

/** On this path the match server speaks WebSocket, and answers a plain GET with its `ServiceStatus`. */
export const MATCH_PATH = '/badminton/ws';
const TIMEOUT_MS = 5_000;

/** Ask the match server once, without signing in. Never rejects. */
export async function askService(request: typeof fetch = fetch): Promise<Service> {
  try {
    const response = await request(MATCH_PATH, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    // A match server from before the switches: everything is on.
    if (response.status === 404) return [];
    if (!response.ok) return 'down';
    const { off } = await response.json() as Partial<ServiceStatus>;
    return Array.isArray(off) ? off : [];
  } catch { return 'down'; }
}

/** Why online play, or with `quick` the search for a stranger, is not to be had now; null when it is. */
export function serviceProblem(service: Service, quick = false): OnlineProblem | null {
  if (service === 'down') return 'lost';
  return service.includes('online') ? 'online-off' : quick && service.includes('matchmaking') ? 'matchmaking-off' : null;
}
