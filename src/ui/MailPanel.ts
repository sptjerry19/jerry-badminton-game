import './reward.css';
import { gameErrorCode, gameErrorText } from '../online/gameApi';
import type { MailPage, MailRow } from '../rewards/RewardApi';
import { claimedText, hadText, REWARD_ERRORS, rewardText, timeText } from '../rewards/texts';
import { button, h } from '../social/dom';
import type { HubContext } from './hubSections';

/** "Hộp thư": mail from the system, with its gifts. Opening one marks it read. */
export async function mount(host: HTMLElement, { api, say }: HubContext): Promise<void> {
  const list = h('ul', 'jb-reward-list jb-mail-list'), note = h('p', 'jb-reward-note'), more = button('Xem thư cũ hơn', () => void older());
  let last = 0, unread = 0, busy = false;
  const count = (n: number) => { unread = n; note.textContent = (n ? n + ' thư chưa đọc. ' : '') + 'Thư hết hạn sẽ mất cùng quà chưa nhận.'; };
  const add = (page: MailPage) => {
    list.append(...page.mails.map(row)); last = page.mails.at(-1)?.id ?? last; more.hidden = !page.more; count(page.unread);
    if (!list.childElementCount) list.replaceWith(h('p', 'jb-reward-note', 'Bạn chưa có thư nào.'));
  };
  const older = async () => {
    if (busy) return;
    busy = true;
    const from = list.childElementCount;
    try { add(await api.get<MailPage>('/mail', { before: last })); list.children[from]?.querySelector('summary')?.focus(); } catch (error) { say(gameErrorText(error, REWARD_ERRORS), true); }
    busy = false;
  };
  const row = (mail: MailRow): HTMLElement => {
    const gift = rewardText(mail), title = h('summary', '', h('strong', '', mail.title), gift && h('span', 'jb-reward-gift', gift)), mark = h('em'), had = h('p', 'jb-reward-note', hadText(mail.item));
    const box = h('details', '', title, h('p', '', mail.text), h('p', 'jb-reward-note', `Gửi ${timeText(mail.sentAt)} · Hết hạn ${timeText(mail.until)}`), had), node = h('li', '', box);
    const show = () => {
      node.classList.toggle('is-new', !mail.read); had.hidden = !mail.had;
      mark.className = mail.claimed ? 'is-done' : ''; mark.textContent = mail.claimed ? '✓ Đã nhận' : mail.read ? '' : 'Mới';
    };
    const done = () => { mail.claimed = true; claim.remove(); show(); title.focus({ preventScroll: true }); };
    const claim = button('Nhận quà', () => {
      if (busy) return;
      busy = true;
      api.post<MailPage>(`/mail/${mail.id}/claim`).then(page => { mail.had = page.mails[0].had; done(); count(page.unread); say(claimedText(mail)); }, error => {
        say(gameErrorText(error, REWARD_ERRORS), true);
        // Taken on another device.
        if (gameErrorCode(error) === 'claimed') done();
      }).finally(() => { busy = false; });
    }, 'jb-primary');
    title.append(mark); if (gift && !mail.claimed) box.append(claim);
    box.ontoggle = () => {
      if (!box.open || mail.read) return;
      mail.read = true; show(); count(Math.max(0, unread - 1));
      // Not marked is not worth a message: it is new again next time.
      api.put<MailPage>(`/mail/${mail.id}/read`).then(page => count(page.unread), () => {});
    };
    show();
    return node;
  };
  const first = await api.get<MailPage>('/mail');
  host.append(h('h2', '', 'Hộp thư'), note, list, more);
  add(first);
}
