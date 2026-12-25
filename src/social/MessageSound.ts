import type { JbamRealtime } from './JbamRealtime';

const KEY = 'badminton.message-sound';

/** The short sound for a new private message. On until switched off; the choice belongs to this device, not to the account. */
export class MessageSound {
  on: boolean;
  /** Makes the sound; set by whoever owns the speakers. */
  play: () => void = () => {};
  private readonly stop: () => void;

  constructor(realtime: Pick<JbamRealtime, 'onArrival'>, private readonly memory: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage) {
    let on = true;
    try { on = this.memory().getItem(KEY) !== 'off'; } catch { /* Storage is blocked: on, as for a new player. */ }
    this.on = on;
    this.stop = realtime.onArrival(() => { if (this.on) this.play(); });
  }
  /** Switch it, and return whether it is on now. */
  toggle(): boolean {
    this.on = !this.on;
    try { this.memory().setItem(KEY, this.on ? 'on' : 'off'); } catch { /* It still holds until the page closes. */ }
    return this.on;
  }
  dispose(): void { this.stop(); }
}
