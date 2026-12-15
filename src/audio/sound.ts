/**
 * Soft, synthesized feedback. Nothing is sampled, so there are no licensing concerns.
 *
 * - Key: a soft, rounded tone that drops in pitch, plus a breath of low-passed air.
 * - Word: a plucked note from a pentatonic scale that climbs gently with the streak.
 * - Bloom: two detuned sine partials with a slow decay, like a small glass chime.
 * - Mistake: a low, muted thump — information, not punishment.
 */

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const BASE_HZ = 392; // G4

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private verb: ConvolverNode | null = null;
  private verbSend: GainNode | null = null;
  enabled = true;
  volume = 0.5;
  private lastKey = 0;

  /** Must be called from a user gesture (autoplay policy). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * 0.6;
    this.master.connect(comp).connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 0.25);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // A tiny synthetic room so the chimes have air around them.
    const irLen = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
    }
    this.verb = ctx.createConvolver();
    this.verb.buffer = ir;
    this.verbSend = ctx.createGain();
    this.verbSend.gain.value = 0.22;
    this.verbSend.connect(this.verb).connect(this.master);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v * 0.6, this.ctx.currentTime, 0.05);
  }

  private ready(): AudioContext | null {
    if (!this.enabled || this.volume <= 0 || !this.ctx || !this.master) return null;
    if (this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  key() {
    const ctx = this.ready();
    if (!ctx || !this.noise) return;
    const t = ctx.currentTime;
    // Rapid typing gets slightly quieter taps so fast bursts never become a rattle.
    const gap = t - this.lastKey;
    this.lastKey = t;
    const level = gap < 0.07 ? 0.6 : 0.9;
    // A soft, rounded "tok": a sine that drops in pitch, like a fingertip on wood,
    // with a breath of low-passed air. Never a mechanical click.
    const f = 480 + Math.random() * 160;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.05 * level, t + 0.003);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    o.connect(og).connect(this.master!);
    o.start(t);
    o.stop(t + 0.09);

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400 + Math.random() * 600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.03 * level, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(lp).connect(g).connect(this.master!);
    src.start(t, Math.random() * 0.2, 0.05);
  }

  /** Begin, and other menu moments: one warm pluck with a faint chime above it. */
  ui() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.pluck(ctx, t, BASE_HZ, 0.045);
    this.chime(ctx, t + 0.06, BASE_HZ * 3, 0.012);
  }

  word(streak: number, correct = true) {
    const ctx = this.ready();
    if (!ctx || !correct) return;
    const t = ctx.currentTime;
    const step = PENTATONIC[Math.min(PENTATONIC.length - 1, Math.floor(streak / 3) % PENTATONIC.length)];
    const f = BASE_HZ * Math.pow(2, (step + (Math.random() < 0.3 ? 12 : 0)) / 12);
    this.pluck(ctx, t, f, 0.05);
  }

  bloom(perfect: boolean) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    const root = BASE_HZ * 2 * Math.pow(2, PENTATONIC[Math.floor(Math.random() * 5)] / 12);
    this.chime(ctx, t, root, perfect ? 0.03 : 0.022);
    if (perfect) this.chime(ctx, t + 0.07, root * 1.5, 0.016);
  }

  mistake() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.13);
  }

  finish() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    [0, 4, 7, 12].forEach((st, i) => this.chime(ctx, t + i * 0.11, BASE_HZ * Math.pow(2, st / 12), 0.024));
  }

  private pluck(ctx: AudioContext, t: number, f: number, amp: number) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * 6, t);
    lp.frequency.exponentialRampToValueAtTime(f * 1.2, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(lp).connect(g);
    g.connect(this.master!);
    g.connect(this.verbSend!);
    o.start(t);
    o.stop(t + 0.55);
  }

  private chime(ctx: AudioContext, t: number, f: number, amp: number) {
    for (const [mult, a, dec] of [[1, 1, 1.6], [2.76, 0.28, 0.7], [1.003, 0.6, 1.4]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp * a, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g);
      g.connect(this.master!);
      g.connect(this.verbSend!);
      o.start(t);
      o.stop(t + dec + 0.05);
    }
  }
}

export const sound = new Sound();
