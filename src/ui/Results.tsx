import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { Result } from '../session';
import { formatTime } from './format';

interface Props {
  result: Result;
  name: string;
  reduced: boolean;
  saved: boolean;
  onTryAgain: () => void;
  onNew: () => void;
  onSave: () => void;
  onDownload: () => Promise<void>;
  onShare: () => Promise<string>;
}

export function Results({ result, name, reduced, saved, onTryAgain, onNew, onSave, onDownload, onShare }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const wpmRef = useRef<HTMLSpanElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const s = result.stats;
  const plants = result.snapshot.plants.length;
  const untimed = result.mode !== 'sprint';

  useEffect(() => {
    const el = root.current!;
    const ctx = gsap.context(() => {
      const counter = { v: 0 };
      const setWpm = () => {
        if (wpmRef.current) wpmRef.current.textContent = String(Math.round(counter.v));
      };
      if (reduced) {
        counter.v = s.wpm;
        setWpm();
        gsap.fromTo('[data-r]', { opacity: 0 }, { opacity: 1, duration: 0.3 });
        return;
      }
      // Lead: the garden name and wpm rise; support follows with less travel; actions just fade.
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' }, delay: 0.25 });
      tl.fromTo('[data-r="title"]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7 }, 0)
        .fromTo('[data-r="lead"]', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.8 }, 0.08)
        .to(counter, { v: s.wpm, duration: 1.1, ease: 'power2.out', onUpdate: setWpm }, 0.08)
        .fromTo('[data-r="acc"]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7 }, 0.18)
        .fromTo('[data-r="stat"]', { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.6, stagger: { each: 0.045, ease: 'power1.in' } }, 0.3)
        .fromTo('[data-r="actions"]', { opacity: 0 }, { opacity: 1, duration: 0.5 }, 0.5);
    }, el);
    return () => ctx.revert();
  }, [result, reduced, s.wpm]);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    try {
      const msg = await fn();
      if (msg) setNote(msg);
    } catch {
      setNote('That didn’t work. Try again in a moment.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="results" ref={root} aria-labelledby="results-title">
      <h2 className="results__title" id="results-title" data-r="title">
        {name}
      </h2>
      <div className="results__headline">
        <p className="results__lead" data-r="lead">
          <span className="results__wpm" ref={wpmRef} aria-hidden="true">
            {reduced ? Math.round(s.wpm) : 0}
          </span>
          <span className="results__unit" aria-hidden="true">wpm</span>
          <span className="sr-only">{Math.round(s.wpm)} words per minute</span>
        </p>
        <p className="results__acc" data-r="acc">
          <span className="results__accnum">{Math.round(s.accuracy)}%</span> accuracy
        </p>
      </div>
      <dl className="results__stats">
        <div data-r="stat"><dt>Correct chars</dt><dd>{s.correctChars}</dd></div>
        <div data-r="stat"><dt>Incorrect chars</dt><dd>{s.incorrectChars}</dd></div>
        <div data-r="stat"><dt>Corrected</dt><dd>{s.correctedErrors}</dd></div>
        <div data-r="stat"><dt>Words</dt><dd>{s.wordsCompleted}</dd></div>
        <div data-r="stat"><dt>Best streak</dt><dd>{s.longestStreak}</dd></div>
        <div data-r="stat"><dt>{untimed ? 'Typing time' : 'Time'}</dt><dd>{formatTime(s.elapsedMs)}</dd></div>
        <div data-r="stat"><dt>Plants</dt><dd>{plants}</dd></div>
      </dl>
      <div className="results__actions" data-r="actions">
        <button type="button" className="btn btn--primary" onClick={onTryAgain}>Try again</button>
        <button type="button" className="btn" onClick={onNew}>New garden</button>
        <button type="button" className="btn" onClick={onSave} disabled={saved || plants === 0} aria-live="polite">{saved ? 'Saved to your garden' : 'Save garden'}</button>
        <button type="button" className="btn" disabled={busy !== null || plants === 0} onClick={() => run('dl', onDownload)}>{busy === 'dl' ? 'Preparing image…' : 'Download image'}</button>
        <button type="button" className="btn" disabled={busy !== null} onClick={() => run('share', onShare)}>{busy === 'share' ? 'Sharing…' : 'Share result'}</button>
      </div>
      <p className="results__note" aria-live="polite">{note || <span className="hint">Press <kbd>Tab</kbd> to try again</span>}</p>
    </section>
  );
}
