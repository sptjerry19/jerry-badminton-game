import { mulberry32 } from './rng';

export type MusicVoice = 'pad' | 'bass' | 'pluck' | 'arp' | 'hat' | 'kick';
/** One note of a phrase. `beat` and `length` are in beats, `level` is a share of the level of its voice. */
export interface MusicNote { voice: MusicVoice; beat: number; length: number; midi: number; level: number }
interface Sound {
  level: number;
  /** Seconds to full level, and from there to silence once a held note ends. A note without `release` dies away over its length. */
  attack: number; release?: number;
  /** Absent: noise. Two detunings (cents) make two oscillators that beat slowly. */
  wave?: OscillatorType; detune?: readonly number[];
  /** Starts this many times higher and falls to pitch at once, as a drum does. */
  drop?: number;
  /** Share sent to the echo, and place from left (-1) to right (1). */
  echo?: number; pan?: number;
}

/** The whole piece: an original 16-bar loop in F major and D minor. Notes are MIDI numbers, times are seconds unless said otherwise. */
export const menuMusic = {
  bpm: 84,
  seed: 2027,
  /** Level of the music under the interface sounds. */
  level: 0.6,
  fadeIn: 1.6, fadeOut: 0.9,
  /** Notes are handed to Web Audio this far ahead, looked at this often. The lobby can hold the page up while it loads models. */
  ahead: 1.5, every: 0.5,
  phraseBeats: 8,
  /** One chord per phrase of two bars. `tones` are the notes a melody may use over it, all of them free of clashes with the pad. */
  chords: [
    { name: 'Dm9', bass: 38, pad: [53, 57, 60, 64], tones: [69, 72, 74, 76, 81] },
    { name: 'Bbmaj9', bass: 34, pad: [53, 57, 60, 62], tones: [69, 72, 74, 77, 81] },
    { name: 'Fmaj9', bass: 41, pad: [52, 55, 57, 60], tones: [67, 69, 72, 76, 79] },
    { name: 'C6/9', bass: 36, pad: [52, 55, 57, 62], tones: [67, 69, 74, 76, 79] },
    { name: 'Gm9', bass: 43, pad: [53, 58, 62, 69], tones: [67, 69, 74, 77, 79] },
    { name: 'Am7', bass: 45, pad: [52, 55, 57, 60], tones: [67, 69, 72, 76, 79] },
    { name: 'Bbmaj9', bass: 34, pad: [53, 57, 60, 62], tones: [69, 72, 74, 77, 81] },
    { name: 'C9sus4', bass: 36, pad: [53, 55, 58, 62], tones: [67, 72, 74, 77, 79] },
  ],
  /** Melodies of one phrase: beat, then place in `tones`. Every time round the loop deals them out in another order. */
  motifs: [
    [[0, 2], [1.5, 3], [3, 1], [5.5, 2]],
    [[0.5, 0], [2, 1], [3.5, 3], [4.5, 2]],
    [[0, 4], [1.5, 3], [3, 2], [4, 1], [6.5, 0]],
    [[1, 1], [2.5, 2], [4, 3], [7, 2]],
    [[0, 1], [1.5, 2], [2.5, 4], [5, 3], [6.5, 2]],
    [[2, 3], [3.5, 1], [6, 2]],
    [[0, 2], [1, 1], [2.5, 0], [4.5, 1], [6, 3]],
    [[1.5, 4], [3, 3], [4.5, 1]],
  ],
  /** Broken chord under the melody, one pad note every half beat. */
  arp: [0, 2, 1, 3, 2, 1, 3, 2],
  /** Bass of a phrase: beat, length. */
  bass: [[0, 2.5], [3, 0.75], [4, 2.5], [7, 0.75]],
  /** First phrase of the loop with each layer; every `rest`-th time round goes without drums. */
  enter: { hat: 2, kick: 4, arp: 4 }, rest: 4,
  /** Lengths in beats of the notes that die away, and how far a level may stray. */
  lengths: { pluck: 2.5, arp: 1.25, hat: 0.15, kick: 0.4 }, stray: 0.2,
  sounds: {
    pad: { wave: 'sawtooth', detune: [-5, 5], level: 0.027, attack: 1.3, release: 1.5 },
    bass: { wave: 'triangle', level: 0.085, attack: 0.04, release: 0.25 },
    pluck: { wave: 'triangle', level: 0.11, attack: 0.008, echo: 0.4, pan: -0.2 },
    arp: { wave: 'triangle', level: 0.04, attack: 0.012, echo: 0.2, pan: 0.3 },
    hat: { level: 0.018, attack: 0.004, pan: 0.15 },
    kick: { wave: 'sine', drop: 2, level: 0.09, attack: 0.006 },
  } satisfies Record<MusicVoice, Sound> as Record<MusicVoice, Sound>,
  kickNote: 33,
  /** The pad opens and closes slowly around `hz`. */
  padFilter: { hz: 720, sweep: 240, rate: 0.06 }, hatFilter: 6500,
  /** Echo a dotted eighth later; each repeat is duller and weaker. */
  echo: { beats: 0.75, feedback: 0.35, hz: 1800, pan: 0.35 },
};

