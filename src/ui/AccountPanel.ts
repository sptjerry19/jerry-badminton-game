import { avatar, button, Drawer, h } from '../social/dom';
import { errorText, JbamError } from '../social/JbamClient';
import type { JbamSession } from '../social/JbamSession';
import type { PlayerProfile } from '../social/PlayerProfile';
import type { GuestPreview, ProgressSync, SyncStatus } from '../social/ProgressSync';
import { lessonName } from '../training/Lessons';
import { wardrobeItems } from '../wardrobe/WardrobeCatalog';
import { PlayerCard } from './PlayerCard';
import './community.css';

export interface AccountDeps { session: JbamSession; sync: ProgressSync; player: PlayerProfile }
export interface AccountActions {
  /** Open the profile kept on this device: appearance, settings and match history. */
  localProfile?(): void;
  /** The drawer was closed by the player. */
  closed?(): void;
}
type Mode = 'login' | 'register';
const FORGOT_URL = '/forgot-password', PASSWORD_MIN = 8;
/** Longest wait for unsaved progress before signing out. */
const SAVE_WAIT_MS = 3000;
const SYNC_TEXT: Record<SyncStatus, string> = {
  off: '', syncing: 'Đang đồng bộ tiến trình…', pending: 'Đang đồng bộ tiến trình…', saved: 'Tiến trình đã lưu vào tài khoản.',
  error: 'Chưa lưu được lên tài khoản. Tiến trình vẫn ở trên máy này và sẽ tự gửi lại.',
  outdated: 'Tài khoản đang dùng bản game mới hơn. Hãy tải lại trang để đồng bộ.',
};

/** The parts of a guest's progress, a line each. */
const previewLines = ({ lessons, items, matches }: GuestPreview): string[] => [
  ...lessons.map(([id, stars]) => `${lessonName(Number(id))}: ${stars} sao`), ...items.map(id => wardrobeItems.find(item => item.id === id)?.name ?? 'Một món đồ'),
  ...(matches ? [`${matches} trận gần đây`] : [])];

/** Sign in, register or sign out of the Jbam account the game shares with the web, and the member's game profile. */
export class AccountPanel extends Drawer {
  private mode: Mode = 'login';
  private leaving = false;
  private userId: number | null | undefined;
  /** Kept while the drawer is open, so news about the session does not touch a name being typed. */
  private card?: PlayerCard;
  private readonly head = h('div', 'jb-account-part');
  private readonly foot = h('div', 'jb-account-part');
  private readonly cleanup: (() => void)[] = [];

  constructor(parent: HTMLElement, private readonly deps: AccountDeps, private readonly actions: AccountActions = {}) {
    super(() => actions.closed?.());
    parent.append(this.el);
    this.cleanup.push(deps.session.subscribe(() => this.refresh()), ...[deps.sync, deps.player].map(source => source.subscribe(() => { if (deps.session.user) this.refresh(); })));
  }
  /** Show the account, or the sign-in form for guests. */
  open(mode: Mode = 'login'): void {
    this.mode = mode; this.leaving = false; this.userId = undefined;
    this.say('');
    this.reveal();
    this.refresh();
    // Another device may have changed the profile.
    void this.deps.player.load();
  }
  toggle(): void { if (this.isOpen) this.close(); else this.open(); }
  override dispose(): void { for (const stop of this.cleanup) stop(); super.dispose(); }
  /** Forget typed passwords. */
  protected override closed(): void { this.card = undefined; this.body.replaceChildren(); }

