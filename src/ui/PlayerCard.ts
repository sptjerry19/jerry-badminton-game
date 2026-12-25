import { ROSTER } from '../player/CharacterCatalog';
import { button, copyText, h } from '../social/dom';
import { errorText, JbamError } from '../social/JbamClient';
import type { PlayerProfile } from '../social/PlayerProfile';
import type { PlayerChange } from '../social/SocialApi';

/** Limits of Jbam's API for a name in the game. */
const NAME_MIN = 3, NAME_MAX = 20, NAME = /^[\p{L}\p{M}\p{N}_-]+$/u;

/** The member's friend code with a button to copy it. `say` announces the result. */
export function friendCode(code: string, say: (text: string) => void): HTMLElement {
  // Two groups are easier to read aloud; the search accepts either form.
  const shown = code.slice(0, 4) + '-' + code.slice(4);
  return h('div', 'jb-friend-code', h('span', '', 'Mã của bạn'), h('strong', '', shown), button('Sao chép', () => {
    void copyText(shown).then(copied => say(copied ? 'Đã sao chép mã kết bạn.' : 'Trình duyệt không cho sao chép. Hãy đọc mã cho bạn của bạn.'));
  }));
}

/** The game profile in the account drawer: friend code, picture, name and online privacy. Changes are saved on Jbam at once. */
export class PlayerCard {
  readonly el = h('section', 'jb-account-card jb-player');
  private readonly name = h('input');
  private readonly error = h('span', 'jb-field-error');
  private readonly faces = new Map(ROSTER.map(({ id, label, avatar }) => {
    const picture = h('img'), face = button('', () => void this.save({ character: id }, `Đã đổi ảnh đại diện thành ${label}.`), 'jb-player-face');
    picture.src = avatar; picture.alt = '';
    face.append(picture, label);
    return [id, face] as const;
  }));
  private readonly hide = h('input');
  /** What the name field showed last, to tell typed text from saved text. */
  private shownName = '';
  private saving = false;
  private code = '';

  constructor(private readonly profile: PlayerProfile, private readonly say: (text: string) => void) {
    this.el.ariaLabel = 'Hồ sơ trong game';
    const { name, error, hide } = this;
    Object.assign(name, { type: 'text', name: 'username', autocomplete: 'off', spellcheck: false, maxLength: NAME_MAX });
    error.id = 'jb-player-name'; name.setAttribute('aria-describedby', error.id);
    name.oninput = () => this.reject('');
    hide.type = 'checkbox';
    hide.onchange = () => void this.save({ hidePresence: hide.checked }, hide.checked ? 'Bạn bè sẽ thấy bạn offline.' : 'Bạn bè thấy được khi bạn online.');
    this.refresh();
  }
  /** Follow the loaded profile. Text being typed stays. */
  refresh(): void {
    const { current, failed } = this.profile;
    if (!current) {
      this.code = '';
      this.el.replaceChildren(...(failed ? [h('p', '', 'Chưa tải được hồ sơ trong game.'), button('Thử lại', () => void this.profile.load())] : [h('p', 'jb-social-busy', 'Đang tải hồ sơ…')]));
      return;
    }
    if (this.code !== current.friendCode) { this.code = current.friendCode; this.build(); }
    if (this.name.value === this.shownName) this.name.value = current.username ?? '';
    this.shownName = current.username ?? '';
    this.name.placeholder = current.jbamName;
    for (const [id, face] of this.faces) face.ariaPressed = String(id === current.character);
    if (!this.saving) this.hide.checked = current.hidePresence;
  }
  private build(): void {
    const faces = h('div', 'jb-player-faces', ...this.faces.values()), form = h('form', 'jb-player-name', this.name, h('button', 'jb-social-accent', 'Lưu tên'));
    faces.setAttribute('role', 'group'); faces.ariaLabel = 'Ảnh đại diện'; this.name.ariaLabel = 'Tên trong game';
    form.noValidate = true;
    form.onsubmit = event => { event.preventDefault(); void this.rename(); };
    this.el.replaceChildren(friendCode(this.code, this.say), h('span', '', 'Ảnh đại diện'), faces,
      h('span', '', 'Tên trong game'), form, this.error, h('p', '', `${NAME_MIN}–${NAME_MAX} chữ, số, gạch ngang hoặc gạch dưới. Mỗi tên chỉ một người dùng.`),
      h('label', 'jb-player-hide', this.hide, h('span', '', 'Ẩn trạng thái online với bạn bè')));
  }
  private async rename(): Promise<void> {
    const username = this.name.value.trim(), { length } = [...username];
    if (username === this.shownName && username) { this.say('Đây đang là tên của bạn.'); return; }
    if (length < NAME_MIN || length > NAME_MAX) { this.reject(`Tên cần từ ${NAME_MIN} đến ${NAME_MAX} ký tự.`); return; }
    if (!NAME.test(username)) { this.reject('Tên chỉ có chữ, số, gạch ngang và gạch dưới, không có dấu cách.'); return; }
    await this.save({ username }, `Tên của bạn trong game là ${username}.`, error =>
      this.reject(error instanceof JbamError && error.kind === 'conflict' ? `Tên ${username} đã có người dùng. Hãy chọn tên khác.` : errorText(error)));
  }
  private reject(text: string): void {
    this.error.textContent = text;
    if (!text) { this.name.removeAttribute('aria-invalid'); return; }
    this.name.setAttribute('aria-invalid', 'true'); this.name.focus();
  }
  /** Buttons stay enabled so that the keyboard focus is not lost; a second press waits for the first. */
  private async save(change: PlayerChange, done: string, explain = (error: unknown) => this.say(errorText(error))): Promise<void> {
    if (this.saving) { this.refresh(); return; }
    this.saving = true; this.el.ariaBusy = 'true'; this.say('');
    try {
      await this.profile.save(change);
      if (change.username) this.name.value = this.shownName;
      this.say(done);
    } catch (error) { explain(error); }
    this.saving = false; this.el.ariaBusy = null;
    this.refresh();
  }
}