/** Melodies of one time round the loop, shuffled the same way on every device. */
function deal(turn: number): number[] {
  const random = mulberry32(menuMusic.seed + turn * 7919), order = menuMusic.motifs.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  return order;
}

/** Notes of phrase `n`, counted from the start of the music, in order of time. The same `n` always gives the same notes. */
export function phraseNotes(n: number): MusicNote[] {
  const m = menuMusic, size = m.chords.length, place = n % size, turn = Math.floor(n / size), chord = m.chords[place]!;
  const random = mulberry32(m.seed + n * 104729), about = (level = 1) => level * (1 - m.stray * random());
  const notes: MusicNote[] = chord.pad.map(midi => ({ voice: 'pad', beat: 0, length: m.phraseBeats, midi, level: 1 }));
  for (const [beat, length] of m.bass) notes.push({ voice: 'bass', beat: beat!, length: length!, midi: chord.bass, level: length! < 1 ? 0.6 : 1 });
  for (const [beat, tone] of m.motifs[deal(turn)[place % m.motifs.length]!]!) notes.push({ voice: 'pluck', beat: beat!, length: m.lengths.pluck, midi: chord.tones[tone!]!, level: about() });
  const drums = turn % m.rest !== m.rest - 1;
  for (let half = 0; half < m.phraseBeats * 2; half++) {
    const beat = half / 2;
    if (place >= m.enter.arp) notes.push({ voice: 'arp', beat, length: m.lengths.arp, midi: chord.pad[m.arp[half % m.arp.length]!]!, level: about() });
    if (drums && place >= m.enter.hat && half % 2) notes.push({ voice: 'hat', beat, length: m.lengths.hat, midi: 0, level: about() });
    if (drums && place >= m.enter.kick && half % 4 === 0) notes.push({ voice: 'kick', beat, length: m.lengths.kick, midi: m.kickNote, level: 1 });
  }
  return notes.sort((a, b) => a.beat - b.beat);
}

/** The music from one fade-in to the end of its fade-out. */
interface Run {
  out: GainNode; into: Record<MusicVoice, AudioNode>; echo: AudioNode;
  /** All that has to be let go at the end; notes leave earlier, once they are over. */
  live: Set<() => void>;
  timer?: ReturnType<typeof setInterval>;
  began: number;
  /** Phrase being handed over, when it starts, and its next note. */
  phrase: number; start: number; notes: MusicNote[]; next: number;
}

/** Quiet synthesized music for the menus. Runs no timer and holds no nodes while it is silent. */
export class MenuMusic {
  private ctx?: BaseAudioContext;
  private bus?: AudioNode;
  private noise?: AudioBuffer;
  private run?: Run;
  private readonly fading = new Set<() => void>();
  /** Where to go on after a break. */
  private phrase = 0;
  private open = false;
  private on = true;
  private heard = true;
  constructor(private readonly page: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> | undefined = globalThis.document) {
    page?.addEventListener('visibilitychange', this.follow);
  }
  /** Whether it should be playing, if the browser lets it and the tab is in view. */
  get wanted(): boolean { return this.open && this.on && this.heard; }
  /** Whether it is playing and not on its way out. */
  get playing(): boolean { return this.run !== undefined; }
  /** Give it an audio context, and the node to play into. */
  connect(ctx: BaseAudioContext, bus: AudioNode): void {
    this.ctx = ctx; this.bus = bus;
    ctx.addEventListener('statechange', this.follow);
    this.follow();
  }
  /** A menu is open, or the court is on screen. */
  play(open: boolean): void { this.open = open; this.follow(); }
  /** The player's own switch for the music. */
  enable(on: boolean): void { this.on = on; this.follow(); }
  /** Whether any sound can be heard at all; without it the music rests. */
  hear(heard: boolean): void { this.heard = heard; this.follow(); }
  /** Stop at once and let go of everything. */
  dispose(): void {
    this.open = false;
    this.page?.removeEventListener('visibilitychange', this.follow); this.ctx?.removeEventListener('statechange', this.follow);
    this.stop();
    for (const end of [...this.fading]) end();
  }