  private refresh(): void {
    if (!this.isOpen) return;
    const { status, user } = this.deps.session.state, id = user?.id ?? null;
    // A half-filled form must survive unrelated session news.
    if (status === 'signed-out' && this.userId === null) return;
    const focused = this.body.contains(document.activeElement);
    if (id !== this.userId) { this.leaving = false; this.card = undefined; }
    this.userId = status === 'checking' ? undefined : id;
    this.body.className = 'jb-social-body jb-account-body';
    if (user) { this.mode = 'login'; this.showAccount(); } else if (status === 'checking') this.body.replaceChildren(h('p', 'jb-social-busy', 'Đang tải…')); else this.showForm();
    if (focused && !this.body.contains(document.activeElement)) this.el.querySelector('h2')!.focus({ preventScroll: true });
  }
  private showAccount(): void {
    const { session, sync, player: { current } } = this.deps, user = session.user!, { name, avatar: picture } = current ?? user;
    this.setTitle('Tài khoản Jbam');
    const card = this.card ??= new PlayerCard(this.deps.player, text => this.say(text));
    const sections: HTMLElement[] = [h('div', 'jb-account-who', avatar(name, picture), h('div', 'jb-person-text', h('strong', 'jb-person-name', name),
      current && h('small', 'jb-account-level', `Cấp ${current.level} · ${current.xp.toLocaleString('vi-VN')} XP`), h('small', '', user.email)))];
    const saved = SYNC_TEXT[sync.status];
    if (saved) sections.push(h('p', 'jb-account-sync', saved));
    if (sync.guestOffer) sections.push(this.guestOffer());
    this.head.replaceChildren(...sections);
    if (this.leaving) this.foot.replaceChildren(h('div', 'jb-account-card', h('p', '', 'Đăng xuất ở đây cũng đăng xuất khỏi Jbam trên trình duyệt này.'), h('div', 'jb-person-actions',
      button('Đăng xuất', () => void this.logout(), 'jb-social-danger'), button('Ở lại', () => { this.leaving = false; this.refresh(); }))));
    else this.foot.replaceChildren(h('div', 'jb-account-actions', ...(this.actions.localProfile ? [button('Hồ sơ và diện mạo', () => this.actions.localProfile!())] : []),
      button('Đăng xuất', () => { this.leaving = true; this.refresh(); })));
    card.refresh();
    if (card.el.parentElement !== this.body) this.body.replaceChildren(this.head, card.el, this.foot);
  }
  private guestOffer(): HTMLElement {
    const { sync } = this.deps, card = h('div', 'jb-account-card', h('strong', '', 'Chép tiến trình khách vào tài khoản?'),
      h('p', '', 'Hồ sơ khách trên máy này có:'), h('ul', '', ...previewLines(sync.guestPreview!).map(line => h('li', '', line))),
      h('p', '', 'Chỉ chép nếu đó là của bạn. Bài nào đã có thì giữ kết quả tốt hơn, đồ chỉ đổi nếu tài khoản chưa chọn bộ nào. Xu và món đã mua của khách không chép sang. Hồ sơ khách vẫn được giữ.'));
    const answer = async (accept: boolean) => {
      for (const node of card.querySelectorAll('button')) node.disabled = true;
      await sync.answerGuestOffer(accept);
      this.say(!accept ? '' : sync.status === 'saved' ? 'Đã chép tiến trình khách vào tài khoản.' : 'Đã chép trên máy này. Sẽ tự gửi lên tài khoản khi nối lại được.');
      this.refresh();
    };
    card.append(h('div', 'jb-person-actions', button('Chép vào tài khoản', () => void answer(true), 'jb-social-accent'), button('Không, bỏ qua', () => void answer(false))));
    return card;
  }
  private async logout(): Promise<void> {
    const { session, sync } = this.deps, user = this.userId;
    for (const node of this.body.querySelectorAll('button')) node.disabled = true;
    this.say('Đang đăng xuất…');
    await Promise.race([sync.flush(), new Promise(done => setTimeout(done, SAVE_WAIT_MS))]);
    // Another tab may have changed the account during the wait.
    if ((session.user?.id ?? null) !== user) { this.say(''); this.refresh(); return; }
    const done = session.logout();
    this.say('Đã đăng xuất.');
    await done;
  }

