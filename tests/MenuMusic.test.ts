import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../src/core/AudioManager';
import { MenuMusic, menuMusic, phraseNotes } from '../src/core/MenuMusic';
import { GuestProfileStore, defaultSettings } from '../src/profile/GuestProfileStore';

const BEAT = 60 / menuMusic.bpm, PHRASE = menuMusic.phraseBeats * BEAT, LOOP = menuMusic.chords.length;

/** Remembers what was asked of it; its value is that of the last event that has been given. */
class Param {
  value = 0;
  readonly events: { kind: string; value: number; at: number }[] = [];
  private put(kind: string, value: number, at: number): this { this.events.push({ kind, value, at }); return this; }
  setValueAtTime(v: number, t: number): this { return this.put('set', v, t); }
  linearRampToValueAtTime(v: number, t: number): this { return this.put('line', v, t); }
  exponentialRampToValueAtTime(v: number, t: number): this { return this.put('curve', v, t); }
  cancelScheduledValues(t: number): this { return this.put('cancel', 0, t); }
}
class Node {
  readonly outs = new Set<unknown>();
  readonly gain = new Param(); readonly frequency = new Param(); readonly detune = new Param(); readonly Q = new Param();
  readonly pan = new Param(); readonly delayTime = new Param();
  type = ''; buffer: unknown = null; onended: (() => void) | null = null; from = NaN; to = Infinity;
  constructor(readonly made: string, private readonly ctx: FakeContext) {}
  connect(to: unknown): void { this.outs.add(to); this.ctx.connected.add(this); }
  disconnect(): void { this.outs.clear(); this.ctx.connected.delete(this); }
  start(at: number): void { this.from = at; this.ctx.sources.push(this); }
  stop(at = this.ctx.currentTime): void { this.to = Math.min(this.to, at); }
}
class FakeContext extends EventTarget {
  currentTime = 0; state = 'running'; readonly sampleRate = 100; readonly destination = {};
  readonly sources: Node[] = []; readonly connected = new Set<Node>(); readonly gains: Node[] = [];
  createGain(): Node { const n = new Node('gain', this); this.gains.push(n); return n; }
  createOscillator(): Node { return new Node('osc', this); }
  createBufferSource(): Node { return new Node('noise', this); }
  createBiquadFilter(): Node { return new Node('filter', this); }
  createDelay(): Node { return new Node('delay', this); }
  createStereoPanner(): Node { return new Node('pan', this); }
  createBuffer(_: number, length: number): unknown { const data = new Float32Array(length); return { getChannelData: () => data }; }
  async resume(): Promise<void> { this.go('running'); }
  async close(): Promise<void> { this.go('closed'); }
  go(state: string): void { this.state = state; this.dispatchEvent(new Event('statechange')); }
  /** Let audio and timers run on together. */
  pass(seconds: number): void {
    for (let left = Math.round(seconds * 20); left > 0; left--) {
      this.currentTime += 0.05; vi.advanceTimersByTime(50);
      for (const s of this.sources) if (s.to <= this.currentTime && s.onended) { const end = s.onended; s.onended = null; end(); }
    }
  }
}
class Page extends EventTarget {
  hidden = false;
  show(on: boolean): void { this.hidden = !on; this.dispatchEvent(new Event('visibilitychange')); }
}
function setup() {
  const ctx = new FakeContext(), page = new Page(), music = new MenuMusic(page as unknown as Document);
  const connect = () => music.connect(ctx as unknown as BaseAudioContext, ctx.destination as AudioNode);
  /** Notes heard so far, without the slow oscillator that moves the filter. */
  const notes = () => ctx.sources.filter(s => s.made === 'noise' || s.frequency.events.length > 0);
  return { ctx, page, music, connect, notes };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('MenuMusic notes', () => {
  it('gives the same notes for the same phrase, and other melodies the next time round', () => {
    for (let n = 0; n < LOOP * 4; n++) expect(phraseNotes(n)).toEqual(phraseNotes(n));
    const melody = (turn: number) => JSON.stringify(Array.from({ length: LOOP }, (_, i) => phraseNotes(turn * LOOP + i).filter(x => x.voice === 'pluck').map(x => [x.beat, x.midi])));
    expect(new Set([0, 1, 2, 3, 4, 5].map(melody)).size).toBe(6);
  });
  it('keeps every note inside its phrase, in order, and never strikes one twice', () => {
    for (let n = 0; n < LOOP * 4; n++) {
      const notes = phraseNotes(n), keys = notes.map(x => [x.voice, x.beat, x.midi].join());
      expect(new Set(keys).size).toBe(keys.length);
      expect(notes.every(x => x.beat >= 0 && x.beat < menuMusic.phraseBeats && x.length > 0 && x.level > 0 && x.level <= 1)).toBe(true);
      expect(notes.map(x => x.beat)).toEqual(notes.map(x => x.beat).sort((a, b) => a - b));
      expect(notes.filter(x => x.voice === 'pad').map(x => x.length)).toEqual([8, 8, 8, 8]);
      expect(notes.some(x => x.voice === 'pluck')).toBe(true);
    }
  });
  it('has no melody note a semitone or a minor ninth from a note of the chord under it', () => {
    for (const { name, pad, bass, tones } of menuMusic.chords) for (const tone of tones) for (const under of [...pad, bass]) {
      const apart = Math.abs(tone - under);
      expect([name, tone, under, apart === 1 || apart % 12 === 1]).toEqual([name, tone, under, false]);
    }
  });
});

describe('MenuMusic schedule', () => {
  it('plays each note of a whole loop and its seam once and on time', () => {
    const { ctx, music, connect, notes } = setup();
    music.play(true); connect(); ctx.pass(PHRASE * (LOOP + 1));
    const expected = Array.from({ length: LOOP + 1 }, (_, n) => phraseNotes(n).flatMap(x => {
      const copies = menuMusic.sounds[x.voice].detune?.length ?? 1;
      return Array<number>(copies).fill(0.05 + n * PHRASE + x.beat * BEAT);
    })).flat();
    const heard = notes().map(s => s.from).slice(0, expected.length);
    expect(heard).toHaveLength(expected.length);
    heard.forEach((at, i) => expect(at).toBeCloseTo(expected[i]!, 6));
    // The chords leave no hole: each one starts before the last has faded.
    const pads = notes().filter(s => s.type === 'sawtooth');
    for (let i = 8; i < pads.length; i++) expect(pads[i]!.from).toBeLessThan(pads[i - 8]!.to);
  });
  it('hands notes over in time and goes on calmly after the page was held up', () => {
    const { ctx, music, connect, notes } = setup();
    music.play(true); connect(); ctx.pass(4);
    const before = notes().length;
    ctx.currentTime += 20; vi.advanceTimersByTime(500);
    const late = notes().slice(before);
    expect(late.length).toBeGreaterThan(0);
    expect(late.length).toBeLessThan(40);
    expect(late.every(s => s.from >= ctx.currentTime)).toBe(true);
  });
  it('lets go of notes once they are over', () => {
    const { ctx, music, connect } = setup();
    music.play(true); connect(); ctx.pass(PHRASE);
    let most = 0;
    for (let i = 0; i < LOOP * 3; i++) { ctx.pass(PHRASE); most = Math.max(most, ctx.connected.size); }
    expect(most).toBeLessThan(90);
  });
});

describe('MenuMusic on and off', () => {
  it('waits for a menu, a context that runs, its switch and a level to be heard at', () => {
    const { ctx, music, connect } = setup();
    ctx.state = 'suspended'; connect(); music.play(true);
    expect([music.wanted, music.playing, vi.getTimerCount()]).toEqual([true, false, 0]);
    ctx.go('running'); expect(music.playing).toBe(true);
    for (const flip of [music.play, music.enable, music.hear]) {
      flip.call(music, false); expect([music.wanted, music.playing]).toEqual([false, false]);
      flip.call(music, true); expect(music.playing).toBe(true);
    }
    ctx.go('interrupted'); expect(music.playing).toBe(false);
  });
  it('fades in, fades out in about a second from where it is, and then leaves no timer and no node', () => {
    const { ctx, music, connect } = setup(), { level, fadeIn, fadeOut } = menuMusic;
    music.play(true); connect();
    const { events } = ctx.gains[0]!.gain;
    expect(events).toEqual([{ kind: 'set', value: 0, at: 0 }, { kind: 'line', value: level, at: fadeIn }]);
    ctx.pass(fadeIn / 2); music.play(false);
    const now = ctx.currentTime;
    expect(events.slice(2).map(e => e.kind)).toEqual(['cancel', 'set', 'line']);
    expect(events[3]!.value).toBeCloseTo(level * now / fadeIn, 6);
    expect(events[4]).toEqual({ kind: 'line', value: 0, at: now + fadeOut });
    expect(fadeOut).toBeGreaterThan(0.6); expect(fadeOut).toBeLessThan(1.3);
    ctx.pass(fadeOut - 0.1); expect(ctx.connected.size).toBeGreaterThan(0);
    ctx.pass(0.3); expect([ctx.connected.size, vi.getTimerCount()]).toEqual([0, 0]);
    const { length } = ctx.sources; ctx.pass(10); expect(ctx.sources).toHaveLength(length);
  });
  it('changes nothing when told twice, and comes back during a fade-out without a leftover', () => {
    const { ctx, music, connect } = setup();
    music.play(true); connect(); const { length } = ctx.sources;
    music.play(true); music.enable(true); expect(ctx.sources).toHaveLength(length);
    ctx.pass(3);
    for (let i = 0; i < 5; i++) { music.play(false); ctx.pass(0.1); music.play(true); ctx.pass(0.1); }
    ctx.pass(2); expect([music.playing, vi.getTimerCount()]).toEqual([true, 1]);
    music.play(false); ctx.pass(2); expect([ctx.connected.size, vi.getTimerCount()]).toEqual([0, 0]);
  });
  it('goes on with the phrase after the one last heard', () => {
    const { ctx, music, connect, notes } = setup();
    music.play(true); connect(); ctx.pass(PHRASE * 1.5); music.play(false); ctx.pass(5);
    const { length } = notes(); music.play(true);
    const pads = notes().slice(length).filter(s => s.type === 'sawtooth');
    expect(pads.map(s => Math.round(69 + 12 * Math.log2(s.frequency.events[0]!.value / 440)))).toEqual(menuMusic.chords[2]!.pad.flatMap(m => [m, m]));
  });
  it('rests while the tab is hidden', () => {
    const { ctx, page, music, connect } = setup();
    music.play(true); connect(); ctx.pass(2);
    page.show(false); ctx.pass(2); expect([music.playing, ctx.connected.size, vi.getTimerCount()]).toEqual([false, 0, 0]);
    page.show(true); expect(music.playing).toBe(true);
    page.show(false); music.play(false); page.show(true); expect(music.playing).toBe(false);
  });
  it('stops for good', () => {
    const { ctx, page, music, connect } = setup();
    music.play(true); connect(); ctx.pass(1); music.dispose();
    page.show(false); page.show(true); ctx.go('running');
    expect([music.playing, ctx.connected.size, vi.getTimerCount()]).toEqual([false, 0, 0]);
  });
});

describe('AudioManager with music', () => {
  const press = async (target: EventTarget, kind = 'pointerup') => { target.dispatchEvent(new Event(kind)); await vi.advanceTimersByTimeAsync(0); };
  it('starts with the first press, and obeys the sound switch and the volume', async () => {
    let made = 0;
    vi.stubGlobal('AudioContext', class extends FakeContext { constructor() { super(); made++; this.state = 'suspended'; } });
    const audio = new AudioManager(), page = new EventTarget(), { music } = audio;
    audio.wakeOn(page); audio.setVolume(0.7);
    await press(page); expect(made).toBe(0);
    music.play(true); expect(music.playing).toBe(false);
    await press(page, 'keydown'); expect([made, music.playing]).toEqual([1, true]);
    audio.setMuted(true); expect(music.playing).toBe(false);
    audio.setMuted(false); expect(music.playing).toBe(true);
    audio.setVolume(0); expect(music.playing).toBe(false);
    audio.setVolume(0.2); expect(music.playing).toBe(true);
    audio.dispose(); expect(music.playing).toBe(false);
  });
  it('stays silent without an error where there is no Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const audio = new AudioManager(), page = new EventTarget();
    audio.wakeOn(page); audio.music.play(true); await press(page);
    await expect(audio.unlock()).resolves.toBeUndefined();
    expect(audio.music.playing).toBe(false); audio.dispose();
  });
});

describe('music setting', () => {
  it('is on by default, is saved, and falls back alone in an older or damaged profile', () => {
    const disk = new Map<string, string>(), open = () => new GuestProfileStore(() => ({ length: disk.size, key: i => [...disk.keys()][i] ?? null,
      getItem: k => disk.get(k) ?? null, setItem: (k, v) => { disk.set(k, v); } }));
    expect(defaultSettings.music).toBe(true);
    const { profile } = open().open('default');
    open().save({ ...profile, settings: { ...profile.settings, music: false } });
    expect(open().open('default').profile.settings.music).toBe(false);
    const { music: _, ...old } = profile.settings;
    for (const settings of [{ ...old, volume: 0.2 }, { ...old, volume: 0.2, music: 'no' }]) {
      disk.set('badminton.profile.default', JSON.stringify({ ...profile, name: 'Linh', settings }));
      expect(open().open('default')).toMatchObject({ persisted: true, profile: { name: 'Linh', settings: { volume: 0.2, music: true } } });
    }
  });
});
