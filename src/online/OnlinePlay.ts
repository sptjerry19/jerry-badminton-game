import { createLocalRecordId } from '../core/localRecordId';
import { other, type SeatId, type Side } from '../game/types';
import type { CourtVisualId } from '../court/CourtRegistry';
import type { RoomFormat, RoomState } from '../net/LobbyProtocol';
import { deviceClass, FrameSample } from '../operator/FrameSample';
import type { CourtPicks } from '../game/DoublesLineup';
import { readReplay, replayLineup, type Replay } from '../replay/Replay';
import type { Social } from '../social';
import { OnlineMenu, type OnlineMenuActions } from '../ui/OnlineMenu';
import { QuickChat } from '../ui/QuickChat';
import { gameApi } from './gameApi';
import { OnlineMatch, type OnlineMatchStage } from './OnlineMatch';
import type { HistoryPage } from './history';
import { matchUrl, OnlineSession, type OnlineState } from './OnlineSession';
import { RoomLink } from './RoomLink';
import { onlinePicks } from './seatView';
import { askService } from './service';
import { replayProblemText, type Queue } from './texts';

/** A recording can be some megabytes, which takes a while on a phone. */
const REPLAY_TIMEOUT_MS = 60_000;

/** What Game does for online play. */
export interface OnlineHost {
  readonly ui: HTMLElement;
  /** Where Quick Chat goes during a match: over the court, and in the pause menu for a mouse the court has taken. */
  readonly hud: HTMLElement; readonly pause: HTMLElement;
  readonly social: Social;
  readonly choice: OnlineMenuActions['choice'];
  readonly assisted: OnlineMenuActions['assisted'];
  /** Load both characters and the court; false when that fails. */
  load(picks: CourtPicks, court: CourtVisualId): Promise<boolean>;
  /** Show a match again whose characters and court are loaded; `done()` when it was closed. */
  watch(replay: Replay, done: () => void): void;
  /** Set the court up for this room, with nothing running by itself. */
  stage(room: RoomState, seat: SeatId): OnlineMatchStage;
  /** Show the match, the lobby, or nothing but the online menu. */
  show(view: 'play' | 'main' | 'online'): void;
  /** Take the mouse again for the match on screen, as far as the browser allows without a click. */
  lock(): void;
  /** Let go of the mouse without opening the pause menu. */
  unlock(): void;
  /** The chat field took the keyboard: let go of everything held, and forget what was pressed. */
  release(): void;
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
  private readonly chats: readonly [court: QuickChat, pause: QuickChat];
  /** The running match, noted when it was first seen, so it is saved once and to the profile that played it. */
  private record: { matchNo: number; profileId: string; id: string } | null = null;
  private saved: string | null = null;
  private started = 0;
  private loaded = 0;
  private overlay = false;
  private member: number | null = null;
  private readonly sample = new FrameSample();
  private known = false;

  constructor(private readonly host: OnlineHost) {
    const { social } = host;
    this.session = new OnlineSession({
      url: matchUrl(location), token: refused => social.session.accessToken(refused), events: window, memory: sessionStorage, service: () => askService(),
      prepare: (room, side) => this.prepare(room, side),
    });
    this.chats = [new QuickChat(host.hud, this.session, () => host.release()), new QuickChat(host.pause, this.session)];
    for (const chat of this.chats) chat.hide();
    this.link = new RoomLink(() => host.drawerOpen());
    this.session.subscribe(state => this.follow(state));
    this.menu = new OnlineMenu(host.ui, this.session, {
      signedIn: () => social.session.user !== null, signIn: () => host.openAccount(), choice: host.choice, assisted: host.assisted,
      invite: () => host.openFriends(), ready: () => this.match !== null,
      history: async before => {
        const me = social.session.user?.id, page = await social.matches.get<HistoryPage>('/matches', { before });
        // Another tab can change the token before the name follows: those matches belong to somebody else.
        if (me === undefined || social.session.user?.id !== me) throw new Error('account changed');
        return page;
      },
      replay: async (match, wanted, done) => {
        try {
          const replay = readReplay(await social.matches.request('GET', '/replays', { query: { match }, timeoutMs: REPLAY_TIMEOUT_MS }));
          if (!wanted()) return null;
          if (!await host.load(replayLineup(replay).picks, replay.head.court)) throw new Error('load');
          if (wanted()) host.watch(replay, done);
          return null;
        } catch (error) { return replayProblemText(error); }
      },
      back: () => { this.link.clear(); host.show('main'); },
      changed: view => {
        this.overlay = view === 'overlay';
        if (view === 'menu' || (this.overlay && !this.match)) { this.endMatch(); host.show('online'); }
        if (this.overlay) { this.stopTyping(); host.unlock(); } else if (view === 'hidden' && this.match) host.lock();
      },
    });
  }
  /** In a room or waiting for one: the profile and lobby choice must stay as they are. */
  get busy(): boolean { const { room, status } = this.session.state; return room !== null || status === 'queued' || status === 'offered'; }
  /** The match is on court and a notice covers it. */
  get covered(): boolean { return this.overlay; }
  /** Typical round trip, or null while there is no connection. */
  get pingMs(): number | null { return this.session.state.status === 'room' ? this.session.client?.rttMs ?? null : null; }

