import type { ServiceStatus, Switch } from '../net/LobbyProtocol';
import type { OnlineProblem } from './OnlineSession';

/** What is switched off on the match server, `down` when it cannot be reached, or `account-down` when Jbam cannot say who anybody is. */
export type Service = readonly Switch[] | 'down' | 'account-down';

/** On this path the match server speaks WebSocket, and answers a plain GET with its `ServiceStatus`. */
export const MATCH_PATH = '/badminton/ws';
/** Any answer but a server error means that Jbam can sign people in; without a token that is a refusal. */
const ACCOUNT_PATH = '/api/me';
const TIMEOUT_MS = 5_000;

/** Ask the match server and Jbam once, without signing in. Never rejects. */
export async function askService(request: typeof fetch = fetch): Promise<Service> {
  const [match, account] = await Promise.all([askMatches(request), askAccounts(request)]);
  return match === 'down' || account ? match : 'account-down';
}
async function askAccounts(request: typeof fetch): Promise<boolean> {
  try { return (await request(ACCOUNT_PATH, { cache: 'no-store', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) })).status < 500; } catch { return false; }
}
async function askMatches(request: typeof fetch): Promise<Service> {
  try {
    const response = await request(MATCH_PATH, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    // A match server from before the switches: everything is on.
    if (response.status === 404) return [];
    if (!response.ok) return 'down';
    const { off } = await response.json() as Partial<ServiceStatus>;
    return Array.isArray(off) ? off : [];
  } catch { return 'down'; }
}

/** Why online play, or with `quick` the search for a stranger, or with `ranked` that in ranked play, is not to be had now; null when it is. */
export function serviceProblem(service: Service, quick = false, ranked = false): OnlineProblem | null {
  if (service === 'down') return 'lost';
  if (service === 'account-down') return 'auth-unavailable';
  return service.includes('online') ? 'online-off' : quick && service.includes('matchmaking') ? 'matchmaking-off' : ranked && service.includes('ranked') ? 'ranked-off' : null;
}
