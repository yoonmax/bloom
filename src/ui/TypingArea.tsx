import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Session } from '../session';
import type { CaretStyle } from '../store/storage';
import { sound } from '../audio/sound';

const SENTINEL = '  ';

interface Props {
  session: Session;
  version: number;
  caret: CaretStyle;
  reduced: boolean;
  onRestart: () => void;
  onFinish: () => void;
}

type WordView = 'done' | 'active' | 'pending';

const Word = memo(function Word({ target, typed, view, free }: { target: string; typed: string; view: WordView; free: boolean }) {
  const shown = free ? typed : target;
  const letters = [];
  for (let i = 0; i < shown.length; i++) {
    let cls = 'c';
    if (free) cls += ' ok';
    else if (i < typed.length) cls += typed[i] === target[i] ? ' ok' : ' bad';
    else if (view === 'done') cls += ' miss';
    letters.push(
      <span key={i} className={cls}>
        {shown[i]}
      </span>,
    );
  }
  if (!free && typed.length > target.length) {
    for (let i = target.length; i < typed.length; i++) {
      letters.push(
        <span key={'x' + i} className="c extra">
          {typed[i]}
        </span>,
      );
    }
  }
  const wrong = !free && view === 'done' && typed !== target;
  return <span className={'w' + (wrong ? ' w-err' : '') + (view === 'active' ? ' w-active' : '')}>{letters}</span>;
});

