/** `owner`: exactly one. `manager`: answers requests and removes ordinary members. */
export type ClubRole = 'owner' | 'manager' | 'member';
/** Length of a club's name, in characters. */
export const CLUB_NAME = { min: 3, max: 30 } as const;

/** A club as everybody finds it. */
export interface ClubRow { id: number; name: string; members: number; /** The caller asked to join and waits. */ requested: boolean }
/** Answer of `GET /clubs?search&page`. `max`: members a club can have. */
export interface ClubList { clubs: ClubRow[]; page: number; pages: number; max: number }
export interface ClubPerson { id: number; name: string; avatar: string | null }
export interface ClubMember extends ClubPerson { role: ClubRole }
/** A club as its members see it. `requests`: only for who may answer them. */
export interface OwnClub { id: number; name: string; role: ClubRole; max: number; members: ClubMember[]; requests?: ClubPerson[] }
/** Answer of `GET /clubs/mine`. `requests`: clubs the caller asked to join. */
export interface MyClub { club: OwnClub | null; requests: ClubRow[] }

/** Answer of `GET /channels`. */
export interface ChannelRights { /** The caller answers reports. */ reviews: boolean }
export interface ChannelMessage { id: number; author: ClubPerson; text: string; /** Milliseconds since 1970. */ at: number }
/** Answer of `GET /channels/:channel/messages?after`; the channel is the club's id, and its longest text is `CHAT_MAX` of `LobbyProtocol`. Oldest first. `hidden`: ids an operator took away; `silencedUntil`: the caller cannot write before. */
export interface ChannelPage {
  messages: ChannelMessage[]; hidden: number[]; silencedUntil: number | null;
  /** What the caller is in the club now, and the accounts that wait to be let in, null for who may not answer them. */
  club: { role: ClubRole; waiting: number[] | null };
}

export const REPORT_REASONS = ['spam', 'abuse', 'content', 'privacy', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportAction = 'none' | 'hide' | 'silence';
/** Hours an author can be stopped from writing. */
export const SILENCE_HOURS = [1, 24, 168] as const;
/** A report as operators see it. Text, author and channel are as they were when it was sent. */
export interface Report {
  id: number; message: number; reporter: ClubPerson; author: ClubPerson; text: string; sentAt: number;
  /** Name of the club. */
  club: string;
  reason: ReportReason; note: string | null; at: number;
  /** When the author can write again, whichever report that came from; null when they can now. */
  silencedUntil: number | null;
  /** Null while it waits. */
  resolved: { action: ReportAction; hours: number | null; by: string; at: number } | null;
}
/** Answer of `GET /reports?state=new|resolved&page`. */
export interface ReportList { reports: Report[]; page: number; pages: number }
