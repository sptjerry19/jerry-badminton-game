import workerSource from '../../src/pwa/sw.js?raw';
import { describe, expect, it } from 'vitest';

type Listener = (event: Record<string, unknown>) => void;
type Files = Record<string, string>;
const PATHS = ['/', '/models/athlete.glb', '/courts/professional-arena.webp'];
const release = (version: string): Files => Object.fromEntries(PATHS.map(path => [path, `${version}:${path}`]));

/** One browser origin: caches shared by every worker version, and a server whose files can change or fail. */
function createOrigin() {
  const stores = new Map<string, Map<string, string>>();
  const origin = { stores, files: {} as Files, broken: new Set<string>(), requests: [] as string[], pages: 1 };
  const caches = {
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, string>();
      stores.set(name, store);
      return {
        match: async (path: string) => store.has(path) ? new Response(store.get(path)) : undefined,
        put: async (path: string, response: Response) => { store.set(path, await response.text()); },
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  // The fake hash of a file is its content, so a file from another release fails like a real integrity check.
  const fetch = async (path: string, options: { integrity: string }) => {
    origin.requests.push(path);
    const body = origin.files[path];
    if (origin.broken.has(path) || body !== options.integrity) throw new TypeError('Failed to fetch');
    return new Response(body);
  };

  const start = (version: string) => {
    const listeners: Record<string, Listener> = {}, posted: string[] = [];
    let skipped = 0;
    const self = {
      location: { origin: 'https://game.test' },
      skipWaiting: async () => { skipped++; },
      clients: {
        claim: async () => {},
        get: async () => ({ postMessage: (text: string) => posted.push(text) }),
        matchAll: async () => Array(origin.pages).fill({}),
      },
      addEventListener: (type: string, listener: Listener) => { listeners[type] = listener; },
    };
    new Function('self', 'caches', 'fetch', 'VERSION', 'ASSETS', workerSource)(self, caches, fetch, version, release(version));
    const lifecycle = async (type: string, extra = {}) => {
      let work: unknown;
      listeners[type]({ waitUntil: (promise: unknown) => { work = promise; }, ...extra });
      await work;
    };
    return {
      posted,
      skipped: () => skipped,
      install: () => lifecycle('install'),
      activate: () => lifecycle('activate'),
      message: async (data: object) => {
        const replies: unknown[] = [];
        await lifecycle('message', { data, ports: [{ postMessage: (answer: unknown) => replies.push(answer) }] });
        return replies;
      },
      get: async (path: string) => {
        let answer: Promise<Response> | undefined;
        listeners.fetch({ request: { method: 'GET', url: 'https://game.test' + path, mode: 'cors' }, clientId: 'page',
          respondWith: (response: Promise<Response>) => { answer = response; } });
        return answer;
      },
    };
  };
  return { origin, start };
}

async function installed() {
  const { origin, start } = createOrigin();
  origin.files = release('A');
  const a = start('A');
  await a.install();
  return { origin, start, a };
}

describe('C03 offline copy', () => {
  it('serves every saved file without the network', async () => {
    const { origin, a } = await installed();
    origin.files = {}; origin.requests = [];
    for (const path of PATHS) expect(await (await a.get(path))!.text()).toBe(`A:${path}`);
    expect(origin.requests).toEqual([]);
  });

  it('answers a missing file with an error and a notice, then recovers online', async () => {
    const { origin, a } = await installed();
    const court = '/courts/professional-arena.webp';
    origin.stores.get('jerry-badminton-A')!.delete(court);
    origin.broken.add(court);
    expect((await a.get(court))!.type).toBe('error');
    expect(a.posted).toEqual(['missing']);
    expect(await (await a.get('/models/athlete.glb'))!.text()).toBe('A:/models/athlete.glb');
    expect(await a.message({ type: 'save', version: 'A' })).toEqual([false]);
    origin.broken.clear();
    expect(await a.message({ type: 'save', version: 'A' })).toEqual([true]);
    origin.broken.add(court);
    expect(await (await a.get(court))!.text()).toBe(`A:${court}`);
  });

  it('leaves files outside the build to the browser', async () => {
    const { a } = await installed();
    expect(await a.get('/api/other')).toBeUndefined();
  });
});

describe('C03 new version', () => {
  it('keeps the old copy complete when the download breaks, then resumes', async () => {
    const { origin, start, a } = await installed();
    origin.files = release('B'); origin.broken.add('/models/athlete.glb');
    const b = start('B');
    await expect(b.install()).rejects.toThrow();
    for (const path of PATHS) expect(await (await a.get(path))!.text()).toBe(`A:${path}`);
    origin.broken.clear(); origin.requests = [];
    await b.install();
    expect(origin.requests).not.toContain('/');
    await b.activate();
    expect([...origin.stores.keys()]).toEqual(['jerry-badminton-B']);
    for (const path of PATHS) expect(await (await b.get(path))!.text()).toBe(`B:${path}`);
  });

  it('never fills a gap in the old copy with a new file', async () => {
    const { origin, a } = await installed();
    origin.stores.get('jerry-badminton-A')!.delete('/models/athlete.glb');
    origin.files = release('B');
    expect((await a.get('/models/athlete.glb'))!.type).toBe('error');
  });

  it.each([
    { name: 'takes over for a single starting page', pages: 1, wait: 1000, skipped: 1, replies: [] },
    { name: 'waits while another page is open', pages: 2, wait: 1000, skipped: 0, replies: [false] },
    { name: 'waits once the starting page has given up', pages: 1, wait: -1, skipped: 0, replies: [false] },
  ])('$name', async ({ pages, wait, skipped, replies }) => {
    const { origin, start } = await installed();
    origin.pages = pages;
    const b = start('B');
    expect(await b.message({ type: 'apply', until: Date.now() + wait })).toEqual(replies);
    expect(b.skipped()).toBe(skipped);
  });
});
