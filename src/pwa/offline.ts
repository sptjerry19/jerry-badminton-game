const READY = 'Đã lưu xong, chơi được khi mất mạng.';
const SAVING = 'Đang lưu dữ liệu để chơi khi mất mạng…';
const INCOMPLETE = 'Chưa lưu đủ dữ liệu để chơi khi mất mạng. Cần có mạng để tải tiếp.';
const MISSING = 'Cần có mạng để tải dữ liệu chưa lưu. Những phần đã lưu vẫn chơi được.';
const UPDATED = 'Đã tải bản mới. Bản mới được dùng từ lần mở game sau.';
const APPLY_MS = 2000;
/** The browser fetches the manifest's icons just after the page loads. */
const QUIET_MS = 600;

function ask(worker: ServiceWorker, message: object): Promise<boolean> {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = e => resolve(e.data === true);
    worker.postMessage(message, [channel.port2]);
  });
}

/**
 * Switch to a fully downloaded new version and reload. Call before the game is created; never during play.
 * @example if (import.meta.env.PROD) await applyWaitingUpdate();
 */
export async function applyWaitingUpdate(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const waiting = (await navigator.serviceWorker.getRegistration().catch(() => undefined))?.waiting;
  if (!waiting) return;
  // A version takes over only while the previous one is idle. Asking in the middle of a request can stall
  // the switch in Chrome for good, so let the page and its icons finish first.
  if (document.readyState !== 'complete') await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
  await new Promise(resolve => setTimeout(resolve, QUIET_MS));
  const applied = await Promise.race([
    new Promise<boolean>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), { once: true })),
    ask(waiting, { type: 'apply', until: Date.now() + APPLY_MS }),
    // Longer than the worker's own deadline, so it cannot take over after the game has started.
    new Promise<boolean>(resolve => setTimeout(() => resolve(false), APPLY_MS * 2)),
  ]);
  if (!applied) return;
  location.reload();
  await new Promise(() => {});
}

function createStatus(): (text: string) => void {
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  // A thin strip on the bottom edge covers neither the menu buttons nor the score.
  el.style.cssText = 'position:fixed;left:50%;bottom:0;transform:translateX(-50%);z-index:50;width:max-content;max-width:90vw;'
    + 'padding:.15rem .8rem calc(.15rem + env(safe-area-inset-bottom));border-radius:.6rem .6rem 0 0;background:#0b1418e6;color:#fff;'
    + 'font-size:12px;text-align:center;pointer-events:none';
  document.body.append(el);
  let timer = 0;
  const show = (text: string): void => {
    el.textContent = text;
    el.hidden = !text;
    clearTimeout(timer);
    if (text && text !== SAVING) timer = window.setTimeout(show, 8000, '');
  };
  show('');
  return show;
}

/** Resolves once the first worker is in charge; rejects when its download fails. */
function activated(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = (): void => {
      if (worker.state === 'activated') resolve();
      if (worker.state === 'redundant') reject(new Error('Offline download failed'));
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

/**
 * Save this version for offline play and tell the player how that went. Retries when the network returns.
 * @example if (import.meta.env.PROD) keepOffline();
 */
export function keepOffline(): void {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  const version = document.querySelector<HTMLMetaElement>('meta[name="app-version"]')?.content;
  const show = createStatus();
  // A player whose copy is already complete is not told again on every visit.
  let quiet = Boolean(sw.controller);
  let running = false;

  const save = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      if (!quiet) show(SAVING);
      const registration = await sw.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
      registration.onupdatefound = () => {
        const next = registration.installing;
        if (registration.active) next?.addEventListener('statechange', () => { if (next.state === 'installed') show(UPDATED); });
      };
      const first = registration.active ?? registration.waiting ?? registration.installing;
      if (!first) throw new Error('No service worker');
      await activated(first);
      if (!await ask(first, { type: 'save', version })) throw new Error('Offline copy incomplete');
      if (!quiet) show(READY);
      quiet = true;
    } catch (error) {
      console.warn('Offline copy', error);
      quiet = false;
      show(INCOMPLETE);
    } finally { running = false; }
  };

  sw.addEventListener('message', event => { if (event.data === 'missing') { quiet = false; show(MISSING); } });
  window.addEventListener('online', () => {
    void save().then(async () => (await sw.getRegistration())?.update()).catch(() => { /* Tried again next time. */ });
  });
  void save();
}
