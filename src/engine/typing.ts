import type { WordSource } from './words';

/**
 * The typing engine: a pure state machine with no DOM or rendering concerns.
 *
 * Definitions (documented in README):
 *  - A keystroke is any inserted character, including the space that submits a word.
 *    Backspace is not a keystroke.
 *  - Accuracy = correct keystrokes / all keystrokes. Mistakes you later fix still count,
 *    so accuracy reflects how cleanly you typed, not only the final text.
 *  - Net WPM = (characters of correctly submitted words + their spaces) / 5 / minutes.
 *    Raw WPM = all keystrokes / 5 / minutes.
 *  - Uncorrected errors = wrong, extra and missed characters left in submitted words.
 *    Corrected errors = wrong keystrokes that were later fixed.
 */

export type EngineMode = 'test' | 'free';

export interface WordState {
  target: string;
  typed: string;
  submitted: boolean;
  /** Any incorrect keystroke happened while on this word. */
  everWrong: boolean;
}

export type KeyEvent =
  | { type: 'char'; correct: boolean; extra: boolean; wordIndex: number; charIndex: number; progress: number }
  | { type: 'submit'; wordIndex: number; word: string; correct: boolean; perfect: boolean; streak: number }
  | { type: 'back'; wordIndex: number; crossedWord: boolean }
  | { type: 'none' };

export const MAX_EXTRA = 12;
/** In untimed modes, pauses longer than this stop counting toward elapsed time. */
export const IDLE_CAP_MS = 3000;

export interface Stats {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  correctKeys: number;
  incorrectKeys: number;
  correctChars: number;
  incorrectChars: number;
  correctedErrors: number;
  wordsCompleted: number;
  streak: number;
  longestStreak: number;
  elapsedMs: number;
}

export class TypingEngine {
  readonly words: WordState[] = [];
  index = 0;
  correctKeys = 0;
  incorrectKeys = 0;
  streak = 0;
  longestStreak = 0;
  wordsCompleted = 0;
  startedAt: number | null = null;
  lastKeyAt: number | null = null;
  /** Active typing time with idle gaps capped (used for untimed modes). */
  activeMs = 0;
  finished = false;

  constructor(private source: WordSource | null, readonly mode: EngineMode = 'test', private lookahead = 60) {
    if (mode === 'test') this.fill();
    else this.words.push({ target: '', typed: '', submitted: false, everWrong: false });
  }

  get current(): WordState {
    return this.words[this.index];
  }

  private fill() {
    if (!this.source) return;
    while (this.words.length - this.index < this.lookahead) {
      this.words.push({ target: this.source.next(), typed: '', submitted: false, everWrong: false });
    }
  }

  private tick(now: number) {
    if (this.startedAt === null) {
      this.startedAt = now;
    } else if (this.lastKeyAt !== null) {
      this.activeMs += Math.min(now - this.lastKeyAt, IDLE_CAP_MS);
    }
    this.lastKeyAt = now;
  }

  /** Insert one character (any printable char, or ' ' to submit). */
  input(ch: string, now = performance.now()): KeyEvent {
    if (this.finished) return { type: 'none' };
    if (ch === ' ' || ch === '\n' || ch === '\t') return this.space(now);
    if (ch.length !== 1 && [...ch].length !== 1) return { type: 'none' };

    const w = this.current;
    if (this.mode === 'free') {
      if (w.typed.length >= 40) return { type: 'none' };
      this.tick(now);
      w.typed += ch;
      this.correctKeys++;
      return { type: 'char', correct: true, extra: false, wordIndex: this.index, charIndex: w.typed.length - 1, progress: Math.min(1, w.typed.length / 7) };
    }

    if (w.typed.length >= w.target.length + MAX_EXTRA) return { type: 'none' };
    this.tick(now);
    const i = w.typed.length;
    const extra = i >= w.target.length;
    const correct = !extra && w.target[i] === ch;
    w.typed += ch;
    if (correct) this.correctKeys++;
    else {
      this.incorrectKeys++;
      w.everWrong = true;
    }
    return { type: 'char', correct, extra, wordIndex: this.index, charIndex: i, progress: this.correctPrefix(w) / w.target.length };
  }

  private correctPrefix(w: WordState): number {
    let n = 0;
    while (n < w.typed.length && n < w.target.length && w.typed[n] === w.target[n]) n++;
    return n;
  }

