export interface GameLoopOptions {
  fixedDt: () => number;
  maxFrameDt: () => number;
  step: (dt: number) => void;
  render: (alpha: number, frameDt: number) => void;
  /** Read input devices that send no events. Runs on every display refresh, also on those that `maxFps` skips. */
  poll?: (now: number) => void;
  /** Cap on rendered frames per second. Skipped time is simulated with the next frame. */
  maxFps?: () => number;
}

/** Decide which display refreshes to render so the average stays at or below fps. */
export class FrameLimiter {
  private next = -Infinity;
  /** True when a frame is due at this display timestamp (ms). */
  due(now: number, fps: number): boolean {
    if (now < this.next - JITTER_MS) return false;
    // Re-anchor on a hit, so a 60 Hz screen that runs a hair fast never drops a frame.
    this.next = (Math.abs(now - this.next) <= JITTER_MS || now - this.next > 1000 / fps ? now : this.next) + 1000 / fps;
    return true;
  }
}
/** Display timestamps wander around the refresh interval by up to this much. */
const JITTER_MS = 2;

/** Fixed-timestep accumulator; physics is independent of render framerate. */
export class GameLoop {
  alpha = 0;
  /** Nhân với frameDt thực: hit-stop và chậm hình cuối pha bóng. */
  timeScale = 1;
  private acc = 0;
  private raf = 0;
  private last = 0;
  private running = false;
  private readonly limiter = new FrameLimiter();
  constructor(private o: GameLoopOptions) {}

  /** Advance by a real frame time (seconds). Returns the number of fixed steps run. */
  advance(frameDt: number): number {
    const dt = this.o.fixedDt();
    this.acc += Math.min(Math.max(frameDt, 0), this.o.maxFrameDt()) * this.timeScale;
    let n = 0;
    while (this.acc >= dt - 1e-9) {
      this.o.step(dt);
      this.acc -= dt;
      n++;
    }
    if (this.acc < 0) this.acc = 0;
    this.alpha = this.acc / dt;
    return n;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      this.o.poll?.(now);
      if (this.o.maxFps && !this.limiter.due(now, this.o.maxFps())) return;
      const frameDt = (now - this.last) / 1000;
      this.last = now;
      this.advance(frameDt);
      this.o.render(this.alpha, frameDt);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
