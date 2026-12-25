import type { ChannelRights } from '../clubs/ClubApi';
import type { GameClient } from '../online/gameApi';
import type { JbamUser } from '../social/JbamSession';

/** What the hub gives a section each time it is shown. */
export interface HubContext {
  readonly api: GameClient;
  /** The signed-in member. The section is mounted again when somebody else signs in. */
  readonly user: JbamUser;
  /** What `open` was called with. */
  readonly params: Readonly<Record<string, string>>;
  /** Tell the player the result of an action, on the notice line above the section. An empty text clears it. */
  say(text: string, error?: boolean): void;
  /** Go to a section, also to this one with other `params`. */
  open(sectionId: string, params?: Record<string, string>): void;
  /** Leave the hub for the online room with this code. */
  join(code: string): void;
}
export interface Mounted { /** Stop timers, listeners and requests. The elements are removed by the hub. */ dispose?(): void }
/**
 * Module of a section. `mount` fills the empty `host`. While its promise is pending the hub shows that it is loading;
 * when it rejects the hub says why and offers another try. So await the first request in here and let it throw.
 * After the player went on, `host` is out of the page, and `say` and `open` do nothing.
 */
export interface HubPanel { mount(host: HTMLElement, context: HubContext): Mounted | void | Promise<Mounted | void> }
export interface HubSection {
  /** Used by `open`. */
  readonly id: string;
  /** Vietnamese, at most about 14 letters so that it stays on one line on a phone. */
  readonly title: string;
  load(): Promise<HubPanel>;
  /** For a section only some members get. It is shown once this said yes, and asked each time the hub opens. */
  offered?(api: GameClient): Promise<boolean>;
}

/** For the server's operators: they answer the reports. */
const reviews = async (api: GameClient): Promise<boolean> => (await api.get<ChannelRights>('/channels')).reviews;

/**
 * Sections of the hub, in the order shown; the first one opens by itself. Room for eight on a phone held sideways.
 * A section may import its own CSS and use the `jb-online-*` classes, but must not import arena.css, style.css,
 * community.css or online.css: sharing them with a lazy chunk moves them in the build.
 */
export const hubSections: readonly HubSection[] = [
  { id: 'me', title: 'Hồ sơ online', load: () => import('./ProfilePanel') },
  { id: 'ranking', title: 'Xếp hạng', load: () => import('./RankingPanel') },
  { id: 'clubs', title: 'Câu lạc bộ', load: () => import('./ClubPanel') },
  { id: 'tournaments', title: 'Giải đấu', load: () => import('./TournamentPanel') },
  { id: 'operator', title: 'Vận hành', load: () => import('./OperatorPanel'), offered: reviews },
  { id: 'reports', title: 'Báo cáo', load: () => import('./ChannelPanel'), offered: reviews },
];
