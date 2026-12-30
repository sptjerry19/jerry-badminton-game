import { iconButton } from './NightParts';
import { COURT_VISUALS, type CourtVisualId } from '../court/CourtRegistry';
import type { Difficulty } from '../game/GameConfig';
import { other, type CharacterId, type SeatId } from '../game/types';
import { ROOM_SEATS, seatSide, type RoomFormat, type RoomPlayer, type RoomState } from '../net/LobbyProtocol';
import type { HistoryMatch, HistoryPage } from '../online/history';
import type { OnlineSession, OnlineState } from '../online/OnlineSession';
import { serviceProblem } from '../online/service';
import { aboutQueue, clockText, endText, eventTitle, historyText, lastMatchText, nextQueue, opponentText, problemText, queueText, roomCode, slowText, stoppedText, summaryText, type Queue } from '../online/texts';
import { CHARACTERS } from '../player/CharacterCatalog';
import { avatar, button, h, isComposing, symbol } from '../social/dom';
import { inviteUrl } from '../social/links';
import { QuickChat } from './QuickChat';
import './style.css';
import './arena.css';
import './community.css';
import './online.css';

export interface OnlineMenuActions {
  /** Whether a Jbam member is signed in now. */
  signedIn(): boolean;
  /** Show the sign-in form; call `refresh()` once it succeeded. */
  signIn(): void;
  /** Character and court picked in the lobby. */
  choice(): { character: CharacterId; court: CourtVisualId };
  /** The member plays with move assist, which ranked play turns off. */
  assisted?(): boolean;
  /** "Mời bạn bè" was pressed in the waiting room. */
  invite(code: string): void;
  /** The running match can be seen; until then a notice says that it is about to start. */
  ready?(): boolean;
  /** Finished matches of the member, newest first; `before`: only older ones than this match. */
  history(before?: string): Promise<HistoryPage>;
  /** Watch a match again. Resolves to null once it is on screen, or no longer `wanted`; otherwise to the reason. `done()` when it was closed. */
  replay(match: string, wanted: () => boolean, done: () => void): Promise<string | null>;
  /** The player went back to the lobby; the session is closed already. */
  back(): void;
  /** `menu`: covers the game. `overlay`: a notice over the running match. `hidden`: nothing is shown. */
  changed?(view: OnlineView): void;
}
export type OnlineView = 'hidden' | 'menu' | 'overlay';
type ScreenName = 'signed-out' | 'failed' | 'home' | 'history' | 'queued' | 'offer' | 'waiting' | 'loading' | 'over' | 'pause';
interface Screen { nodes: Node[]; update(state: OnlineState): void }

/** Menu tunables, in milliseconds. */
export const onlineMenuConfig = { clockMs: 250, /** The last point stays visible this long before the result covers it. */ resultDelayMs: 1500 };

const COURTS = Object.keys(COURT_VISUALS) as CourtVisualId[];
const FORMATS: Readonly<Record<RoomFormat, string>> = { singles: 'Đơn 1–1', doubles: 'Đôi 2–2' };
const BOTS: Readonly<Record<Difficulty, string>> = { easy: 'Dễ', normal: 'Vừa', hard: 'Khó' };
const rulesText = ({ points, court }: Pick<RoomState, 'points' | 'court'>) => `${points} điểm · ${COURT_VISUALS[court].name}`;

/** Several names as one reads them out. */
const namesOf = (players: readonly RoomPlayer[]) => players.map(p => p.name).join(', ');
/** Two friends on one side and nobody else: they can look for opponents. */
const isParty = ({ format, players, event }: RoomState) => !event && format === 'doubles' && players.length === 2 && !players.some(p => p.bot) && players[0].side === players[1].side;
const full = (room: RoomState) => room.players.filter(p => !p.bot).length === ROOM_SEATS[room.format].length;
/** A button that asks once more before it does something to somebody. */
function sureButton(label: string, sure: string, action: () => void, className = ''): HTMLButtonElement {
  const b = button(label, () => {
    if (b.classList.contains('is-sure')) { action(); return; }
    b.ariaLabel = b.textContent = sure; b.classList.add('is-sure');
  }, className);
  return b;
}

/** Copy text; false when the browser does not allow it. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Private rooms, quick match, the waiting room, connection notices and the result of an online match. */
export class OnlineMenu {
  readonly el = h('section', 'jb-menu jb-night jb-online');
  private readonly card = h('div', 'jb-page jb-full jb-online-card');
  private readonly heading = h('h1');
  private readonly backButton = iconButton('back', 'back', 'Quay lại', () => this.goBack(), 'jb-return');
  private readonly historyButton = button('Lịch sử đấu', () => this.member(() => { this.browsing = true; }));
  /** Spoken and shown result of the last action. */
  private readonly notice = h('p', 'jb-online-notice');
  private readonly body = h('div', 'jb-online-body');
  private readonly code = h('input');
  private readonly held = new Set<string>();
  /** For the waiting room and the result; what was said stays while the room does. */
  private readonly chat: QuickChat;
  private readonly stop: () => void;
  private view: OnlineView = 'hidden';
  private screen: { name: ScreenName; update: Screen['update'] } | null = null;
  /** The player is in the online part of the game. */
  private active = false;
  /** Reads the match history instead of the start page. */
  private browsing = false;
  /** A match of the history is on screen instead of the menu, which keeps its place. */
  private watching = false;
  /** The match asked for last; an earlier one that arrives later is not shown. */
  private wanted: HTMLButtonElement | null = null;
  private points: 11 | 21 = 11;
  private format: RoomFormat = 'singles';
  /** Searched for last. */
  private queue: Queue = { format: 'singles', ranked: false };
  /** Who was in this room, to name somebody who has left. */
  private readonly names = new Map<number, string>();
  /** What to do after signing in. */
  private pending: { run: () => void; code?: string } | null = null;
  /** Message of the menu itself, such as "copied"; wins over the session's. */
  private said = '';
  private saidError = false;
  private seen: OnlineState;
  private shownResult = 0;
  private resultTimer?: ReturnType<typeof setTimeout>;
  private clock?: ReturnType<typeof setInterval>;

