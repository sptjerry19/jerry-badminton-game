import { createLocalRecordId } from '../core/localRecordId';
import { other, type Side } from '../game/types';
import type { RoomState } from '../net/LobbyProtocol';
import type { RosterPicks } from '../player/CharacterCatalog';
import type { Social } from '../social';
import { OnlineMenu, type OnlineMenuActions } from '../ui/OnlineMenu';
import { OnlineMatch, type OnlineMatchStage } from './OnlineMatch';
import { matchUrl, OnlineSession, type OnlineState } from './OnlineSession';
import { RoomLink } from './RoomLink';

/** What Game does for online play. */
export interface OnlineHost {
  readonly ui: HTMLElement;
  readonly social: Social;
  readonly choice: OnlineMenuActions['choice'];
  /** Load both characters; false when that fails. */
  load(picks: RosterPicks): Promise<boolean>;
  /** Set the court up for this room, with nothing running by itself. */
  stage(room: RoomState, side: Side): OnlineMatchStage;
  /** Show the match, the lobby, or nothing but the online menu. */
  show(view: 'play' | 'main' | 'online'): void;
  /** Take the mouse again for the match on screen, as far as the browser allows without a click. */
  lock(): void;
  /** Let go of the mouse without opening the pause menu. */
  unlock(): void;
  /** Profile in use, and saving a finished match to one. */
  profileId(): string;
  record(profileId: string, match: { id: string; for: number; against: number }): void;
  /** Show the account or friends drawer over the online menu. */
  openAccount(): void;
  openFriends(): void;
  closeDrawers(): void;
  drawerOpen(): boolean;
  notice(title: string, text: string): void;
}

/** Online play as one piece: connection, menus, the match on court and its record. Game asks it, and it never reaches into Game. */
export class OnlinePlay {
  readonly session: OnlineSession;
  readonly menu: OnlineMenu;
  /** The match on court, if any. */
  match: OnlineMatch | null = null;
  private readonly link: RoomLink;
  /** The running match, noted when it was first seen, so it is saved once and to the profile that played it. */
  private record: { matchNo: number; profileId: string; id: string } | null = null;
  private started = 0;
  private loaded = 0;
  private overlay = false;
  private member: number | null = null;
  private known = false;

  constructor(private readonly host: OnlineHost) {
    const { social } = host;
    this.session = new OnlineSession({
      url: matchUrl(location), token: refused => social.session.accessToken(refused), events: window, memory: sessionStorage,
      prepare: (room, side) => this.prepare(room, side),
    });
    this.link = new RoomLink(() => host.drawerOpen());
    this.session.subscribe(state => this.follow(state));
    this.menu = new OnlineMenu(host.ui, this.session, {
      signedIn: () => social.session.user !== null, signIn: () => host.openAccount(), choice: host.choice,
      invite: () => host.openFriends(), ready: () => this.match !== null,
      back: () => { this.link.clear(); host.show('main'); },
      changed: view => {
        this.overlay = view === 'overlay';
        if (view === 'menu' || (this.overlay && !this.match)) { this.endMatch(); host.show('online'); }
        if (this.overlay) host.unlock(); else if (view === 'hidden' && this.match) host.lock();
      },
    });
  }
  /** In a room or waiting for one: the profile and lobby choice must stay as they are. */
  get busy(): boolean { const { room, status } = this.session.state; return room !== null || status === 'queued'; }
  /** The match is on court and a notice covers it. */
  get covered(): boolean { return this.overlay; }
  /** Typical round trip, or null while there is no connection. */
  get pingMs(): number | null { return this.session.state.status === 'room' ? this.session.client?.rttMs ?? null : null; }

  open(): void { this.host.show('online'); this.menu.open(); }
  quick(): void { this.host.show('online'); this.menu.quick(); }
  /** Enter the room of an invite. */
  join(code: string): void { this.host.show('online'); this.menu.join(code); }
  /** Code of the room to invite a friend to. */
  roomFor(): Promise<string | null> { return this.menu.ensureRoom(); }
  /** Leave for the lobby; a running match is conceded. */
  leave(): void { this.endMatch(); this.menu.back(); }

  /** Follow the Jbam sign-in: the seat belongs to one member. */
  account(id: number | null, checking: boolean): void {
    if (checking) return;
    const first = !this.known, changed = !first && id !== this.member;
    this.known = true; this.member = id;
    if (changed && this.session.state.status !== 'idle' && this.session.state.user) {
      const lost = this.busy;
      this.leave();
      if (lost) this.host.notice('Chơi online', id === null ? 'Bạn đã đăng xuất nên đã rời phòng.' : 'Tài khoản đã thay đổi nên bạn đã rời phòng.');
      return;
    }
    if (first) {
      const { text } = this.link;
      if (text !== null) this.join(text); else if (id !== null) this.session.resume();
      return;
    }
    if (!changed) return;
    // Signed in for this menu: it goes on by itself.
    if (id !== null && !this.menu.el.hidden) this.host.closeDrawers();
    this.menu.refresh();
  }

  /** Bring the match up to this moment; returns the share of a tick to draw between, or null when there is none. */
  frame(seconds: number): number | null {
    const { state, client } = this.session;
    if (!this.match && state.room?.state === 'playing' && state.side && client?.latest && this.loaded === state.matchNo) this.begin(state.room, state.side);
    if (!this.match) return null;
    return this.match.frame(seconds);
  }
  dispose(): void { this.endMatch(); this.link.dispose(); this.menu.dispose(); this.session.dispose(); }

  private begin(room: RoomState, side: Side): void {
    this.match = new OnlineMatch(this.session, side, this.host.stage(room, side));
    this.menu.refresh();
    this.host.show('play');
    if (!this.overlay) this.host.lock();
  }
  private endMatch(): void { this.match?.dispose(); this.match = null; }
  private async prepare(room: RoomState, side: Side): Promise<void> {
    const { matchNo } = this.session.state, character = (of: Side) => room.players.find(p => p.side === of)!.character;
    const picks = { near: character('near'), far: character('far') };
    const ok = await this.host.load(picks) || await this.host.load(picks), now = this.session.state;
    if (now.matchNo !== matchNo || now.room?.state !== 'playing' || now.side !== side) return;
    if (ok) { this.loaded = matchNo; return; }
    this.leave();
    this.host.notice('Chơi online', 'Chưa tải được nhân vật nên bạn đã rời trận. Kiểm tra mạng rồi thử lại.');
  }
  private follow({ room, matchNo, side, problem }: OnlineState): void {
    if (room || problem === 'no-room' || problem === 'room-full') this.link.clear();
    if (room?.state === 'playing' && this.started !== matchNo) {
      this.started = matchNo;
      this.endMatch();
      this.record = { matchNo, profileId: this.host.profileId(), id: createLocalRecordId() };
    }
    if (room?.state === 'over' && room.result && side && this.record?.matchNo === matchNo) {
      const { profileId, id } = this.record, { score } = room.result;
      this.record = null;
      this.host.record(profileId, { id, for: score[side], against: score[other(side)] });
    }
    if (!room) { this.record = null; this.endMatch(); }
  }
}