  private space(now: number): KeyEvent {
    const w = this.current;
    if (w.typed.length === 0) return { type: 'none' };
    this.tick(now);
    if (this.mode === 'free') w.target = w.typed;
    const correct = w.typed === w.target;
    if (correct) this.correctKeys++;
    else {
      this.incorrectKeys++;
      w.everWrong = true;
    }
    w.submitted = true;
    this.wordsCompleted++;
    if (correct) {
      this.streak++;
      this.longestStreak = Math.max(this.longestStreak, this.streak);
    } else this.streak = 0;
    const ev: KeyEvent = { type: 'submit', wordIndex: this.index, word: w.target, correct, perfect: correct && !w.everWrong, streak: this.streak };
    this.index++;
    if (this.mode === 'free') {
      this.words.push({ target: '', typed: '', submitted: false, everWrong: false });
    } else this.fill();
    return ev;
  }

  backspace(): KeyEvent {
    if (this.finished) return { type: 'none' };
    const w = this.current;
    if (w.typed.length > 0) {
      w.typed = w.typed.slice(0, -1);
      return { type: 'back', wordIndex: this.index, crossedWord: false };
    }
    return this.stepBack() ? { type: 'back', wordIndex: this.index, crossedWord: true } : { type: 'none' };
  }

  /** Ctrl/Alt+Backspace: clear the current word (or step back into the previous one). */
  deleteWord(): KeyEvent {
    if (this.finished) return { type: 'none' };
    const w = this.current;
    if (w.typed.length > 0) {
      w.typed = '';
      return { type: 'back', wordIndex: this.index, crossedWord: false };
    }
    if (this.stepBack()) {
      this.current.typed = '';
      return { type: 'back', wordIndex: this.index, crossedWord: true };
    }
    return { type: 'none' };
  }

  /** Re-enter the previous word only if it was submitted with mistakes (free mode: always). */
  private stepBack(): boolean {
    if (this.index === 0) return false;
    const prev = this.words[this.index - 1];
    const allowed = this.mode === 'free' || prev.typed !== prev.target;
    if (!allowed) return false;
    if (this.mode === 'free') {
      this.words.pop();
    }
    if (prev.typed === prev.target) this.streak = Math.max(0, this.streak - 1);
    prev.submitted = false;
    this.wordsCompleted = Math.max(0, this.wordsCompleted - 1);
    this.index--;
    return true;
  }

  /** Elapsed milliseconds. Timed modes pass `limitMs` to use the wall clock. */
  elapsed(now = performance.now(), limitMs?: number): number {
    if (this.startedAt === null) return 0;
    if (limitMs !== undefined) return Math.min(now - this.startedAt, limitMs);
    const sinceLast = this.lastKeyAt === null ? 0 : Math.min(now - this.lastKeyAt, IDLE_CAP_MS);
    return this.activeMs + (this.finished ? 0 : sinceLast);
  }

  stats(elapsedMs: number, includePartial = true): Stats {
    let correctChars = 0;
    let incorrectChars = 0;
    let netChars = 0;
    let wrongTypedLeft = 0;
    for (let i = 0; i <= this.index && i < this.words.length; i++) {
      const w = this.words[i];
      const isCurrent = i === this.index;
      if (isCurrent && (!includePartial || w.typed.length === 0)) continue;
      const len = Math.max(w.typed.length, isCurrent ? 0 : w.target.length);
      for (let c = 0; c < len; c++) {
        const t = w.typed[c];
        if (t !== undefined && t === w.target[c]) correctChars++;
        else if (t !== undefined || !isCurrent) incorrectChars++;
        if (t !== undefined && t !== w.target[c]) wrongTypedLeft++;
      }
      if (!isCurrent) {
        if (w.typed === w.target) {
          netChars += w.target.length + 1;
          correctChars++; // the space
        } else wrongTypedLeft++; // the space that submitted a wrong word

      } else if (w.target.startsWith(w.typed)) {
        netChars += w.typed.length;
      }
    }
    const minutes = elapsedMs / 60000;
    const keys = this.correctKeys + this.incorrectKeys;
    const wpm = minutes > 0 ? netChars / 5 / minutes : 0;
    const rawWpm = minutes > 0 ? keys / 5 / minutes : 0;
    const accuracy = keys > 0 ? (this.correctKeys / keys) * 100 : 100;
    return {
      wpm,
      rawWpm,
      accuracy,
      correctKeys: this.correctKeys,
      incorrectKeys: this.incorrectKeys,
      correctChars,
      incorrectChars,
      correctedErrors: Math.max(0, this.incorrectKeys - wrongTypedLeft),
      wordsCompleted: this.wordsCompleted,
      streak: this.streak,
      longestStreak: this.longestStreak,
      elapsedMs,
    };
  }
}
