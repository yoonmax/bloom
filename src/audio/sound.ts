/**
 * bloom.'s sound: synthesized effects tuned to the ambient track, plus that track on a loop.
 *
 * Everything is in F♯ major pentatonic (F♯ G♯ A♯ C♯ D♯), the key of the music, so no
 * effect can clash with it, however fast or slowly you type.
 *
 * - Key: a rounded wooden "thock" (a sine that drops in pitch, like a felt-tipped mallet),
 *   a short band of air for crispness, and a faint glass note that climbs the scale as
 *   the word fills, panned gently from left to right across it.
 * - Space: a soft low thump under a kalimba note. Successive words walk a small melody
 *   instead of picking random notes, so a run of words sounds like a phrase.
 * - Bloom: petals opening (a breath of filtered air) and then a slow chord with a little
 *   chorus, washed in a dark room reverb.
 * - Mistake: a muted, low wooden knock. Information, not punishment.
 * - Erase: a quiet tick a step lower than a keystroke.
 *
 * Signal flow: voices → sfx bus → compressor → master → output, with a reverb send that
 * returns into the sfx bus. Music has its own bus straight into the master so it is
 * never pumped by the compressor.
 */

const ROOT = 369.99; // F♯4
const SCALE = [0, 2, 4, 7, 9]; // major pentatonic, in semitones
/** A gentle melodic contour; words step through it so runs sound like phrases. */
const MOTIF = [0, 2, 4, 3, 5, 4, 2, 3, 1, 2, 4, 6, 5, 3, 4, 2];
const MUSIC_URL = '/audio/dusk-ambient.mp3';
const MUSIC_LOOP = 104; // seconds, sample-exact in the file
const MUSIC_LEVEL = 0.5;
/** Master gain at full volume; the effects are mixed to sit around −20 LUFS while typing. */
const HEADROOM = 2.2;

