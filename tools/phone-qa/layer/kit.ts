import { CASES, platformOf, verdictOf, type Data, type Entry, type Facts, type PhoneRun, type Verdict } from '../judge';

/** The game this page runs; the kit's build hands it over (see build.mjs). Private members are read on purpose, so it is untyped. */
export type AnyGame = any;
/** What the PC tells a page when it signs in. */
export interface Hello { run: PhoneRun; real: boolean; signs: string[]; /** Durations are cut down to try the kit itself; no measurement can pass then. */ fast: boolean; online: boolean; /** Version the PC serves now. */ build: string;
  /** Cases another real phone has closed and that need only one. */ elsewhere: string[]; https: string | null }
/** The tester chose to stop the case that is running. */
export class Stopped extends Error { constructor(readonly how: 'again' | 'give-up' | 'later') { super(how); } }

/** Version of this very page: the service worker may still serve the one before. */
export const BUILD = document.querySelector<HTMLMetaElement>('meta[name=app-version]')?.content ?? '?';
const STORE = 'phoneqa.', PAIR = STORE + 'pair', RUN = STORE + 'run';
const read = (key: string): any => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
export const wait = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = className; e.textContent = text; return e; };

/** Results of this phone. Written to the phone first and sent to the PC whenever it can be reached, so a reload, a lock screen or no network loses nothing. */
export class Kit {
  hello!: Hello;
  /** Fingers, mouse and keys since the case began. */
  input = { touch: 0, mouse: 0, pen: 0, key: 0 };
  private sending = false; private dirty = false;
  private readonly root = el('div', 'pq'); private readonly strip = el('p', 'pq-strip'); private readonly more = el('button', 'pq-more', '☰'); private readonly sheet = el('section', 'pq-sheet');
  private stop: ((why: Stopped) => void) | null = null;
  /** Chosen in the menu while nothing was waiting; ends the case at its next wait. */
  private halt: Stopped | null = null;
  private readonly steps = new Set<() => void>();
  /** Keeps the simulation still while the picture goes on. */
  frozen = false;
  /** This page was opened while the PC could not be reached. */
  bornOffline = false;
  /** This page plays the PC's side of D08-01 and has no results of its own. */
  pc = false;
  constructor(readonly game: AnyGame, readonly config: any, public code: string) {
    this.strip.setAttribute('role', 'status'); this.more.type = 'button'; this.more.ariaLabel = 'Mở bộ kiểm thử'; this.sheet.hidden = this.strip.hidden = this.more.hidden = true;
    this.root.append(this.strip, this.more, this.sheet); document.body.append(this.root);
    const step = game.step.bind(game); game.step = (dt: number) => { if (this.frozen) return; step(dt); for (const run of this.steps) run(); };
    this.more.onclick = () => void this.menu();
    document.addEventListener('pointerdown', e => { if (e.isTrusted && !(e.target as Element).closest?.('.pq-sheet,.pq-more')) this.input[e.pointerType as 'touch'] = (this.input[e.pointerType as 'touch'] ?? 0) + 1; }, true);
    document.addEventListener('keydown', e => { if (e.isTrusted) this.input.key++; }, true);
    const problem = (text: string) => { const { errors } = this.run; if (errors.length < 50 && !errors.includes(text)) { errors.push(text.slice(0, 300)); this.save(); } };
    addEventListener('error', e => problem(e.message || `không tải được ${(e.target as HTMLElement | null)?.tagName}`), true);
    addEventListener('unhandledrejection', e => problem(`promise: ${e.reason?.message ?? e.reason}`));
    for (const name of ['online', 'focus', 'pageshow']) addEventListener(name, () => this.push());
    setInterval(() => this.push(), 5_000);
  }
  get run(): PhoneRun { return this.hello?.run ?? { errors: [], cases: {} } as unknown as PhoneRun; }
  get platform() { return platformOf(navigator.userAgent); }

  // --- talking to the PC ---

