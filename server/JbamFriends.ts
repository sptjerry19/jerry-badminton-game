import { performance } from 'node:perf_hooks';
import { ApiError } from './game/GameApi';

/** Tunables of asking Jbam for friends. */
export const friendsConfig = {
  /** Pages asked for one list; friends after that are left out. */
  maxPages: 10,
  /** For all pages together. */
  timeoutMs: 5_000,
  /** Long enough to turn pages and change filters. */
  cacheMs: 10_000,
};
/** Accounts of the friends. `more`: there are others that were not asked for. */
export interface FriendList { readonly ids: readonly number[]; readonly more: boolean }
/** Friends of a signed-in member, asked with their own token. Rejects with an `ApiError`: `friends-unavailable`, or `auth` for a refused token. */
export type Friends = (account: number, token: string) => Promise<FriendList>;
interface Options { request?: typeof fetch; /** Milliseconds that only ever go up. */ clock?(): number }

/** Friends as Jbam's `GET /profiles/:id/people/friends` lists them. */
export function jbamFriends(apiUrl: string, { request = fetch, clock = () => performance.now() }: Options = {}): Friends {
  const base = apiUrl.replace(/\/+$/, ''), known = new Map<number, { until: number; list: Promise<FriendList> }>();
  const load = async (account: number, token: string): Promise<FriendList> => {
    const ids: number[] = [], signal = AbortSignal.timeout(friendsConfig.timeoutMs);
    let more = true;
    try {
      for (let page = 1; more && page <= friendsConfig.maxPages; page++) {
        const response = await request(`${base}/profiles/${account}/people/friends?page=${page}`, { headers: { accept: 'application/json', authorization: `Bearer ${token}` }, redirect: 'error', signal });
        if (response.status === 401) throw new ApiError(401, 'auth');
        const { data } = await response.json() as { data?: { data?: unknown; has_more?: unknown } | null };
        // An answer that makes no sense must not look like having no friends. PHP sends a list with gaps as an object.
        if (!response.ok || !data?.data || typeof data.data !== 'object') throw new Error('no list');
        // As the game's client reads them, see `SocialApi`.
        const people = Object.values(data.data) as ({ id?: unknown } | null)[], valid = people.map(person => Number(person?.id)).filter(id => Number.isSafeInteger(id) && id > 0);
        if (people.length && !valid.length) throw new Error('no ids');
        ids.push(...valid);
        more = Boolean(data.has_more);
      }
    } catch (error) { throw error instanceof ApiError ? error : new ApiError(503, 'friends-unavailable'); }
    return { ids: [...new Set(ids)], more };
  };
  return (account, token) => {
    const now = clock();
    for (const [id, { until }] of known) if (until <= now) known.delete(id);
    const old = known.get(account);
    if (old) return old.list;
    const list = load(account, token), entry = { until: now + friendsConfig.cacheMs, list };
    known.set(account, entry);
    // Whoever has just made their first friend looks again at once.
    const forget = () => { if (known.get(account) === entry) known.delete(account); };
    list.then(({ ids }) => { if (!ids.length) forget(); }, forget);
    return list;
  };
}
