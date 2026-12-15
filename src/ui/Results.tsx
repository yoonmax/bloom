import { useEffect, useRef, useState } from 'react';
import type { Result } from '../session';
import { formatTime } from './format';

interface Props {
  result: Result;
  name: string;
  reduced: boolean;
  saved: boolean;
  canShare: boolean;
  onContinue: () => void;
  onNew: () => void;
  onMenu: () => void;
  onSave: () => void;
  onDownload: () => Promise<void>;
  onShare: () => Promise<string>;
}

/** Counts a number up once, quickly, as the stats arrive. */
function useCountUp(value: number, delayMs: number, reduced: boolean) {
  const [v, setV] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) return setV(value);
    let raf = 0;
    const t0 = performance.now() + delayMs;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / 900));
      setV(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, delayMs, reduced]);
  return v;
}

/** End of a session: the garden is the centrepiece; numbers sit small above it. */
export function Results({ result, name, reduced, saved, canShare, onContinue, onNew, onMenu, onSave, onDownload, onShare }: Props) {
  const s = result.stats;
  const wpm = useCountUp(Math.round(s.wpm), 450, reduced);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const firstRef = useRef<HTMLButtonElement>(null);
  const plants = result.snapshot.plants.length;

  useEffect(() => {
    const id = window.setTimeout(() => firstRef.current?.focus({ preventScroll: true }), reduced ? 0 : 900);
    return () => window.clearTimeout(id);
  }, [reduced]);

  const stats: [string, string][] = [
    [String(Math.round(wpm)), 'wpm'],
    [`${Math.round(s.accuracy)}%`, 'accuracy'],
    [String(s.wordsCompleted), s.wordsCompleted === 1 ? 'word' : 'words'],
    [formatTime(s.elapsedMs), 'time'],
    [String(plants), plants === 1 ? 'flower' : 'flowers'],
  ];

  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title" className="results__name">{name}</h2>
      <dl className="results__stats">
        {stats.map(([v, k]) => (
          <div key={k} className="results__stat">
            <dd>{v}</dd>
            <dt>{k}</dt>
          </div>
        ))}
      </dl>
      <div className="results__actions">
        <button ref={firstRef} type="button" className="quiet quiet--strong" onClick={onContinue}>keep growing</button>
        <button
          type="button"
          className="quiet"
          disabled={saved || plants === 0}
          onClick={() => {
            onSave();
            setNote('Saved to your gardens.');
          }}
        >
          {saved ? 'saved' : 'save garden'}
        </button>
        <button
          type="button"
          className="quiet"
          disabled={busy || plants === 0}
          onClick={async () => {
            setBusy(true);
            try {
              await onDownload();
              setNote('Image downloaded.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'preparing image…' : 'download image'}
        </button>
        {canShare && (
          <button type="button" className="quiet" disabled={plants === 0} onClick={async () => setNote(await onShare())}>
            share
          </button>
        )}
        <button type="button" className="quiet" onClick={onNew}>new garden</button>
        <button type="button" className="quiet" onClick={onMenu}>menu</button>
      </div>
      <p className="results__note" role="status">{note}</p>
    </section>
  );
}
