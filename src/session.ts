import { TypingEngine, type KeyEvent, type Stats } from './engine/typing';
import { createWordSource, type ContentKind, type WordSource } from './engine/words';
import { mulberry32, newSeed } from './engine/rng';
import { Garden, type GardenSnapshot } from './garden/garden';
import { sound } from './audio/sound';
import type { Mode, SessionStats } from './store/storage';

export type Phase = 'ready' | 'typing' | 'results';

export interface SessionConfig {
  mode: Mode;
  sprint: number;
  content: ContentKind;
}

export interface Result {
  stats: SessionStats;
  snapshot: GardenSnapshot;
  mode: Mode;
  modeDetail?: string;
}

/**
 * Glue between the typing engine, the garden and sound. Holds no React state; the UI
 * subscribes to `version` changes through useSyncExternalStore.
 */
export class Session {
  engine: TypingEngine;
  phase: Phase = 'ready';
  result: Result | null = null;
  version = 0;
  wordSeed = newSeed();
  private source: WordSource | null = null;
  private listeners = new Set<() => void>();
  /** Fired when a flower starts blooming (for the wordmark and sound). */
  onBloom: ((perfect: boolean) => void) | null = null;

  constructor(public garden: Garden, public config: SessionConfig) {
    this.engine = this.makeEngine();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;

  private emit() {
    this.version++;
    for (const l of this.listeners) l();
  }

  private makeEngine(): TypingEngine {
    if (this.config.mode === 'garden') {
      this.source = null;
      return new TypingEngine(null, 'free');
    }
    this.source = createWordSource(this.config.content, mulberry32(this.wordSeed));
    return new TypingEngine(this.source, 'test');
  }

  get timed(): boolean {
    return this.config.mode === 'sprint';
  }

  get limitMs(): number | undefined {
    return this.timed ? this.config.sprint * 1000 : undefined;
  }

  sourceAt(i: number): string | undefined {
    return this.source?.sourceAt?.(i);
  }

  /** Begin a fresh session. `repeat` keeps the same words; the garden always starts anew. */
  restart(config: SessionConfig = this.config, opts: { repeat?: boolean } = {}) {
    this.config = config;
    if (!opts.repeat) this.wordSeed = newSeed();
    this.engine = this.makeEngine();
    this.phase = 'ready';
    this.result = null;
    this.garden.reset(newSeed());
    this.emit();
  }

  elapsed(now = performance.now()): number {
    return this.engine.elapsed(now, this.limitMs);
  }

  stats(now = performance.now()): Stats {
    return this.engine.stats(this.elapsed(now));
  }

  remainingMs(now = performance.now()): number | null {
    if (!this.timed) return null;
    const limit = this.limitMs!;
    return this.engine.startedAt === null ? limit : Math.max(0, limit - (now - this.engine.startedAt));
  }

  char(ch: string) {
    if (this.phase === 'results') return;
    const ev = this.engine.input(ch);
    this.handle(ev);
  }

  backspace(word = false) {
    if (this.phase === 'results') return;
    const ev = word ? this.engine.deleteWord() : this.engine.backspace();
    if (ev.type === 'back' && this.config.mode === 'garden' && ev.crossedWord) {
      // Re-editing a word in garden mode re-plants it when it is submitted again.
      this.garden.forgetWord(ev.wordIndex);
    }
    if (ev.type !== 'none') this.emit();
  }

  private handle(ev: KeyEvent) {
    if (ev.type === 'none') return;
    if (this.phase === 'ready') this.phase = 'typing';
    const w = this.engine.words;
    if (ev.type === 'char') {
      const word = this.config.mode === 'garden' ? w[ev.wordIndex].typed : w[ev.wordIndex].target;
      this.garden.onChar(ev.wordIndex, word, ev.correct, ev.progress);
      if (ev.correct) sound.key();
      else sound.mistake();
    } else if (ev.type === 'submit') {
      this.garden.onSubmit(ev.wordIndex, ev.word, ev.perfect, ev.streak);
      if (!ev.correct) this.garden.onStreakBroken();
      sound.key();
      if (ev.correct) sound.word(ev.streak);
      setTimeout(() => {
        sound.bloom(ev.perfect);
        this.onBloom?.(ev.perfect);
      }, 140);
    }
    this.emit();
  }

  /** Called on a timer by the UI: ends sprints when time runs out. */
  tick(now = performance.now()) {
    if (this.phase === 'typing' && this.timed && this.engine.startedAt !== null && now - this.engine.startedAt >= this.limitMs!) {
      this.finish(now);
    }
  }

  finish(now = performance.now()) {
    if (this.phase === 'results') return;
    const s = this.engine.stats(this.elapsed(now), true);
    this.engine.finished = true;
    // Let the half-grown plant of an unfinished word bloom too: the garden settles complete.
    const cur = this.engine.current;
    if (cur && cur.typed.length > 0) this.garden.onSubmit(this.engine.index, cur.target || cur.typed, false, this.engine.streak);
    this.phase = 'results';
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
      mode: this.config.mode,
      modeDetail: this.config.mode === 'sprint' ? `${this.config.sprint}s` : this.config.mode === 'zen' ? this.config.content : undefined,
    };
    sound.finish();
    this.emit();
  }
}
