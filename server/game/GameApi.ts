import type { IncomingMessage, ServerResponse } from 'node:http';
import { performance } from 'node:perf_hooks';
import type { User } from '../Lobby';
import { RateWindow } from '../RateWindow';
import type { GameStore } from './GameStore';

/** API tunables. */
export const apiConfig = {
  path: '/badminton/api',
  maxBodyBytes: 16 * 1024,
  /** Longest `:name` part of a path, as sent. */
  maxParam: 100,
  /** Calls per account in any window of this length. A feature may be stricter with a `RateWindow` of its own. */
  rateCount: 60,
  rateMs: 10_000,
};
export type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
/** One call of a signed-in member. Everything but `user`, `token` and `now` was chosen by the caller: check type, length and rights of each value. */
export interface Call {
  /** The account, from the token and nothing else. Already stored as a member. */
  readonly user: User;
  /** The caller's own Jbam token, only for asking Jbam in their name. Never store or log it. */
  readonly token: string;
  /** Parts of the path: `/clubs/:id` gives `id`. */
  readonly params: Readonly<Record<string, string>>;
  readonly query: URLSearchParams;
  /** The JSON object that was sent; empty for GET. */
  readonly body: Readonly<Record<string, unknown>>;
  /** Milliseconds since 1970, by the server's clock. */
  readonly now: number;
}
/** Returns what is sent as JSON, nothing meaning `{}`, or throws an `ApiError`. */
export type Handler = (call: Call) => object | void | Promise<object | void>;
/** An answer other than 200. The client gets `{ error: code }`; `code` is a fixed word in kebab-case that the client has a text for. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, readonly headers: Record<string, string> = {}) { super(code); }
}
/** Who sent a request; throws an `ApiError` for anybody not signed in. */
export type SignIn = (request: IncomingMessage) => Promise<{ user: User; token: string }>;
interface Options {
  store: Pick<GameStore, 'seen'>;
  log?(event: string, detail: Record<string, unknown>): void;
  /** Wall clock, in milliseconds since 1970. */
  now?(): number;
  /** Milliseconds that only ever go up, for the rate limit: setting the wall clock back must not lock anybody out. */
  clock?(): number;
  /** Accounts that run this server. */
  operators?: readonly number[];
}
interface Route { method: Method; pattern: string; path: RegExp; names: string[]; handler: Handler }

/** The path and the query of a request. A later "?" belongs to the query. */
export function splitUrl(url: string): [path: string, query: URLSearchParams] {
  const [path] = url.split('?', 1);
  return [path, new URLSearchParams(url.slice(path.length + 1))];
}
/** Send JSON that is never cached. */
export function answer(response: ServerResponse, status: number, body: object = { ok: false }, headers: Record<string, string> = {}): void {
  const text = JSON.stringify(body);
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  response.end(text);
}

/** The routes under `/badminton/api`, for signed-in members only. Features add theirs with `route` before the server listens. */
export class GameApi {
  private readonly routes: Route[] = [];
  private readonly rate = new RateWindow(apiConfig.rateCount, apiConfig.rateMs);
  private readonly now: () => number;
  private readonly clock: () => number;
  private readonly operators: ReadonlySet<number>;
  constructor(private readonly options: Options) { this.now = options.now ?? Date.now; this.clock = options.clock ?? (() => performance.now()); this.operators = new Set(options.operators); }

  /** Add a route such as `/clubs/:id/members`. A fixed part wins over a `:name`, whatever the order. Throws for a bad or repeated pattern. */
  route(method: Method, pattern: string, handler: Handler): this {
    const names = [...pattern.matchAll(/:(\w+)/g)].map(m => m[1]);
    if (!/^(\/(:[a-z]\w*|[a-z][\w-]*))+$/i.test(pattern) || new Set(names).size !== names.length) throw new Error(`Bad route pattern ${pattern}`);
    const path = new RegExp(`^${pattern.replace(/:\w+/g, `([^/]{1,${apiConfig.maxParam}})`)}$`);
    if (this.routes.some(r => r.method === method && r.path.source === path.source)) throw new Error(`Route ${method} ${pattern} is registered twice`);
    this.routes.push({ method, pattern, path, names, handler });
    return this;
  }
  /** Whether this account runs the server (`OPERATOR_IDS`). */
  operator({ id }: Pick<User, 'id'>): boolean { return this.operators.has(id); }

  /** Answer one request under `apiConfig.path`. Never rejects. */
  async handle(request: IncomingMessage, response: ServerResponse, signIn: SignIn): Promise<void> {
    let name = '';
    try {
      const [path, query] = splitUrl(request.url!.slice(apiConfig.path.length));
      const { route, params } = this.find(request.method!, path);
      name = `${route.method} ${route.pattern}`;
      const writes = route.method !== 'GET';
      // A page of another site cannot send this type without asking first, and is refused then.
      if (writes && !/^application\/json\s*(;|$)/i.test(request.headers['content-type'] ?? '')) throw new ApiError(415, 'json-only');
      const { user, token } = await signIn(request), wait = this.rate.take(user.id, this.clock());
      if (wait) throw new ApiError(429, 'rate-limited', { 'retry-after': String(Math.ceil(wait / 1000)) });
      const body = writes ? await readBody(request) : {};
      this.options.store.seen(user);
      answer(response, 200, await route.handler({ user, token, params, query, body, now: this.now() }) ?? {});
    } catch (thrown) {
      let error: unknown = thrown;
      // Node refuses a status or header that is not valid.
      try { if (error instanceof ApiError) return answer(response, error.status, { error: error.code }, error.headers); } catch (invalid) { error = invalid; }
      this.options.log?.('api-failed', { route: name, error: String(error) });
      answer(response, 500, { error: 'server' });
    }
  }
  private find(method: string, path: string): { route: Route; params: Record<string, string> } {
    const found = this.routes.flatMap(route => {
      const match = route.path.exec(path);
      try { return match ? [{ route, params: Object.fromEntries(route.names.map((name, n) => [name, decodeURIComponent(match[n + 1])])) }] : []; } catch { return []; }
    }).sort((a, b) => a.route.names.length - b.route.names.length);
    if (!found.length) throw new ApiError(404, 'not-found');
    const own = found.find(f => f.route.method === method);
    if (!own) throw new ApiError(405, 'method', { allow: [...new Set(found.map(f => f.route.method))].join(', ') });
    return own;
  }
}

/** The JSON object of a request. */
function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      // The rest is read and dropped until the connection closes.
      if (size > apiConfig.maxBodyBytes) reject(new ApiError(413, 'too-large', { connection: 'close' })); else chunks.push(chunk);
    });
    request.on('end', () => {
      let body: unknown;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* Refused below. */ }
      if (body && typeof body === 'object' && !Array.isArray(body)) resolve(body as Record<string, unknown>); else reject(new ApiError(400, 'bad-request'));
    });
    // The caller hung up; nobody reads this answer.
    request.on('error', () => reject(new ApiError(400, 'bad-request')));
  });
}
