/** Answers of the reward routes. All times are milliseconds since 1970; `now` is the server's clock when it answered. */

/** One quest in one of its periods. */
export interface QuestEntry {
  id: string; title: string; every: 'day' | 'week';
  /** First day of the period in UTC, such as `2026-12-28`; sent back to claim. */
  period: string;
  /** When the period ends and the next one begins. */
  ends: number;
  /** The reward can be claimed before this. */
  claimUntil: number;
  count: number; target: number; coins: number; xp: number;
  state: 'open' | 'ready' | 'claimed';
}
/** Answer of `GET /quests` and `POST /quests/:id/claims { period }`: the running periods, and of the ones before what is still to be claimed. */
export interface QuestList { now: number; quests: QuestEntry[] }

export interface MailRow {
  id: number; title: string; text: string; coins: number; xp: number;
  /** Id in the wardrobe catalogue. */
  item: string | null;
  sentAt: number; until: number; read: boolean; claimed: boolean;
  /** The member has `item` from elsewhere, so this mail adds nothing for it. */
  had: boolean;
}
/** Answer of `GET /mail?before=<id>` and, as its first page, of `PUT /mail/:id/read`; `POST /mail/:id/claim` answers with the page that begins with that mail. Newest first. `unread`: in the whole inbox. */
export interface MailPage { now: number; mails: MailRow[]; more: boolean; unread: number }

/** `starts` is part of the event, `ends` is not. `coins`: given for joining. */
export interface GameEvent { id: string; title: string; text: string; starts: number; ends: number; coins: number }
/** Answer of `GET /events` and `POST /events/:id/entry`, by start, those that are over last. */
export interface EventList { now: number; events: (GameEvent & { joined: boolean })[] }
