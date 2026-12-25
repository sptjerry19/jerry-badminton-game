import type { AuthResult } from './Lobby';

const TIMEOUT_MS = 5_000;
const NAME_LENGTH = 60;

/** A picture address as Jbam gives it, on the web or on Jbam's own site; null for anything else. */
export const avatarUrl = (value: unknown): string | null => typeof value === 'string' && /^(https?:\/\/|\/)/.test(value) && value.length <= 2048 ? value : null;

/** Ask Jbam's `GET /me` who a token belongs to. Only id, name and avatar are kept. */
export function jbamAuth(apiUrl: string, request: typeof fetch = fetch): (token: string) => Promise<AuthResult> {
  const url = `${apiUrl.replace(/\/+$/, '')}/me`;
  return async token => {
    try {
      const response = await request(url, {
        headers: { accept: 'application/json', authorization: `Bearer ${token}` },
        redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 401) return { error: 'auth' };
      if (!response.ok) return { error: 'auth-unavailable' };
      const { data } = await response.json() as { data?: { id?: unknown; name?: unknown; member?: { avatar?: unknown } | null } };
      if (!Number.isSafeInteger(data?.id) || (data!.id as number) <= 0) return { error: 'auth-unavailable' };
      const name = typeof data!.name === 'string' ? [...data!.name.trim()].slice(0, NAME_LENGTH).join('') : '';
      return { user: { id: data!.id as number, name: name || `Người chơi ${data!.id}`, avatar: avatarUrl(data!.member?.avatar) } };
    } catch { return { error: 'auth-unavailable' }; }
  };
}
