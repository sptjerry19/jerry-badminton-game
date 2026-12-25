import { accessText, ChatThread, type Outgoing } from '../social/ChatThread';
import { avatar, button, Drawer, h, isComposing, symbol } from '../social/dom';
import type { ChannelApi, ChannelStatus } from '../social/ChannelApi';
import { errorText, JbamError } from '../social/JbamClient';
import type { JbamRealtime, RealtimeEvent } from '../social/JbamRealtime';
import type { JbamSession } from '../social/JbamSession';
import { linkParts } from '../social/links';
import { mediaView } from '../social/MediaView';
import type { MessageSound } from '../social/MessageSound';
import type { PlayerProfile } from '../social/PlayerProfile';
import { IMAGE_MAX_BYTES, IMAGE_TYPES, MESSAGE_MAX, type Conversation, type Message, type Page, type Person, type Player, type RelationshipAction, type SocialApi } from '../social/SocialApi';
import { ChannelView, reportCard } from './ChannelView';
import { friendCode } from './PlayerCard';
import './community.css';

export type CommunityKind = 'friends' | 'messages';
export interface CommunityDeps { session: JbamSession; api: SocialApi; realtime: JbamRealtime; player: PlayerProfile; sound: MessageSound; channel: ChannelApi }
export interface CommunityActions {
  /** Show the sign-in form. */
  signIn(): void;
  /** The member pressed "Vào phòng" on an invite. */
  joinRoom(code: string): void;
  /** Make or reuse a private room for a friend and return its code; null when cancelled. Without it "Mời đấu" is hidden. */
  roomFor?(friend: Person): Promise<string | null>;
  /** The panel counted the friend requests waiting for an answer: '' for none, '20+' when there are more. */
  requests?(count: string): void;
  /** The drawer was closed by the member. */
  closed?(): void;
}
type FriendsTab = 'friends' | 'requests' | 'find';
type MessagesTab = 'all' | 'unread' | 'channel' | 'review';
interface Draft { body: string; file: File | null }

const SEARCH_DELAY_MS = 400, THREAD_POLL_MS = 5000, NEAR_BOTTOM_PX = 60;
/** How often an open friends list looks for people coming online, leaving or answering. */
const PEOPLE_POLL_MS = 15_000;
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dayClock = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const sentAt = (at: number) => (new Date(at).toDateString() === new Date().toDateString() ? clock : dayClock).format(at);

const reviewLabel = (pending: number) => pending ? `Duyệt (${pending})` : 'Duyệt';

