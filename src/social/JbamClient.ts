import { SessionVault, tokenAccount } from './SessionVault';

/** `stale`: the session changed while the request ran, so its answer must not be used. */
export type JbamErrorKind = 'network' | 'auth' | 'forbidden' | 'not-found' | 'conflict' | 'invalid' | 'busy' | 'server' | 'stale';
/** Any failed call. `data` and `errors` come from Jbam's envelope; without one, `data` is the whole answer if it was JSON. */
export class JbamError extends Error {
  constructor(readonly kind: JbamErrorKind, message: string, readonly status = 0,
    readonly data: unknown = null, readonly errors: Record<string, string[]> = {}) { super(message); }
}
const TEXT: Record<JbamErrorKind, string> = {
  network: 'Không kết nối được với Jbam. Kiểm tra mạng rồi thử lại.',
  auth: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',
  forbidden: 'Bạn không thể thực hiện việc này.',
  'not-found': 'Không tìm thấy nội dung này.',
  conflict: 'Dữ liệu vừa thay đổi. Hãy thử lại.',
  invalid: 'Thông tin chưa hợp lệ.',
  busy: 'Bạn thao tác hơi nhanh. Chờ một chút rồi thử lại.',
  server: 'Jbam đang gặp sự cố. Hãy thử lại sau.',
  stale: 'Tài khoản đã thay đổi.',
};
/** Vietnamese text for any error; only validation messages come from the server. */
export function errorText(error: unknown): string {
  if (!(error instanceof JbamError)) return TEXT.server;
  return error.kind === 'invalid' ? Object.values(error.errors).flat()[0] || error.message || TEXT.invalid : TEXT[error.kind];
}
const kindOf = (status: number): JbamErrorKind =>
  ({ 401: 'auth', 403: 'forbidden', 404: 'not-found', 409: 'conflict', 413: 'invalid', 422: 'invalid', 429: 'busy' } as const)[status] ?? 'server';

type Query = Record<string, string | number | undefined>;
export interface RequestOptions {
  query?: Query;
  /** JSON-encoded unless it is FormData. */
  body?: unknown;
  /** `public` sends no token; a string sends exactly that token. Neither renews nor checks the account. */
  as?: 'public' | { token: string };
  /** Let the browser finish the request while the page closes. */
  keepalive?: boolean;
  timeoutMs?: number;
}
export interface ClientDeps { fetch?: typeof globalThis.fetch; vault: SessionVault; base?: string }
const TIMEOUT_MS = 15_000, UPLOAD_TIMEOUT_MS = 60_000;

/** Calls Jbam's API with the stored session and unwraps `{success,message,data}`. */
export class JbamClient {
  /** Set by JbamSession: renew a refused token. Null when the session ended; throws when it cannot tell. */
  recover?: (rejected: string) => Promise<string | null>;
  /** Set by JbamSession: a token was refused right after renewal. */
  refused?: (token: string) => void;
  /**
   * The member this page shows, or null while there is none. When set, a stored token of anybody else is refused as
   * `stale` before anything is sent: another tab may have signed in as them a moment ago. It never chooses the account.
   */
  shown?: () => number | null;
  private readonly fetch: typeof globalThis.fetch;
  private readonly vault: SessionVault;
  private readonly base: string;
  constructor({ fetch = (...args) => globalThis.fetch(...args), vault, base = '/api' }: ClientDeps) {
    this.fetch = fetch; this.vault = vault; this.base = base;
  }
  get<T = unknown>(path: string, query?: Query): Promise<T> { return this.request('GET', path, { query }); }
  post<T = unknown>(path: string, body?: unknown): Promise<T> { return this.request('POST', path, { body }); }
  put<T = unknown>(path: string, body?: unknown): Promise<T> { return this.request('PUT', path, { body }); }
  /** Send one file as multipart form data. */
  upload<T = unknown>(path: string, file: Blob, fields: Record<string, string>): Promise<T> {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append('file', file);
    return this.request('POST', path, { body: form, timeoutMs: UPLOAD_TIMEOUT_MS });
  }

  async request<T = unknown>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    const { as } = options;
    if (as) return this.send<T>(method, path, options, as === 'public' ? null : as.token);
    const token = this.vault.token();
    if (!token) throw new JbamError('auth', TEXT.auth, 401);
    const account = tokenAccount(token), shown = this.shown?.() ?? null;
    // A token that does not say goes with the stored member, as in JbamSession.
    if (shown !== null && String(account ?? this.vault.user()?.id) !== String(shown)) throw new JbamError('stale', TEXT.stale);
    const guard = () => { if (this.vault.account() !== account) throw new JbamError('stale', TEXT.stale); };
    try {
      const answer = await this.send<T>(method, path, options, token);
      guard();
      return answer;
    } catch (error) {
      if (!(error instanceof JbamError) || error.kind !== 'auth') { guard(); throw error; }
      const next = await this.recover?.(token);
      if (!next) throw error;
      guard();
      try {
        const answer = await this.send<T>(method, path, options, next);
        guard();
        return answer;
      } catch (again) {
        if (again instanceof JbamError && again.kind === 'auth') this.refused?.(next);
        throw again;
      }
    }
  }

  private async send<T>(method: string, path: string, { query, body, keepalive, timeoutMs = TIMEOUT_MS }: RequestOptions, token: string | null): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const form = body instanceof FormData;
    if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
    const search = new URLSearchParams(Object.entries(query ?? {}).flatMap(([key, value]) => value === undefined ? [] : [[key, String(value)]]));
    let response: Response, text: string;
    try {
      response = await this.fetch(this.base + path + (search.size ? '?' + search : ''), {
        method, headers, cache: 'no-store', keepalive, signal: AbortSignal.timeout(timeoutMs),
        body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      });
      text = await response.text();
    } catch { throw new JbamError('network', TEXT.network); }
    let parsed: any, valid = true;
    try { parsed = text ? JSON.parse(text) : null; } catch { valid = false; }
    const envelope = valid && parsed && typeof parsed === 'object' && 'success' in parsed && 'data' in parsed;
    if (!response.ok) {
      const kind = kindOf(response.status);
      const errors = envelope && parsed.errors && typeof parsed.errors === 'object' ? parsed.errors : {};
      throw new JbamError(kind, envelope && typeof parsed.message === 'string' ? parsed.message : TEXT[kind], response.status, envelope ? parsed.data : valid ? parsed : null, errors);
    }
    // A web page instead of JSON means the request never reached the API.
    if (!valid) throw new JbamError('server', TEXT.server, response.status);
    return envelope ? parsed.data : parsed;
  }
}
