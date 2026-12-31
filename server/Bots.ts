import type { CharacterId, SeatId } from '../src/game/types';
import type { RoomFormat } from '../src/net/LobbyProtocol';
import { motionStyles } from '../src/player/MotionStyle';
import { botLevels } from './botLevels';
import { historyConfig, type MatchHistory } from './MatchHistory';

/** How a bot is found for somebody, in points of rating. */
export const botConfig = {
  /** Opponents are as strong as the player, or up to this much stronger. */
  edge: 100,
  /** Each won or lost match more than the other kind, from the second on, among this many of the newest matches moves what is looked for by this much. */
  formStep: 125,
  formMatches: 8,
  /** The newest bots somebody met are passed over while there are others. */
  recent: 5,
  /** But one of them is met again when all the others fit worse by more than this: six bots of a level are few, above all at both ends. */
  stray: 60,
  /** Bots that fit as well as the best one, but for this much, are equally likely. */
  spread: 30,
};
/** A Jbam account that the server plays. It must never be told to players. */
export interface BotAccount { readonly id: number; readonly name: string; readonly character: CharacterId; /** From 1, see `botLevels`. */ readonly level: number }
interface Options { readonly history: Pick<MatchHistory, 'strength' | 'form' | 'recent'>; random?(): number }

/** Read the accounts that Jbam's `badminton:bots` wrote. Throws unless every one is complete, for a server that quietly does without them helps nobody. */
export function readBots(text: string): BotAccount[] {
  let list: unknown;
  try { list = JSON.parse(text); } catch { /* Said below. */ }
  if (!Array.isArray(list) || !list.length) throw new Error('The bot accounts must be a JSON list');
  const bots = list.map((entry, n): BotAccount => {
    const { id, name, character, level } = (entry ?? {}) as Record<string, unknown>;
    if (!Number.isSafeInteger(id) || (id as number) <= 0 || typeof name !== 'string' || !name.trim() || typeof character !== 'string' || !Object.hasOwn(motionStyles, character)
      || !Number.isInteger(level) || !botLevels[(level as number) - 1]) throw new Error(`Bot account ${n + 1} is not valid`);
    return { id: id as number, name: name.trim(), character: character as CharacterId, level: level as number };
  });
  if (new Set(bots.map(b => b.id)).size !== bots.length) throw new Error('A bot account is listed twice');
  return bots;
}
/** Rating of each bot account before its first match, for `MatchHistory`; null for everybody else. */
export function startOfBots(accounts: readonly BotAccount[]): (id: number) => number | null {
  const start = new Map(accounts.map(b => [b.id, botLevels[b.level - 1].rating]));
  return id => start.get(id) ?? null;
}

/** The bot accounts, and who of them suits whom. */
export class Bots {
  private readonly ids: ReadonlySet<number>;
  private readonly random: () => number;
  constructor(private readonly accounts: readonly BotAccount[], private readonly options: Options) {
    this.ids = new Set(accounts.map(b => b.id)); this.random = options.random ?? Math.random;
  }
  has(id: number): boolean { return this.ids.has(id); }

  /**
   * Bots for the seats that `people` leave empty, in seat order; they take the first seats in the order given. Null when too few are free.
   * `skill` is the rating that counts in their queue, null for a new account. `busy`: bots that play already.
   */
  fill(format: RoomFormat, people: readonly { id: number; skill: number | null }[], busy: ReadonlySet<number>): Map<SeatId, BotAccount> | null {
    const { edge } = botConfig, recent = new Set(people.flatMap(p => this.options.history.recent(p.id, botConfig.recent, id => this.has(id))));
    const free = this.accounts.filter(b => !busy.has(b.id)).map(account => ({ account, strength: this.options.history.strength(account.id, format) }));
    const level = people.map(p => (p.skill ?? historyConfig.startSkill) + this.form(p.id, format)), ahead = this.random() * edge, picked = new Map<SeatId, BotAccount>();
    /** Take the bot nearest to this strength, and return how strong it is. */
    const take = (seat: SeatId, goal: number): number => {
      if (!free.length) return NaN;
      const off = (b: typeof free[number]) => Math.abs(b.strength - goal), nearest = (list: typeof free) => Math.min(...list.map(off));
      const fresh = free.filter(b => !recent.has(b.account.id)), list = nearest(fresh) <= nearest(free) + botConfig.stray ? fresh : free, least = nearest(list), fits = list.filter(b => off(b) <= least + botConfig.spread), chosen = fits[Math.floor(this.random() * fits.length)];
      free.splice(free.indexOf(chosen), 1);
      picked.set(seat, chosen.account);
      return chosen.strength;
    };
    if (format === 'singles') take('s2', level[0] + ahead);
    else {
      const own = (level[0] + (level[1] ?? take('s2', level[0]))) / 2;
      // Somebody real on the other side as well: even teams, for what is right for one would be wrong for the other.
      const goal = own + (people.length > 2 ? 0 : ahead);
      take('s4', 2 * goal - (level[2] ?? take('s3', goal)));
    }
    if (picked.size < (format === 'singles' ? 2 : 4) - people.length) return null;
    return new Map([...picked].sort(([a], [b]) => a.localeCompare(b)));
  }
  /** What the newest results say beyond the rating, which follows slowly. */
  private form(id: number, format: RoomFormat): number {
    const lead = this.options.history.form(id, format, botConfig.formMatches);
    return Math.sign(lead) * Math.max(0, Math.abs(lead) - 1) * botConfig.formStep;
  }
}
