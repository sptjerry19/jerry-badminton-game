import type { SeatId } from '../game/types';
import { clockText } from '../online/texts';
import type { Replay } from '../replay/Replay';
import { replayAngles, type ReplayAngle } from '../replay/replayAngles';
import type { ReplayPlayer } from '../replay/ReplayPlayer';
import { button, h } from '../social/dom';
import './replay.css';

/** Replay screen tunables, in seconds. */
export const replayScreenConfig = { /** What an arrow key on the time bar skips. */ arrowStep: 5 };

/** Controls over a match that is watched again. The court behind it is drawn by the game. */
export class ReplayScreen {
  readonly el = h('section', 'jb-replay');
  private readonly names = { near: h('span'), far: h('span') };
  private readonly score = h('strong');
  private readonly line = h('p', 'jb-replay-line');
  private readonly play = button('', () => this.toggle(), 'jb-replay-play');
  private readonly before = button('❮ Pha trước', () => this.go(this.player!.scene.point - 1));
  private readonly after = button('Pha sau ❯', () => this.go(this.player!.scene.point + 1));
  private readonly bar = h('input');
  private readonly time = h('span', 'jb-replay-time');
  private readonly view = button('', () => { this.turn = (this.turn + 1) % replayAngles.length; this.update(); });
  private readonly longest = button('', () => this.highlight(this.replay?.longest?.point));
  private readonly smash = button('', () => this.highlight(this.replay?.smash?.point));
  private replay: Replay | null = null;
  private player: ReplayPlayer | null = null;
  private turn = 0;

  constructor(parent: HTMLElement, close: () => void) {
    this.el.hidden = true; this.el.ariaLabel = 'Xem lại trận đấu';
    this.bar.type = 'range'; this.bar.step = '1'; this.bar.ariaLabel = 'Thời điểm trong trận';
    this.bar.onkeydown = event => {
      const way = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : 0;
      if (!way || !this.player || !this.replay) return;
      event.preventDefault();
      this.player.seek(this.player.tick + way * replayScreenConfig.arrowStep * this.replay.head.tickRate); this.update();
    };
    this.bar.oninput = () => { this.player?.seek(Number(this.bar.value)); this.update(); };
    this.el.append(
      h('header', 'jb-replay-head', h('p', 'jb-replay-score', this.names.near, this.score, this.names.far), this.line, button('Đóng', close, 'jb-replay-close')),
      h('div', 'jb-replay-panel', h('div', 'jb-replay-row', this.longest, this.smash, this.view), h('div', 'jb-replay-row', this.bar, this.time),
        h('div', 'jb-replay-row', this.before, this.play, this.after)));
    parent.append(this.el);
  }
  /** Where the camera stands. */
  get angle(): ReplayAngle { return replayAngles[this.turn]!; }

  /** Show the controls and start from the beginning. */
  open(replay: Replay, player: ReplayPlayer): void {
    this.replay = replay; this.player = player; this.turn = 0;
    const { longest, smash } = replay, team = (side: 'near' | 'far') => replay.head.seats.filter(s => s.side === side).map(s => s.name).join(' · ');
    this.names.near.textContent = team('near'); this.names.far.textContent = team('far');
    this.longest.hidden = !longest; this.smash.hidden = !smash;
    if (longest) this.longest.textContent = `Pha dài nhất · ${longest.hits} chạm`;
    if (smash) this.smash.textContent = `Đập nhanh nhất · ${smash.kmh} km/h · ${this.nameOf(smash.seat)}`;
    this.bar.min = String(replay.points[0]!.tick); this.bar.max = String(replay.end);
    this.el.hidden = false;
    player.playing = true;
    this.update();
    // Not a button: a second Enter from the menu would press it.
    this.bar.focus({ preventScroll: true });
  }
  close(): void {
    if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.el.hidden = true; this.replay = this.player = null;
  }
  /** Follow the picture; call it once a frame. */
  update(): void {
    const { replay, player } = this;
    if (!replay || !player) return;
    const { scene, tick, playing } = player, { near, far } = scene.score, now = clockText(tick / replay.head.tickRate * 1000);
    const rally = `Pha ${scene.point + 1}/${replay.points.length}`, over = scene.phase === 'gameOver';
    set(this.score, `${near} – ${far}`);
    set(this.line, over ? rally + ' · Kết thúc' : `${rally} · Giao: ${this.nameOf(scene.server)}`);
    set(this.play, playing ? 'Tạm dừng' : tick >= replay.end ? 'Phát lại' : 'Phát');
    set(this.time, `${now} / ${clockText(replay.end / replay.head.tickRate * 1000)}`);
    set(this.view, 'Góc: ' + this.angle.label);
    // They keep the focus at either end.
    this.before.ariaDisabled = String(scene.point === 0); this.after.ariaDisabled = String(scene.point === replay.points.length - 1);
    this.bar.value = String(tick);
    const spoken = `${now}, ${rally}, ${near} – ${far}`;
    if (this.bar.ariaValueText !== spoken) this.bar.ariaValueText = spoken;
  }

  private nameOf(id: SeatId): string { return this.replay!.head.seats.find(s => s.id === id)!.name; }
  private toggle(): void {
    const { player, replay } = this;
    if (!player || !replay) return;
    if (!player.playing && player.tick >= replay.end) player.toPoint(0);
    player.playing = !player.playing;
    this.update();
  }
  private go(point: number): void {
    if (!this.replay?.points[point]) return;
    this.player!.toPoint(point); this.update();
  }
  private highlight(point: number | undefined): void {
    if (point === undefined || !this.player) return;
    this.player.playing = true; this.go(point);
  }
}
/** Text that is the same as before is left alone. */
function set(node: HTMLElement, text: string): void { if (node.textContent !== text) node.textContent = text; }