const hz = (step: number, octave = 0) => {
  const n = SCALE.length;
  const o = Math.floor(step / n) + octave;
  const s = ((step % n) + n) % n;
  return ROOT * Math.pow(2, (SCALE[s] + 12 * o) / 12);
};

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private verbSend: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicBus: GainNode | null = null;
  private musicSrc: AudioBufferSourceNode | null = null;
  private musicBuf: Promise<AudioBuffer | null> | null = null;
  enabled = true;
  musicOn = true;
  volume = 0.5;
  private lastKey = 0;
  private phrase = 0;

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

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume * HEADROOM : 0;
    this.master.connect(ctx.destination);

    // Gentle glue so fast bursts stay even; slow attack keeps each transient's snap.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.006;
    comp.release.value = 0.18;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 1.15;
    this.sfx.connect(comp).connect(this.master);

    this.noise = this.makeNoise(ctx);
    const verb = ctx.createConvolver();
    verb.buffer = this.makeRoom(ctx, 2.6);
    this.verbSend = ctx.createGain();
    this.verbSend.gain.value = 0.32;
    // Keep mud out of the tail: only the upper mids ring in the room.
    const verbHp = ctx.createBiquadFilter();
    verbHp.type = 'highpass';
    verbHp.frequency.value = 280;
    this.verbSend.connect(verbHp).connect(verb).connect(this.sfx);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.master);

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  setVolume(v: number) {
    this.volume = v;
    this.applyMaster();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.applyMaster();
  }

  private applyMaster() {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.enabled ? this.volume * HEADROOM : 0, this.ctx.currentTime, 0.08);
  }

  // ——— music ———

  /** Starts (or resumes) the ambient loop with a slow fade. Call after unlock(). */
  startMusic() {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.musicOn) return;
    if (this.musicSrc) {
      this.musicBus.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime, 1.2);
      return;
    }
    if (!this.musicBuf) {
      this.musicBuf = fetch(MUSIC_URL)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null);
    }
    void this.musicBuf.then((buf) => {
      if (!buf || !this.musicOn || this.musicSrc || !this.musicBus) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      // Some decoders keep the MP3 encoder's leading padding; skip it so the loop stays seamless.
      const pad = Math.max(0, Math.min(0.06, buf.duration - MUSIC_LOOP));
      const lead = pad > 0.001 ? Math.min(pad, 1105 / buf.sampleRate) : 0;
      src.loopStart = lead;
      src.loopEnd = lead + Math.min(MUSIC_LOOP, buf.duration - lead);
      src.connect(this.musicBus);
      const t = ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setValueAtTime(0, t);
      this.musicBus.gain.linearRampToValueAtTime(MUSIC_LEVEL, t + 5);
      src.start(t, lead);
      this.musicSrc = src;
    });
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    if (on) this.startMusic();
    else {
      const src = this.musicSrc;
      this.musicSrc = null;
      this.musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      if (src) src.stop(ctx.currentTime + 2.5);
    }
  }

  /** Lowers the music a little under a moment (the end of a session). */
  private duck(amount: number, seconds: number) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.musicSrc) return;
    const g = this.musicBus.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(MUSIC_LEVEL * amount, t, 0.15);
    g.setTargetAtTime(MUSIC_LEVEL, t + seconds, 1.5);
  }

  // ——— effects ———

  private ready(): AudioContext | null {
    if (!this.enabled || this.volume <= 0 || !this.ctx || !this.sfx) return null;
    if (this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** A correct keystroke. `progress` is how much of the word is now typed (0–1). */
  key(progress = 0.5) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const gap = t - this.lastKey;
    this.lastKey = t;
    // Fast bursts get lighter taps, so a flurry stays a patter, never a rattle.
    const level = gap < 0.06 ? 0.62 : gap < 0.12 ? 0.82 : 1;
    const out = this.pan(ctx, (progress - 0.5) * 0.5);

    // Body: a felt-mallet thock. The fast downward sweep is what reads as "wood".
    const f = 190 * (1 + (Math.random() - 0.5) * 0.12);
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(f * 2.3, t);
    body.frequency.exponentialRampToValueAtTime(f, t + 0.022);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(0.16 * level, t + 0.0025);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    body.connect(bg).connect(out);
    body.start(t);
    body.stop(t + 0.1);

    // A second, inharmonic mode of the "block" gives it a hollow, resonant knock.
    const knock = ctx.createOscillator();
    knock.type = 'sine';
    knock.frequency.value = f * 2.76;
    const kg = ctx.createGain();
    kg.gain.setValueAtTime(0, t);
    kg.gain.linearRampToValueAtTime(0.035 * level, t + 0.002);
    kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    knock.connect(kg).connect(out);
    knock.start(t);
    knock.stop(t + 0.045);

    // Air: a very short band of noise where the ear is most sensitive, for crispness.
    this.air(ctx, t, out, 2600 + Math.random() * 1200, 1.1, 0.05 * level, 0.012);

    // Glint: a faint glass note that climbs the scale as the word fills.
    if (gap > 0.045) {
      const step = Math.round(progress * 5) + 5;
      this.tone(ctx, t + 0.004, hz(step, 0), 0.017 * level, 0.24, out, 0.14);
    }
  }

  /** Backspace: a quiet tick, a step lower than a keystroke. */
  erase() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(this.sfx!);
    o.start(t);
    o.stop(t + 0.08);
    this.air(ctx, t, this.sfx!, 1800, 0.9, 0.02, 0.01);
  }

  mistake() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    // A muted knock: low, rounded and short, with the highs rolled off.
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(96, t + 0.09);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(lp).connect(g).connect(this.sfx!);
    o.start(t);
    o.stop(t + 0.17);
  }

  /** The space after a word: a soft thump and the next note of the phrase. */
  word(streak: number, correct = true) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    // The spacebar's weight: a low sine thump felt more than heard.
    const th = ctx.createOscillator();
    th.type = 'sine';
    th.frequency.setValueAtTime(130, t);
    th.frequency.exponentialRampToValueAtTime(70, t + 0.06);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0, t);
    tg.gain.linearRampToValueAtTime(0.2, t + 0.004);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    th.connect(tg).connect(this.sfx!);
    th.start(t);
    th.stop(t + 0.15);
    this.air(ctx, t, this.sfx!, 1500, 0.8, 0.03, 0.02);

    if (!correct) {
      this.phrase = 0;
      return;
    }
    // Walk the motif; long streaks lift the phrase up an octave for a sense of flight.
    const step = MOTIF[this.phrase % MOTIF.length] + (streak >= 20 ? 5 : 0);
    this.phrase++;
    this.kalimba(ctx, t + 0.006, hz(step, 0), 0.07);
  }

  /** A flower opening: a breath of petals, then a slow chord blooming into the room. */
  bloom(perfect: boolean) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Petals: filtered noise whose band rises as the flower opens.
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + 0.42);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(0.022, t + 0.14);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    src.connect(bp).connect(ng);
    ng.connect(this.sfx!);
    ng.connect(this.verbSend!);
    src.start(t, Math.random() * 1.5, 0.7);

    // Chord: root, fifth and tenth of a scale note, slightly detuned pairs for shimmer.
    const base = Math.floor(Math.random() * 5);
    const notes = perfect ? [0, 2, 4, 7] : [0, 2, 4];
    notes.forEach((n, i) => {
      const f = hz(base + n, 1);
      const d = 0.15 + i * 0.045;
      for (const det of [-3, 3]) {
        this.tone(ctx, t + d, f * Math.pow(2, det / 1200), (perfect ? 0.016 : 0.013) / (1 + i * 0.35), 2.2 - i * 0.2, this.sfx!, 0.7, 0.02);
      }
    });
  }

  /** Begin: a warm upward arpeggio. */
  ui() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    [0, 2, 4, 5].forEach((s, i) => this.kalimba(ctx, t + i * 0.085, hz(s, 0), 0.06 - i * 0.008));
  }

  /** The end of a session: a falling phrase that resolves on the root, over lowered music. */
  finish() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.duck(0.6, 3.5);
    [7, 5, 4, 2, 0].forEach((s, i) => this.kalimba(ctx, t + i * 0.13, hz(s, 0), 0.06));
    [0, 2, 4].forEach((s, i) => this.tone(ctx, t + 0.7 + i * 0.03, hz(s, 1), 0.012, 3, this.sfx!, 0.8, 0.04));
  }

  // ——— instruments ———

  /**
   * A kalimba tine: a sine fundamental with a fast-decaying inharmonic overtone (the "ping"
   * of the metal tongue at roughly 5.4× the fundamental) and a little octave warmth.
   */
  private kalimba(ctx: AudioContext, t: number, f: number, amp: number) {
    const partials: [number, number, number][] = [
      [1, 1, 1.1],
      [2, 0.12, 0.35],
      [5.4, 0.22, 0.07],
    ];
    for (const [mult, a, dec] of partials) {
      this.tone(ctx, t, f * mult, amp * a, dec, this.sfx!, mult === 1 ? 0.35 : 0.15, 0.002);
    }
  }

  /** One enveloped sine into `out`, with an optional reverb send. */
  private tone(ctx: AudioContext, t: number, f: number, amp: number, dec: number, out: AudioNode, send = 0, attack = 0.004) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dec);
    o.connect(g).connect(out);
    if (send > 0 && this.verbSend) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.verbSend);
    }
    o.start(t);
    o.stop(t + attack + dec + 0.05);
  }

  /** A short burst of band-passed noise. */
  private air(ctx: AudioContext, t: number, out: AudioNode, f: number, q: number, amp: number, dec: number) {
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.001 + dec);
    src.connect(bp).connect(g).connect(out);
    src.start(t, Math.random() * 1.5, dec + 0.03);
  }

  private pan(ctx: AudioContext, p: number): AudioNode {
    if (!ctx.createStereoPanner) return this.sfx!;
    const n = ctx.createStereoPanner();
    n.pan.value = p;
    n.connect(this.sfx!);
    window.setTimeout(() => n.disconnect(), 400);
    return n;
  }

  private makeNoise(ctx: AudioContext) {
    const len = Math.floor(ctx.sampleRate * 2.2);
    const b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /**
   * A dark, decorrelated stereo room: exponential decay (T60 = `seconds`) with the highs
   * falling away faster than the lows, as air and soft surfaces absorb them.
   */
  private makeRoom(ctx: AudioContext, seconds: number) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const x = i / len;
        const env = Math.pow(10, (-3 * i) / len); // −60 dB at the end
        const k = 0.75 - 0.68 * x; // one-pole lowpass that closes over time
        lp += k * (Math.random() * 2 - 1 - lp);
        d[i] = lp * env * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
      }
    }
    return ir;
  }
}

export const sound = new Sound();
