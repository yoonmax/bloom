import { useEffect, useRef, type RefObject } from 'react';
import type { Session } from '../session';
import { sound } from '../audio/sound';
import { WordStream } from './wordStream';

const SENTINEL = '  ';

interface Props {
  session: Session;
  /** Accepting input and visible. */
  live: boolean;
  reduced: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  lineRef: RefObject<HTMLDivElement | null>;
  onFinish: () => void;
}

/**
 * The typing line and its hidden input. The textarea stays mounted on every screen so
 * the begin button can focus it inside the tap (needed to raise mobile keyboards).
 */
export function TypingLine({ session, live, reduced, inputRef, lineRef, onFinish }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  const liveRef = useRef<HTMLSpanElement>(null);
  const streamRef = useRef<WordStream | null>(null);
  const liveFlag = useRef(live);
  liveFlag.current = live;
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const composing = useRef(false);
  const idle = useRef<number | undefined>(undefined);

  // The stream: created once, fed by keystrokes directly (no React renders per key).
  useEffect(() => {
    const stream = new WordStream(trackRef.current!, caretRef.current!, (w) => {
      if (liveRef.current) liveRef.current.textContent = w;
    });
    streamRef.current = stream;
    stream.reset(session.engine);
    const markActive = () => {
      const c = caretRef.current;
      if (!c) return;
      c.classList.remove('idle');
      window.clearTimeout(idle.current);
      idle.current = window.setTimeout(() => c.classList.add('idle'), 900);
    };
    const off = session.onKey((ev) => {
      if (ev.type === 'none') stream.reset(session.engine, true);
      else {
        stream.sync();
        markActive();
      }
    });
    const remeasure = () => stream.remeasure();
    document.fonts?.ready.then(remeasure);
    const ro = new ResizeObserver(remeasure);
    ro.observe(lineRef.current!);
    return () => {
      off();
      ro.disconnect();
      stream.destroy();
      window.clearTimeout(idle.current);
    };
  }, [session, lineRef]);

  useEffect(() => {
    if (streamRef.current) streamRef.current.reduced = reduced;
  }, [reduced]);

  // Native input: beforeinput is layout-independent and works with IME and mobile keyboards.
  useEffect(() => {
    const el = inputRef.current!;
    el.value = SENTINEL;
    const reset = () => {
      el.value = SENTINEL;
      el.setSelectionRange(SENTINEL.length, SENTINEL.length);
    };
    const onBefore = (e: InputEvent) => {
      if (composing.current || e.inputType === 'insertCompositionText') return;
      e.preventDefault();
      if (!liveFlag.current) return;
      sound.unlock();
      switch (e.inputType) {
        case 'insertText':
        case 'insertReplacementText':
          for (const ch of e.data ?? '') session.char(ch);
          break;
        case 'deleteContentBackward':
          session.backspace(false);
          break;
        case 'deleteWordBackward':
        case 'deleteSoftLineBackward':
        case 'deleteHardLineBackward':
          session.backspace(true);
          break;
      }
    };
    const onCompStart = () => {
      composing.current = true;
    };
    const onCompEnd = (e: CompositionEvent) => {
      composing.current = false;
      if (liveFlag.current) for (const ch of e.data ?? '') session.char(ch);
      reset();
    };
    const onInput = () => {
      // Fallback for browsers that ignore preventDefault on beforeinput.
      if (composing.current) return;
      if (el.value !== SENTINEL) {
        const v = el.value;
        if (liveFlag.current) {
          if (v.length > SENTINEL.length && v.startsWith(SENTINEL)) for (const ch of v.slice(SENTINEL.length)) session.char(ch);
          else if (v.length < SENTINEL.length) session.backspace(false);
        }
        reset();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (liveFlag.current) finishRef.current();
      } else if (e.key === 'Enter' || e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
        if (liveFlag.current) e.preventDefault();
      }
    };
    el.addEventListener('beforeinput', onBefore);
    el.addEventListener('compositionstart', onCompStart);
    el.addEventListener('compositionend', onCompEnd);
    el.addEventListener('input', onInput);
    el.addEventListener('keydown', onKey);
    el.addEventListener('select', reset);
    el.addEventListener('focus', reset);
    return () => {
      el.removeEventListener('beforeinput', onBefore);
      el.removeEventListener('compositionstart', onCompStart);
      el.removeEventListener('compositionend', onCompEnd);
      el.removeEventListener('input', onInput);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('select', reset);
      el.removeEventListener('focus', reset);
    };
  }, [session, inputRef]);

  // While playing, any key or tap brings focus back to the line.
  useEffect(() => {
    if (!live) return;
    const el = inputRef.current!;
    el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t === el || t.closest('button, a, input')) return;
      if (e.key.length === 1 || e.key === 'Backspace') el.focus({ preventScroll: true });
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('button, a, input')) {
        e.preventDefault();
        el.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [live, inputRef]);

  return (
    <div className={'line' + (live ? ' line--live' : '')} ref={lineRef}>
      <textarea
        ref={inputRef}
        className="line__input"
        aria-label="Type the word shown"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        tabIndex={live ? 0 : -1}
        rows={1}
      />
      <div className="stream" aria-hidden="true">
        <div className="stream__track" ref={trackRef}>
          <span className="caret" ref={caretRef} />
        </div>
      </div>
      <span className="sr-only" aria-live="polite">
        <span ref={liveRef} />
      </span>
    </div>
  );
}
