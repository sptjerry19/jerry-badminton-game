import './reward.css';
import { gameErrorText } from '../online/gameApi';
import type { EventList, GameEvent, QuestEntry, QuestList } from '../rewards/RewardApi';
import { eventState, leftText, nextChange, REWARD_ERRORS, rewardText, ServerClock, timeText } from '../rewards/texts';
import { button, h } from '../social/dom';
import type { HubContext, Mounted } from './hubSections';

const PERIODS = [['day', 'Hằng ngày'], ['week', 'Hằng tuần']] as const;

/** "Nhiệm vụ": daily and weekly quests with their rewards, and the calendar of events; that one on top with the param `first: 'events'`. */
export async function mount(host: HTMLElement, { api, say, params }: HubContext): Promise<Mounted> {
  const clock = new ServerClock();
  let quests: QuestEntry[] = [], events: EventList['events'] = [], busy = false, gone = false, change = Infinity;
  /** Texts that change by themselves while time passes. */
  let running: (() => void)[] = [];
  const take = (answer: Partial<QuestList & EventList> & { now: number }) => { quests = answer.quests ?? quests; events = answer.events ?? events; clock.set(answer.now); };
  const load = async () => { const [q, e] = await Promise.all([api.get<QuestList>('/quests'), api.get<EventList>('/events')]); take(q); take(e); };

  /** Send a change and show what became of it. What was refused was decided on an old picture, so that one goes too. */
  const act = async (work: () => Promise<Partial<QuestList & EventList> & { now: number }>, text: string) => {
    if (busy) return;
    busy = true;
    try { take(await work()); if (!gone) say(text); } catch (error) {
      if (!gone) say(gameErrorText(error, REWARD_ERRORS), true);
      try { await load(); } catch { /* The old picture stays, with its buttons. */ }
    }
    busy = false;
    if (!gone) paint();
  };
  const reload = async () => {
    if (busy) return;
    busy = true;
    // Without an answer the next try is a while away, not every second.
    try { await load(); if (!gone) paint(); } catch { change = clock.now() + 15_000; }
    busy = false;
  };
  /** A line that is written again each second. */
  const line = (text: () => string) => { const node = h('p', 'jb-reward-note', text()); running.push(() => { const now = text(); if (node.textContent !== now) node.textContent = now; }); return node; };

  const quest = (q: QuestEntry, before = false) => {
    const bar = h('progress'), row = h('li', '', h('strong', '', q.title), h('span', 'jb-reward-gift', rewardText(q)), h('small', '', `${q.count}/${q.target}`), bar,
      before && line(() => `Của ${q.every === 'day' ? 'hôm qua' : 'tuần trước'} · nhận trước ${timeText(q.claimUntil)} (còn ${leftText(q.claimUntil - clock.now())})`),
      q.state === 'ready' ? button('Nhận', () => void act(() => api.post<QuestList>(`/quests/${q.id}/claims`, { period: q.period }), `Đã nhận ${rewardText(q)}.`), 'jb-primary')
        : h('em', q.state === 'claimed' ? 'is-done' : '', q.state === 'claimed' ? '✓ Đã nhận' : 'Chưa xong'));
    bar.max = q.target; bar.value = q.count; bar.ariaLabel = q.title;
    row.dataset.key = q.id + ' ' + q.period;
    return row;
  };
  const event = (e: GameEvent & { joined: boolean }) => {
    const state = eventState(e, clock.now()), row = h('li', '', h('strong', '', e.title), e.coins > 0 && h('span', 'jb-reward-gift', rewardText({ ...e, xp: 0 })),
      h('p', 'jb-reward-note', e.text), h('p', 'jb-reward-note', `Từ ${timeText(e.starts)} đến ${timeText(e.ends)}`),
      state !== 'over' && line(() => state === 'soon' ? `Mở sau ${leftText(e.starts - clock.now())}` : `Còn ${leftText(e.ends - clock.now())}`),
      e.joined ? h('em', 'is-done', '✓ Đã tham gia') : state === 'open' ? button('Tham gia', () => void act(() => api.post<EventList>(`/events/${e.id}/entry`), `Bạn đã tham gia ${e.title}.`), 'jb-primary') : h('em', '', state === 'soon' ? 'Chưa mở' : 'Đã kết thúc'));
    row.dataset.key = e.id;
    return row;
  };
  const paint = () => {
    const held = document.activeElement, key = host.contains(held) ? held!.closest('li')?.dataset.key : undefined, now = clock.now();
    running = [];
    const old = quests.filter(q => q.ends <= now && q.claimUntil > now && q.state === 'ready');
    const calendar = [h('h2', '', 'Sự kiện'), events.length ? h('ul', 'jb-reward-list', ...events.map(event)) : h('p', 'jb-reward-note', 'Chưa có sự kiện nào sắp tới.')], eventsFirst = params.first === 'events';
    host.replaceChildren(
      ...eventsFirst ? calendar : [],
      ...old.length ? [h('h2', '', 'Còn nhận được'), h('ul', 'jb-reward-list', ...old.map(q => quest(q, true)))] : [],
      ...PERIODS.flatMap(([every, title]) => {
        const list = quests.filter(q => q.every === every && q.ends > now), ends = list[0]?.ends;
        return ends ? [h('h2', '', title), line(() => `Làm mới lúc ${timeText(ends)}, còn ${leftText(ends - clock.now())}`), h('ul', 'jb-reward-list', ...list.map(q => quest(q)))] : [];
      }),
      h('p', 'jb-reward-note', 'Chỉ tính trận online được cộng xu. Thưởng chưa nhận được giữ thêm một ngày với nhiệm vụ ngày, một tuần với nhiệm vụ tuần.'),
      ...eventsFirst ? [] : calendar);
    change = nextChange(quests, events, now);
    // The pressed button is gone: go on from its row, or from the top when the row went too.
    if (key !== undefined) {
      const row = [...host.querySelectorAll<HTMLElement>('[data-key]')].find(r => r.dataset.key === key) ?? host.querySelector('h2')!, next = row.querySelector('button') ?? row;
      if (next === row) row.tabIndex = -1;
      next.focus({ preventScroll: true });
    }
  };
  const tick = () => { if (clock.now() >= change) void reload(); else for (const write of running) write(); };
  // A sleeping device may stop the clock this one runs on.
  const woken = () => { if (!document.hidden) void reload(); };

  await load();
  paint();
  const timer = setInterval(tick, 1000);
  document.addEventListener('visibilitychange', woken);
  return { dispose() { gone = true; clearInterval(timer); document.removeEventListener('visibilitychange', woken); } };
}