export function TypingArea({ session, version, caret, reduced, onRestart, onFinish }: Props) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);
  const idleTimer = useRef<number | undefined>(undefined);
  const composing = useRef(false);
  const [start, setStart] = useState(0);
  const [focused, setFocused] = useState(true);
  const engine = session.engine;
  const free = engine.mode === 'free';

  // New session → reset window.
  const engineRef = useRef(engine);
  if (engineRef.current !== engine) {
    engineRef.current = engine;
    if (start !== 0) setStart(0);
  }

  const focus = useCallback(() => inputRef.current?.focus({ preventScroll: true }), []);

  const markActive = useCallback(() => {
    const c = caretRef.current;
    if (!c) return;
    c.classList.remove('idle');
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => c.classList.add('idle'), 650);
    if (caret === 'seed' && !reduced) {
      c.animate([{ scale: '1.35 0.75' }, { scale: '1 1' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }, [caret, reduced]);

  // Native input handling: beforeinput is layout-independent and works with IME and mobile keyboards.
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
        default:
          return;
      }
      markActive();
    };
    const onCompStart = () => {
      composing.current = true;
    };
    const onCompEnd = (e: CompositionEvent) => {
      composing.current = false;
      for (const ch of e.data ?? '') session.char(ch);
      reset();
      markActive();
    };
    const onInput = () => {
      // Fallback for browsers that ignore preventDefault on beforeinput.
      if (composing.current) return;
      if (el.value !== SENTINEL) {
        const v = el.value;
        if (v.length > SENTINEL.length && v.startsWith(SENTINEL)) for (const ch of v.slice(SENTINEL.length)) session.char(ch);
        else if (v.length < SENTINEL.length) session.backspace(false);
        reset();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && session.phase !== 'ready') {
        e.preventDefault();
        onRestart();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (session.phase === 'typing') onFinish();
      } else if (e.key === 'Enter') {
        e.preventDefault();
      } else if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
      }
    };
    const keepCaretAtEnd = () => reset();
    el.addEventListener('beforeinput', onBefore);
    el.addEventListener('compositionstart', onCompStart);
    el.addEventListener('compositionend', onCompEnd);
    el.addEventListener('input', onInput);
    el.addEventListener('keydown', onKey);
    el.addEventListener('select', keepCaretAtEnd);
    return () => {
      el.removeEventListener('beforeinput', onBefore);
      el.removeEventListener('compositionstart', onCompStart);
      el.removeEventListener('compositionend', onCompEnd);
      el.removeEventListener('input', onInput);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('select', keepCaretAtEnd);
    };
  }, [session, markActive, onRestart, onFinish]);

  // Typing anywhere on the page focuses the input.
  useEffect(() => {
    const onDocKey = (e: KeyboardEvent) => {
      if (document.activeElement === inputRef.current) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.length === 1 && e.key !== ' ') focus();
    };
    window.addEventListener('keydown', onDocKey, true);
    return () => window.removeEventListener('keydown', onDocKey, true);
  }, [focus]);

  useEffect(() => {
    focus();
  }, [focus, engine]);

  // Measure after every render: scroll lines and place the caret.
  useLayoutEffect(() => {
    const lines = linesRef.current;
    const c = caretRef.current;
    if (!lines || !c) return;
    const active = lines.querySelector<HTMLElement>('.w-active');
    if (!active) return;
    const lineH = parseFloat(getComputedStyle(lines).lineHeight) || active.offsetHeight || 40;
    const top = active.offsetTop;
    const line = Math.round(top / lineH);
    if (line >= 2) {
      // Drop the first line and slide the remaining text up into its place.
      const words = lines.querySelectorAll<HTMLElement>('.w');
      const keepTop = top - lineH;
      let firstKept = 0;
      for (let i = 0; i < words.length; i++) {
        if (words[i].offsetTop >= keepTop - 2) {
          firstKept = i;
          break;
        }
      }
      if (firstKept > 0) {
        setStart((s) => s + firstKept);
        if (!reduced) {
          lines.animate([{ transform: `translateY(${lineH}px)` }, { transform: 'translateY(0)' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
        return;
      }
    }
    const typedLen = engine.current.typed.length;
    const letters = active.querySelectorAll<HTMLElement>('.c');
    let x: number;
    let y = top;
    let h = lineH;
    if (letters.length === 0) {
      x = active.offsetLeft;
      h = lineH * 0.62;
      y = top + lineH * 0.19;
      if (active.offsetHeight > lineH * 0.5) y = active.offsetTop + (active.offsetHeight - h) / 2;
    } else if (typedLen < letters.length) {
      const l = letters[typedLen];
      x = l.offsetLeft;
      y = l.offsetTop;
      h = l.offsetHeight;
    } else {
      const l = letters[letters.length - 1];
      x = l.offsetLeft + l.offsetWidth;
      y = l.offsetTop;
      h = l.offsetHeight;
    }
    c.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    c.style.height = `${h}px`;
  });

  const idx = engine.index;
  const end = free ? engine.words.length : Math.min(engine.words.length, idx + 48);
  const visible = [];
  for (let i = Math.min(start, idx); i < end; i++) {
    const w = engine.words[i];
    visible.push(<Word key={i} target={w.target} typed={w.typed} free={free} view={i < idx ? 'done' : i === idx ? 'active' : 'pending'} />);
  }
  const empty = free && engine.words.length === 1 && engine.current.typed === '';
  const quoteSource = !free && session.config.content === 'passages' ? session.sourceAt(idx) : undefined;

  return (
    <div className={'typing' + (focused ? '' : ' typing--blurred')} ref={boxRef} onMouseDown={(e) => { e.preventDefault(); focus(); }} data-version={version}>
      <textarea
        ref={inputRef}
        className="typing__input"
        aria-label={free ? 'Write anything. Each word plants something.' : 'Type the words shown'}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        inputMode="text"
        enterKeyHint="done"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <div className="typing__window" aria-hidden="true">
        <div className="typing__lines" ref={linesRef}>
          <div ref={caretRef} className={`caret caret--${caret}`} />
          {visible}
          {empty && <span className="typing__placeholder">Write anything. Each word plants something.</span>}
        </div>
      </div>
      {quoteSource && <p className="typing__source">{quoteSource}</p>}
      <p className="sr-only" aria-live="polite">
        {!free && engine.current ? `Next word: ${engine.current.target}` : ''}
      </p>
      {!focused && (
        <button type="button" className="typing__refocus" onMouseDown={(e) => { e.preventDefault(); focus(); }}>
          Click here or start typing to continue
        </button>
      )}
    </div>
  );
}
