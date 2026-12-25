import type { HistoryMatch } from '../online/history';
import type { RankedFormat } from './Ranking';

/** What a table orders by: rating, fastest smash, or Academy sessions (only when the server offers them). */
export type RankingBy = 'rating' | 'smash' | 'lesson';
export interface RankingRow {
  place: number; id: number; name: string; avatar: string | null;
  /** Rating, km/h, or right attempts out of 10. */
  value: number;
  /** Rating table only. */
  tier?: string;
}
/** Matches played of those needed before a rating is public. */
export interface Placement { played: number; of: number }
/** Answer of `GET /ranking?by&season&format&lesson&who=all|friends&page`. */
export interface RankingPage {
  /** Label of this server; the table holds only its own players. */
  server: string;
  /** Whether ranked matches can be played now. */
  open: boolean;
  /** Whether there is a table of lessons. */
  lessons: boolean;
  /** Newest first. */
  seasons: { id: number; label: string; open: boolean }[];
  /** The one shown. */
  season: number;
  /** The page asked for, or the last one when there are not that many. */
  page: number; pages: number;
  rows: RankingRow[];
  /** The caller's own place, also outside the top; null without one. */
  me: RankingRow | null;
  /** Rating table: the caller has not finished placement in this season. */
  placement?: Placement;
  /** The caller keeps private what this table shows, so nobody finds them in it. */
  hidden?: true;
  /** Only for `who=friends`. `more`: there are too many to ask Jbam for, the rest is left out. */
  friends?: { count: number; more: boolean };
}

/** Parts of a profile that its owner can hide from others. */
export const PROFILE_PARTS = ['history', 'achievements', 'statistics'] as const;
export type ProfilePart = typeof PROFILE_PARTS[number];
export type Privacy = Record<ProfilePart, 'public' | 'private'>;
/** Over finished online matches of every kind between people. Matches with a bot and cancelled ones are left out. */
export interface ProfileStatistics { played: number; won: number; streak: number; bestStreak: number; smashKmh: number }
export type AchievementId = 'first-win' | 'ten-matches' | 'streak-5' | 'smash-200';
/** Without an `id`: somebody who hides their history from the reader. A bot has id 0. */
export interface ProfilePerson { id?: number; name: string }
export type ProfileMatch = Omit<HistoryMatch, 'opponent' | 'partner' | 'opponents'> & { opponent?: ProfilePerson; partner?: ProfilePerson; opponents?: ProfilePerson[] };
/** Newest first. Older ones are asked for with `GET /profiles/:id/matches?before=<last id>`. */
export interface ProfileMatches { matches: ProfileMatch[]; more: boolean }
/** A tournament somebody won. `club`: the one that held it. */
export interface Title { tournament: number; name: string; format: RankedFormat; club: string | null }
/** Answer of `GET /profiles/:id`. A private part of somebody else is only named in `hidden`. */
export interface OnlineProfilePage {
  id: number; name: string; avatar: string | null; level: number;
  /** Label of the open season; null between two seasons. */
  season: string | null;
  /** Null until placement is finished. */
  ranks: Record<RankedFormat, { rating: number; tier: string } | null>;
  hidden: ProfilePart[];
  history?: ProfileMatches;
  achievements?: AchievementId[];
  /** Tournaments won, newest first. Shown and hidden with the achievements. */
  titles?: Title[];
  statistics?: ProfileStatistics;
  /** Only in the caller's own profile. `placement` is null once finished. */
  own?: { privacy: Privacy; placement: Record<RankedFormat, Placement | null> };
}
