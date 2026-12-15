import { describe, it, expect } from 'vitest';
import { TypingEngine, IDLE_CAP_MS } from './typing';
import type { WordSource } from './words';

const src = (words: string[]): WordSource => {
  let i = 0;
  return { next: () => words[i++ % words.length] };
};
const typeStr = (e: TypingEngine, s: string, t0 = 0, step = 100) => {
  let t = t0;
  for (const ch of s) { e.input(ch, t); t += step; }
  return t;
};

describe('TypingEngine', () => {
  it('types correct characters and submits words', () => {
    const e = new TypingEngine(src(['the', 'quiet', 'garden']));
    typeStr(e, 'the ');
    expect(e.index).toBe(1);
    expect(e.words[0].submitted).toBe(true);
    expect(e.correctKeys).toBe(4);
    expect(e.incorrectKeys).toBe(0);
    expect(e.streak).toBe(1);
  });

  it('detects incorrect and extra characters', () => {
    const e = new TypingEngine(src(['sun']));
    const a = e.input('s', 0);
    const b = e.input('x', 1);
    expect(a).toMatchObject({ type: 'char', correct: true });
    expect(b).toMatchObject({ type: 'char', correct: false, extra: false });
    e.input('n', 2);
    const c = e.input('n', 3);
    expect(c).toMatchObject({ type: 'char', correct: false, extra: true });
  });

  it('ignores a space on an empty word', () => {
    const e = new TypingEngine(src(['a', 'b']));
    expect(e.input(' ', 0).type).toBe('none');
    expect(e.index).toBe(0);
  });

  it('backspace fixes mistakes; corrected errors are counted and accuracy drops', () => {
    const e = new TypingEngine(src(['moss', 'fern']));
    typeStr(e, 'mi');
    e.backspace();
    typeStr(e, 'oss ', 1000);
    const s = e.stats(60000);
    expect(e.words[0].typed).toBe('moss');
    expect(s.correctedErrors).toBe(1);
    expect(s.incorrectChars).toBe(0);
    expect(s.accuracy).toBeCloseTo((5 / 6) * 100, 5);
  });

  it('only steps back into a previous word that has mistakes', () => {
    const e = new TypingEngine(src(['one', 'two', 'six']));
    typeStr(e, 'one ');
    expect(e.backspace().type).toBe('none');
    typeStr(e, 'twx ', 1000);
    expect(e.index).toBe(2);
    const ev = e.backspace();
    expect(ev).toMatchObject({ type: 'back', crossedWord: true });
    expect(e.index).toBe(1);
    e.backspace();
    typeStr(e, 'o ', 2000);
    expect(e.words[1].typed).toBe('two');
    expect(e.index).toBe(2);
  });

  it('computes net WPM from correctly submitted words (5 chars per word)', () => {
    const e = new TypingEngine(src(['abcd']));
    // 10 correct words of "abcd " = 50 chars = 10 standard words, over one minute → 10 WPM
    typeStr(e, 'abcd '.repeat(10));
    const s = e.stats(60000);
    expect(s.wpm).toBeCloseTo(10, 5);
    expect(s.rawWpm).toBeCloseTo(10, 5);
    expect(s.accuracy).toBe(100);
    expect(s.wordsCompleted).toBe(10);
  });

  it('excludes wrong words from net WPM and counts missed characters', () => {
    const e = new TypingEngine(src(['abcd']));
    typeStr(e, 'abcd ab ');
    const s = e.stats(60000);
    expect(s.wpm).toBeCloseTo(1, 5);
    expect(s.incorrectChars).toBe(2); // "cd" missed
    expect(e.streak).toBe(0);
    expect(e.longestStreak).toBe(1);
  });

  it('caps idle gaps in untimed elapsed time', () => {
    const e = new TypingEngine(src(['a']));
    e.input('a', 0);
    e.input(' ', 100);
    e.input('a', 100 + 60_000);
    expect(e.elapsed(100 + 60_000)).toBe(100 + IDLE_CAP_MS);
  });

  it('uses the wall clock for timed modes', () => {
    const e = new TypingEngine(src(['a']));
    e.input('a', 1000);
    expect(e.elapsed(20_000, 15_000)).toBe(15_000);
    expect(e.elapsed(5_000, 15_000)).toBe(4_000);
  });

  it('marks perfect words only when no mistake was ever made', () => {
    const e = new TypingEngine(src(['leaf', 'leaf']));
    const ev1 = (typeStr(e, 'leaf'), e.input(' ', 999));
    e.input('x', 1000); e.backspace();
    typeStr(e, 'leaf', 1100);
    const ev2 = e.input(' ', 2000);
    expect(ev1).toMatchObject({ type: 'submit', perfect: true });
    expect(ev2).toMatchObject({ type: 'submit', correct: true, perfect: false });
  });

  it('free mode accepts any words and lets backspace cross words', () => {
    const e = new TypingEngine(null, 'free');
    typeStr(e, 'hello there');
    expect(e.wordsCompleted).toBe(1);
    expect(e.words[0].target).toBe('hello');
    for (let i = 0; i < 6; i++) e.backspace();
    expect(e.index).toBe(0);
    expect(e.current.typed).toBe('hello');
  });

  it('ctrl+backspace clears the word', () => {
    const e = new TypingEngine(src(['bramble']));
    typeStr(e, 'bram');
    e.deleteWord();
    expect(e.current.typed).toBe('');
  });
});
