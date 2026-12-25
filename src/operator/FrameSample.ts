import type { GameClient } from '../online/gameApi';
import type { Device, FrameReport } from './OperatorApi';

/** Shortest time that says something, and the longest that is kept, in seconds. A frame longer than `gap` is a page that was away. */
export const frameConfig = { min: 10, max: 1800, gap: 5 };

/** How many frames each second of one online match had. `frame()` with every frame, `send()` when the match is over. */
export class FrameSample {
  private seconds: number[] = [];
  private frames = 0;
  private time = 0;
  /** Seconds kept. */
  get size(): number { return this.seconds.length; }
  /** Forget what was sampled, such as of a match that was left. */
  reset(): void { this.seconds = []; this.frames = this.time = 0; }
  /** `time`: seconds since the frame before. */
  frame(time: number): void {
    if (!(time > 0 && time < frameConfig.gap) || this.seconds.length >= frameConfig.max) return;
    this.frames++; this.time += time;
    if (this.time < 1) return;
    this.seconds.push(this.frames / this.time);
    this.frames = this.time = 0;
  }
  /** Frame rate of the second in the middle; null for a match too short to tell. */
  median(): number | null {
    const sorted = [...this.seconds].sort((a, b) => a - b), { length } = sorted;
    return length < frameConfig.min ? null : (sorted[length - 1 >> 1] + sorted[length >> 1]) / 2;
  }
  /** Tell the server once, and begin anew. Never rejects: nobody plays worse because this number is missing. */
  async send(api: Pick<GameClient, 'post'>, match: string, device: Device): Promise<void> {
    const fps = this.median();
    this.reset();
    if (fps === null) return;
    try { await api.post('/metrics/frames', { match, fps: Math.round(fps * 10) / 10, device } satisfies FrameReport); } catch { /* One sample less. */ }
  }
}
/** Only a rough class, nothing that would tell one device from another. `coarse`: played by touch; `short`: shorter side of the screen in CSS pixels. */
export const deviceClass = (coarse: boolean, short: number): Device => coarse ? short < 600 ? 'phone' : 'tablet' : 'desktop';
