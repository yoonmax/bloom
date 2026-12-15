import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Garden, type StylePref } from './garden/garden';
import { newSeed } from './engine/rng';
import { Session, type SessionConfig } from './session';
import { sound } from './audio/sound';
import { loadGardens, loadSettings, nameFor, saveSettings, storeGardens, type Mode, type SavedGarden, type Settings } from './store/storage';
import { GardenCanvas } from './ui/GardenCanvas';
import { Header, type View } from './ui/Header';
import { TypingArea } from './ui/TypingArea';
import { Results } from './ui/Results';
import { Collection } from './ui/Collection';
import { SettingsView, PaletteSwatches } from './ui/SettingsView';
import { Segmented } from './ui/Segmented';
import { downloadGarden, gardenBlob } from './ui/exportImage';
import { SPECIES_LABEL } from './garden/plants';
import type { ThemeName } from './garden/palette';
import type { Stats } from './engine/typing';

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

const configOf = (s: Settings): SessionConfig => ({ mode: s.mode, sprint: s.sprint, content: s.content });

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [view, setView] = useState<View>('play');
  const [gardens, setGardens] = useState<SavedGarden[]>(loadGardens);
  const [savedId, setSavedId] = useState<string | null>(null);
  const prefersDark = useMedia('(prefers-color-scheme: dark)');
  const prefersReduced = useMedia('(prefers-reduced-motion: reduce)');
  const theme: ThemeName = settings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : settings.theme;
  const reduced = settings.motion === 'system' ? prefersReduced : settings.motion === 'reduced';

  const garden = useMemo(() => new Garden(newSeed(), settings.palette), []); // eslint-disable-line react-hooks/exhaustive-deps
  const session = useMemo(() => new Session(garden, configOf(settings)), [garden]); // eslint-disable-line react-hooks/exhaustive-deps
  const version = useSyncExternalStore(session.subscribe, session.getVersion);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__bloom = { garden, session };
  const stageRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);

  // ——— settings side effects ———
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]:not([media])')?.remove();
    garden.setTheme(theme);
  }, [theme, garden]);
  useEffect(() => {
    garden.reduced = reduced;
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }, [reduced, garden]);
  useEffect(() => {
    garden.setPalette(settings.palette);
    garden.density = settings.density;
    garden.style = settings.mode === 'garden' ? settings.style : 'auto';
  }, [settings.palette, settings.density, settings.style, settings.mode, garden]);
  useEffect(() => {
    sound.enabled = settings.sound;
    sound.setVolume(settings.volume);
  }, [settings.sound, settings.volume]);
  useEffect(() => {
    document.documentElement.dataset.size = settings.fontSize;
  }, [settings.fontSize]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);

  // Restart when the shape of the session changes.
  const cfgKey = `${settings.mode}|${settings.sprint}|${settings.content}`;
  const firstCfg = useRef(true);
  useEffect(() => {
    if (firstCfg.current) {
      firstCfg.current = false;
      return;
    }
    session.restart(configOf(settings));
    setSavedId(null);
  }, [cfgKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wordmark's full stop answers each bloom with a tiny breath.
  useEffect(() => {
    session.onBloom = (perfect) => {
      if (reduced) return;
      dotRef.current?.animate([{ transform: 'scale(1)' }, { transform: `scale(${perfect ? 1.6 : 1.35})` }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' });
    };
  }, [session, reduced]);

  // ——— live stats and sprint timer ———
  const [live, setLive] = useState<Stats | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const phase = session.phase;
  useEffect(() => {
    const tick = () => {
      session.tick();
      setRemaining(session.remainingMs());
      setLive(session.phase === 'ready' ? null : session.stats());
    };
    tick();
    if (phase !== 'typing') return;
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [session, phase]);

  // Words and streak update instantly on each keystroke; wpm on the timer.
  const quick = session.phase === 'ready' ? null : { words: session.engine.wordsCompleted, streak: session.engine.streak };

  // ——— keep flowers clear of the text column ———
  useEffect(() => {
    const el = stageRef.current;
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
  }, [garden, view, phase]);

  // Mobile: keep the layout in the visible area when the on-screen keyboard opens.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const set = () => document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
    set();
    vv.addEventListener('resize', set);
    return () => vv.removeEventListener('resize', set);
  }, []);

  // ——— actions ———
  const restart = useCallback((repeat = false) => {
    session.restart(configOf(settings), { repeat });
    setSavedId(null);
  }, [session, settings]);

  const finish = useCallback(() => session.finish(), [session]);
  const result = session.result;
  const resultName = useMemo(() => (result ? nameFor(result.snapshot) : ''), [result]);

  const save = () => {
    if (!result) return;
    const entry: SavedGarden = {
      id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
      name: resultName,
      createdAt: Date.now(),
      mode: result.mode,
      modeDetail: result.modeDetail,
      theme,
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
    await downloadGarden({ snapshot: result.snapshot, theme, title: resultName, stats: result.stats }, 'bloom-garden.png');
  };

  const share = async (): Promise<string> => {
    if (!result) return '';
    const text = `I grew ${result.snapshot.plants.length} plants in bloom. at ${Math.round(result.stats.wpm)} wpm, ${Math.round(result.stats.accuracy)}% accuracy.`;
    const url = location.origin;
    try {
      const blob = await gardenBlob({ snapshot: result.snapshot, theme, title: resultName, stats: result.stats, width: 1600, height: 1000 });
      const file = new File([blob], 'bloom-garden.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, url });
        return 'Shared.';
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return '';
    }
    await navigator.clipboard?.writeText(`${text} ${url}`);
    return 'Result copied to the clipboard.';
  };

  // Results: Tab tries again even when focus is on a button.
  useEffect(() => {
    if (phase !== 'results' || view !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && !e.shiftKey && (document.activeElement === document.body || (document.activeElement as HTMLElement)?.classList.contains('typing__input'))) {
        e.preventDefault();
        restart(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, view, restart]);

  const setMode = (mode: Mode) => update({ mode });

  // Bottom edge of the results panel, so the camera can pull back to clear it.
  const [resultsBottom, setResultsBottom] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (phase !== 'results') return setResultsBottom(undefined);
    const el = stageRef.current?.querySelector('.results');
    if (!el) return;
    const measure = () => setResultsBottom(el.getBoundingClientRect().bottom);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase, view]);
  const showingResults = phase === 'results' && result;
  const timed = settings.mode === 'sprint';

  return (
    <div className="app" data-view={view} data-phase={phase}>
      <GardenCanvas garden={garden} pulled={!!showingResults && view === 'play'} clearBelow={resultsBottom} className="garden-canvas" label="Your garden, growing as you type" />
      <Header view={view} onView={setView} soundOn={settings.sound} onToggleSound={() => update({ sound: !settings.sound })} dotRef={dotRef} />

      {view === 'play' && (
        <main className="play" key="play">
          <div className="stage" ref={stageRef}>
            {!showingResults && (
              <div className="stage__typing">
                <div className="modebar">
                  <Segmented size="small" label="Mode" value={settings.mode} onChange={setMode} options={[{ value: 'zen', label: 'Zen' }, { value: 'sprint', label: 'Sprint' }, { value: 'garden', label: 'Garden' }]} />
                  {timed && <Segmented size="small" label="Sprint length" value={settings.sprint} onChange={(sprint) => update({ sprint })} options={[{ value: 15, label: '15' }, { value: 30, label: '30' }, { value: 60, label: '60' }, { value: 120, label: '120' }]} />}
                  {settings.mode !== 'garden' && <Segmented size="small" label="Text" value={settings.content} onChange={(content) => update({ content })} options={[{ value: 'words', label: 'Words' }, { value: 'passages', label: 'Passages' }]} />}
                  {timed && (
                    <span className={'timer' + (phase === 'typing' ? ' timer--live' : '')} aria-live="off">
                      {Math.ceil((remaining ?? settings.sprint * 1000) / 1000)}
                    </span>
                  )}
                </div>
                {settings.mode === 'garden' && (
                  <div className="toolbar">
                    <Segmented size="small" label="Plant" value={settings.style} onChange={(style: StylePref) => update({ style })} options={(['auto', 'daisy', 'tulip', 'cosmos', 'poppy', 'wild', 'bell'] as StylePref[]).map((v) => ({ value: v, label: v === 'auto' ? 'Mixed' : SPECIES_LABEL[v as keyof typeof SPECIES_LABEL] }))} />
                    <PaletteSwatches value={settings.palette} onChange={(palette) => update({ palette })} />
                  </div>
                )}
                <TypingArea session={session} version={version} caret={settings.caret} reduced={reduced} onRestart={() => restart(false)} onFinish={finish} />
                {timed && <div className="progress" aria-hidden="true"><span style={{ transform: `scaleX(${remaining === null ? 0 : 1 - remaining / (settings.sprint * 1000)})` }} /></div>}
                <div className="stats" aria-label="Session statistics">
                  <span className="stat"><b>{live ? Math.round(live.wpm) : '–'}</b> wpm</span>
                  <span className="stat"><b>{live ? Math.round(live.accuracy) + '%' : '–'}</b> accuracy</span>
                  <span className="stat"><b>{quick ? quick.words : '–'}</b> words</span>
                  <span className="stat"><b>{quick ? quick.streak : '–'}</b> streak</span>
                  {!timed && phase === 'typing' && (
                    <button type="button" className="link-btn" onClick={finish}>Finish</button>
                  )}
                </div>
                <p className="keys" aria-hidden="true">
                  <kbd>tab</kbd> restart <kbd>esc</kbd> finish
                </p>
              </div>
            )}
            {showingResults && (
              <Results
                result={result}
                name={resultName}
                reduced={reduced}
                saved={!!savedId}
                onTryAgain={() => restart(true)}
                onNew={() => restart(false)}
                onSave={save}
                onDownload={download}
                onShare={share}
              />
            )}
          </div>
        </main>
      )}

      {view === 'garden' && (
        <main className="layer layer--solid" key="garden">
          <Collection
            gardens={gardens}
            theme={theme}
            reduced={reduced}
            onPlay={() => setView('play')}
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

      {view === 'settings' && (
        <main className="layer layer--veil" key="settings">
          <SettingsView settings={settings} onChange={update} />
        </main>
      )}
    </div>
  );
}
