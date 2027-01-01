import { MenuMusic } from './MenuMusic';
/** `sweep` opens a screen, `start` a match. */
export type MenuSound = 'hover' | 'click' | 'sweep' | 'back' | 'start';
/** Lazily unlocked, synthesized badminton audio. No samples or network required. */
export class AudioManager {
  private ctx?: AudioContext;
  private bus?: GainNode;
  private level = 0.65;
  private enabled = true;
  /** Background music of the menus. */
  readonly music = new MenuMusic();
  private readonly events = new AbortController();
  /** Resume Web Audio from a user gesture; remains silent when unsupported. */
  async unlock(): Promise<void> {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.bus = this.ctx.createGain();
        this.bus.connect(this.ctx.destination);
        this.applyVolume();
        this.music.connect(this.ctx, this.bus);
      }
      // iOS reports `interrupted`, not `suspended`, after a call or a trip to the background.
      if (this.ctx.state !== 'running') await this.ctx.resume();
    } catch { /* browser denied audio; gameplay still works */ }
  }
  /** Let the first press anywhere start the music, as browsers allow no sound before one; also after a phone call has cut it off. */
  wakeOn(target: EventTarget): void {
    const wake = () => { if (this.music.wanted && this.ctx?.state !== 'running') void this.unlock(); };
    for (const press of ['pointerup', 'keydown']) target.addEventListener(press, wake, { signal: this.events.signal });
  }
  /** Stop all sound for good. */
  dispose(): void { this.events.abort(); this.music.dispose(); void this.ctx?.close().catch(() => { /* closed already */ }); }
  /** Set master volume (0 to 1). */
  setVolume(level: number): void { this.level = Math.min(1, Math.max(0, level)); this.applyVolume(); }
  /** Set mute independently of master volume. */
  setMuted(muted: boolean): void { this.enabled = !muted; this.applyVolume(); }
  private applyVolume(): void { if (this.bus) this.bus.gain.value = this.enabled ? this.level : 0; this.music.hear(this.enabled && this.level > 0); }
  private envelope(gain: number, duration: number, attack: number, delay = 0): GainNode | null {
    const c = this.ctx;
    if (!c || !this.bus || c.state !== 'running' || !this.enabled) return null;
    const g = c.createGain(), t = c.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    g.connect(this.bus);
    return g;
  }
  private noise(hz: number, duration: number, gain: number, q = 1, attack = 0.006, endHz = hz): void {
    const c = this.ctx, g = this.envelope(gain, duration, attack);
    if (!c || !g) return;
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate);
    const data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), filter = c.createBiquadFilter();
    s.buffer = b; filter.type = 'bandpass'; filter.Q.value = q;
    filter.frequency.setValueAtTime(hz, c.currentTime); filter.frequency.exponentialRampToValueAtTime(endHz, c.currentTime + duration);
    s.connect(filter); filter.connect(g);
    s.onended = () => { s.disconnect(); filter.disconnect(); g.disconnect(); };
    s.start();
  }
  private tone(hz: number, duration: number, gain: number, endHz = hz, delay = 0): void {
    const c = this.ctx, g = this.envelope(gain, duration, 0.005, delay);
    if (!c || !g) return;
    const osc = c.createOscillator(), now = c.currentTime + delay;
    osc.frequency.setValueAtTime(hz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + duration);
    osc.connect(g); osc.onended = () => { osc.disconnect(); g.disconnect(); };
    osc.start(now); osc.stop(now + duration);
  }
  /** Sounds of the menus, after prototypes/night-arena/audio.js. A press may wake the audio; a hover may not. */
  async ui(kind: MenuSound): Promise<void> {
    if (kind === 'hover') { this.tone(1130, 0.051, 0.038, 780); return; }
    await this.unlock();
    if (kind === 'click') { this.tone(750, 0.113, 0.1, 490); this.tone(1170, 0.16, 0.06, 988, 0.034); return; }
    const back = kind === 'back';
    this.tone(155, 0.28, 0.35, 46);
    this.noise(back ? 1850 : 460, 0.26, 0.15, 1, 0.007, back ? 400 : 2200);
    this.tone(back ? 605 : 1010, 0.125, 0.05, 540, 0.045);
    if (kind === 'start') { this.tone(490, 0.37, 0.2, 510, 0.14); this.tone(760, 0.46, 0.19, 740, 0.25); }
  }
  /** Filtered racket strike, with the perfect-timing cue if applicable. */
  racketHit(speed: number, perfect = false): void {
    const power = Math.max(0, Math.min(1, speed / 52));
    this.noise(2000 + power * 2000, 0.11, 0.22 + 0.38 * power);
    if (perfect) this.ting();
  }
  /** Perfect-timing accent. */
  ting(): void { this.tone(1800, 0.12, 0.2); }
  /** A new private message: short, rising, unlike any sound of play. */
  message(): void { this.tone(660, 0.22, 0.16, 990); }
  /** Low smash accent. */
  smashBoom(speed: number): void { this.tone(90, 0.24, 0.12 + 0.22 * Math.min(1, Math.max(0, speed / 52)), 51); }
  /** A muted soft racket contact. */
  softTap(): void { this.noise(750, 0.1, 0.25); }
  /** Cork contacting the floor. */
  floorTap(): void { this.noise(400, 0.07, 0.16); }
  /** Shuttle brushing the net. */
  netRustle(): void { this.noise(1400, 0.19, 0.22, 0.7); }
  /** One of three pivot shoe pitches. */
  squeak(index = 0): void { const hz = 1050 + Math.abs(index % 3) * 175; this.tone(hz, 0.13, 0.12, hz * 1.33); this.noise(hz, 0.085, 0.10, 4); }
  /** Referee cue. */
  whistle(): void { this.tone(2450, 0.24, 0.16, 2650); }
  /** Synthetic crowd anticipation or point celebration. */
  crowd(kind: 'ooh' | 'cheer'): void {
    const cheer = kind === 'cheer';
    this.noise(cheer ? 1000 : 440, cheer ? 0.78 : 0.58, cheer ? 0.24 : 0.18, 0.65, cheer ? 0.075 : 0.12);
  }
}
