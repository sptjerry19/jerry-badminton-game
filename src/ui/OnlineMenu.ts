import { COURT_VISUALS, type CourtVisualId } from '../court/CourtRegistry';
import { other, type CharacterId, type Side } from '../game/types';
import type { RoomPlayer, RoomState } from '../net/LobbyProtocol';
import type { OnlineSession, OnlineState } from '../online/OnlineSession';
import { clockText, endText, problemText, roomCode } from '../online/texts';
import { CHARACTERS } from '../player/CharacterCatalog';
import { avatar, button, h, isComposing, symbol } from '../social/dom';
import { inviteUrl } from '../social/links';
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
  /** "Mời bạn bè" was pressed in the waiting room. */
  invite(code: string): void;
  /** The running match can be seen; until then a notice says that it is about to start. */
  ready?(): boolean;
  /** The player went back to the lobby; the session is closed already. */
  back(): void;
  /** `menu`: covers the game. `overlay`: a notice over the running match. `hidden`: nothing is shown. */
  changed?(view: OnlineView): void;
}
export type OnlineView = 'hidden' | 'menu' | 'overlay';
type ScreenName = 'signed-out' | 'failed' | 'home' | 'queued' | 'waiting' | 'over' | 'pause';
interface Screen { nodes: Node[]; update(state: OnlineState): void }

/** Menu tunables, in milliseconds. */
export const onlineMenuConfig = { clockMs: 250, /** The last point stays visible this long before the result covers it. */ resultDelayMs: 1500 };

/** Copy text; false when the browser does not allow it. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Private rooms, quick match, the waiting room, connection notices and the result of an online match. */
export class OnlineMenu {
  readonly el = h('section', 'jb-menu jb-online');
  private readonly card = h('div', 'jb-online-card');
  private readonly heading = h('h1');
  private readonly backButton = button('❮', () => this.back(), 'jb-online-back');
  /** Spoken and shown result of the last action. */
  private readonly notice = h('p', 'jb-online-notice');
  private readonly body = h('div', 'jb-online-body');
  private readonly code = h('input');
  private readonly held = new Set<string>();
  private readonly stop: () => void;
  private view: OnlineView = 'hidden';
  private screen: { name: ScreenName; update: Screen['update'] } | null = null;
  /** The player is in the online part of the game. */
  private active = false;
  private points: 11 | 21 = 11;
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
    this.backButton.ariaLabel = 'Quay lại sảnh';
    this.notice.setAttribute('role', 'status');
    Object.assign(this.code, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', placeholder: 'VD: ABC234' });
    this.code.setAttribute('autocapitalize', 'characters');
    this.code.oninput = () => { this.code.ariaInvalid = null; const code = /[/=]/.test(this.code.value) && roomCode(this.code.value); if (code) this.code.value = code; };
    this.card.append(h('header', 'jb-online-head', this.backButton, this.heading), this.notice, this.body);
    this.el.append(this.card);
    // Nothing typed or pressed here is meant for the match.
    this.el.addEventListener('keydown', event => {
      event.stopPropagation(); this.held.add(event.code);
      if (event.key === 'Escape' && !event.defaultPrevented && !isComposing(event) && !this.backButton.hidden) { event.preventDefault(); this.back(); }
    });
    // A key pressed before the menu took focus still has to be released in the game.
    this.el.addEventListener('keyup', event => { if (this.held.delete(event.code)) event.stopPropagation(); });
    parent.append(this.el);
    this.stop = session.subscribe(state => this.follow(state));
  }