  /** One request to the PC; null when it cannot be reached. */
  async call(method: string, path: string, body?: unknown): Promise<any> {
    try {
      const raw = body instanceof Blob, answer = await fetch('/qa-api' + path, { method, cache: 'no-store', signal: AbortSignal.timeout(8_000), headers: { 'x-qa': this.code, ...(body !== undefined && !raw && { 'content-type': 'application/json' }) }, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
      return answer.ok ? await answer.json() : null;
    } catch { return null; }
  }
  async signIn(facts: Facts, adopted?: string): Promise<boolean> {
    const known = read(RUN) as Hello | null, answer = await this.call('POST', '/hello', { id: known?.run.id ?? adopted, facts, build: BUILD }) as Hello | null;
    if (!answer && !known) return false;
    this.hello = answer ?? known!;
    // Newer on the phone when the last results never reached the PC.
    if (known && answer && known.run.id === answer.run.id) for (const [id, entry] of Object.entries(known.run.cases)) if ((entry.at ?? '') >= (answer.run.cases[id]?.at ?? '')) answer.run.cases[id] = entry;
    localStorage.setItem(PAIR, JSON.stringify(this.code)); this.save();
    return true;
  }
  /** Keep the results on the phone now and send them to the PC soon. */
  save(): void { if (!this.hello) return; try { localStorage.setItem(RUN, JSON.stringify(this.hello)); } catch { /* The PC still gets them. */ } this.dirty = true; this.push(); }
  private push(): void {
    if (!this.dirty || this.sending || !this.hello) return;
    this.sending = true; this.dirty = false;
    void this.call('PUT', '/run', this.run).then(ok => { if (!ok) this.dirty = true; }).finally(() => { this.sending = false; });
  }
  /** Wait until the PC has everything. False without a network. */
  async flush(): Promise<boolean> { for (let i = 0; i < 40 && (this.dirty || this.sending); i++) { this.push(); await wait(250); } return !this.dirty && !this.sending; }
  /** Keep a small picture with the results. */
  async photo(name: string, width = 844): Promise<void> {
    const from = this.game.renderer.domElement as HTMLCanvasElement, to = el('canvas'); to.width = width; to.height = Math.round(width * from.height / from.width);
    this.game.renderer.render(this.game.scene, this.game.camera); to.getContext('2d')!.drawImage(from, 0, 0, to.width, to.height);
    const blob = await new Promise<Blob | null>(done => to.toBlob(done, 'image/jpeg', .8)); if (blob) await this.call('POST', `/photo?run=${this.run.id}&name=${encodeURIComponent(name)}`, blob);
  }

  // --- the running case ---

  /** What is known of a case so far; change it in place, then `save()`. */
  entry(id: string): Entry { return this.run.cases[id] ??= { data: {} }; }
  verdict(id: string): Verdict { return verdictOf(this.run, id); }
  /** Note a change of the running case. */
  touch(id: string): void { this.entry(id).at = new Date().toISOString(); this.save(); }
  begin(): void { this.input = { touch: 0, mouse: 0, pen: 0, key: 0 }; this.halt = null; this.frozen = false; this.steps.clear(); }
  /** Run after every step of the simulation, until the returned function is called or the case ends. */
  each(run: () => void): () => void { this.steps.add(run); return () => { this.steps.delete(run); }; }
  /** Wait for something to become true; ends early when the tester opens the kit's menu and stops the case. */
  until<T>(check: () => T, ms = Infinity): Promise<NonNullable<T> | null> {
    const { halt } = this; if (halt) { this.halt = null; return Promise.reject(halt); }
    return new Promise((done, fail) => {
      const end = performance.now() + ms, finish = (run: () => void) => { clearInterval(timer); this.stop = null; run(); };
      const look = () => { let value: T; try { value = check(); } catch (error) { return finish(() => fail(error)); } if (value) finish(() => done(value as NonNullable<T>)); else if (performance.now() > end) finish(() => done(null)); };
      const timer = setInterval(look, 30); this.stop = why => finish(() => fail(why)); look();
    });
  }
  pause(ms: number): Promise<unknown> { return this.until(() => false, ms); }

  // --- screen ---

  /** The line shown while playing; touches pass through it. */
  say(text: string, ...done: string[]): void {
    this.strip.hidden = this.more.hidden = false; this.strip.replaceChildren(text, ...done.filter(Boolean).map(t => el('b', '', ` ✓ ${t}`)));
  }
  quiet(): void { this.strip.hidden = this.more.hidden = true; }
  /** A page over everything with one question or instruction. Resolves with the pressed button's key. */
  card<T extends string>(o: { title: string; text?: string | readonly string[]; note?: string; body?: Node; buttons: Record<T, string>; tone?: State | '' }): Promise<T> {
    return new Promise(done => {
      this.quiet();
      const box = el('div', 'pq-card'), row = el('div', 'pq-row'); if (o.tone) box.dataset.tone = o.tone;
      if (!this.pc && !this.hello?.real) box.append(el('p', 'pq-fake', 'GIẢ LẬP · không tính kết quả'));
      box.append(el('h2', '', o.title), ...[o.text ?? []].flat().map(t => el('p', '', t))); if (o.body) box.append(o.body); if (o.note) box.append(el('small', '', o.note));
      for (const [key, text] of Object.entries(o.buttons) as [T, string][]) { const b = el('button', row.childElementCount ? '' : 'pq-go', text); b.type = 'button'; b.dataset.key = key; b.onclick = () => { this.sheet.hidden = true; this.sheet.replaceChildren(); done(key); }; row.append(b); }
      box.append(row); this.sheet.replaceChildren(box); this.sheet.hidden = false; this.sheet.scrollTop = 0;
    });
  }
  get covered(): boolean { return !this.sheet.hidden; }
  async ask(title: string, text: string, yes = 'Có', no = 'Không'): Promise<boolean> { return await this.card({ title, text, buttons: { yes, no } }) === 'yes'; }
  private async menu(): Promise<void> {
    const line = this.strip.textContent ?? '';
    if (this.game.view === 'play') this.game.pauseTouch();
    const key = await this.card({ title: 'Bộ kiểm thử', text: line, buttons: { back: 'Làm tiếp', again: 'Làm lại ca này', later: 'Để sau', 'give-up': 'Không làm được' } });
    if (key === 'back') { this.say(line); if (this.game.view === 'pause') this.game.resume(); } else { const why = new Stopped(key); if (this.stop) this.stop(why); else this.halt = why; }
  }

  // --- the game ---

  /** Go on court without the lobby, as its buttons would. */
  async enter(mode: Data, court?: string, picks?: Data): Promise<void> {
    const g = this.game; this.say('Đang tải sân…'); g.enter(mode, false, court, picks);
    await this.until(() => { if (g.view === 'modelLoad' && g.roster.stage === 'failed') throw new Error('không tải được nhân vật'); if (g.view === 'pause' && !document.hidden) g.resume(); return g.view === 'play'; });
    // Leaving full screen turns or resizes the page, which pauses a match that has just begun.
    // The pad shows its buttons with the next drawn frame.
    await this.pause(80);
  }
  lobby(): void { this.game.show('main'); }
  /** Finger roles that the game holds down now. */
  roles(): string[] { return [...this.game.pad.input.contacts.values()].map((c: any) => c.role); }
}
type State = Verdict['state'];
export const savedPair = (): string | null => read(PAIR);
export const caseRule = (id: string) => CASES.find(c => c.id === id)!;
/** Start the game over as a new guest, keeping the kit's own notes. */
export function freshGuest(): void { for (const key of Object.keys(localStorage)) if (!key.startsWith(STORE)) localStorage.removeItem(key); }
/** Remembered across the page reloads a case itself asks for. */
export const note = { get: (key: string): any => read(STORE + key), set: (key: string, value: unknown): void => { if (value === null) localStorage.removeItem(STORE + key); else localStorage.setItem(STORE + key, JSON.stringify(value)); } };
