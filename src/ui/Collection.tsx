import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SavedGarden } from '../store/storage';
import { renderThumb, downloadGarden } from './exportImage';
import { Garden } from '../garden/garden';
import { GardenCanvas } from './GardenCanvas';
import { formatDate, formatTime, modeLabel } from './format';
import type { ThemeName } from '../garden/palette';

interface Props {
  gardens: SavedGarden[];
  theme: ThemeName;
  reduced: boolean;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onPlay: () => void;
}

const thumbs = new Map<string, string>();

function Thumb({ g, theme }: { g: SavedGarden; theme: ThemeName }) {
  const key = g.id + theme + g.garden.palette;
  const [src, setSrc] = useState(() => thumbs.get(key) ?? '');
  useEffect(() => {
    if (thumbs.has(key)) return setSrc(thumbs.get(key)!);
    const id = requestIdleCallbackSafe(() => {
      const url = renderThumb(g.garden, theme);
      thumbs.set(key, url);
      setSrc(url);
    });
    return () => cancelIdleSafe(id);
  }, [key, g.garden, theme]);
  return <div className="thumb">{src && <img src={src} alt="" draggable={false} />}</div>;
}

const requestIdleCallbackSafe = (fn: () => void): number =>
  typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(fn, { timeout: 300 }) : (setTimeout(fn, 16) as unknown as number);
const cancelIdleSafe = (id: number) => (typeof window.cancelIdleCallback === 'function' ? window.cancelIdleCallback(id) : clearTimeout(id));

export function Collection({ gardens, theme, reduced, onRename, onDelete, onPlay }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const current = gardens.find((g) => g.id === open) ?? null;
  const sorted = useMemo(() => [...gardens].sort((a, b) => b.createdAt - a.createdAt), [gardens]);

  return (
    <section className="collection" aria-labelledby="collection-title">
      <div className="collection__head">
        <h1 id="collection-title" className="page-title">Your garden</h1>
        <p className="page-sub">{gardens.length === 0 ? 'Nothing saved yet.' : `${gardens.length} saved ${gardens.length === 1 ? 'garden' : 'gardens'}, kept in this browser.`}</p>
      </div>
      {gardens.length === 0 ? (
        <div className="collection__empty">
          <p>Finish a session and choose <em>Save garden</em> to keep it here.</p>
          <button type="button" className="btn btn--primary" onClick={onPlay}>Start typing</button>
        </div>
      ) : (
        <ul className="grid">
          {sorted.map((g) => (
            <li key={g.id}>
              <button type="button" className="tile" onClick={() => setOpen(g.id)}>
                <Thumb g={g} theme={theme} />
                <span className="tile__name">{g.name}</span>
                <span className="tile__meta">
                  {formatDate(g.createdAt)}
                  <span className="tile__sep" aria-hidden="true" />
                  {Math.round(g.stats.wpm)} wpm
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {current && createPortal(<Viewer key={current.id} saved={current} theme={theme} reduced={reduced} onClose={() => setOpen(null)} onRename={onRename} onDelete={(id) => { setOpen(null); onDelete(id); }} />, document.body)}
    </section>
  );
}

function Viewer({ saved, theme, reduced, onClose, onRename, onDelete }: { saved: SavedGarden; theme: ThemeName; reduced: boolean; onClose: () => void; onRename: (id: string, name: string) => void; onDelete: (id: string) => void }) {
  const garden = useMemo(() => {
    const g = Garden.fromSnapshot(saved.garden, { grown: true });
    g.setTheme(theme);
    g.reduced = reduced;
    if (!reduced) g.replay(2.2);
    return g;
  }, [saved, theme, reduced]);
  const [name, setName] = useState(saved.name);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const s = saved.stats;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);

  const commit = () => {
    const n = name.trim();
    if (n && n !== saved.name) onRename(saved.id, n);
    else setName(saved.name);
  };

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={saved.name}>
      <div className="viewer__panel">
        <label className="viewer__name">
          <span className="sr-only">Garden name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} maxLength={60} />
        </label>
        <p className="viewer__meta">
          {formatDate(saved.createdAt)}
          <span className="tile__sep" aria-hidden="true" />
          {modeLabel(saved.mode, saved.modeDetail)}
        </p>
        <dl className="viewer__stats">
          <div><dt>wpm</dt><dd>{Math.round(s.wpm)}</dd></div>
          <div><dt>accuracy</dt><dd>{Math.round(s.accuracy)}%</dd></div>
          <div><dt>words</dt><dd>{s.wordsCompleted}</dd></div>
          <div><dt>longest streak</dt><dd>{s.longestStreak}</dd></div>
          <div><dt>time</dt><dd>{formatTime(s.elapsedMs)}</dd></div>
          <div><dt>plants</dt><dd>{saved.garden.plants.length}</dd></div>
        </dl>
        <div className="viewer__actions">
          <button type="button" className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await downloadGarden({ snapshot: saved.garden, theme, title: saved.name, stats: s }, `${saved.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'bloom'}.png`); } finally { setBusy(false); } }}>
            {busy ? 'Preparing image…' : 'Download image'}
          </button>
          <button type="button" className="btn" onClick={() => garden.replay(2.2)} disabled={reduced}>Replay growth</button>
          {confirm ? (
            <span className="confirm" role="group" aria-label="Confirm delete">
              <span>Delete this garden?</span>
              <button type="button" className="btn btn--danger" onClick={() => onDelete(saved.id)}>Delete</button>
              <button type="button" className="btn" onClick={() => setConfirm(false)}>Keep</button>
            </span>
          ) : (
            <button type="button" className="btn btn--quiet" onClick={() => setConfirm(true)}>Delete</button>
          )}
        </div>
      </div>
      <div className="viewer__stage">
        <GardenCanvas garden={garden} className="viewer__canvas" label={`Garden: ${saved.name}`} />
      </div>
      <button type="button" ref={closeRef} className="viewer__close" onClick={onClose} aria-label="Close garden">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}