  constructor(parent: HTMLElement, private readonly session: OnlineSession, private readonly actions: OnlineMenuActions) {
    this.seen = session.state;
    this.el.hidden = true;
    this.heading.tabIndex = -1;
    this.notice.setAttribute('role', 'status');
    Object.assign(this.code, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', placeholder: 'VD: ABC234' });
    this.code.setAttribute('autocapitalize', 'characters');
    this.code.oninput = () => { this.code.ariaInvalid = null; const code = /[/=]/.test(this.code.value) && roomCode(this.code.value); if (code) this.code.value = code; };
    this.card.append(h('div', 'bar', this.backButton, this.heading, this.historyButton), this.notice, this.body);
    this.el.append(this.card);
    // Nothing typed or pressed here is meant for the match.
    this.el.addEventListener('keydown', event => {
      event.stopPropagation(); this.held.add(event.code);
      if (event.key === 'Escape' && !event.repeat && !event.defaultPrevented && !isComposing(event) && !this.backButton.hidden) { event.preventDefault(); this.goBack(); }
    });
    // A key pressed before the menu took focus still has to be released in the game.
    this.el.addEventListener('keyup', event => { if (this.held.delete(event.code)) event.stopPropagation(); });
    this.chat = new QuickChat(this.body, session);
    parent.append(this.el);
    this.stop = session.subscribe(state => this.follow(state));
  }

  /** Show the start page, or the room this player is in. */
  open(format = this.format): void { this.format = format; this.active = true; this.browsing = false; this.said = ''; this.paint(); void this.session.check(); }
  /** Look for any opponent at once. */
  quick(queue = this.queue): void { this.queue = queue; this.member(() => this.session.quick({ ...queue, ...this.actions.choice() })); }
  /** Enter a room from an invite or a `?room=` link. */
  join(text: string): void {
    const code = roomCode(text);
    if (!code) { this.open(); this.say('Mã phòng trong liên kết không đúng.', true); return; }
    this.member(() => {
      const { room } = this.session.state;
      if (this.session.leadsHere(code) || room?.state === 'playing' || room?.state === 'loading') return;
      this.session.leave();
      this.session.join(code, this.actions.choice().character);
    }, code);
  }
  /** A new invite, to a waiting room that is made when there is none; null when that fails. For inviting from the friend list. */
  async invite(): Promise<string | null> {
    if (!await this.ensureRoom()) return null;
    const code = await this.session.invite();
    if (!code && this.session.state.room) this.say(full(this.session.state.room) ? 'Phòng đã đủ người nên chưa gửi lời mời.' : this.session.state.search ? 'Đội đang tìm đối thủ nên chưa mời thêm được.' : 'Chưa tạo được lời mời. Hãy thử lại.', true);
    return code;
  }
  private ensureRoom(): Promise<string | null> {
    const { room } = this.session.state;
    if (room?.event) this.say('Phòng của trận này không mời thêm được.', true);
    if (room) return Promise.resolve(room.state === 'waiting' && !room.event ? room.code : null);
    if (!this.actions.signedIn()) { this.open(); return Promise.resolve(null); }
    if (this.session.state.offer) return Promise.resolve(null);
    this.active = true;
    if (this.session.state.status === 'queued') this.session.leave();
    this.create();
    return new Promise(resolve => {
      const check = (state: OnlineState) => {
        if (state.busy && !state.room && state.status !== 'failed') return;
        stop(); resolve(state.room?.state === 'waiting' ? state.room.code : null);
      };
      const stop = this.session.subscribe(check);
      check(this.session.state);
    });
  }
  /** Read the sign-in and the lobby choice again; continues what signing in interrupted. */
  refresh(): void {
    const { pending } = this;
    const { status, problem } = this.session.state;
    if (this.actions.signedIn()) {
      this.pending = null;
      if (pending) pending.run();
      else if (status === 'failed' && (problem === 'signed-out' || problem === 'auth')) this.session.retry();
    }
    // It may be another member's now.
    this.watching = false;
    if (this.screen?.name === 'history') this.screen = null;
    this.paint();
  }
  /** Leave the online part: gives up any room. */
  back(): void {
    this.active = this.browsing = this.watching = false; this.pending = null; this.said = '';
    this.session.close();
    this.paint();
    this.actions.back();
  }
  /** One step back: from the history to the start page, from there to the lobby. */
  private goBack(): void {
    if (this.screen?.name !== 'history') { this.back(); return; }
    this.browsing = false;
    this.paint();
  }
  dispose(): void { this.stop(); clearTimeout(this.resultTimer); clearInterval(this.clock); this.chat.dispose(); this.el.remove(); }

  // --- state to screen ---

  private follow(state: OnlineState): void {
    const before = this.seen;
    this.seen = state;
    // Also when a reloaded page came back to its seat, or found it gone.
    if (state.room || state.ended) this.active = true;
    if (state.room || state.busy) this.browsing = false;
    // A party did not choose its queue here, but goes on looking in the same one.
    this.queue = nextQueue(this.queue, state);
    if (state.problem !== before.problem || state.ended !== before.ended || state.status !== before.status) this.said = '';
    if (state.room?.state !== 'over') { clearTimeout(this.resultTimer); this.resultTimer = undefined; }
    else if (before.room?.state === 'playing') {
      this.resultTimer = setTimeout(() => { this.resultTimer = undefined; this.shownResult = state.matchNo; this.paint(); }, onlineMenuConfig.resultDelayMs);
    }
    if (state.room?.code !== before.room?.code) this.names.clear();
    for (const { id, name } of state.room?.players ?? []) this.names.set(id, name);
    if (state.room?.code !== before.room?.code) { if (state.room) this.chat.start(); else this.chat.hide(); }
    this.paint();
    const news = this.news(before.room, state);
    if (news) this.say(news);
  }
  /** What changed in the waiting room without this player doing it. */
  private news(before: RoomState | null, { room, seat, user }: OnlineState): string {
    if (!before || room?.code !== before.code || room.state !== 'waiting' || before.state === 'playing') return '';
    const missing = (r: RoomState, from: RoomState) => namesOf(r.players.filter(p => !p.bot && p.id !== user?.id && !from.players.some(q => q.id === p.id)));
    const gone = missing(before, room), came = missing(room, before), doubles = room.format === 'doubles';
    const hosts = (r: RoomState) => r.players.some(p => p.id === user?.id && p.host);
    if (room.stopped && JSON.stringify(room.stopped) !== JSON.stringify(before.stopped)) return this.stopped(room, user?.id) + (hosts(room) && !hosts(before) ? ' Bạn là chủ phòng.' : '');
    if (gone) return `${gone} đã rời phòng.${hosts(room) && !hosts(before) ? ' Bạn là chủ phòng.' : ''}`;
    if (came) return seat ? `${came} đã vào phòng.` : '';
    if (before.state === 'loading') return `Đã dừng vào trận. ${doubles ? 'Mọi người' : 'Cả hai'} cần sẵn sàng lại.`;
    if (hosts(room) && !hosts(before)) return 'Bạn là chủ phòng.';
    const places = (r: RoomState) => r.players.map(p => p.seat + p.id).join();
    if (doubles && before.state === 'waiting' && places(room) !== places(before)) return 'Chỗ ngồi đã đổi. Hãy sẵn sàng lại.';
    return !hosts(room) && rulesText(room) !== rulesText(before) ? `Chủ phòng đã đổi thành ${rulesText(room)}. Hãy sẵn sàng lại.` : '';
  }
  private stopped(room: RoomState, own: number | undefined): string { return stoppedText(room, own, this.names.get(room.stopped?.by[0] ?? 0)); }
  private current(state: OnlineState): ScreenName | null {
    const { status, room } = state;
    if (room?.state === 'playing') return status === 'reconnecting' || state.away || !this.session.client || this.actions.ready?.() === false ? 'pause' : null;
    if (room?.state === 'over') return this.resultTimer && this.shownResult !== state.matchNo ? null : 'over';
    if (!this.active) return null;
    if (room) return room.state === 'loading' ? 'loading' : room.state === 'waiting' ? 'waiting' : state.offer ? 'offer' : 'queued';
    // Comes before signing in, which would lead nowhere.
    if (status === 'idle' && serviceProblem(state.service)) return 'failed';
    if (!this.actions.signedIn() || (status === 'failed' && (state.problem === 'signed-out' || state.problem === 'auth'))) return 'signed-out';
    return status === 'failed' ? 'failed' : status === 'queued' ? 'queued' : status === 'offered' ? 'offer' : this.browsing ? 'history' : 'home';
  }
  private paint(): void {
    const { state } = this.session, name = this.current(state);
    if (name !== 'history') this.watching = false;
    const view: OnlineView = !name || this.watching ? 'hidden' : name === 'pause' ? 'overlay' : 'menu';
    if (!name) {
      // A hidden button keeps focus until the next frame, so a second Enter would press it again.
      if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      this.screen = null; this.said = '';
    } else {
      if (this.screen?.name !== name) { this.said = ''; this.build(name); }
      this.screen!.update(state);
      const text = this.said || this.status(state, name);
      if (this.notice.textContent !== text) this.notice.textContent = text;
      this.notice.classList.toggle('is-error', this.said ? this.saidError : Boolean(state.problem));
    }
    this.el.hidden = view === 'hidden';
    this.el.classList.toggle('is-overlay', view === 'overlay');
    clearInterval(this.clock);
    if (name === 'pause' || name === 'queued' || name === 'offer' || (name === 'waiting' && state.room?.requests)) this.clock = setInterval(() => this.screen?.update(this.session.state), onlineMenuConfig.clockMs);
    if (view === this.view) return;
    this.view = view;
    this.actions.changed?.(view);
  }
  private status(state: OnlineState, name: ScreenName): string {
    if (name === 'signed-out' || name === 'failed' || name === 'history' || name === 'pause') return '';
    if (state.status === 'reconnecting') return 'Mất kết nối, đang nối lại…';
    if (state.busy) return state.status === 'connecting' ? 'Đang kết nối tới máy chủ trận đấu…' : 'Đang gửi yêu cầu…';
    if (state.problem) return problemText(state.problem);
    return state.ended ? endText(state.ended, state.user?.id) : state.room?.state === 'waiting' ? this.stopped(state.room, state.user?.id) : '';
  }
  private build(name: ScreenName): void {
    const make: Record<ScreenName, () => Screen> = {
      'signed-out': () => this.signedOut(), failed: () => this.failed(), home: () => this.home(), history: () => this.history(), queued: () => this.queued(),
      offer: () => this.offer(), waiting: () => this.waiting(), loading: () => this.loading(), over: () => this.over(), pause: () => this.pause(),
    };
    const { nodes, update } = make[name]();
    this.card.dataset.screen = name;
    this.card.classList.remove('is-doubles');
    this.backButton.hidden = !['signed-out', 'failed', 'home', 'history'].includes(name);
    this.historyButton.hidden = name !== 'home';
    this.body.replaceChildren(...nodes);
    this.screen = { name, update };
    // After the element is visible; a match keeps its keyboard.
    if (name !== 'pause') queueMicrotask(() => { if (this.screen?.name === name) this.heading.focus({ preventScroll: true }); });
  }
  private title(text: string): void { if (this.heading.textContent !== text) this.heading.textContent = text; }
  private say(text: string, error = false): void { this.said = text; this.saidError = error; this.paint(); }
  /** Run for a member; anyone else signs in first and then gets it. */
  private member(run: () => void, code?: string): void {
    this.active = true; this.said = '';
    if (this.actions.signedIn()) { this.pending = null; run(); } else { this.pending = { run, code }; void this.session.check(); }
    this.paint();
  }
  private create(): void { this.session.create({ format: this.format, points: this.points, ...this.actions.choice() }); }

  // --- screens ---

  private signedOut(): Screen {
    const text = h('p');
    return { nodes: [h('div', 'jb-online-message', symbol('users'), text, button('Đăng nhập', () => this.actions.signIn(), 'jb-primary'))],
      update: ({ problem }) => {
        this.title('Chơi online');
        const expired = this.actions.signedIn() && problem === 'auth', code = this.pending?.code;
        text.textContent = expired ? problemText('auth') : code ? `Đăng nhập Jbam để vào phòng ${code}.` : problemText('signed-out');
      } };
  }

  private failed(): Screen {
    const text = h('p'), reload = button('Tải lại trang', () => location.reload(), 'jb-primary');
    const retry = button('Thử lại', () => {
      if (this.session.state.status === 'failed') { this.session.retry(); return; }
      retry.textContent = 'Đang kiểm tra…'; void this.session.check();
    }, 'jb-primary');
    return { nodes: [h('div', 'jb-online-message', symbol('screen'), text, h('div', 'jb-online-row', retry, reload))],
      update: ({ status, service, ...state }) => {
        const problem = status === 'failed' ? state.problem : serviceProblem(service);
        this.title(problem === 'busy' || problem === 'replaced' ? 'Đang chơi ở nơi khác' : problem === 'online-off' ? 'Tạm tắt chơi online' : 'Chưa kết nối được');
        text.textContent = problem ? problemText(problem) : '';
        reload.hidden = problem !== 'version' && problem !== 'policy'; retry.hidden = !reload.hidden;
        retry.textContent = problem === 'replaced' || problem === 'busy' ? 'Chơi ở đây' : 'Thử lại';
      } };
  }

  private home(): Screen {
    const choices = ([11, 21] as const).map(points => {
      const b = button(points + ' điểm', () => { this.points = points; pick(); });
      return { points, b };
    });
    const formats = (Object.keys(FORMATS) as RoomFormat[]).map(format => ({ format, b: button(FORMATS[format], () => { this.format = format; pick(); }) }));
    const pick = () => {
      for (const { points, b } of choices) b.ariaPressed = String(points === this.points);
      for (const { format, b } of formats) b.ariaPressed = String(format === this.format);
    };
    const kinds = h('div', 'jb-online-segment', ...formats.map(f => f.b)), segment = h('div', 'jb-online-segment', ...choices.map(c => c.b));
    kinds.setAttribute('role', 'group'); kinds.ariaLabel = 'Kiểu trận';
    segment.setAttribute('role', 'group'); segment.ariaLabel = 'Điểm thắng';
    const create = button('Tạo phòng', () => this.member(() => this.create()), 'jb-primary');
    const enter = button('Vào phòng', () => {}, 'jb-online-accent');
    enter.type = 'submit';
    this.code.id = 'jb-online-code';
    const label = h('label', '', 'Có mã hoặc liên kết phòng?'); label.htmlFor = this.code.id;
    const form = h('form', 'jb-online-join', label, this.code, enter);
    form.noValidate = true;
    form.onsubmit = event => {
      event.preventDefault();
      const code = roomCode(this.code.value);
      if (code) { this.code.value = code; this.member(() => this.session.join(code, this.actions.choice().character)); return; }
      this.code.ariaInvalid = 'true';
      this.say(this.code.value.trim() ? 'Mã phòng gồm 6 chữ và số. Hãy kiểm tra lại.' : 'Hãy nhập mã phòng.', true);
      this.code.focus();
    };
    const quick = button('Tìm trận', () => this.quick(), 'jb-primary'), kind = h('h2');
    const cancel = button('Hủy', () => this.session.leave(), 'jb-online-cancel');
    const face = h('img'), court = h('img'), choice = h('p'), about = h('p');
    face.alt = court.alt = '';
    return { nodes: [
      h('div', 'jb-online-columns',
        h('section', 'jb-online-panel', h('h2', '', 'Phòng riêng'), kinds, segment, create, form),
        h('section', 'jb-online-panel', kind, about, h('div', 'jb-online-choice', face, court, choice), quick)),
      cancel,
    ], update: ({ busy, status, service }) => {
      this.title('Chơi online'); pick();
      const { queue } = this, problem = serviceProblem(service, true, queue.ranked), off = problem === 'matchmaking-off' || problem === 'ranked-off';
      kind.textContent = queueText(queue);
      about.textContent = off ? problemText(problem) : aboutQueue(queue) + this.assistNote(queue);
      const { character, court: id } = this.actions.choice(), waiting = busy || status === 'reconnecting';
      face.src = CHARACTERS[character].avatar; court.src = `${import.meta.env.BASE_URL}courts/${id}.webp`;
      choice.textContent = `${CHARACTERS[character].label} · ${COURT_VISUALS[id].name}`;
      for (const b of [create, enter, quick, this.historyButton]) b.disabled = waiting || (off && b === quick);
      cancel.hidden = !waiting;
    } };
  }

  /** Finished matches, a page at a time. */
  private history(): Screen {
    const summary = h('p', 'jb-online-info'), list = h('ol', 'jb-online-history'), text = h('p'), spinner = h('i', 'jb-online-spinner');
    text.setAttribute('role', 'status');
    let last: string | undefined, loading = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      spinner.hidden = false; text.textContent = 'Đang tải lịch sử đấu…'; next.ariaDisabled = 'true';
      // Rows are made in here, so an answer that makes no sense ends as an error like any other.
      const answer = await this.actions.history(last).then(page => ({ page, rows: page.matches.map(match => this.historyRow(match)), total: summaryText(page.summary) })).catch(() => null);
      loading = false;
      spinner.hidden = true; next.ariaDisabled = null;
      const focused = document.activeElement === next;
      if (answer) { summary.textContent = answer.total; last = answer.page.matches.at(-1)?.match ?? last; list.append(...answer.rows); }
      next.hidden = answer?.page.more === false;
      next.textContent = answer ? 'Xem thêm' : 'Thử lại';
      text.textContent = !answer ? 'Chưa tải được lịch sử đấu. Hãy kiểm tra mạng rồi thử lại.' : last ? '' : 'Bạn chưa có trận online nào.';
      // The pressed button is gone or below the new rows: go on reading at the first of them.
      if (focused && answer) (answer.rows[0] ?? this.heading).focus();
    };
    const next = button('Xem thêm', () => void load());
    next.hidden = true;
    void load();
    return { nodes: [summary, list, h('div', 'jb-online-message', spinner, text, next)], update: () => this.title('Lịch sử đấu') };
  }
  private historyRow(match: HistoryMatch): HTMLElement {
    const { outcome, how, details } = historyText(match), [own, foe] = match.score;
    const score = h('span', 'jb-online-history-score', `${own} – ${foe}`), date = h('time', '', new Date(match.endedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }));
    date.dateTime = match.endedAt;
    const row = h('li', 'is-' + match.outcome, h('b', '', outcome), h('strong', '', opponentText(match)), score, h('small', '', match.partner && `Cùng ${match.partner.name} · `, how && how + ' · ', details + ' · ', date));
    row.tabIndex = -1;
    if (match.replay) row.append(this.replayButton(match));
    return row;
  }

  private replayButton({ match, ...names }: HistoryMatch): HTMLButtonElement {
    const wanted = () => this.wanted === b && this.screen?.name === 'history' && b.isConnected, label = 'Xem lại trận với ' + opponentText(names);
    const b = button('Xem lại', async () => {
      this.wanted = b;
      if (b.ariaDisabled) return;
      b.ariaDisabled = 'true'; b.ariaLabel = b.textContent = 'Đang tải…'; this.say('');
      const problem = await this.actions.replay(match, wanted, () => {
        this.watching = false; this.paint();
        // Not the button: a second Enter would open the match again.
        b.closest('li')?.focus();
      });
      b.ariaDisabled = null; b.textContent = 'Xem lại'; b.ariaLabel = label;
      if (!wanted()) return;
      if (problem) this.say(problem, true); else { this.watching = true; this.paint(); }
    }, 'jb-online-replay');
    b.ariaLabel = label;
    return b;
  }

  private assistNote({ ranked }: Queue): string { return ranked && this.actions.assisted?.() ? ' Hỗ trợ di chuyển tắt trong xếp hạng.' : ''; }
  /** Searching, alone or as a party from its room. */
  private queued(): Screen {
    const kind = h('strong'), text = h('p'), slow = h('p', 'jb-online-notice is-error'), time = h('strong', 'jb-online-clock');
    time.setAttribute('role', 'timer'); slow.setAttribute('role', 'status');
    const cancel = button('Hủy tìm trận', () => this.session.cancelSearch());
    return { nodes: [h('div', 'jb-online-message', h('i', 'jb-online-spinner'), kind, text, time, slow, cancel)],
      update: ({ room, search, user, status }) => {
        this.title('Đang tìm đối thủ');
        time.textContent = clockText(this.session.queuedMs);
        if (!search) return;
        const mates = room?.players.filter(p => p.id !== user?.id) ?? [], warning = slowText(search, user?.id, mates[0]?.name);
        kind.textContent = queueText(search);
        text.textContent = room ? mates.every(p => p.connected) ? `Đội của bạn và ${namesOf(mates)}. Phòng đang khóa cho tới khi tìm xong.` : `${namesOf(mates)} mất kết nối, đội chưa được ghép cho tới khi quay lại.`
          : search.format === 'doubles' ? 'Đang chờ đủ bốn người chơi. Không có máy đánh thay.' : `Đang chờ một người chơi khác vào tìm trận.${this.assistNote(search)}`;
        if (slow.textContent !== warning) slow.textContent = warning;
        cancel.disabled = status === 'reconnecting';
      } };
  }

  /** Opponents were found; everybody has to agree in time. */
  private offer(): Screen {
    const info = h('p'), count = h('strong'), time = h('strong', 'jb-online-clock'), text = h('p');
    time.setAttribute('role', 'timer'); text.setAttribute('role', 'status');
    const accept = button('Nhận trận', () => this.session.accept(), 'jb-primary'), decline = button('Từ chối', () => this.session.cancelSearch(), 'jb-online-quiet');
    return { nodes: [h('div', 'jb-online-message', info, time, count, text, h('div', 'jb-online-row', decline, accept))], update: ({ offer, room }) => {
      if (!offer) return;
      const four = offer.format === 'doubles', left = offer.of - offer.ready;
      this.title('Đã tìm thấy đối thủ');
      info.textContent = `${queueText(offer)} · ${rulesText(offer)}`;
      count.textContent = `Đã nhận ${offer.ready}/${offer.of}`;
      time.textContent = `${Math.ceil(this.session.offerMs / 1000)} giây`;
      const line = four ? offer.accepted ? `Bạn đã nhận trận. Đang chờ ${left} người nữa…` : `Cả bốn người cùng nhận thì trận mới bắt đầu.${room ? ' Bạn từ chối thì cả đội dừng tìm.' : ''}`
        : offer.accepted ? 'Bạn đã nhận trận. Đang chờ đối thủ…' : offer.opponentAccepted ? 'Đối thủ đã nhận trận, đang chờ bạn.' : 'Cả hai cùng nhận thì trận mới bắt đầu.';
      if (text.textContent !== line) text.textContent = line;
      decline.textContent = offer.accepted ? 'Hủy' : 'Từ chối';
      accept.disabled = offer.accepted; accept.textContent = offer.accepted ? 'Đã nhận' : 'Nhận trận';
    } };
  }

  private waiting(): Screen {
    const code = h('output', 'jb-online-code'), seats = this.seats(), asks = this.requests(), link = h('input', 'jb-online-link'), info = h('p', 'jb-online-info');
    link.readOnly = true; link.hidden = true; link.ariaLabel = 'Nội dung cần sao chép';
    code.ariaLabel = 'Mã phòng';
    const current = () => this.session.state.room?.code ?? '';
    const copy = async (text: string, done: string) => {
      if (await copyText(text)) { link.hidden = true; this.say(done); return; }
      link.hidden = false; link.value = text; link.focus(); link.select();
      // The older way still works on pages without clipboard access.
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { /* Left to the player. */ }
      if (copied) link.hidden = true;
      this.say(copied ? done : 'Trình duyệt không cho sao chép tự động. Hãy chọn và sao chép dòng bên dưới.');
    };
    // Rules: the host sets them, the guest reads them.
    const choices = ([11, 21] as const).map(points => ({ points, b: button(points + ' điểm', () => this.configure({ points })) }));
    const segment = h('div', 'jb-online-segment', ...choices.map(c => c.b)), court = h('select');
    segment.setAttribute('role', 'group'); segment.ariaLabel = 'Điểm thắng'; court.ariaLabel = 'Sân đấu';
    for (const id of COURTS) { const option = h('option', '', COURT_VISUALS[id].name); option.value = id; court.append(option); }
    court.onchange = () => this.configure({ court: court.value as CourtVisualId });
    const rules = h('div', 'jb-online-rules', segment, court);
    const friends = button('Mời bạn bè', () => this.actions.invite(current()), 'jb-primary');
    const invite = h('div', 'jb-online-invite-ways', h('div', 'jb-online-row', button('Sao chép mã', () => void copy(current(), 'Đã sao chép mã phòng.')),
      button('Sao chép liên kết', () => void copy(inviteUrl(location.origin, current()), 'Đã sao chép liên kết phòng.'))),
      link, friends);
    const spinner = h('i', 'jb-online-spinner'), line = h('span'), talk = h('div', 'jb-online-talk', h('h2', '', 'Chat'));
    talk.append(this.chat.el);
    const last = h('p', 'jb-online-info');
    let agreed = false;
    const ready = button('Sẵn sàng', () => { this.said = ''; this.session.setReady(!agreed); }, 'jb-primary');
    const searches = [false, true].map(ranked => ({ ranked, b: button('', () => { this.said = ''; this.session.search(ranked); }, ranked ? 'jb-online-accent' : 'jb-primary') }));
    return { nodes: [
      h('div', 'jb-online-columns',
        h('section', 'jb-online-panel jb-online-invite', h('h2', '', 'Mã phòng'), code, invite, talk),
        h('section', 'jb-online-panel', info, rules, last, asks.el, seats.el, h('p', 'jb-online-wait', spinner, line),
          // One row, for on a low screen only the last one stays in view.
          h('div', 'jb-online-row', button('Rời phòng', () => this.session.leave(), 'jb-online-quiet'), ready, ...searches.map(s => s.b)))),
    ], update: state => {
      const { room, seat, user, status } = state;
      if (!room) return;
      const own = room.players.find(p => p.seat === seat), others = room.players.filter(p => !p.bot && p !== own), online = status === 'room';
      const doubles = room.format === 'doubles', empty = ROOM_SEATS[room.format].length - room.players.length;
      this.card.classList.toggle('is-doubles', doubles);
      this.title(room.event ? eventTitle(room.event) : doubles ? 'Phòng đánh đôi' : 'Phòng riêng');
      code.textContent = room.code;
      info.textContent = rulesText(room);
      info.hidden = Boolean(own?.host); rules.hidden = !own?.host;
      for (const { points, b } of choices) { b.ariaPressed = String(points === room.points); b.disabled = !online; }
      court.value = room.court; court.disabled = !online;
      invite.hidden = full(room) || Boolean(room.event); friends.hidden = !own?.host; talk.hidden = !others.length;
      const { record } = room.result ?? {};
      last.textContent = record && user ? lastMatchText(record, user.id, this.names.get(record.gone ?? 0)) : '';
      last.hidden = !last.textContent;
      asks.update(state);
      seats.update(state);
      agreed = own?.ready === true;
      const party = isParty(room), [foe] = others, leads = party && Boolean(own?.host);
      ready.hidden = leads;
      for (const { ranked, b } of searches) {
        b.hidden = !leads;
        const problem = serviceProblem(state.service, true, ranked);
        b.disabled = !online || !foe?.ready || !foe.connected || problem !== null;
        b.textContent = ranked ? problem ? 'Xếp hạng · chưa mở' : 'Tìm đối thủ xếp hạng' : problem ? 'Tìm trận đang tạm tắt' : 'Tìm đối thủ';
      }
      ready.disabled = empty > 0 && !party || !online; ready.textContent = agreed ? 'Bỏ sẵn sàng' : 'Sẵn sàng';
      spinner.hidden = empty === 0 && !agreed || party && !agreed;
      const lost = others.filter(p => !p.connected), slow = others.filter(p => !p.ready);
      const text = party ? leads ? !foe.connected ? `${foe.name} mất kết nối, đang chờ quay lại…` : foe.ready ? `${foe.name} đã sẵn sàng. Hai bạn tìm đối thủ được rồi.` : `Mời thêm người, thêm máy, hoặc chờ ${foe.name} sẵn sàng để hai bạn cùng tìm đối thủ.`
          : agreed ? `Đang chờ ${foe.name} tìm đối thủ hoặc mời thêm người…` : `Bấm Sẵn sàng để ${foe.name} tìm đối thủ cho hai bạn.`
        : doubles ? empty && room.event ? `Đang chờ thêm ${empty} người có tên trong trận.` : empty ? `Còn trống ${empty} chỗ.${own?.host ? ' Mời bạn hoặc thêm máy.' : ' Đang chờ chủ phòng mời bạn hoặc thêm máy.'}`
        : lost.length ? `${namesOf(lost)} mất kết nối, đang chờ quay lại…` : !agreed ? 'Mọi người bấm Sẵn sàng để bắt đầu.' : slow.length ? `Đang chờ ${namesOf(slow)} sẵn sàng…` : 'Sắp vào trận…'
        : !foe ? 'Đang chờ đối thủ vào phòng…' : !foe.connected ? `${foe.name} mất kết nối, đang chờ quay lại…` : agreed ? `Đang chờ ${foe.name} sẵn sàng…`
        : foe.ready ? `${foe.name} đã sẵn sàng, đang chờ bạn.` : 'Cả hai bấm Sẵn sàng để bắt đầu.';
      if (line.textContent !== text) line.textContent = text;
    } };
  }
  private configure(change: Partial<Pick<RoomState, 'points' | 'court'>>): void {
    const { room } = this.session.state;
    this.said = '';
    if (room) this.session.configure({ points: room.points, court: room.court, ...change });
  }

  /** Both agreed; the match waits until both have their court. */
  private loading(): Screen {
    const seats = this.seats(), text = h('p'), spinner = h('i', 'jb-online-spinner');
    text.setAttribute('role', 'status');
    const again = button('Thử lại', () => this.session.reload(), 'jb-primary');
    const back = button('Về phòng', () => { if (this.session.state.room?.quick) this.session.leave(); else this.session.setReady(false); }, 'jb-online-quiet');
    return { nodes: [seats.el, h('div', 'jb-online-message', spinner, text, h('div', 'jb-online-row', back, again))], update: state => {
      const { room, user, load, status } = state;
      if (!room) return;
      const others = room.players.filter(p => !p.bot && p.id !== user?.id), bad = others.filter(p => p.load === 'failed'), slow = others.filter(p => p.load !== 'done'), failed = load === 'failed';
      this.title('Đang vào trận');
      this.card.classList.toggle('is-doubles', room.format === 'doubles');
      seats.update(state);
      again.hidden = !failed; spinner.hidden = failed;
      again.disabled = back.disabled = status !== 'room';
      back.textContent = room.quick ? 'Rời trận' : 'Về phòng';
      const line = failed ? 'Chưa tải được sân hoặc nhân vật. Kiểm tra mạng rồi thử lại.' : load === 'busy' ? `Đang tải sân ${COURT_VISUALS[room.court].name}…`
        : bad.length ? `${namesOf(bad)} chưa tải được sân, đang chờ thử lại…` : slow.length ? `Đang chờ ${namesOf(slow)} tải xong…` : 'Sắp vào trận…';
      if (text.textContent !== line) text.textContent = line;
    } };
  }

  private over(): Screen {
    const score = h('p', 'jb-online-score'), seats = this.seats();
    const again = button('Đấu lại', () => {
      const { room } = this.session.state;
      if (!room?.ranked) { this.session.rematch(); return; }
      this.session.leave(); this.quick({ format: room.format, ranked: true });
    }, 'jb-primary');
    const back = button('Về phòng chờ', () => this.session.toWaiting(), 'jb-online-quiet');
    const stats = h('p', 'jb-online-info');
    // A reserved match is played once, so its way out leads on to the lobby.
    const leave = button('Rời phòng', () => { if (this.session.state.room?.event) this.back(); else this.session.leave(); }, 'jb-online-quiet');
    return { nodes: [score, stats, seats.el, this.chat.el, h('div', 'jb-online-row', leave, back, again)],
      update: state => {
        const { room, side, seat, status } = state;
        if (!room?.result || !side) return;
        const { winner, score: s } = room.result, own = room.players.find(p => p.seat === seat), doubles = room.format === 'doubles';
        this.card.classList.toggle('is-doubles', doubles);
        this.title((doubles ? 'Đội bạn ' : 'Bạn ') + (winner === side ? 'thắng!' : 'thua'));
        score.textContent = `${s[side]} – ${s[other(side)]}`;
        score.ariaLabel = `${doubles ? 'Đội bạn' : 'Bạn'} ${s[side]}, đối thủ ${s[other(side)]}`;
        const { record } = room.result, speed = (mine: boolean) => Math.max(0, ...record?.players.filter(p => (p.seat === seat) === mine).map(p => p.smashKmh) ?? []);
        stats.hidden = !record;
        if (record) stats.textContent = `Loạt cầu dài nhất ${record.longestRally} chạm · Đập nhanh nhất: bạn ${speed(true) || '–'}, ${doubles ? 'người khác' : 'đối thủ'} ${speed(false) || '–'} km/h`;
        seats.update(state);
        back.hidden = !doubles || !own?.host; back.disabled = status !== 'room';
        leave.textContent = room.event ? 'Quay lại sảnh' : 'Rời phòng'; leave.classList.toggle('jb-primary', Boolean(room.event)); leave.classList.toggle('jb-online-quiet', !room.event);
        again.hidden = Boolean(room.event);
        again.disabled = Boolean(own?.rematch) || status !== 'room';
        again.textContent = room.ranked ? 'Tìm trận mới' : own?.rematch ? doubles ? 'Đang chờ mọi người…' : 'Đang chờ đối thủ…' : room.players.some(p => p !== own && !p.bot && p.rematch) ? 'Đồng ý đấu lại' : 'Đấu lại';
      } };
  }

  /** Notice over a stopped match. */
  private pause(): Screen {
    const text = h('p'), time = h('strong', 'jb-online-clock'), spinner = h('i', 'jb-online-spinner');
    text.setAttribute('role', 'status'); time.setAttribute('role', 'timer');
    const leave = sureButton('Rời trận', 'Chắc chắn rời? Bạn sẽ bị xử thua', () => this.session.leave(), 'jb-online-quiet');
    const again = button('Thử lại', () => this.session.reload(), 'jb-primary');
    const set = (title: string, line: string) => { this.title(title); if (text.textContent !== line) text.textContent = line; };
    return { nodes: [h('div', 'jb-online-message', spinner, text, time, h('div', 'jb-online-row', leave, again))], update: ({ status, room, side, away, load }) => {
      const left = this.session.graceMs;
      const failed = status === 'room' && load === 'failed';
      again.hidden = !failed; spinner.hidden = failed;
      time.hidden = left === null;
      if (left !== null) time.textContent = `${Math.ceil(left / 1000)} giây`;
      if (status === 'reconnecting') set('Mất kết nối', 'Đang nối lại. Trận đấu tạm dừng để chờ bạn.');
      else if (away && room) {
        const lost = room.players.filter(p => !p.connected);
        set('Tạm dừng', `${namesOf(lost)} bị mất kết nối. ${room.format === 'singles' ? 'Nếu không quay lại kịp, bạn thắng.' : lost.length > 1 ? 'Ai hết giờ trước thì đội người đó bị xử thua.'
          : `Nếu không quay lại kịp, ${lost[0]?.side === side ? 'đội bạn bị xử thua' : 'đội bạn thắng'}.`}`);
      }
      else if (failed) set('Chưa vào được sân', 'Chưa tải được sân hoặc nhân vật. Kiểm tra mạng rồi thử lại.');
      else set('Sắp bắt đầu', 'Đang vào sân…');
    } };
  }

  /** Who wants which seat, with the answer of the one who sits there. */
  private requests(): { el: HTMLElement; update(state: OnlineState): void } {
    const el = h('div', 'jb-online-asks');
    let seen: RoomState | null = null, at = 0, key = '', clocks: { ms: number; time: HTMLElement }[] = [];
    el.setAttribute('role', 'status');
    return { el, update: ({ room, user, status }) => {
      // The times count from the message that brought them.
      if (room !== seen) { seen = room; at = performance.now(); }
      const mine = room?.requests?.filter(r => r.to === user?.id && !r.declined || r.from === user?.id) ?? [], next = JSON.stringify([mine.map(r => [r.from, r.to, r.declined]), status]);
      el.hidden = !mine.length;
      if (next !== key) {
        key = next; clocks = [];
        const focused = el.contains(document.activeElement);
        el.replaceChildren(...mine.map(({ from, to, declined }) => {
          const time = h('span'), name = (id: number) => room!.players.find(p => p.id === id)?.name ?? '';
          // Read out once, not every second.
          time.ariaHidden = 'true'; clocks.push({ ms: 0, time });
          if (from === user?.id) return h('p', 'jb-online-ask', h('span', '', declined ? `${name(to)} chưa muốn đổi chỗ. ` : `Đang chờ ${name(to)} đồng ý đổi chỗ. `, time));
          const yes = button('Đồng ý', () => this.session.answerSeat(from, true), 'jb-online-accent'), no = button('Từ chối', () => this.session.answerSeat(from, false), 'jb-online-quiet');
          yes.disabled = no.disabled = status !== 'room';
          return h('p', 'jb-online-ask', h('span', '', `${name(from)} muốn đổi chỗ với bạn. `, time), yes, no);
        }));
        if (focused) this.heading.focus({ preventScroll: true });
      }
      clocks.forEach((clock, n) => { clock.time.textContent = `${Math.max(0, Math.ceil((mine[n].ms - (performance.now() - at)) / 1000))} giây`; });
    } };
  }

  /** All seats, the own side first; in a doubles waiting room also what this player may do with them. */
  private seats(): { el: HTMLElement; update(state: OnlineState): void } {
    const el = h('div', 'jb-online-seats');
    let key = '';
    const box = (player: RoomPlayer | undefined, mine: boolean, room: RoomState) => {
      const doubles = room.format === 'doubles';
      if (!player) return h('div', 'jb-online-seat is-empty', h('span', 'jb-avatar', '?'), h('strong', '', doubles ? 'Chỗ trống' : 'Đối thủ'), h('small', '', 'Chưa vào phòng'));
      const face = h('img', 'jb-online-face'), over = room.state === 'over', { bot } = player;
      face.src = CHARACTERS[player.character].avatar; face.alt = '';
      const note = bot ? `Mức ${BOTS[bot].toLocaleLowerCase('vi')} · ${CHARACTERS[player.character].label}` : !player.connected ? 'Mất kết nối' : over && (room.ranked || room.event) ? CHARACTERS[player.character].label : over ? player.rematch ? 'Muốn đấu lại' : 'Chưa chọn đấu lại'
        : room.state === 'loading' ? player.load === 'done' ? 'Đã tải xong' : player.load === 'failed' ? 'Lỗi tải sân' : 'Đang tải…'
        : player.ready ? 'Đã sẵn sàng' : room.players.length > 1 ? 'Chưa sẵn sàng' : CHARACTERS[player.character].label;
      const seat = h('div', 'jb-online-seat', h('span', 'jb-online-faces', bot ? h('span', 'jb-avatar jb-online-bot', 'MÁY') : avatar(player.name, player.avatar), face),
        h('strong', '', player.name), h('small', '', (mine ? 'Bạn · ' : '') + (player.host && !over ? 'Chủ phòng · ' : '') + note));
      seat.classList.toggle('is-bot', Boolean(bot));
      seat.classList.toggle('is-winner', over && room.result?.winner === player.side);
      seat.classList.toggle('is-ready', !bot && (over ? player.rematch : room.state === 'loading' ? player.load === 'done' : player.ready === true));
      seat.classList.toggle('is-failed', room.state === 'loading' && player.load === 'failed');
      return seat;
    };
    /** `data-act` finds the same control again after the seats were drawn anew. */
    const act = <T extends HTMLElement>(node: T, name: string, label: string): T => { node.dataset.act = name; node.ariaLabel = label; return node; };
    const controls = (id: SeatId, player: RoomPlayer | undefined, { room, seat: own, user }: OnlineState): HTMLElement[] => {
      const host = room!.players.some(p => p.seat === own && p.host), where = `chỗ ${id.slice(1)}`, nodes: HTMLElement[] = [];
      if (id !== own) {
        const asked = Boolean(player && !player.bot && room!.requests?.some(r => r.from === user?.id && r.to === player.id));
        const move = act(button(!player ? 'Ngồi đây' : player.bot ? 'Đổi chỗ' : asked ? 'Đã hỏi' : 'Xin đổi chỗ', () => { this.said = ''; this.session.moveTo(id); }), 'move' + id,
          !player ? `Ngồi vào ${where}` : player.bot ? `Đổi chỗ với máy ở ${where}` : asked ? `Đã hỏi đổi chỗ với ${player.name}` : `Xin đổi chỗ với ${player.name}`);
        move.disabled = asked;
        nodes.push(move);
      }
      if (host && id !== own) {
        if (!player) nodes.push(act(button('Thêm máy', () => this.session.setBot(id, 'normal')), 'bot' + id, `Thêm máy vào ${where}`));
        else if (player.bot) {
          const level = act(h('select'), 'level' + id, `Độ khó của máy ở ${where}`);
          for (const [value, label] of Object.entries(BOTS)) { const option = h('option', '', label); option.value = value; level.append(option); }
          level.value = player.bot; level.onchange = () => this.session.setBot(id, level.value as Difficulty);
          nodes.push(level, act(button('Bỏ máy', () => this.session.setBot(id, null)), 'bot' + id, `Bỏ máy ở ${where}`));
        } else nodes.push(act(sureButton('Mời ra', 'Chắc chắn?', () => this.session.kick(player.id), 'jb-online-quiet'), 'kick' + id, `Mời ${player.name} ra khỏi phòng`));
      }
      return nodes;
    };
    return { el, update: state => {
      const { room, side, seat, status } = state, next = JSON.stringify([room!.state, room!.players, room!.result, room!.requests?.map(r => [r.from, r.to]), seat, status]);
      if (next === key) return;
      key = next;
      const seats = ROOM_SEATS[room!.format], at = (id: SeatId) => room!.players.find(p => p.seat === id), mine = side ?? 'near';
      const team = (of: typeof mine) => seats.filter(id => seatSide(room!.format, id) === of);
      const focused = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.act : undefined;
      el.classList.toggle('is-doubles', seats.length > 2);
      if (seats.length === 2) { el.replaceChildren(box(at(team(mine)[0]), true, room!), h('span', 'jb-online-versus', 'VS'), box(at(team(other(mine))[0]), false, room!)); return; }
      el.replaceChildren(...[mine, other(mine)].map(of => h('section', 'jb-online-team', h('h3', '', of === mine ? 'Đội bạn' : 'Đối thủ'), ...team(of).map(id => {
        const node = box(at(id), id === seat, room!), acts = room!.state === 'waiting' && !room!.event ? controls(id, at(id), state) : [];
        if (status !== 'room') for (const c of acts) (c as HTMLButtonElement).disabled = true;
        if (acts.length) node.append(h('div', 'jb-online-acts', ...acts));
        return node;
      }))));
      if (focused) (el.querySelector<HTMLElement>(`[data-act="${focused}"]:not(:disabled)`) ?? this.heading).focus({ preventScroll: true });
    } };
  }
}
