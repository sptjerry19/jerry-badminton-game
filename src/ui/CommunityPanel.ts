import { ChatThread, type Outgoing } from '../social/ChatThread';
import { avatar, button, Drawer, h, isComposing, symbol } from '../social/dom';
import { errorText, JbamError } from '../social/JbamClient';
import type { JbamRealtime, RealtimeEvent } from '../social/JbamRealtime';
import type { JbamSession } from '../social/JbamSession';
import { linkParts } from '../social/links';
import { mediaView } from '../social/MediaView';
import { IMAGE_MAX_BYTES, IMAGE_TYPES, MESSAGE_MAX, type Conversation, type Friendship, type Message, type Page, type Person, type RelationshipAction, type SocialApi } from '../social/SocialApi';
import './community.css';

export type CommunityKind = 'friends' | 'messages';
export interface CommunityDeps { session: JbamSession; api: SocialApi; realtime: JbamRealtime }
export interface CommunityActions {
  /** Show the sign-in form. */
  signIn(): void;
  /** The member pressed "Vào phòng" on an invite. */
  joinRoom(code: string): void;
  /** Make or reuse a private room for a friend and return its code; null when cancelled. Without it "Mời đấu" is hidden. */
  roomFor?(friend: Person): Promise<string | null>;
  /** The drawer was closed by the member. */
  closed?(): void;
}
type FriendsTab = 'friends' | 'requests' | 'find';
type MessagesTab = 'all' | 'unread';
interface Draft { body: string; file: File | null }

const SEARCH_DELAY_MS = 400, THREAD_POLL_MS = 5000, NEAR_BOTTOM_PX = 60;
const clock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dayClock = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const sentAt = (at: number) => (new Date(at).toDateString() === new Date().toDateString() ? clock : dayClock).format(at);

