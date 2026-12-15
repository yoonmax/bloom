import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Garden } from './garden/garden';
import { newSeed } from './engine/rng';
import { Session, type Phase } from './session';
import { sound } from './audio/sound';
import { loadGardens, loadSettings, nameFor, saveSettings, storeGardens, type SavedGarden, type Settings } from './store/storage';
import { GardenCanvas } from './ui/GardenCanvas';
import { TypingLine } from './ui/TypingLine';
import { Menu } from './ui/Menu';
import { Results } from './ui/Results';
import { Collection } from './ui/Collection';
import { MusicToggle, SoundToggle } from './ui/SoundToggle';
import { downloadGarden, gardenBlob } from './ui/exportImage';

type Screen = 'menu' | 'play' | 'gardens';

function useMedia(query: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setM(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [query]);
  return m;
}

/** A tiny, unobtrusive speed readout, refreshed once a second. */
function LiveWpm({ session, phase }: { session: Session; phase: Phase }) {
  const [wpm, setWpm] = useState<number | null>(null);
  useEffect(() => {
    if (phase !== 'typing') return setWpm(null);
    const tick = () => setWpm(Math.round(session.stats().wpm));
    const id = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(id);
  }, [session, phase]);
  if (wpm === null) return null;
  return <span className="hud__wpm" aria-label={`${wpm} words per minute`}>{wpm} wpm</span>;
}

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [screen, setScreen] = useState<Screen>('menu');
  const [menuLeaving, setMenuLeaving] = useState(false);
  const [gardens, setGardens] = useState<SavedGarden[]>(loadGardens);
  const [savedId, setSavedId] = useState<string | null>(null);
  const reduced = useMedia('(prefers-reduced-motion: reduce)');

  const garden = useMemo(() => new Garden(newSeed()), []);
  const session = useMemo(() => new Session(garden), [garden]);
  const phase = useSyncExternalStore(session.subscribe, session.getPhase);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__bloom = { garden, session, sound };
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const begun = useRef(false);

  useEffect(() => {
    garden.reduced = reduced;
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }, [reduced, garden]);

  // The title flower starts growing as soon as the page opens.
  useEffect(() => {
    if (screen === 'menu' && !garden.hero && garden.plants.length === 0) garden.plantHero();
  }, [garden, screen]);

  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    sound.setEnabled(settings.sound);
    sound.setVolume(settings.volume);
  }, [settings.sound, settings.volume]);
  useEffect(() => sound.setMusic(settings.music), [settings.music]);
  // Toggles are user gestures, so they may also wake the audio context.
  const toggleSound = useCallback(() => {
    sound.unlock();
    setSettings((s) => ({ ...s, sound: !s.sound }));
  }, []);
  const toggleMusic = useCallback(() => {
    sound.unlock();
    setSettings((s) => ({ ...s, music: !s.music }));
  }, []);

  // ——— screens ———
  const begin = useCallback(() => {
    if (begun.current) return;
    begun.current = true;
    sound.unlock();
    sound.ui();
    sound.startMusic();
    // Focus inside the gesture so mobile keyboards open.
    inputRef.current?.focus({ preventScroll: true });
    garden.releaseHero();
    session.restart();
    setSavedId(null);
    setMenuLeaving(true);
    setScreen('play');
    window.setTimeout(() => setMenuLeaving(false), reduced ? 0 : 1000);
  }, [garden, session, reduced]);

  const toMenu = useCallback(() => {
    begun.current = false;
    inputRef.current?.blur();
    garden.reset(newSeed());
    garden.plantHero();
    session.restart();
    setSavedId(null);
    setScreen('menu');
  }, [garden, session]);

  const finish = useCallback(() => session.finish(), [session]);
  const keepGrowing = useCallback(() => {
    session.resume();
    inputRef.current?.focus({ preventScroll: true });
  }, [session]);
  const newGarden = useCallback(() => {
    session.restart({ newGarden: true });
    setSavedId(null);
    inputRef.current?.focus({ preventScroll: true });
  }, [session]);

  // Enter begins from the title screen (unless another control has focus).
  useEffect(() => {
    if (screen !== 'menu') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat) return;
      const a = document.activeElement as HTMLElement | null;
      if (a && a !== document.body && a.tagName === 'BUTTON' && !a.classList.contains('menu__begin')) return;
      e.preventDefault();
      begin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, begin]);

  // ——— keep flowers clear of the typing line ———
  useEffect(() => {
    const el = lineRef.current?.querySelector('.stream');
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      garden.protect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [garden]);

  // Mobile: keep the line in the visible area when the on-screen keyboard opens.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const set = () => document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
    set();
    vv.addEventListener('resize', set);
    return () => vv.removeEventListener('resize', set);
  }, []);

  // ——— results ———
  const result = session.result;
  const resultName = useMemo(() => (result ? nameFor(result.snapshot) : ''), [result]);
  const showingResults = screen === 'play' && phase === 'results' && !!result;

  const [resultsBottom, setResultsBottom] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!showingResults) return setResultsBottom(undefined);
    const el = resultsRef.current;
    if (!el) return;
    const measure = () => setResultsBottom(el.getBoundingClientRect().bottom);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showingResults]);

  const save = () => {
    if (!result) return;
    const entry: SavedGarden = {
      id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
      name: resultName,
      createdAt: Date.now(),
      stats: result.stats,
      garden: result.snapshot,
    };
    const next = [entry, ...gardens];
    if (storeGardens(next)) {
      setGardens(next);
      setSavedId(entry.id);
    }
  };

  const download = async () => {
    if (!result) return;
    await downloadGarden({ snapshot: result.snapshot, title: resultName, stats: result.stats }, 'bloom-garden.png');
  };

  const share = async (): Promise<string> => {
    if (!result) return '';
    const text = `I grew ${result.snapshot.plants.length} flowers in bloom. at ${Math.round(result.stats.wpm)} wpm.`;
    const url = location.origin;
    try {
      const blob = await gardenBlob({ snapshot: result.snapshot, title: resultName, stats: result.stats, width: 1600, height: 1000 });
      const file = new File([blob], 'bloom-garden.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, url });
        return 'Shared.';
      }
      await navigator.share({ text, url });
      return 'Shared.';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return '';
    }
    await navigator.clipboard?.writeText(`${text} ${url}`);
    return 'Copied to the clipboard.';
  };

  const playing = screen === 'play';
  const live = playing && phase !== 'results';

  return (
    <div className="app" data-screen={screen} data-phase={phase}>
      <GardenCanvas garden={garden} pulled={showingResults} clearBelow={resultsBottom} className="garden-canvas" label="Your garden, growing as you type" />

      <TypingLine session={session} live={live} reduced={reduced} inputRef={inputRef} lineRef={lineRef} onFinish={finish} />
      <p className={'hint' + (live && phase === 'ready' ? ' hint--on' : '')} aria-hidden="true">start typing</p>

      {(screen === 'menu' || menuLeaving) && (
        <Menu leaving={menuLeaving} savedCount={gardens.length} soundOn={settings.sound} onToggleSound={toggleSound} musicOn={settings.music} onToggleMusic={toggleMusic} onBegin={begin} onGardens={() => setScreen('gardens')} />
      )}

      {playing && (
        <header className={'hud' + (menuLeaving ? '' : ' hud--on')}>
          <button type="button" className="quiet hud__mark" onClick={toMenu} aria-label="Return to the title screen">
            bloom.
          </button>
          <div className="hud__right">
            <LiveWpm session={session} phase={phase} />
            <MusicToggle on={settings.music} onToggle={toggleMusic} />
            <SoundToggle on={settings.sound} onToggle={toggleSound} />
            {phase === 'typing' && (
              <button type="button" className="quiet" onClick={finish} title="End the session (Esc)">
                end
              </button>
            )}
          </div>
        </header>
      )}

      {showingResults && (
        <div className="results-wrap" ref={resultsRef}>
          <Results
            result={result!}
            name={resultName}
            reduced={reduced}
            saved={!!savedId}
            canShare={canShare}
            onContinue={keepGrowing}
            onNew={newGarden}
            onMenu={toMenu}
            onSave={save}
            onDownload={download}
            onShare={share}
          />
        </div>
      )}

      {screen === 'gardens' && (
        <main className="layer">
          <Collection
            gardens={gardens}
            reduced={reduced}
            onBack={() => setScreen('menu')}
            onRename={(id, name) => {
              const next = gardens.map((g) => (g.id === id ? { ...g, name } : g));
              if (storeGardens(next)) setGardens(next);
            }}
            onDelete={(id) => {
              const next = gardens.filter((g) => g.id !== id);
              if (storeGardens(next)) setGardens(next);
            }}
          />
        </main>
      )}
    </div>
  );
}
