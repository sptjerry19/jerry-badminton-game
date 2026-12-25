import { matchOutcome } from '../../src/net/MatchResult';
import type { QuestEntry, QuestList } from '../../src/rewards/RewardApi';
import { ApiError, type GameApi } from './GameApi';
import type { GameStore } from './GameStore';
import type { Wallet } from './Wallet';

type Every = QuestEntry['every'];
/** `goal`: matches played to the end, or won. */
interface Quest { readonly id: string; readonly every: Every; readonly goal: 'play' | 'win'; readonly target: number; readonly title: string; readonly coins: number; readonly xp: number }
/** The quests, with trial rewards. An id names its claims for good: give a quest that asks for something else a new one. */
export const questConfig: { readonly quests: readonly Quest[] } = {
  quests: [
    { id: 'day-win', every: 'day', goal: 'win', target: 1, title: 'Thắng 1 trận', coins: 10, xp: 0 },
    { id: 'day-play', every: 'day', goal: 'play', target: 3, title: 'Chơi 3 trận', coins: 15, xp: 30 },
    { id: 'week-win', every: 'week', goal: 'win', target: 3, title: 'Thắng 3 trận', coins: 30, xp: 0 },
    { id: 'week-play', every: 'week', goal: 'play', target: 10, title: 'Chơi 10 trận', coins: 50, xp: 100 },
  ],
};
const TABLES = `CREATE TABLE quest_counts (account INTEGER NOT NULL REFERENCES members(id), every TEXT NOT NULL, period TEXT NOT NULL,
  goal TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (account, every, period, goal)) STRICT, WITHOUT ROWID`;
const DAY = 86_400_000, LENGTH: Record<Every, number> = { day: DAY, week: 7 * DAY };
/** Start of the period this moment is in: 00:00 UTC, for a week on Monday. 1970 began on a Thursday, so its first Monday was the 5th. */
const startOf = (every: Every, at: number) => { const from = every === 'week' ? 4 * DAY : 0; return Math.floor((at - from) / LENGTH[every]) * LENGTH[every] + from; };
const nameOf = (start: number) => new Date(start).toISOString().slice(0, 10);

/**
 * Daily and weekly quests. Only finished matches move them, those the wallet counts as valid; nothing resets them, because
 * counts and claims carry the name of their period. A reward stays until the end of the period after its own.
 */
export class Quests {
  constructor(private readonly store: GameStore, api: GameApi, private readonly wallet: Wallet) {
    store.migrate('quests', [TABLES]);
    // Only counts here. Granting could throw after a change of the rewards, and that would hold up the match for every feature.
    store.onMatch('quests', (result, { players, endedAt }) => {
      const { won } = matchOutcome(result);
      for (const { id } of players) if (wallet.counted(id, result.match)) for (const every of ['day', 'week'] as const) for (const goal of won.includes(id) ? ['play', 'win'] : ['play'])
        store.sql('INSERT INTO quest_counts (account, every, period, goal, count) VALUES (?, ?, ?, ?, 1) ON CONFLICT DO UPDATE SET count = count + 1').run(id, every, nameOf(startOf(every, endedAt)), goal);
    });
    api.route('GET', '/quests', ({ user, now }) => this.list(user.id, now))
      .route('POST', '/quests/:id/claims', ({ user, params, body, now }) => { this.claim(user.id, params.id, body.period, now); return this.list(user.id, now); });
  }
  private list(account: number, now: number): QuestList {
    return { now, quests: questConfig.quests.flatMap(quest => {
      const start = startOf(quest.every, now), before = this.entry(account, quest, start - LENGTH[quest.every]);
      return [...before.state === 'ready' ? [before] : [], this.entry(account, quest, start)];
    }) };
  }
  private entry(account: number, { id, title, every, goal, target, coins, xp }: Quest, start: number): QuestEntry {
    const period = nameOf(start), ends = start + LENGTH[every];
    const count = this.store.sql<{ count: number }>('SELECT count FROM quest_counts WHERE account = ? AND every = ? AND period = ? AND goal = ?').get(account, every, period, goal)?.count ?? 0;
    return { id, title, every, period, ends, claimUntil: ends + LENGTH[every], count: Math.min(count, target), target, coins, xp,
      state: this.wallet.paid(account, `quest:${id}:${period}`) ? 'claimed' : count >= target ? 'ready' : 'open' };
  }
  private claim(account: number, id: string, period: unknown, now: number): void {
    const quest = questConfig.quests.find(q => q.id === id);
    if (!quest) throw new ApiError(404, 'not-found');
    const start = startOf(quest.every, now), chosen = [start, start - LENGTH[quest.every]].find(s => nameOf(s) === period);
    if (chosen === undefined) throw new ApiError(409, 'quest-over');
    this.store.transaction(() => {
      const { state, coins, xp } = this.entry(account, quest, chosen);
      if (state !== 'ready') throw new ApiError(409, state === 'claimed' ? 'claimed' : 'not-finished');
      this.wallet.grant(account, `quest:${id}:${period}`, { coins, xp });
    });
  }
}