/** Friends and messages of the signed-in Jbam member, in the lobby drawer. */
export class CommunityPanel extends Drawer {
  private kind: CommunityKind = 'friends';
  private friendsTab: FriendsTab = 'friends';
  private messagesTab: MessagesTab = 'all';
  private userId: number | null = null;
  /** Changes with every view, so late answers for an earlier one are dropped. */
  private turn = 0;
  private reload?: () => void;
  private failed = false;
  private thread?: ChatThread;
  private readonly relations = new Map<number, Friendship>();
  private readonly drafts = new Map<number, Draft>();
  private conversations: Conversation[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private poll?: ReturnType<typeof setInterval>;
  private readonly cleanup: (() => void)[] = [];

  constructor(parent: HTMLElement, private readonly deps: CommunityDeps, private readonly actions: CommunityActions) {
    super(() => actions.closed?.());
    parent.append(this.el);
    this.userId = deps.session.user?.id ?? null;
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
    this.relations.clear(); this.drafts.clear(); this.conversations = [];
    this.leaveView();
    if (this.isOpen) this.root();
  }
  private event(event: RealtimeEvent): void {
    if (!this.isOpen || this.userId === null) return;
    if (this.thread) { this.thread.event(event); return; }
    const mine = this.kind === 'friends' ? event.type === 'NotificationChanged' && this.friendsTab !== 'find' && !this.body.querySelector('.is-confirming')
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
    this.thread = undefined; this.reload = undefined; this.failed = false;
  }
  /** Start a view. False when nobody is signed in; then the sign-in prompt is shown instead. */
  private begin(title: string): boolean {
    this.leaveView();
    this.setTitle(title); this.say('');
    this.back.hidden = true;
    this.body.className = 'jb-social-body jb-community';
    if (this.userId !== null) return true;
    const waiting = this.deps.session.state.status === 'checking', friends = this.kind === 'friends';
    this.body.replaceChildren(waiting ? this.busy() : this.empty(friends ? 'users' : 'chat', friends ? 'Chơi cùng bạn bè' : 'Trò chuyện với bạn bè',
      'Đăng nhập bằng tài khoản Jbam để ' + (friends ? 'xem bạn bè và rủ nhau ra sân.' : 'nhắn tin. Tin nhắn ở đây và trên Jbam là một.'),
      button('Đăng nhập Jbam', () => this.actions.signIn(), 'jb-primary')));
    return false;
  }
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
  /** Load pages of people into `box`, with loading, empty, error and "more" states. */
  private people(box: HTMLElement, load: (page: number) => Promise<Page<Person>>, row: (person: Person) => HTMLElement, empty: () => HTMLElement, loaded?: (all: Person[], more: boolean) => void): void {
    const found = new Map<number, Person>();
    let page = 0, version = 0;
    const next = async (reset: boolean, trigger?: HTMLButtonElement) => {
      const turn = this.turn, current = ++version, wanted = reset ? 1 : page + 1;
      if (trigger) trigger.disabled = true;
      if (!found.size) this.swap(box, this.busy());
      try {
        const answer = await load(wanted);
        if (turn !== this.turn || current !== version || !box.isConnected) return;
        if (reset) found.clear();
        page = wanted; this.failed = false;
        for (const person of answer.items) if (person.id !== this.userId) found.set(person.id, person);
        const all = [...found.values()], more = button('Xem thêm', () => void next(false, more), 'jb-social-more');
        loaded?.(all, answer.more);
        this.swap(box, ...(all.length || answer.more ? [h('div', 'jb-social-list', ...all.map(row))] : [empty()]), ...(answer.more ? [more] : []));
      } catch (error) {
        if (turn !== this.turn || current !== version) return;
        this.failed = true;
        if (trigger) { trigger.disabled = false; this.say(errorText(error)); } else this.swap(box, this.problem(error, () => void next(true)));
      }
    };
    this.reload = () => void next(true);
    void next(true);
  }
  /** Run one action of a row with its buttons off. Errors are announced in the drawer. */
  private async act(row: HTMLElement, work: () => Promise<void>, explain: (error: unknown) => string = errorText): Promise<void> {
    const turn = this.turn, buttons = [...row.querySelectorAll('button')], focused = row.contains(document.activeElement);
    // Move the focus first: a disabled button would drop it to the page behind.
    if (focused) this.focusTitle();
    for (const node of buttons) node.disabled = true;
    this.say('');
    try { await work(); } catch (error) { if (turn === this.turn) this.say(explain(error)); }
    for (const node of buttons) node.disabled = false;
  }

  // --- Friends ---
  private showFriends(): void {
    if (!this.begin('Bạn bè')) return;
    const { api } = this.deps, me = this.userId!, tab = this.friendsTab, turn = this.turn, box = h('div', 'jb-social-results');
    const tabs = this.tabs([['friends', 'Bạn bè'], ['requests', 'Lời mời'], ['find', 'Tìm bạn']] as const, tab, id => { this.friendsTab = id; this.showFriends(); });
    const invited = tabs.querySelector('[data-tab=requests]')!;
    const countRequests = (all: Person[], more: boolean) => {
      for (const person of all) this.relations.set(person.id, 'received');
      invited.textContent = all.length ? `Lời mời (${all.length}${more ? '+' : ''})` : 'Lời mời';
    };
    const row = (person: Person) => this.personRow(person);
    if (tab === 'requests') {
      this.body.replaceChildren(tabs, box);
      this.people(box, page => api.requests(me, page), row, () => this.empty('users', 'Chưa có lời mời kết bạn', 'Khi có người mời, bạn sẽ thấy ở đây.'), countRequests);
      return;
    }
    api.requests(me).then(({ items, more }) => { if (turn === this.turn) countRequests(items, more); }, () => {});
    if (tab === 'find') {
      const hint = () => this.empty('users', 'Tìm bạn trên Jbam', 'Nhập tên hoặc username của người bạn muốn kết bạn.');
      this.body.replaceChildren(tabs, this.searchBox('Tên hoặc username', text => {
        this.reload = undefined; this.failed = false; this.say('');
        if (text) this.people(box, page => api.search(text, page), row, () => this.empty('users', 'Không tìm thấy ai', 'Thử tên khác hoặc kiểm tra lại username.'));
        else box.replaceChildren(hint());
      }, SEARCH_DELAY_MS), box);
      box.append(hint());
      return;
    }
    let search = '';
    const load = () => this.people(box, page => api.friends(me, page, search), row, () => search ? this.empty('users', 'Không có bạn nào tên này', 'Vào "Tìm bạn" để tìm thành viên khác.')
      : this.empty('users', 'Chưa có bạn bè', 'Tìm bạn trên Jbam để nhắn tin và rủ nhau đấu.', button('Tìm bạn', () => { this.friendsTab = 'find'; this.showFriends(); })),
      all => { for (const person of all) this.relations.set(person.id, 'friends'); });
    this.body.replaceChildren(tabs, this.searchBox('Tìm trong bạn bè', text => { search = text; load(); }, SEARCH_DELAY_MS), box);
    load();
  }
  /** A person with the actions that fit the friendship. It redraws itself after each change. */
  private personRow(person: Person): HTMLElement {
    const row = h('div', 'jb-person');
    row.dataset.key = String(person.id);
    const name = h('strong', 'jb-person-name', person.name);
    name.title = person.name;
    const relate = (action: RelationshipAction, done: string) => this.act(row, async () => {
      const relation = await this.deps.api.relate(person.id, action);
      this.relations.set(person.id, relation);
      if (!row.isConnected) return;
      this.say(done);
      if (this.friendsTab === 'find') draw(); else this.reload?.();
    });
    const message = button('Nhắn tin', () => void this.openConversation(person));
    const draw = (note = ''): void => {
      const relation = this.relations.get(person.id) ?? 'none', actions: HTMLElement[] = [];
      let corner: HTMLElement | null = null;
      row.classList.remove('is-confirming');
      if (relation === 'friends') {
        actions.push(message);
        if (this.actions.roomFor) actions.push(button('Mời đấu', () => void this.invite(person, row), 'jb-social-accent'));
        corner = button('×', () => {
          row.classList.add('is-confirming');
          const keep = button('Không', () => { draw(); row.querySelector('button')?.focus(); });
          row.replaceChildren(h('p', 'jb-person-question', `Hủy kết bạn với ${person.name}?`),
            h('div', 'jb-person-actions', button('Hủy kết bạn', () => void relate('unfriend', `Đã hủy kết bạn với ${person.name}.`), 'jb-social-danger'), keep));
          keep.focus();
        }, 'jb-person-remove');
        corner.ariaLabel = `Hủy kết bạn với ${person.name}`; corner.title = 'Hủy kết bạn';
      } else if (relation === 'received') {
        actions.push(button('Đồng ý', () => void relate('accept', `Bạn và ${person.name} đã là bạn bè.`), 'jb-social-accent'), button('Từ chối', () => void relate('reject', `Đã từ chối lời mời của ${person.name}.`)));
      } else if (relation === 'sent') {
        note = 'Đã gửi lời mời';
        actions.push(message, button('Thu hồi', () => void relate('cancel', `Đã thu hồi lời mời gửi ${person.name}.`)));
      } else actions.push(button('Kết bạn', () => void relate('request', `Đã gửi lời mời kết bạn tới ${person.name}.`), 'jb-social-accent'), message);
      row.replaceChildren(avatar(person.name, person.avatar), h('div', 'jb-person-text', name, note && h('small', '', note)), ...(corner ? [corner] : []), h('div', 'jb-person-actions', ...actions));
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
    const tabs = this.tabs([['all', 'Tất cả'], ['unread', 'Chưa đọc']] as const, this.messagesTab, id => {
      this.messagesTab = id;
      for (const tab of tabs.querySelectorAll('button')) tab.ariaPressed = String(tab.dataset.tab === id);
      if (ready) draw();
    });
    this.body.replaceChildren(tabs, search, box);
    this.reload = () => void load(1);
    if (ready) draw();
    void load(1);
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
    const texts = {
      open: '', 'first-message': `${peer.name} chưa chấp nhận trò chuyện. Bạn gửi được một tin; muốn nhắn tiếp phải chờ ${peer.name} chấp nhận.`,
      waiting: `Yêu cầu nhắn tin đã gửi. Bạn nhắn tiếp được khi ${peer.name} chấp nhận.`,
      'must-accept': `${peer.name} muốn nhắn tin với bạn. Chấp nhận để trả lời.`,
      blocked: 'Không thể gửi tin vì một trong hai người đã chặn người kia.',
    } as const, text = texts[chat.access], bars: HTMLElement[] = [];
    if (text) {
      const bar = h('div', 'jb-chat-bar', h('p', '', text));
      if (chat.access === 'must-accept') bar.append(button('Chấp nhận', () => void this.act(bar, () => chat.accept()), 'jb-social-accent'));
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
