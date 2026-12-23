// Service worker. The build step in vite.config.ts prepends VERSION and ASSETS (path -> sha256 integrity).
const PREFIX = 'jerry-badminton-';
const CACHE = PREFIX + VERSION;
// The start page's path, which is the folder the game is served from.
const BASE = Object.keys(ASSETS).find(path => path.endsWith('/'));

/** The integrity check rejects a file from another release, so versions can never mix in one cache. */
async function download(cache, path, timeoutMs) {
  const response = await fetch(path, {
    integrity: ASSETS[path], cache: 'no-cache', signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  await cache.put(path, response.clone());
  return response;
}

/** Fetch whatever this version still lacks. Verified files stay, so an interrupted download resumes. */
async function save() {
  const cache = await caches.open(CACHE);
  for (const path of Object.keys(ASSETS)) {
    if (!await cache.match(path, { ignoreVary: true })) await download(cache, path, 120_000);
  }
}

async function serve(event, path) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(path, { ignoreVary: true });
  if (saved) return saved;
  try {
    return await download(cache, path, 20_000);
  } catch {
    // A lost start page must still open from whichever release is online.
    if (event.request.mode === 'navigate') return fetch(event.request);
    (await self.clients.get(event.clientId))?.postMessage('missing');
    return Response.error();
  }
}

self.addEventListener('install', event => event.waitUntil(save()));

// Runs only once no page uses the previous version any more.
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  }
})()));

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === BASE + 'index.html' ? BASE : url.pathname;
  if (Object.hasOwn(ASSETS, path)) event.respondWith(serve(event, path));
});

self.addEventListener('message', event => {
  const { type, version, until } = event.data;
  const reply = answer => event.ports[0].postMessage(answer);
  if (type === 'save') event.waitUntil((async () => {
    // Only a page of this very version may start using this cache.
    if (version === VERSION) await self.clients.claim();
    reply(await save().then(() => true, () => false));
  })());
  if (type === 'apply') event.waitUntil((async () => {
    // Another open page may be in a match on the old version. Jbam's own tabs share the origin but not the folder.
    const pages = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .filter(page => !page.url || new URL(page.url).pathname.startsWith(BASE));
    if (pages.length === 1 && Date.now() < until) await self.skipWaiting();
    else reply(false);
  })());
});
