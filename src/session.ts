import { TypingEngine, type KeyEvent, type Stats } from './engine/typing';
import { createWordSource } from './engine/words';
import { mulberry32, newSeed } from './engine/rng';
import type { Garden, GardenSnapshot } from './garden/garden';
import { sound } from './audio/sound';
import type { SessionStats } from './store/storage';

export type Phase = 'ready' | 'typing' | 'results';

export interface Result {
  stats: SessionStats;
  snapshot: GardenSnapshot;
}

/**
 * One continuous, untimed session: glue between the typing engine, the garden and sound.
 * Holds no React state. Keystrokes notify `onKey` listeners (the word stream draws
 * itself imperatively); only phase changes notify React.
 */
export class Session {
  engine: TypingEngine;
  phase: Phase = 'ready';
  result: Result | null = null;
  private keyListeners = new Set<(ev: KeyEvent) => void>();
  private phaseListeners = new Set<() => void>();

  constructor(public garden: Garden) {
    this.engine = this.makeEngine();
  }

  onKey(fn: (ev: KeyEvent) => void) {
    this.keyListeners.add(fn);
    return () => void this.keyListeners.delete(fn);
  }

  subscribe = (fn: () => void) => {
    this.phaseListeners.add(fn);
    return () => void this.phaseListeners.delete(fn);
  };
  getPhase = () => this.phase;

  private setPhase(p: Phase) {
    if (p === this.phase) return;
    this.phase = p;
    for (const l of this.phaseListeners) l();
  }

  private makeEngine(): TypingEngine {
    return new TypingEngine(createWordSource(mulberry32(newSeed())), 'test', 40);
  }

  /** Fresh words. `newGarden` also lets the current plants settle away. */
  restart(opts: { newGarden?: boolean } = {}) {
    this.engine = this.makeEngine();
    this.result = null;
    if (opts.newGarden) this.garden.reset(newSeed());
    this.setPhase('ready');
    this.notify({ type: 'none' });
  }

  stats(now = performance.now()): Stats {
    return this.engine.stats(this.engine.elapsed(now));
  }

  char(ch: string) {
    if (this.phase === 'results') return;
    this.handle(this.engine.input(ch));
  }

  backspace(word = false) {
    if (this.phase === 'results') return;
    const ev = word ? this.engine.deleteWord() : this.engine.backspace();
    if (ev.type !== 'none') {
      sound.erase();
      this.notify(ev);
    }
  }

  private notify(ev: KeyEvent) {
    for (const l of this.keyListeners) l(ev);
  }

  private handle(ev: KeyEvent) {
    if (ev.type === 'none') return;
    const w = this.engine.words;
    if (ev.type === 'char') {
      this.garden.onChar(ev.wordIndex, w[ev.wordIndex].target, ev.correct, ev.progress);
      if (ev.correct) sound.key(ev.progress);
      else sound.mistake();
    } else if (ev.type === 'submit') {
      this.garden.onSubmit(ev.wordIndex, ev.word, ev.perfect, ev.streak);
      if (!ev.correct) this.garden.onStreakBroken();
      // The bloom is timed with the word stream's glide: both start on the space.
      sound.word(ev.streak, ev.correct);
      window.setTimeout(() => sound.bloom(ev.perfect), 120);
    }
    // Notify before the phase change so the stream has drawn the first letter.
    this.notify(ev);
    if (this.phase === 'ready') this.setPhase('typing');
  }

  /** Keep growing the same garden after the results. */
  resume() {
    if (this.phase !== 'results') return;
    this.engine.finished = false;
    this.result = null;
    this.setPhase('ready');
  }

  finish(now = performance.now()) {
    if (this.phase === 'results') return;
    const s = this.engine.stats(this.engine.elapsed(now), true);
    this.engine.finished = true;
    // Let the half-grown plant of an unfinished word bloom too: the garden settles complete.
    const cur = this.engine.current;
    if (cur && cur.typed.length > 0) this.garden.onSubmit(this.engine.index, cur.target, false, this.engine.streak);
    this.result = {
      stats: {
        wpm: s.wpm,
        rawWpm: s.rawWpm,
        accuracy: s.accuracy,
        correctChars: s.correctChars,
        incorrectChars: s.incorrectChars,
        correctedErrors: s.correctedErrors,
        wordsCompleted: s.wordsCompleted,
        longestStreak: s.longestStreak,
        elapsedMs: s.elapsedMs,
      },
      snapshot: this.garden.snapshot(),
    };
    if (s.wordsCompleted > 0) sound.finish();
    this.setPhase('results');
  }
}