  private readonly follow = (): void => {
    const play = this.wanted && this.ctx?.state === 'running' && !this.page?.hidden;
    if (play === this.playing) return;
    if (play) this.start(); else this.stop();
  };
  private start(): void {
    const c = this.ctx!, { level, fadeIn, padFilter, hatFilter, echo, sounds, bpm, every } = menuMusic, now = c.currentTime;
    const out = c.createGain(), pad = c.createBiquadFilter(), hat = c.createBiquadFilter(), sweep = c.createOscillator(), depth = c.createGain();
    const delay = c.createDelay(2), dull = c.createBiquadFilter(), again = c.createGain(), side = c.createStereoPanner();
    const nodes: AudioNode[] = [out, pad, hat, sweep, depth, delay, dull, again, side];
    out.gain.value = 0; out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(level, now + fadeIn); out.connect(this.bus!);
    pad.type = 'lowpass'; pad.frequency.value = padFilter.hz; pad.Q.value = 0.4;
    sweep.frequency.value = padFilter.rate; depth.gain.value = padFilter.sweep; sweep.connect(depth); depth.connect(pad.frequency); sweep.start(now);
    hat.type = 'highpass'; hat.frequency.value = hatFilter;
    delay.delayTime.value = echo.beats * 60 / bpm; dull.type = 'lowpass'; dull.frequency.value = echo.hz; again.gain.value = echo.feedback; side.pan.value = echo.pan;
    delay.connect(dull); dull.connect(again); again.connect(delay); dull.connect(side); side.connect(out);
    const place = (voice: MusicVoice): AudioNode => {
      const pan = c.createStereoPanner(); pan.pan.value = sounds[voice].pan ?? 0; pan.connect(out); nodes.push(pan); return pan;
    };
    const into = { pad, hat, bass: out, kick: out, pluck: place('pluck'), arp: place('arp') };
    pad.connect(out); hat.connect(place('hat'));
    const run: Run = { out, into, echo: delay, live: new Set([() => { sweep.stop(); for (const n of nodes) n.disconnect(); }]),
      began: now, phrase: this.phrase, start: now + 0.05, notes: phraseNotes(this.phrase), next: 0 };
    this.run = run; this.schedule(run);
    run.timer = setInterval(() => this.schedule(run), every * 1000);
  }
  private stop(): void {
    const { run, ctx } = this;
    if (!run || !ctx) return;
    const { level, fadeIn, fadeOut } = menuMusic, now = ctx.currentTime, { gain } = run.out;
    this.run = undefined; clearInterval(run.timer);
    // On to the phrase after the one now heard; the one handed over may be the next already.
    this.phrase = run.phrase + (now < run.start ? 0 : 1);
    gain.cancelScheduledValues(now); gain.setValueAtTime(level * Math.min(1, (now - run.began) / fadeIn), now); gain.linearRampToValueAtTime(0, now + fadeOut);
    const end = () => { clearTimeout(timer); this.fading.delete(end); for (const drop of [...run.live]) drop(); run.live.clear(); };
    const timer = setTimeout(end, fadeOut * 1000 + 100);
    this.fading.add(end);
  }
  /** Hand over the notes that are due soon. */
  private schedule(run: Run): void {
    const { bpm, ahead, phraseBeats } = menuMusic, beat = 60 / bpm, now = this.ctx!.currentTime;
    for (;;) {
      if (run.next === run.notes.length) { run.start += phraseBeats * beat; run.notes = phraseNotes(++run.phrase); run.next = 0; }
      const note = run.notes[run.next]!, at = run.start + note.beat * beat;
      // The page was held up for longer than the notes lasted: go on from here instead of playing them all at once.
      if (at < now) { run.start += now + 0.05 - at; continue; }
      if (at >= now + ahead) return;
      run.next++; this.sound(run, note, at, note.length * beat);
    }
  }
  private sound(run: Run, { voice, midi, level }: MusicNote, at: number, length: number): void {
    const c = this.ctx!, s = menuMusic.sounds[voice], g = c.createGain(), peak = s.level * level, hz = 440 * 2 ** ((midi - 69) / 12), end = at + length + (s.release ?? 0);
    // Silent from the outset: a gain starts at 1, and one sample of that before `at` is a click.
    g.gain.value = 0; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + s.attack);
    if (s.release) { g.gain.setValueAtTime(peak, at + length); g.gain.linearRampToValueAtTime(0, end); }
    else g.gain.exponentialRampToValueAtTime(peak / 1000, end);
    g.connect(run.into[voice]);
    const nodes: AudioNode[] = [g];
    if (s.echo) { const send = c.createGain(); send.gain.value = s.echo; g.connect(send); send.connect(run.echo); nodes.push(send); }
    const sources = s.wave ? (s.detune ?? [0]).map(cents => {
      const osc = c.createOscillator();
      osc.type = s.wave!; osc.detune.value = cents; osc.frequency.setValueAtTime(hz * (s.drop ?? 1), at);
      if (s.drop) osc.frequency.exponentialRampToValueAtTime(hz, at + 0.06);
      return osc;
    }) : [this.hiss()];
    for (const source of sources) { source.connect(g); source.start(at); source.stop(end); }
    const drop = () => { run.live.delete(drop); for (const n of sources) { n.onended = null; n.stop(); n.disconnect(); } for (const n of nodes) n.disconnect(); };
    sources[0]!.onended = drop; run.live.add(drop);
  }
  private hiss(): AudioBufferSourceNode {
    const c = this.ctx!, source = c.createBufferSource();
    if (!this.noise) {
      this.noise = c.createBuffer(1, Math.ceil(c.sampleRate / 2), c.sampleRate);
      const data = this.noise.getChannelData(0), random = mulberry32(menuMusic.seed);
      for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    }
    source.buffer = this.noise;
    return source;
  }
}