/** Friends and messages of the signed-in Jbam member, in the lobby drawer. */
export class CommunityPanel extends Drawer {
  private kind: CommunityKind = 'friends';
  private friendsTab: FriendsTab = 'friends';
  private messagesTab: MessagesTab = 'all';
  private userId: number | null = null;
  /** Changes with every view, so late answers for an earlier one are dropped. */
  private turn = 0;
  /** Load the list again; `quiet` leaves the page alone when nothing changed. */
  private reload?: (quiet?: boolean) => void;
  /** Count the waiting friend requests again for the tab's label, while another friends tab shows. */
  private recount?: () => void;
  private failed = false;
  private thread?: ChatThread;
  private readonly drafts = new Map<number, Draft>();
  private conversations: Conversation[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private poll?: ReturnType<typeof setInterval>;
  /** What this member may do with the shared channel, as last heard; null until then, or when there is none. */
  private channel: ChannelStatus | null = null;
  private channelView?: ChannelView;
  private readonly bell = button('', () => this.say(this.deps.sound.toggle() ? 'Đã bật âm báo tin nhắn.' : 'Đã tắt âm báo tin nhắn.'), 'jb-sound');
  private readonly cleanup: (() => void)[] = [];

  constructor(parent: HTMLElement, private readonly deps: CommunityDeps, private readonly actions: CommunityActions) {
    super(() => actions.closed?.());
    parent.append(this.el);
    this.userId = deps.session.user?.id ?? null;
    this.bell.append(symbol('sound')); this.bell.title = 'Âm báo tin nhắn'; this.bell.ariaLabel = 'Âm báo tin nhắn';
    this.bell.addEventListener('click', () => this.drawBell());
    this.el.querySelector('header')!.lastElementChild!.before(this.bell);
    this.cleanup.push(deps.session.subscribe(() => this.follow()), deps.realtime.subscribe(event => this.event(event)));
  }
  /** Which list is showing, or null when closed. */
  get showing(): CommunityKind | null { return this.isOpen ? this.kind : null; }
  open(kind: CommunityKind): void {
    if (this.showing !== kind) { this.friendsTab = 'friends'; this.messagesTab = 'all'; }
    this.kind = kind;
    this.reveal();
    this.root();
  }
  /** Open a list, or close the drawer when it already shows that list. */
  toggle(kind: CommunityKind): void { if (this.showing === kind) this.close(); else this.open(kind); }
  /** Open the conversation with a member. */
  async openConversation(person: Person): Promise<void> {
    this.kind = 'messages';
    this.reveal();
    if (!this.begin(person.name)) return;
    this.back.hidden = false;
    const turn = this.turn;
    this.body.replaceChildren(this.busy());
    try {
      const { id } = await this.deps.api.startConversation(person.id);
      if (turn === this.turn) this.openThread(id, person);
    } catch (error) { if (turn === this.turn) this.body.replaceChildren(this.problem(error, () => void this.openConversation(person))); }
  }
  override dispose(): void {
    this.leaveView();
    for (const stop of this.cleanup) stop();
    super.dispose();
  }

  // --- Shared by every view ---
  private follow(): void {
    const { status, user } = this.deps.session.state, id = user?.id ?? null;
    if (id === this.userId && status !== 'signed-out') return;
    this.userId = id;
    this.drafts.clear(); this.conversations = []; this.channel = null; this.messagesTab = 'all';
    this.leaveView();
    if (this.isOpen) this.root();
  }
  private event(event: RealtimeEvent): void {
    if (!this.isOpen || this.userId === null) return;
    if (this.thread) { this.thread.event(event); return; }
    if (event.type === 'NotificationChanged' || event.type === 'resync') this.recount?.();
    const mine = this.kind === 'friends' ? event.type === 'NotificationChanged' && this.friendsTab !== 'find' && this.idle
      : event.type !== 'NotificationChanged';
    if (mine || (event.type === 'resync' && this.failed)) this.reload?.();
  }
  private root(): void { if (this.kind === 'friends') this.showFriends(); else this.showMessages(); }
  protected override goBack(): void { this.root(); this.focusTitle(); }
  protected override closed(): void { this.leaveView(); this.body.replaceChildren(); }
  private focusTitle(): void { this.el.querySelector('h2')!.focus({ preventScroll: true }); }
  private leaveView(): void {
    this.turn++;
    clearTimeout(this.timer); clearInterval(this.poll);
    this.thread?.close();
    this.channelView?.dispose();
    this.thread = undefined; this.channelView = undefined; this.reload = this.recount = undefined; this.failed = false;
  }
  /** Start a view. False when nobody is signed in; then the sign-in prompt is shown instead. */
  private begin(title: string): boolean {
    this.leaveView();
    this.setTitle(title); this.say('');
    this.back.hidden = true;
    this.bell.hidden = this.kind !== 'messages' || this.userId === null;
    this.drawBell();
    this.body.className = 'jb-social-body jb-community';
    if (this.userId !== null) return true;
    const waiting = this.deps.session.state.status === 'checking', friends = this.kind === 'friends';
    this.body.replaceChildren(waiting ? this.busy() : this.empty(friends ? 'users' : 'chat', friends ? 'Chơi cùng bạn bè' : 'Trò chuyện với bạn bè',
      'Đăng nhập bằng tài khoản Jbam để ' + (friends ? 'xem bạn bè và rủ nhau ra sân.' : 'nhắn tin. Tin nhắn ở đây và trên Jbam là một.'),
      button('Đăng nhập Jbam', () => this.actions.signIn(), 'jb-primary')));
    return false;
  }
  private drawBell(): void { this.bell.ariaPressed = String(this.deps.sound.on); }
  private busy(): HTMLElement { const node = h('p', 'jb-social-busy', 'Đang tải…'); node.setAttribute('role', 'status'); return node; }
  private empty(art: 'users' | 'chat', title: string, detail: string, ...actions: HTMLElement[]): HTMLElement {
    const drawing = h('div', 'jb-community-art', symbol(art));
    return h('div', 'jb-community-empty', drawing, h('strong', '', title), h('p', '', detail), ...actions);
  }
  private problem(error: unknown, retry: () => void): HTMLElement {
    const offline = error instanceof JbamError && error.kind === 'network';
    const node = h('div', 'jb-community-empty jb-social-problem', h('strong', '', offline ? 'Mất kết nối' : 'Chưa tải được'), h('p', '', errorText(error)), button('Thử lại', retry));
    node.setAttribute('role', 'alert');
    return node;
  }
  private tabs<T extends string>(items: readonly (readonly [T, string])[], current: T, choose: (id: T) => void): HTMLElement {
    const node = h('div', 'jb-community-tabs', ...items.map(([id, label]) => {
      const tab = button(label, () => { choose(id); this.body.querySelector<HTMLElement>(`[data-tab="${id}"]`)?.focus({ preventScroll: true }); });
      tab.dataset.tab = id; tab.ariaPressed = String(id === current);
      return tab;
    }));
    node.setAttribute('role', 'group');
    return node;
  }
  private searchBox(label: string, changed: (text: string) => void, delay: number): HTMLInputElement {
    const input = h('input');
    input.type = 'search'; input.placeholder = label; input.ariaLabel = label; input.maxLength = 100; input.autocomplete = 'off'; input.enterKeyHint = 'search';
    let last = '';
    const read = () => { const text = input.value.trim(); if (text !== last) { last = text; changed(text); } };
    const later = () => { clearTimeout(this.timer); this.timer = setTimeout(read, delay); };
    input.addEventListener('input', event => { if (!(event as InputEvent).isComposing) later(); });
    input.addEventListener('compositionend', later);
    input.addEventListener('keydown', event => { if (event.key === 'Enter' && !isComposing(event)) { clearTimeout(this.timer); read(); } });
    return input;
  }
  /** Replace list rows without losing the keyboard focus to the page behind. */
  private swap(box: HTMLElement, ...rows: HTMLElement[]): void {
    const focused = document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? document.activeElement : null;
    const key = focused?.closest<HTMLElement>('[data-key]')?.dataset.key;
    box.replaceChildren(...rows);
    if (!focused) return;
    const again = key && box.querySelector<HTMLElement>(`[data-key="${key}"]`), target = again && (again.matches('button') ? again : again.querySelector<HTMLElement>('button'));
    if (target) target.focus({ preventScroll: true }); else this.focusTitle();
  }
  /** Load pages of people into `box`, with loading, empty, error and "more" states. Returns the way to load them again. */
  private people(box: HTMLElement, load: (page: number) => Promise<Page<Player>>, row: (person: Player) => HTMLElement, empty: () => HTMLElement, loaded?: (all: Player[], more: boolean) => void): (quiet?: boolean) => void {
    let found: Player[] = [], page = 0, version = 0, shown = '';
    /** `again`: read the pages already on screen once more, otherwise add the next one. */
    const next = async (again: boolean, trigger?: HTMLButtonElement, quiet = false) => {
      const turn = this.turn, current = ++version, last = again ? Math.max(1, page) : page + 1;
      if (trigger) trigger.disabled = true;
      if (!found.length && !quiet) this.swap(box, this.busy());
      try {
        const people = new Map((again ? [] : found).map(person => [person.id, person]));
        let answer: Page<Player>, at = again ? 1 : last;
        do {
          answer = await load(at);
          if (turn !== this.turn || current !== version || !box.isConnected) return;
          for (const person of answer.items) if (person.id !== this.userId) people.set(person.id, person);
        } while (answer.more && at++ < last);
        const { more: rest } = answer, state = JSON.stringify([...people.values(), rest]);
        found = [...people.values()]; page = last; this.failed = false;
        if (quiet && state === shown) return;
        shown = state;
        const more = button('Xem thêm', () => void next(false, more), 'jb-social-more');
        loaded?.(found, rest);
        this.swap(box, ...(found.length || rest ? [h('div', 'jb-social-list', ...found.map(row))] : [empty()]), ...(rest ? [more] : []));
      } catch (error) {
        if (turn !== this.turn || current !== version || quiet) return;
        this.failed = true; shown = '';
        if (trigger) { trigger.disabled = false; this.say(errorText(error)); } else this.swap(box, this.problem(error, () => void next(true)));
      }
    };
    void next(true);
    return quiet => void next(true, undefined, quiet);
  }
  /** Run one action of a row with its buttons off. Errors are announced in the drawer. */
  private async act(row: HTMLElement, work: () => Promise<void>, explain: (error: unknown) => string = errorText): Promise<void> {
    const turn = this.turn, buttons = [...row.querySelectorAll('button')], focused = row.contains(document.activeElement);
    // Move the focus first: a disabled button would drop it to the page behind.
    if (focused) this.focusTitle();
    for (const node of buttons) node.disabled = true;
    row.classList.add('is-acting');
    this.say('');
    try { await work(); } catch (error) { if (turn === this.turn) this.say(explain(error)); }
    row.classList.remove('is-acting');
    for (const node of buttons) node.disabled = false;
  }

  // --- Friends ---
  private showFriends(): void {
    if (!this.begin('Bạn bè')) return;
    const { api } = this.deps, tab = this.friendsTab, turn = this.turn, box = h('div'), scroll = h('div', 'jb-social-results', box);
    const tabs = this.tabs([['friends', 'Bạn bè'], ['requests', 'Lời mời'], ['find', 'Tìm bạn']] as const, tab, id => { this.friendsTab = id; this.showFriends(); });
    const invited = tabs.querySelector('[data-tab=requests]')!;
    const countRequests = (all: readonly Player[], more: boolean) => {
      const count = all.length ? all.length + (more ? '+' : '') : '';
      invited.textContent = 'Lời mời' + (count && ` (${count})`);
      this.actions.requests?.(count);
    };
    const row = (person: Player) => this.personRow(person, tab === 'find');
    this.poll = setInterval(() => {
      if (document.hidden) return;
      this.recount?.();
      if (tab !== 'find' && this.idle) this.reload?.(true);
    }, PEOPLE_POLL_MS);
    if (tab === 'requests') {
      const received = h('section'), sentTo = h('div'), sent = h('section', 'jb-requests-sent', h('h3', '', 'Bạn đã gửi'), sentTo);
      sent.hidden = true;
      box.append(received, sent);
      this.body.replaceChildren(tabs, scroll);
      const lists = [this.people(received, page => api.people('received', page), row, () => this.empty('users', 'Chưa có lời mời kết bạn', 'Khi có người mời, bạn sẽ thấy ở đây.'), countRequests),
        this.people(sentTo, page => api.people('sent', page), row, () => h('p'), all => { sent.hidden = !all.length; })];
      this.reload = quiet => { for (const load of lists) load(quiet); };
      return;
    }
    this.recount = () => { api.people('received').then(({ items, more }) => { if (turn === this.turn) countRequests(items, more); }, () => {}); };
    this.recount();
    if (tab === 'find') { this.showFind(tabs, scroll, box, row); return; }
    let search = '';
    const load = () => {
      this.reload = this.people(box, page => api.people('friends', page, search), row, () => search ? this.empty('users', 'Không có bạn nào tên này', 'Vào "Tìm bạn" để tìm thành viên khác.')
        : this.empty('users', 'Chưa có bạn bè', 'Tìm bạn bằng tên hoặc mã kết bạn để nhắn tin và rủ nhau đấu.', button('Tìm bạn', () => { this.friendsTab = 'find'; this.showFriends(); })));
    };
    this.body.replaceChildren(tabs, this.searchBox('Tìm trong bạn bè', text => { search = text; load(); }, SEARCH_DELAY_MS), scroll);
    scroll.append(button('Người đã chặn', () => this.showBlocked(), 'jb-social-more'));
    load();
  }
  private showFind(tabs: HTMLElement, scroll: HTMLElement, box: HTMLElement, row: (person: Player) => HTMLElement): void {
    const { api, player } = this.deps, code = player.current?.friendCode;
    const hint = () => this.empty('users', 'Tìm bạn trên Jbam', 'Nhập tên, hoặc mã kết bạn mà bạn của bạn đọc cho.');
    this.body.replaceChildren(tabs, this.searchBox('Tên hoặc mã kết bạn', text => {
      this.reload = undefined; this.failed = false; this.say('');
      if (text) this.reload = this.people(box, page => api.search(text, page), row, () => this.empty('users', 'Không tìm thấy ai', 'Thử tên khác hoặc kiểm tra lại mã.'));
      else box.replaceChildren(hint());
    }, SEARCH_DELAY_MS), scroll);
    if (code) scroll.append(friendCode(code, text => this.say(text)));
    box.append(hint());
  }
  /** Members this one has blocked, reached from the friends list. */
  private showBlocked(): void {
    if (!this.begin('Người đã chặn')) return;
    this.back.hidden = false;
    const box = h('div', 'jb-social-results');
    this.body.replaceChildren(h('p', 'jb-account-note', 'Người bị chặn không tìm, mời hay kết bạn được với bạn, và không được báo là bị chặn.'), box);
    this.reload = this.people(box, page => this.deps.api.people('blocked', page), person => this.personRow(person, false), () => this.empty('users', 'Bạn chưa chặn ai', 'Muốn chặn ai, bấm ••• cạnh tên người đó.'));
    this.focusTitle();
  }
  /** No question is open and no action is running, so rows may be replaced. */
  private get idle(): boolean { return !this.body.querySelector('.is-confirming, .is-acting'); }
  /** A person with the actions that fit the friendship. After a change the row redraws itself when it should `stay`, otherwise its list loads again. */
  private personRow(person: Player, stay: boolean): HTMLElement {
    const row = h('div', 'jb-person');
    row.dataset.key = String(person.id);
    let { relation } = person;
    const name = h('strong', 'jb-person-name', person.name), { turn } = this;
    name.title = person.name;
    const relate = (action: RelationshipAction, done: string) => this.act(row, async () => {
      try { relation = await this.deps.api.relate(person.id, action); } catch (error) {
        // The other side was faster, or left. Show how things are now next to the reason.
        if (turn === this.turn && error instanceof JbamError && (error.kind === 'forbidden' || error.kind === 'not-found')) this.reload?.();
        throw error;
      }
      if (turn !== this.turn) return;
      this.say(done);
      this.recount?.();
      if (stay) draw(); else this.reload?.();
    }, error => error instanceof JbamError && error.kind === 'not-found' ? 'Không tìm thấy người chơi này.' : error instanceof JbamError && error.kind === 'forbidden' ? 'Lời mời hoặc quan hệ bạn bè này vừa thay đổi.' : errorText(error));
    const message = button('Nhắn tin', () => void this.openConversation(person));
    /** Ask before ending a friendship or blocking. */
    const ask = () => {
      row.classList.add('is-confirming');
      const close = button('Đóng', () => { draw(); row.querySelector('button')?.focus(); });
      row.replaceChildren(h('p', 'jb-person-question', `${person.name}: nếu chặn, người này không tìm, mời hay kết bạn được với bạn nữa.`), h('div', 'jb-person-actions',
        ...(relation === 'friends' ? [button('Hủy kết bạn', () => void relate('unfriend', `Đã hủy kết bạn với ${person.name}.`), 'jb-social-danger')] : []),
        button('Chặn', () => void relate('block', `Đã chặn ${person.name}.`), 'jb-social-danger'), close));
      close.focus();
    };
    const draw = (): void => {
      const actions: HTMLElement[] = [], note = [person.jbamName !== person.name && person.jbamName, `Cấp ${person.level}`];
      row.classList.remove('is-confirming');
      if (relation === 'friends') {
        actions.push(message);
        if (this.actions.roomFor) actions.push(button('Mời đấu', () => void this.invite(person, row), 'jb-social-accent'));
      } else if (relation === 'received') {
        actions.push(button('Đồng ý', () => void relate('accept', `Bạn và ${person.name} đã là bạn bè.`), 'jb-social-accent'), button('Từ chối', () => void relate('reject', `Đã từ chối lời mời của ${person.name}.`)));
      } else if (relation === 'sent') {
        note.push('Đã gửi lời mời');
        actions.push(message, button('Thu hồi', () => void relate('cancel', `Đã thu hồi lời mời gửi ${person.name}.`)));
      } else if (relation === 'blocked') {
        note.push('Đã chặn');
        actions.push(button('Bỏ chặn', () => void relate('unblock', `Đã bỏ chặn ${person.name}.`)));
      } else actions.push(button('Kết bạn', () => void relate('request', `Đã gửi lời mời kết bạn tới ${person.name}.`), 'jb-social-accent'), message);
      // Known only for friends, and only as long as they are.
      const online = relation === 'friends' && person.online !== null && h('small', 'jb-presence' + (person.online ? ' is-on' : ''), person.online ? 'Đang online' : 'Offline');
      const options = relation !== 'blocked' && button('•••', ask, 'jb-person-options');
      if (options) options.ariaLabel = `Hủy kết bạn hoặc chặn ${person.name}`;
      row.replaceChildren(avatar(person.name, person.avatar), h('div', 'jb-person-text', name, online, h('small', '', note.filter(Boolean).join(' · '))), ...(options ? [options] : []), h('div', 'jb-person-actions', ...actions));
    };
    draw();
    return row;
  }
  private invite(friend: Person, row: HTMLElement): Promise<void> {
    return this.act(row, async () => {
      const code = await this.actions.roomFor!(friend);
      if (!code) return;
      await this.deps.api.sendInvite(friend.id, code, location.origin);
      this.say(`Đã gửi lời mời đấu tới ${friend.name}.`);
    }, error => error instanceof JbamError && error.kind === 'forbidden' ? `${friend.name} chưa chấp nhận tin nhắn của bạn nên chưa nhận được lời mời. Hãy gửi mã phòng bằng cách khác.` : errorText(error));
  }

  // --- Conversations ---
  private showMessages(): void {
    if (!this.begin('Tin nhắn')) return;
    if (this.messagesTab === 'channel') return this.showChannel();
    if (this.messagesTab === 'review') return this.showReports();
    const box = h('div', 'jb-social-results');
    let filter = '', page = 1, more = false, version = 0, ready = this.conversations.length > 0;
    const draw = () => {
      const wanted = filter.toLocaleLowerCase('vi');
      const rows = this.conversations.filter(c => (this.messagesTab === 'all' || c.unread) && c.peer.name.toLocaleLowerCase('vi').includes(wanted));
      const next = button('Xem thêm', () => { next.disabled = true; void load(page + 1); }, 'jb-social-more');
      this.swap(box, ...(rows.length ? [h('div', 'jb-social-list', ...rows.map(c => this.conversationRow(c)))]
        : more ? [h('p', 'jb-social-busy', 'Chưa thấy trong các cuộc trò chuyện gần đây.')]
        : [filter ? this.empty('chat', 'Không tìm thấy', 'Không có cuộc trò chuyện nào với tên này.')
          : this.messagesTab === 'unread' ? this.empty('chat', 'Không có tin nhắn chưa đọc', 'Bạn đã đọc hết tin nhắn.')
          : this.empty('chat', 'Chưa có cuộc trò chuyện', 'Chọn một người bạn rồi bấm Nhắn tin.', button('Mở bạn bè', () => this.open('friends')))]), ...(more ? [next] : []));
    };
    const load = async (wanted: number) => {
      const turn = this.turn, current = ++version;
      if (!ready) this.swap(box, this.busy());
      try {
        const answer = await this.deps.api.conversations(wanted);
        if (turn !== this.turn || current !== version) return;
        const fresh = new Set(answer.items.map(c => c.id)), kept = this.conversations.filter(c => !fresh.has(c.id));
        // A refresh of the first page keeps the older pages already on screen.
        if (wanted > 1) { this.conversations = [...kept, ...answer.items]; page = wanted; more = answer.more; }
        else if (page > 1 && ready) this.conversations = [...answer.items, ...kept];
        else { this.conversations = answer.items; more = answer.more; }
        ready = true; this.failed = false;
        draw();
      } catch (error) {
        if (turn !== this.turn || current !== version) return;
        this.failed = true;
        if (ready) { draw(); this.say(errorText(error)); } else this.swap(box, this.problem(error, () => void load(1)));
      }
    };
    const search = this.searchBox('Tìm cuộc trò chuyện', text => { filter = text; if (ready) draw(); }, 0);
    const tabs = this.messageTabs(id => {
      for (const tab of this.body.querySelectorAll<HTMLElement>('[data-tab]')) tab.ariaPressed = String(tab.dataset.tab === id);
      if (ready) draw();
    });
    this.body.replaceChildren(tabs, search, box);
    this.reload = () => void load(1);
    if (ready) draw();
    void load(1);
  }
  /** Tabs of this drawer. The shared channel and its reports appear for whoever has them, as soon as Jbam says so. `list`: the other list of conversations was chosen. */
  private messageTabs(list: (id: MessagesTab) => void = () => this.showMessages()): HTMLElement {
    const make = () => this.tabs<MessagesTab>([['all', 'Tất cả'], ['unread', 'Chưa đọc'], ...(this.channel?.access ? [['channel', 'Kênh chung'] as const] : []),
      ...(this.channel?.reviewer ? [['review', reviewLabel(this.channel.pending)] as const] : [])], this.messagesTab, id => {
      this.messagesTab = id;
      if (id === 'channel' || id === 'review') this.showMessages(); else list(id);
    });
    const { turn } = this;
    let tabs = make();
    this.deps.channel.status().catch(() => null).then(status => {
      if (turn !== this.turn || JSON.stringify(status) === JSON.stringify(this.channel)) return;
      this.channel = status;
      const old = tabs;
      tabs = make();
      old.replaceWith(tabs);
    });
    return tabs;
  }
  private showChannel(): void {
    this.body.className = 'jb-social-body jb-chat';
    const view = this.channelView = new ChannelView({ api: this.deps.channel, me: this.userId!, maxLength: this.channel?.maxLength ?? 300, time: sentAt, say: text => this.say(text),
      closed: () => { this.channel = null; this.messagesTab = 'all'; this.showMessages(); this.say('Kênh chung đang đóng.'); } });
    this.body.replaceChildren(this.messageTabs(), ...view.nodes);
  }
  /** Reports waiting for this reviewer. Jbam refuses anybody else, whatever this page shows. */
  private showReports(): void {
    const box = h('div', 'jb-social-results'), { turn } = this;
    const load = async () => {
      try {
        const reports = await this.deps.channel.reports();
        if (turn !== this.turn) return;
        this.body.querySelector('[data-tab=review]')!.textContent = reviewLabel(reports.length);
        this.swap(box, ...(reports.length ? [h('div', 'jb-social-list', ...reports.map(report => {
          const card = reportCard(report, sentAt, hide => void this.act(card, async () => {
            await this.deps.channel.review(report.id, hide ? 'reviewed' : 'dismissed', hide);
            if (turn !== this.turn) return;
            this.say(hide ? 'Đã ẩn tin và đóng báo cáo.' : 'Đã bỏ qua báo cáo.');
            await load();
          }));
          return card;
        }))] : [this.empty('chat', 'Không có báo cáo nào', 'Báo cáo mới về kênh chung sẽ hiện ở đây.')]));
      } catch (error) { if (turn === this.turn) this.swap(box, this.problem(error, () => void load())); }
    };
    this.body.replaceChildren(this.messageTabs(), box);
    box.append(this.busy());
    void load();
  }
  private conversationRow(c: Conversation): HTMLElement {
    const state = c.blocked ? 'Không thể nhắn tin' : c.status === 'pending' ? (c.requestedBy === this.userId ? 'Đang chờ chấp nhận' : 'Muốn nhắn tin với bạn')
      : c.unread ? `${c.unread} tin chưa đọc` : 'Đã đọc hết';
    const row = button('', () => this.openThread(c.id, c.peer), 'jb-conversation' + (c.unread ? ' is-unread' : ''));
    row.dataset.key = String(c.id);
    const badge = c.unread ? h('b', 'jb-badge', c.unread > 99 ? '99+' : String(c.unread)) : null;
    if (badge) badge.ariaHidden = 'true';
    row.append(avatar(c.peer.name, c.peer.avatar), h('span', 'jb-person-text', h('strong', 'jb-person-name', c.peer.name), h('small', '', state)), ...(badge ? [badge] : []));
    return row;
  }

  // --- One conversation ---
  private openThread(id: number, peer: Person): void {
    if (!this.begin(peer.name)) return;
    this.back.hidden = false;
    const me = this.userId!, draft = this.drafts.get(id) ?? { body: '', file: null };
    this.drafts.set(id, draft);
    const state = h('div', 'jb-chat-state'), scroll = h('div', 'jb-chat-scroll'), rows = h('div', 'jb-chat-rows'), pending = h('div', 'jb-chat-rows');
    const older = button('Tin nhắn cũ hơn', () => void chat.older(), 'jb-social-more'), jump = button('Tin mới ↓', () => { toBottom(); seen(); }, 'jb-chat-jump');
    scroll.setAttribute('role', 'log'); scroll.ariaLabel = `Tin nhắn với ${peer.name}`; scroll.tabIndex = 0; jump.hidden = true;
    scroll.append(older, rows, pending);
    const composer = this.composer(draft, () => void submit());
    this.body.className = 'jb-social-body jb-chat';
    this.body.replaceChildren(state, scroll, jump, composer.el);

    const nodes = new Map<number, HTMLElement>();
    let stick = true, drawn = false, newest = 0, lastTop = 0;
    const atBottom = () => scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < NEAR_BOTTOM_PX;
    const toBottom = () => { scroll.scrollTop = scroll.scrollHeight; stick = true; jump.hidden = true; };
    const seen = () => {
      if (!stick || document.hidden || !this.isOpen) return;
      void chat.markRead().then(read => { if (read) this.deps.realtime.refreshCounts(); });
    };
    scroll.onscroll = () => {
      // Growing content also scrolls; only moving up leaves the end.
      const up = scroll.scrollTop < lastTop - 1;
      lastTop = scroll.scrollTop;
      if (up || atBottom()) stick = atBottom();
      if (stick) { jump.hidden = true; seen(); }
      if (drawn && scroll.scrollTop < 40 && chat.more) void chat.older();
    };
    const resized = new ResizeObserver(() => { if (stick) toBottom(); });
    for (const node of [scroll, rows]) resized.observe(node);
    const submit = async () => {
      const { body, file } = draft;
      if (!sendable() || (!body.trim() && !file)) return;
      const sent = chat.send(body, file);
      draft.body = ''; draft.file = null;
      composer.show(); stick = true; render();
      await sent;
    };
    const sendable = () => (chat.access === 'open' || chat.access === 'first-message') && (!chat.outgoing || chat.outgoing.state === 'sent');
    const render = () => {
      if (this.thread !== chat) return;
      const { conversation, messages, outgoing } = chat;
      if (!conversation) {
        scroll.hidden = composer.el.hidden = true;
        state.replaceChildren(chat.error ? this.problem(chat.error, () => void chat.open(id)) : this.busy());
        return;
      }
      const before = scroll.scrollHeight, top = scroll.scrollTop, first = rows.firstElementChild;
      scroll.hidden = false;
      older.hidden = !chat.more;
      const lastMine = messages.filter(message => message.userId === me).at(-1)?.id;
      rows.replaceChildren(...messages.map(message => {
        let node = nodes.get(message.id);
        if (!node) nodes.set(message.id, node = this.bubble(message, message.userId === me, () => { if (stick) toBottom(); }));
        const mark = node.querySelector('.jb-bubble-mark');
        if (mark) mark.textContent = message.id !== lastMine ? '' : conversation.peerRead >= message.id ? ' · Đã đọc' : ' · Đã gửi';
        return node;
      }));
      if (!messages.length && !outgoing) rows.replaceChildren(h('p', 'jb-social-busy', 'Chưa có tin nhắn.'));
      pending.replaceChildren(...(outgoing ? [this.outgoing(outgoing, chat, back => {
        draft.body = [back.body, draft.body].filter(Boolean).join('\n'); draft.file ??= back.file;
        composer.show(); composer.focus();
      })] : []));
      const last = messages.at(-1);
      if (last && last.id > newest) {
        if (drawn && !stick && last.userId !== me) jump.hidden = false;
        newest = last.id;
      }
      state.replaceChildren(...this.threadState(chat, conversation));
      composer.el.hidden = chat.access !== 'open' && chat.access !== 'first-message';
      composer.enable(sendable());
      if (stick) toBottom(); else if (first !== rows.firstElementChild) scroll.scrollTop = top + scroll.scrollHeight - before;
      drawn = true;
      seen();
    };
    const chat = new ChatThread(this.deps.api, me, render);
    this.thread = chat;
    this.poll = setInterval(() => { if (!this.deps.realtime.connected && !document.hidden) void chat.sync(); }, THREAD_POLL_MS);
    void chat.open(id).then(() => {
      if (this.thread !== chat) return;
      toBottom();
      // On a phone the keyboard would cover the messages before they are read.
      if (!composer.el.hidden && matchMedia('(pointer: fine)').matches) composer.focus();
    });
  }
  private threadState(chat: ChatThread, { peer }: Conversation): HTMLElement[] {
    const text = accessText(chat.access, peer.name), bars: HTMLElement[] = [];
    if (text) {
      const bar = h('div', 'jb-chat-bar', h('p', '', text));
      if (chat.access === 'must-accept') bar.append(button('Chấp nhận', () => void this.act(bar, () => chat.accept()), 'jb-social-accent'));
      if (chat.access === 'own-block') bar.append(button('Bỏ chặn', () => void this.act(bar, () => chat.unblock())));
      bars.push(bar);
    }
    if (chat.error) bars.push(h('div', 'jb-chat-bar is-error', h('p', '', errorText(chat.error)), button('Thử lại', () => void chat.sync())));
    return bars;
  }
  private bubble(message: Message, mine: boolean, resized: () => void): HTMLElement {
    const node = h('article', 'jb-bubble' + (mine ? ' is-mine' : ''), h('span', 'jb-sr', mine ? 'Bạn: ' : 'Người kia: '));
    if (message.body) node.append(this.messageText(message.body));
    for (const media of message.media) node.append(mediaView(this.deps.api, media, resized));
    node.append(h('small', '', message.at === null ? '' : sentAt(message.at), h('span', 'jb-bubble-mark')));
    return node;
  }
  private messageText(body: string): HTMLElement {
    return h('p', '', ...linkParts(body, location.origin).map(part => {
      if (part.type === 'text') return part.text;
      if (part.type === 'invite') return button(part.code.length > 6 ? 'Vào phòng' : `Vào phòng ${part.code}`, () => this.actions.joinRoom(part.code), 'jb-social-accent jb-invite');
      const link = h('a', '', part.text);
      link.href = part.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      return link;
    }));
  }
  private outgoing(message: Outgoing, chat: ChatThread, restore: (message: Outgoing) => void): HTMLElement {
    const node = h('article', 'jb-bubble is-mine is-' + message.state, message.body && h('p', '', message.body), message.file && h('p', '', '[Ảnh] ' + message.file.name));
    if (message.state !== 'failed') { node.append(h('small', '', message.state === 'sent' ? 'Đã gửi' : 'Đang gửi…')); return node; }
    const problem = h('small', '', 'Chưa gửi được. ' + message.error);
    problem.setAttribute('role', 'alert');
    node.append(problem, h('div', 'jb-person-actions', button('Gửi lại', () => void chat.retry(), 'jb-social-accent'),
      button('Sửa hoặc bỏ', () => { const back = chat.discard(); if (back) restore(back); })));
    return node;
  }
  private composer(draft: Draft, send: () => void) {
    const input = h('textarea'), submit = h('button', 'jb-social-accent jb-chat-send', 'Gửi'), picker = h('input', 'jb-sr'), attach = button('', () => picker.click(), 'jb-chat-attach');
    const preview = h('div', 'jb-chat-preview'), form = h('form', 'jb-chat-composer', preview, picker, attach, input, submit);
    input.rows = 1; input.maxLength = MESSAGE_MAX; input.placeholder = 'Viết tin nhắn…'; input.ariaLabel = 'Nội dung tin nhắn'; input.enterKeyHint = 'send';
    picker.type = 'file'; picker.accept = IMAGE_TYPES.join(); picker.tabIndex = -1; picker.ariaHidden = 'true';
    attach.append(symbol('picture')); attach.ariaLabel = 'Gửi ảnh'; attach.title = 'Gửi ảnh';
    let enabled = false, address = '';
    const refresh = () => { submit.disabled = !enabled || (!draft.body.trim() && !draft.file); };
    const show = () => {
      input.value = draft.body;
      if (address) URL.revokeObjectURL(address);
      address = draft.file ? URL.createObjectURL(draft.file) : '';
      preview.hidden = !draft.file; preview.replaceChildren();
      if (draft.file) {
        const image = h('img');
        image.src = address; image.alt = 'Ảnh sẽ gửi';
        preview.append(image, button('Bỏ ảnh', () => { draft.file = null; show(); input.focus(); }));
      }
      refresh();
    };
    input.oninput = () => { draft.body = input.value; refresh(); };
    input.onkeydown = event => {
      if (event.key !== 'Enter' || event.shiftKey || isComposing(event)) return;
      event.preventDefault();
      if (!submit.disabled) send();
    };
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = '';
      if (!file) return;
      if (!IMAGE_TYPES.includes(file.type)) { this.say('Chỉ gửi được ảnh JPG, PNG, WebP hoặc GIF.'); return; }
      if (file.size > IMAGE_MAX_BYTES) { this.say('Ảnh lớn hơn 5 MB. Hãy chọn ảnh nhỏ hơn.'); return; }
      this.say('');
      draft.file = file; show(); input.focus();
    };
    // Touching "Gửi" must not close the on-screen keyboard between messages.
    submit.onpointerdown = event => { if (document.activeElement === input) event.preventDefault(); };
    form.onsubmit = event => { event.preventDefault(); if (!submit.disabled) send(); };
    show();
    return { el: form, show, focus: () => input.focus({ preventScroll: true }), enable: (on: boolean) => { enabled = on; refresh(); } };
  }
}
