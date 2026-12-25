import { JbamError, type JbamClient } from '../social/JbamClient';

/** Calls the match server's routes as the signed-in member. Paths are as the server registers them, such as `/clubs/7`. Failed calls reject with a `JbamError`: show `gameErrorText(error)`. */
export interface GameClient {
  get<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T>;
  post<T>(path: string, body?: object): Promise<T>;
  put<T>(path: string, body?: object): Promise<T>;
  delete<T>(path: string, body?: object): Promise<T>;
}
/** `matches`: the client of the match server, `social.matches`. */
export function gameApi(matches: JbamClient): GameClient {
  // The server wants JSON with every change, also when there is nothing to say.
  const send = (method: string) => <T>(path: string, body: object = {}) => matches.request<T>(method, '/api' + path, { body });
  return { get: (path, query) => matches.get('/api' + path, query), post: send('POST'), put: send('PUT'), delete: send('DELETE') };
}

const ERRORS: Record<string, string> = {
  auth: 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.',
  'auth-unavailable': 'Chưa kiểm tra được tài khoản với Jbam. Hãy thử lại sau ít phút.',
  busy: 'Máy chủ đang bận. Hãy thử lại sau ít phút.',
  'rate-limited': 'Bạn thao tác hơi nhanh. Chờ một chút rồi thử lại.',
  'not-found': 'Không tìm thấy nội dung này.',
  'too-large': 'Nội dung quá dài.',
  server: 'Máy chủ gặp sự cố. Hãy thử lại sau.',
};
/** The word the server refused with, or null when the answer was not the game API's. */
export function gameErrorCode(error: unknown): string | null {
  const code = error instanceof JbamError ? (error.data as { error?: unknown } | null)?.error : null;
  return typeof code === 'string' ? code : null;
}
/** The match server could not be reached at all. */
export const gameDown = (error: unknown): boolean => error instanceof JbamError && (error.kind === 'network' || (error.kind === 'server' && gameErrorCode(error) === null));
/** Vietnamese text for any failed call. `own`: the feature's texts for its codes; they win over the general ones. */
export function gameErrorText(error: unknown, own: Record<string, string> = {}): string {
  if (gameDown(error)) return 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.';
  // Signed out before anything was sent.
  const code = gameErrorCode(error) ?? (error instanceof JbamError && error.kind === 'auth' ? 'auth' : '');
  for (const texts of [own, ERRORS]) if (Object.hasOwn(texts, code)) return texts[code];
  return 'Không thực hiện được lúc này. Hãy thử lại.';
}
