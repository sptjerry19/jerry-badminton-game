export interface GameLoopOptions {
  fixedDt: () => number;
  maxFrameDt: () => number;
  step: (dt: number) => void;
  render: (alpha: number, frameDt: number) => void;
}

/** Fixed-timestep accumulator; physics is independent of render framerate. */
export class GameLoop {
  alpha = 0;
  /** Nhân với frameDt thực: hit-stop và chậm hình cuối pha bóng. */
  timeScale = 1;
  private acc = 0;
  private raf = 0;
  private last = 0;
  private running = false;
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
      const frameDt = (now - this.last) / 1000;
      this.last = now;
      this.advance(frameDt);
      this.o.render(this.alpha, frameDt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
