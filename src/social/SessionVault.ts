/** Storage keys shared with the Jbam web app on the same origin. */
export const TOKEN_KEY = 'bm_token';
export const USER_KEY = 'bm_user';
export type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface TokenInfo {
  /** Account id, null when the token does not say. */
  account: string | null;
  /** Unix milliseconds on the server clock. */
  issuedAt: number;
  expiresAt: number;
}
/** Read a JWT payload without verifying it; null when it is not one. */
export function readToken(token: string): TokenInfo | null {
  try {
    const { sub, iat, nbf, exp } = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    if (!Number.isFinite(exp)) return null;
    // Jbam keeps the first `iat` through every renewal; `nbf` is the start of this token.
    const issued = Math.max(...[iat, nbf].filter(Number.isFinite));
    return { account: sub == null ? null : String(sub), issuedAt: issued * 1000, expiresAt: exp * 1000 };
  } catch { return null; }
}
/** Who a token belongs to: undefined when signed out, null when the token does not say. */
export const tokenAccount = (token: string | null): string | null | undefined => token ? readToken(token)?.account ?? null : undefined;

/** The session record shared with Jbam. Always reads storage, and falls back to memory when it is blocked. */
export class SessionVault {
  private memory?: Map<string, string>;
  constructor(private readonly storage: () => StoragePort = () => globalThis.localStorage) {}

  token(): string | null { return this.read(TOKEN_KEY) || null; }
  /** Account id of the stored token; see `tokenAccount`. */
  account(): string | null | undefined { return tokenAccount(this.token()); }
  /** The stored member as Jbam wrote it, or null when missing or damaged. */
  user(): Record<string, unknown> | null {
    try {
      const user = JSON.parse(this.read(USER_KEY) ?? 'null');
      return user && typeof user === 'object' && !Array.isArray(user) ? user : null;
    } catch { return null; }
  }
  /** The member goes first, as in Jbam, so another tab never pairs a new token with nobody. */
  save(token: string, user: object): void {
    this.write(USER_KEY, JSON.stringify(user));
    this.write(TOKEN_KEY, token);
  }
  saveUser(user: object): void { this.write(USER_KEY, JSON.stringify(user)); }
  clear(): void {
    for (const key of [TOKEN_KEY, USER_KEY]) {
      this.memory?.delete(key);
      try { this.storage().removeItem(key); } catch { /* Nothing was stored. */ }
    }
  }
  private read(key: string): string | null {
    if (this.memory) return this.memory.get(key) ?? null;
    try { return this.storage().getItem(key); } catch { return null; }
  }
  private write(key: string, value: string): void {
    if (!this.memory) {
      try { this.storage().setItem(key, value); return; } catch {
        const user = this.read(USER_KEY);
        this.memory = new Map(user ? [[USER_KEY, user]] : []);
      }
    }
    this.memory.set(key, value);
  }
}
