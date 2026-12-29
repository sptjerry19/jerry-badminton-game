export function createSound(S) {
  let ctx, noise;
  function sound(k) {
    if (!S.sound || !S.vol || !window.AudioContext) return;
    if (!ctx) {
      if (k === 'hover') return;
      try {
        ctx = new AudioContext();
      } catch {
        return;
      }
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.27, ctx.sampleRate);
      const x = noise.getChannelData(0);
      for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    function play(freq, end, d, v, delay = 0, type = 'sine') {
      let s = type === 'air' ? ctx.createBufferSource() : ctx.createOscillator(),
        g = ctx.createGain(),
        start = t + delay;
      if (type === 'air') {
        let filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(freq, start);
        filter.frequency.exponentialRampToValueAtTime(end, start + d);
        s.buffer = noise;
        s.connect(filter);
        filter.connect(g);
      } else {
        s.type = type;
        s.frequency.setValueAtTime(freq, start);
        s.frequency.exponentialRampToValueAtTime(end, start + d);
        s.connect(g);
      }
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime((v * S.vol) / 100, start + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, start + d);
      g.connect(ctx.destination);
      s.start(start);
      s.stop(start + d + 0.01);
    }
    if (k === 'hover') play(1130, 780, 0.051, 0.038);
    else if (k === 'shot') {
      play(2200, 450, 0.12, 0.52, 0, 'air');
      play(480, 120, 0.107, 0.35, 0, 'triangle');
      play(1310, 910, 0.135, 0.13);
    } else if (k === 'sweep' || k === 'back' || k === 'start') {
      play(155, 46, 0.28, 0.35);
      play(k === 'back' ? 1850 : 460, k === 'back' ? 400 : 2200, 0.26, 0.15, 0, 'air');
      play(k === 'back' ? 605 : 1010, 540, 0.125, 0.05, 0.045);
      if (k === 'start') {
        play(490, 510, 0.37, 0.2, 0.14);
        play(760, 740, 0.46, 0.19, 0.25);
      }
    } else {
      play(750, 490, 0.113, 0.1);
      play(1170, 988, 0.16, 0.06, 0.034);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && ctx) ctx.suspend().catch(() => {});
    if (!document.hidden && ctx) ctx.resume().catch(() => {});
  });
  return sound;
}