  /** Show the start page, or the room this player is in. */
  open(): void { this.active = true; this.said = ''; this.paint(); }
  /** Look for any opponent at once. */
  quick(): void { this.member(() => this.session.quick(this.actions.choice())); }
  /** Enter a room from an invite or a `?room=` link. */
  join(text: string): void {
    const code = roomCode(text);
    if (!code) { this.open(); this.say('Mã phòng trong liên kết không đúng.', true); return; }
    this.member(() => {
      const { room } = this.session.state;
      if (room?.code === code || room?.state === 'playing') return;
      this.session.leave();
      this.session.join(code, this.actions.choice().character);
    }, code);
  }
  /** Code of the waiting room, which is made when there is none; null when that fails. For inviting from the friend list. */
  ensureRoom(): Promise<string | null> {
    const { room } = this.session.state;
    if (room) return Promise.resolve(room.state === 'waiting' ? room.code : null);
    if (!this.actions.signedIn()) { this.open(); return Promise.resolve(null); }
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
    this.paint();
  }
  /** Leave the online part: gives up any room. */
  back(): void {
    this.active = false; this.pending = null; this.said = '';
    this.session.close();
    this.paint();
    this.actions.back();
  }
  dispose(): void { this.stop(); clearTimeout(this.resultTimer); clearInterval(this.clock); this.el.remove(); }

  // --- state to screen ---