  open(format?: RoomFormat): void { this.host.show('online'); this.menu.open(format); }
  /** Look for strangers in this queue at once. */
  quick(queue: Queue): void { this.host.show('online'); this.menu.quick(queue); }
  /** Enter the room of an invite. */
  join(code: string): void { this.host.show('online'); this.menu.join(code); }
  /** A new invite for one friend, to a room that is made when there is none. */
  roomFor(): Promise<string | null> { return this.menu.invite(); }
  /** A key pressed during the match; false when the chat does not use it. */
  chatKey(code: string): boolean { return this.match !== null && !this.overlay && this.chats[0].key(code); }
  /** The keyboard writes a message instead of moving the player. */
  get typing(): boolean { return this.chats[0].typing; }
  stopTyping(): void { this.chats[0].close(); }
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
    if (!this.match && state.room?.state === 'playing' && state.side && state.seat && client?.latest && this.loaded === state.matchNo) this.begin(state.room, state.side, state.seat);
    if (!this.match) return null;
    if (state.room?.state === 'playing') this.sample.frame(seconds);
    return this.match.frame(seconds);
  }
  dispose(): void { this.endMatch(); for (const chat of this.chats) chat.dispose(); this.link.dispose(); this.menu.dispose(); this.session.dispose(); }

  private begin(room: RoomState, side: Side, seat: SeatId): void {
    this.match = new OnlineMatch(this.session, side, this.host.stage(room, seat), room.format === 'doubles' ? seat : undefined);
    for (const chat of this.chats) chat.start();
    this.menu.refresh();
    this.host.show('play');
    if (!this.overlay) this.host.lock();
  }
  private endMatch(): void {
    if (!this.match) return;
    this.match.dispose(); this.match = null;
    for (const chat of this.chats) chat.hide();
  }
  /** Characters and court for this room. The menu offers another try when it fails. */
  private async prepare(room: RoomState, side: Side): Promise<boolean> {
    const { matchNo, user } = this.session.state, picks = onlinePicks(room, room.players.find(p => p.id === user!.id)!.seat);
    const ok = await this.host.load(picks, room.court) || await this.host.load(picks, room.court), now = this.session.state;
    if (ok && room.state === 'playing' && now.matchNo === matchNo && now.side === side) this.loaded = matchNo;
    return ok;
  }
  private follow({ room, matchNo, side, problem, ended, user, status }: OnlineState): void {
    if (room || problem === 'no-room' || problem === 'room-full' || problem === 'invite-expired') this.link.clear();
    if (room?.state === 'playing' && this.started !== matchNo) {
      this.started = matchNo;
      this.endMatch();
      this.sample.reset();
      this.record = { matchNo, profileId: this.host.profileId(), id: room.match ?? createLocalRecordId() };
    }
    // The match is over: in its room, back in a party's waiting room, or with the room gone. Once, for what was sampled is gone after the first time.
    const finished = room?.state === 'over' ? room.match : room?.state === 'waiting' ? room.result?.record?.match : room ? undefined : ended?.result?.match;
    if (finished && this.sample.size) void this.sample.send(gameApi(this.host.social.matches), finished, deviceClass(matchMedia('(pointer: coarse)').matches, Math.min(innerWidth, innerHeight)));
    if (room?.state === 'over' && room.result && side) {
      // Without a note of its start, the page was reloaded meanwhile. The match id keeps it from being saved twice.
      const seen = this.record?.matchNo === matchNo ? this.record : room.match ? { profileId: this.host.profileId(), id: room.match } : null;
      this.record = null;
      const { score } = room.result;
      if (seen && this.saved !== seen.id) { this.saved = seen.id; this.host.record(seen.profileId, { id: seen.id, for: score[side], against: score[other(side)] }); }
    }
    // Played to the end while this player was away, and the room has closed since, or its doubles went back to waiting.
    const last = ended?.reason === 'gone' ? ended.result : status === 'room' && room?.state === 'waiting' ? room.result?.record : undefined, missed = last?.end === 'score' ? last : null, own = missed?.players.find(p => p.id === user?.id);
    if (missed && own && this.saved !== missed.match) {
      this.saved = missed.match;
      this.host.record(this.host.profileId(), { id: missed.match, for: own.score, against: missed.players.find(p => p.side !== own.side)!.score });
    }
    if (!room) { this.record = null; this.endMatch(); }
  }
}
