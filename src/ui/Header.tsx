import { useLayoutEffect, useRef, useState, forwardRef } from 'react';

export type View = 'play' | 'garden' | 'settings';

interface Props {
  view: View;
  onView: (v: View) => void;
  soundOn: boolean;
  onToggleSound: () => void;
}

export const Wordmark = forwardRef<HTMLSpanElement, { onClick?: () => void }>(function Wordmark({ onClick }, dotRef) {
  return (
    <button type="button" className="wordmark" onClick={onClick} aria-label="bloom. — start typing">
      bloom<span className="wordmark__dot" ref={dotRef} aria-hidden="true" />
    </button>
  );
});

const ITEMS: { id: View; label: string }[] = [
  { id: 'play', label: 'Play' },
  { id: 'garden', label: 'Garden' },
  { id: 'settings', label: 'Settings' },
];

export function Header({ view, onView, soundOn, onToggleSound, dotRef }: Props & { dotRef: React.Ref<HTMLSpanElement> }) {
  const navRef = useRef<HTMLElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const update = () => {
      const el = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
      if (el) setInd({ x: el.offsetLeft, w: el.offsetWidth });
    };
    update();
    window.addEventListener('resize', update);
    document.fonts?.ready.then(update);
    return () => window.removeEventListener('resize', update);
  }, [view]);

  return (
    <header className="header">
      <Wordmark ref={dotRef} onClick={() => onView('play')} />
      <div className="header__right">
        <nav className="nav" ref={navRef} aria-label="Main">
          {ITEMS.map((it) => (
            <button key={it.id} type="button" className="nav__item" aria-current={view === it.id ? 'page' : undefined} onClick={() => onView(it.id)}>
              {it.label}
            </button>
          ))}
          {ind && <span className="nav__ind" style={{ transform: `translateX(${ind.x}px)`, width: ind.w }} aria-hidden="true" />}
        </nav>
        <button type="button" className="icon-btn" onClick={onToggleSound} aria-pressed={soundOn} aria-label={soundOn ? 'Sound on' : 'Sound off'} title={soundOn ? 'Sound on' : 'Sound off'}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 7h2.5L9 4v10l-3.5-3H3z" fill="currentColor" />
            {soundOn ? (
              <path d="M11.5 6.2c.9.8 1.4 1.7 1.4 2.8s-.5 2-1.4 2.8M13.4 4.4c1.4 1.3 2.2 2.9 2.2 4.6s-.8 3.3-2.2 4.6" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
            ) : (
              <path d="M12 7l4 4M16 7l-4 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>
    </header>
  );
}