  private follow(state: OnlineState): void {
    const before = this.seen;
    this.seen = state;
    // Also when a reloaded page came back to its seat, or found it gone.
    if (state.room || state.ended) this.active = true;
    if (state.problem !== before.problem || state.ended !== before.ended || state.status !== before.status) this.said = '';
    if (state.room?.state !== 'over') { clearTimeout(this.resultTimer); this.resultTimer = undefined; }
    else if (before.room?.state === 'playing') {
      this.resultTimer = setTimeout(() => { this.resultTimer = undefined; this.shownResult = state.matchNo; this.paint(); }, onlineMenuConfig.resultDelayMs);
    }
    this.paint();
  }
  private current(state: OnlineState): ScreenName | null {
    const { status, room } = state;
    if (room?.state === 'playing') return status === 'reconnecting' || state.away || !this.session.client || this.actions.ready?.() === false ? 'pause' : null;
    if (room?.state === 'over') return this.resultTimer && this.shownResult !== state.matchNo ? null : 'over';
    if (!this.active) return null;
    if (room) return 'waiting';
    if (!this.actions.signedIn() || (status === 'failed' && (state.problem === 'signed-out' || state.problem === 'auth'))) return 'signed-out';
    return status === 'failed' ? 'failed' : status === 'queued' ? 'queued' : 'home';
  }
  private paint(): void {
    const { state } = this.session, name = this.current(state);
    const view: OnlineView = !name ? 'hidden' : name === 'pause' ? 'overlay' : 'menu';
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
    if (name === 'pause' || name === 'queued') this.clock = setInterval(() => this.screen?.update(this.session.state), onlineMenuConfig.clockMs);
    if (view === this.view) return;
    this.view = view;
    this.actions.changed?.(view);
  }
  private status(state: OnlineState, name: ScreenName): string {
    if (name === 'signed-out' || name === 'failed' || name === 'pause') return '';
    if (state.status === 'reconnecting') return 'Mất kết nối, đang nối lại…';
    if (state.busy) return state.status === 'connecting' ? 'Đang kết nối tới máy chủ trận đấu…' : 'Đang gửi yêu cầu…';
    if (state.problem) return problemText(state.problem);
    return state.ended ? endText(state.ended) : '';
  }
  private build(name: ScreenName): void {
    const make: Record<ScreenName, () => Screen> = {
      'signed-out': () => this.signedOut(), failed: () => this.failed(), home: () => this.home(), queued: () => this.queued(),
      waiting: () => this.waiting(), over: () => this.over(), pause: () => this.pause(),
    };
    const { nodes, update } = make[name]();
    this.card.dataset.screen = name;
    this.backButton.hidden = !['signed-out', 'failed', 'home'].includes(name);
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
    if (this.actions.signedIn()) { this.pending = null; run(); } else this.pending = { run, code };
    this.paint();
  }
  private create(): void { this.session.create({ points: this.points, ...this.actions.choice() }); }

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
    const retry = button('Thử lại', () => this.session.retry(), 'jb-primary');
    return { nodes: [h('div', 'jb-online-message', symbol('screen'), text, h('div', 'jb-online-row', retry, reload))],
      update: ({ problem }) => {
        this.title('Chưa kết nối được');
        text.textContent = problem ? problemText(problem) : '';
        reload.hidden = problem !== 'version' && problem !== 'policy'; retry.hidden = !reload.hidden;
        retry.textContent = problem === 'replaced' ? 'Chơi ở đây' : 'Thử lại';
      } };
  }

  private home(): Screen {
    const choices = ([11, 21] as const).map(points => {
      const b = button(points + ' điểm', () => { this.points = points; pick(); });
      return { points, b };
    });
    const pick = () => { for (const { points, b } of choices) b.ariaPressed = String(points === this.points); };
    pick();
    const segment = h('div', 'jb-online-segment', ...choices.map(c => c.b));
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
    const quick = button('Tìm trận', () => this.member(() => this.session.quick(this.actions.choice())), 'jb-primary');
    const cancel = button('Hủy', () => this.session.leave(), 'jb-online-cancel');
    const face = h('img'), court = h('img'), choice = h('p');
    face.alt = court.alt = '';
    return { nodes: [
      h('div', 'jb-online-columns',
        h('section', 'jb-online-panel', h('h2', '', 'Phòng riêng'), segment, create, form),
        h('section', 'jb-online-panel', h('h2', '', 'Đấu thường'), h('p', '', 'Gặp một người chơi bất kỳ, trận 11 điểm.'), h('div', 'jb-online-choice', face, court, choice), quick)),
      cancel,
    ], update: ({ busy, status }) => {
      this.title('Chơi online');
      const { character, court: id } = this.actions.choice(), waiting = busy || status === 'reconnecting';
      face.src = CHARACTERS[character].avatar; court.src = `${import.meta.env.BASE_URL}courts/${id}.webp`;
      choice.textContent = `${CHARACTERS[character].label} · ${COURT_VISUALS[id].name}`;
      for (const b of [create, enter, quick]) b.disabled = waiting;
      cancel.hidden = !waiting;
    } };
  }

  private queued(): Screen {
    const time = h('strong', 'jb-online-clock');
    time.setAttribute('role', 'timer');
    return { nodes: [h('div', 'jb-online-message', h('i', 'jb-online-spinner'), h('p', '', 'Đang chờ một người chơi khác vào tìm trận.'), time,
      button('Hủy tìm trận', () => this.session.leave()))],
      update: () => { this.title('Đang tìm đối thủ'); time.textContent = clockText(this.session.queuedMs); } };
  }

  private waiting(): Screen {
    const code = h('output', 'jb-online-code'), seats = this.seats(), link = h('input', 'jb-online-link'), info = h('p', 'jb-online-info');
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
    return { nodes: [
      h('div', 'jb-online-columns',
        h('section', 'jb-online-panel jb-online-invite', h('h2', '', 'Mã phòng'), code,
          h('div', 'jb-online-row', button('Sao chép mã', () => void copy(current(), 'Đã sao chép mã phòng.')),
            button('Sao chép liên kết', () => void copy(inviteUrl(location.origin, current()), 'Đã sao chép liên kết phòng.'))),
          link, button('Mời bạn bè', () => this.actions.invite(current()), 'jb-primary')),
        h('section', 'jb-online-panel', info, seats.el, h('p', 'jb-online-wait', h('i', 'jb-online-spinner'), 'Đang chờ đối thủ vào phòng…'),
          button('Rời phòng', () => this.session.leave(), 'jb-online-quiet'))),
    ], update: ({ room, side }) => {
      if (!room) return;
      this.title('Phòng riêng');
      code.textContent = room.code;
      info.textContent = `${room.points} điểm · ${COURT_VISUALS[room.court].name}`;
      seats.update(room, side);
    } };
  }

  private over(): Screen {
    const score = h('p', 'jb-online-score'), seats = this.seats();
    const again = button('Đấu lại', () => this.session.rematch(), 'jb-primary');
    return { nodes: [score, seats.el, h('div', 'jb-online-row', button('Rời phòng', () => this.session.leave(), 'jb-online-quiet'), again)],
      update: ({ room, side, status }) => {
        if (!room?.result || !side) return;
        const { winner, score: s } = room.result, own = room.players.find(p => p.side === side);
        this.title(winner === side ? 'Bạn thắng!' : 'Bạn thua');
        score.textContent = `${s[side]} – ${s[other(side)]}`;
        score.ariaLabel = `Bạn ${s[side]}, đối thủ ${s[other(side)]}`;
        seats.update(room, side);
        again.disabled = Boolean(own?.rematch) || status !== 'room';
        again.textContent = own?.rematch ? 'Đang chờ đối thủ…' : room.players.some(p => p.side !== side && p.rematch) ? 'Đồng ý đấu lại' : 'Đấu lại';
      } };
  }

  /** Notice over a stopped match. */
  private pause(): Screen {
    const text = h('p'), time = h('strong', 'jb-online-clock'), spinner = h('i', 'jb-online-spinner');
    text.setAttribute('role', 'status'); time.setAttribute('role', 'timer');
    let sure = false;
    const leave = button('Rời trận', () => {
      if (sure) { this.session.leave(); return; }
      sure = true; leave.textContent = 'Chắc chắn rời? Bạn sẽ bị xử thua'; leave.classList.add('is-sure');
    }, 'jb-online-quiet');
    const set = (title: string, line: string) => { this.title(title); if (text.textContent !== line) text.textContent = line; };
    return { nodes: [h('div', 'jb-online-message', spinner, text, time, leave)], update: ({ status, room, away }) => {
      const left = this.session.graceMs;
      time.hidden = left === null;
      if (left !== null) time.textContent = `${Math.ceil(left / 1000)} giây`;
      if (status === 'reconnecting') set('Mất kết nối', 'Đang nối lại. Trận đấu tạm dừng để chờ bạn.');
      else if (away) set('Tạm dừng', `${room?.players.find(p => p.side === away)?.name ?? 'Đối thủ'} bị mất kết nối. Nếu không quay lại kịp, bạn thắng.`);
      else set('Sắp bắt đầu', 'Đang vào sân…');
    } };
  }

  /** Both seats, own one first. */
  private seats(): { el: HTMLElement; update(room: RoomState, side: Side | null): void } {
    const el = h('div', 'jb-online-seats');
    let key = '';
    const seat = (player: RoomPlayer | undefined, mine: boolean, room: RoomState) => {
      if (!player) return h('div', 'jb-online-seat is-empty', h('span', 'jb-avatar', '?'), h('strong', '', 'Đối thủ'), h('small', '', 'Chưa vào phòng'));
      const face = h('img', 'jb-online-face'), over = room.state === 'over';
      face.src = CHARACTERS[player.character].avatar; face.alt = '';
      const note = !player.connected ? 'Mất kết nối' : over ? player.rematch ? 'Muốn đấu lại' : 'Chưa chọn đấu lại' : CHARACTERS[player.character].label;
      const box = h('div', 'jb-online-seat', h('span', 'jb-online-faces', avatar(player.name, player.avatar), face),
        h('strong', '', player.name), h('small', '', (mine ? 'Bạn · ' : '') + note));
      box.classList.toggle('is-winner', over && room.result?.winner === player.side);
      box.classList.toggle('is-ready', over && player.rematch);
      return box;
    };
    return { el, update: (room, side) => {
      const next = JSON.stringify([room.state, room.players, room.result, side]);
      if (next === key) return;
      key = next;
      const own = room.players.find(p => p.side === side), foe = room.players.find(p => p.side !== side);
      el.replaceChildren(seat(own, true, room), h('span', 'jb-online-versus', 'VS'), seat(foe, false, room));
    } };
  }
}
