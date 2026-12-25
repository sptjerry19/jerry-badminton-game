import { gameErrorText } from '../online/gameApi';
import { button, h, isComposing } from '../social/dom';
import { timeLeft } from './view';

/** How often an open screen asks again. */
const REFRESH_SECONDS = 10;

interface Options<T> {
  load(): Promise<T>;
  view(data: T): Node[];
  say(text: string, error?: boolean): void;
  errors: Record<string, string>;
}
/**
 * A part of the hub painted from one answer of the server, asked again while it is open and visible. Painted anew only when
 * something changed; the control in use is found again by `data-k`, and what was typed comes back with `field`.
 */
export function live<T extends { now: number }>(box: HTMLElement, first: T, { load, view, say, errors }: Options<T>) {
  let data = first, offset = first.now - Date.now(), seen = '', seconds = 0, turn = 0, busy = false, loading = false, gone = false, composing = false, stale = false, failed = false;
  const drafts = new Map<string, string>(), passed = new Set<string>();
  const now = () => Date.now() + offset;
  const signature = () => JSON.stringify(data, (key, value) => key === 'now' ? undefined : value);
  const take = (answer: T) => { data = answer; offset = answer.now - Date.now(); };
  const headline = () => { const heading = box.querySelector<HTMLElement>('h2'); if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); } };
  const paint = () => {
    // An open question or a half-typed word is left alone; the next tick comes back to it.
    if (composing || box.querySelector('.jb-club-ask')) { stale = true; return; }
    stale = false; seen = signature();
    const held = document.activeElement as HTMLElement | null, inside = !!held && box.contains(held), scroller = box.closest('.jb-hub-main');
    const key = held?.dataset.k, top = inside ? held!.getBoundingClientRect().top : 0, caret = held instanceof HTMLInputElement ? [held.selectionStart, held.selectionEnd] : null;
    box.replaceChildren(...view(data));
    if (!inside) return;
    const twin = key ? box.querySelector<HTMLElement>(`[data-k="${CSS.escape(key)}"]`) : null;
    if (!twin) { headline(); return; }
    twin.focus({ preventScroll: true });
    if (scroller) scroller.scrollTop += twin.getBoundingClientRect().top - top;
    if (caret?.[0] != null) (twin as HTMLInputElement).setSelectionRange(caret[0], caret[1]);
  };
  const reload = async () => {
    if (loading || busy || gone) return;
    loading = true;
    const mine = turn;
    try {
      const answer = await load();
      if (gone || mine !== turn) return;
      take(answer);
      if (failed) { failed = false; say(''); }
      if (signature() !== seen) paint();
    } catch (error) {
      if (!gone && mine === turn) { failed = true; say(gameErrorText(error, errors), true); }
    } finally { loading = false; }
  };
  const timer = setInterval(() => {
    let due = false;
    for (const node of box.querySelectorAll<HTMLElement>('[data-until]')) {
      const left = Number(node.dataset.until) - now();
      node.textContent = timeLeft(left);
      // What it was counting down to happened: the buttons around it change.
      if (left <= 0 && !passed.has(node.dataset.until!)) { passed.add(node.dataset.until!); due = true; }
    }
    if (due || stale) paint();
    if (!document.hidden && (++seconds % REFRESH_SECONDS === 0 || due)) void reload();
  }, 1000);
  const visible = () => { if (!document.hidden) void reload(); };
  document.addEventListener('visibilitychange', visible);
  box.addEventListener('compositionstart', () => { composing = true; });
  box.addEventListener('compositionend', () => { composing = false; });

  const keyed = <E extends HTMLElement>(node: E, key: string): E => { node.dataset.k = key; return node; };
  return {
    get data() { return data; },
    now, paint, reload,
    /** Send a change and show the answer. When refused, what was typed stays and the page is read again. */
    async act(work: () => Promise<T>, done: string): Promise<boolean> {
      if (busy || gone) return false;
      busy = true; turn++;
      try {
        const answer = await work();
        if (gone) return false;
        take(answer); say(done); paint();
        return true;
      } catch (error) {
        if (gone) return false;
        say(gameErrorText(error, errors), true);
        try { const answer = await load(); if (!gone) { take(answer); paint(); } } catch { /* The page stays as it was. */ }
        return false;
      } finally { busy = false; }
    },
    keyed,
    button(key: string, label: string, action: () => void, className = ''): HTMLButtonElement { return keyed(button(label, action, className), key); },
    /** A field that keeps its value while the page is painted anew. */
    field<E extends HTMLInputElement | HTMLSelectElement>(key: string, node: E, label: string): E {
      const draft = drafts.get(key);
      if (draft !== undefined) node.value = draft;
      if (node instanceof HTMLSelectElement && node.selectedIndex < 0) node.selectedIndex = 0;
      node.ariaLabel = label;
      node.oninput = () => { drafts.set(key, node.value); };
      node.onkeydown = event => { if (event.key === 'Enter' && isComposing(event)) event.preventDefault(); };
      return keyed(node, key);
    },
    select(key: string, label: string, options: readonly (readonly [string | number, string])[], value?: string | number): HTMLSelectElement {
      const node = h('select', '', ...options.map(([v, text]) => { const option = h('option', '', text); option.value = String(v); return option; }));
      if (value !== undefined) node.value = String(value);
      return this.field(key, node, label);
    },
    forget(prefix: string): void { for (const key of drafts.keys()) if (key.startsWith(prefix)) drafts.delete(key); },
    /** The time left until a moment of the server's clock, counting by itself. */
    until(at: number): HTMLElement { const node = h('b', '', timeLeft(at - now())); node.dataset.until = String(at); return node; },
    /** Ask first, right above the button that was pressed. "Không" changes nothing. */
    ask(opener: HTMLElement, question: string, yes: string, run: () => void): void {
      box.querySelector('.jb-club-ask')?.remove();
      const back = () => { panel.remove(); opener.focus({ preventScroll: true }); };
      const cancel = button('Không', back), panel = h('div', 'jb-club-ask', h('p', '', question), h('div', 'jb-online-row', cancel, button(yes, () => { back(); run(); }, 'jb-online-quiet is-sure')));
      panel.setAttribute('role', 'alertdialog'); panel.ariaLabel = question;
      panel.onkeydown = event => { if (event.key === 'Escape' && !isComposing(event)) { event.preventDefault(); back(); } };
      (opener.closest('li') ?? opener.parentElement!).before(panel);
      cancel.focus(); panel.scrollIntoView({ block: 'nearest' });
    },
    dispose(): void { gone = true; clearInterval(timer); document.removeEventListener('visibilitychange', visible); },
  };
}
export type Live<T extends { now: number }> = ReturnType<typeof live<T>>;
