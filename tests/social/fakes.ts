import type { JbamClient } from '../../src/social/JbamClient';

/** Fixed test clock start: 2026-12-23T00:00:00Z. */
export const NOW = Date.UTC(2026, 11, 23);
const encode = (value: object) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A JWT-shaped token; times are seconds relative to NOW. */
export function jwt(user: number, { issued = 0, expires = 3600, first, id = '' }: { issued?: number; expires?: number; first?: number; id?: string } = {}): string {
  const base = NOW / 1000;
  return [encode({ alg: 'none' }), encode({ sub: String(user), iat: base + (first ?? issued), nbf: base + issued, exp: base + expires, jti: id }), 'sig'].join('.');
}
export const member = (id: number, name = 'Người ' + id) => ({ id, name, email: `u${id}@x.vn`, role: 'user', member_id: id, member: { avatar: null } });

export class MemoryStorage {
  readonly map = new Map<string, string>();
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
}

export interface Call { method: string; path: string; token: string | null; body: any; init: RequestInit }
type Reply = { status?: number; data?: unknown; message?: string; errors?: unknown; raw?: BodyInit | null };
export type Handler = (call: Call) => Reply | Error | Promise<Reply | Error>;

/** A fetch that answers with Jbam's envelope and records every call. */
export function fakeFetch(handler: Handler) {
  const calls: Call[] = [];
  const fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const auth = new Headers(init.headers).get('Authorization');
    const call: Call = {
      method: init.method ?? 'GET', path: String(input), token: auth?.replace('Bearer ', '') ?? null,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body, init,
    };
    calls.push(call);
    const reply = await handler(call);
    if (reply instanceof Error) throw reply;
    const status = reply.status ?? 200;
    const raw = 'raw' in reply ? reply.raw : JSON.stringify({
      success: status < 400, message: reply.message ?? 'ok', data: reply.data ?? null, meta: null, errors: reply.errors ?? null,
    });
    return new Response(raw, { status });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}
/** Resolvable promise for answers that must arrive late. */
export function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
/** Let pending promise chains run without advancing timers. */
export const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
export type ClientLike = Pick<JbamClient, 'get' | 'post' | 'put' | 'upload'>;