  private showForm(): void {
    const { session } = this.deps, joining = this.mode === 'register', form = h('form', 'jb-account-form'), problem = h('p', 'jb-form-error');
    this.setTitle(joining ? 'Tạo tài khoản Jbam' : 'Đăng nhập Jbam');
    problem.setAttribute('role', 'alert');
    const tabs = h('div', 'jb-community-tabs', ...([['login', 'Đăng nhập'], ['register', 'Đăng ký']] as const).map(([id, label]) => {
      const tab = button(label, () => { this.mode = id; this.say(''); this.showForm(); this.body.querySelectorAll<HTMLElement>('.jb-community-tabs button')[id === 'login' ? 0 : 1]!.focus({ preventScroll: true }); });
      tab.ariaPressed = String(id === this.mode);
      return tab;
    }));
    tabs.setAttribute('role', 'group');
    const inputs = new Map<string, HTMLInputElement>(), errors = new Map<string, HTMLElement>();
    const field = (name: string, label: string, type: string, autocomplete: string, limits: Partial<HTMLInputElement> = {}) => {
      const input = h('input'), error = h('span', 'jb-field-error');
      Object.assign(input, { name, type, required: true, ...limits });
      input.setAttribute('autocomplete', autocomplete);
      error.id = 'jb-account-' + name; input.setAttribute('aria-describedby', error.id);
      input.oninput = () => { error.textContent = ''; input.removeAttribute('aria-invalid'); };
      // Bring the field above the on-screen keyboard.
      input.onfocus = () => { setTimeout(() => input.scrollIntoView({ block: 'nearest' }), 300); };
      inputs.set(name, input); errors.set(name, error);
      return h('label', '', h('span', '', label), input, error);
    };
    const email = field('email', 'Email', 'email', 'username', { maxLength: 255 });
    const password = field('password', 'Mật khẩu', 'password', joining ? 'new-password' : 'current-password', joining ? { minLength: PASSWORD_MIN } : {});
    const submit = h('button', 'jb-primary', joining ? 'Tạo tài khoản' : 'Đăng nhập');
    form.append(...(joining ? [field('name', 'Họ tên', 'text', 'name', { maxLength: 255 }), email, field('phone', 'Điện thoại (không bắt buộc)', 'tel', 'tel', { maxLength: 30, required: false }), password,
      field('password_confirmation', 'Nhập lại mật khẩu', 'password', 'new-password')] : [email, password]), problem, submit);
    if (!joining) {
      const forgot = h('a', 'jb-account-link', 'Quên mật khẩu?');
      forgot.href = FORGOT_URL; forgot.target = '_blank'; forgot.rel = 'noopener';
      form.append(forgot);
    }
    const value = (name: string) => inputs.get(name)?.value ?? '';
    const reject = (name: string, text: string) => { errors.get(name)!.textContent = text; inputs.get(name)!.setAttribute('aria-invalid', 'true'); };
    form.noValidate = true;
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      problem.textContent = '';
      for (const [name, input] of inputs) {
        if (input.required && !input.value.trim()) reject(name, 'Hãy điền mục này.');
        else if (name === 'email' && !input.validity.valid) reject(name, 'Email chưa đúng.');
        else if (joining && name === 'password' && input.value.length < PASSWORD_MIN) reject(name, `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`);
        else if (name === 'password_confirmation' && input.value !== value('password')) reject(name, 'Hai mật khẩu chưa giống nhau.');
      }
      const wrong = [...inputs.values()].find(input => input.getAttribute('aria-invalid') === 'true');
      if (wrong) { wrong.focus(); return; }
      submit.disabled = true; submit.textContent = 'Đang gửi…';
      try {
        if (joining) await session.register({ name: value('name').trim(), email: value('email').trim(), phone: value('phone').trim(), password: value('password'), password_confirmation: value('password_confirmation') });
        else await session.login(value('email'), value('password'));
        this.say(joining ? 'Đã tạo tài khoản và đăng nhập.' : 'Đã đăng nhập.');
      } catch (error) {
        if (error instanceof JbamError && error.kind === 'auth') problem.textContent = 'Email hoặc mật khẩu không đúng.';
        else if (error instanceof JbamError && Object.keys(error.errors).some(name => errors.has(name)))
          for (const [name, texts] of Object.entries(error.errors)) if (errors.has(name)) reject(name, texts[0] ?? '');
          else problem.textContent = texts[0] ?? '';
        else problem.textContent = errorText(error);
        ([...inputs.values()].find(input => input.getAttribute('aria-invalid') === 'true') ?? inputs.get('password'))?.focus();
      } finally { submit.disabled = false; submit.textContent = joining ? 'Tạo tài khoản' : 'Đăng nhập'; }
    };
    const guest = this.actions.localProfile ? [button('Hồ sơ khách trên máy này', () => this.actions.localProfile!())] : [];
    this.body.replaceChildren(tabs, h('p', 'jb-account-note', 'Dùng chung tài khoản với web Jbam. Không đăng nhập vẫn chơi được.'), form, ...guest);
  }
}
