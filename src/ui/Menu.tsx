import { MusicToggle, SoundToggle } from './SoundToggle';

interface Props {
  leaving: boolean;
  savedCount: number;
  soundOn: boolean;
  onToggleSound: () => void;
  musicOn: boolean;
  onToggleMusic: () => void;
  onBegin: () => void;
  onGardens: () => void;
}

/** The title screen: a name, one line, one button. The flower behind it lives on the canvas. */
export function Menu({ leaving, savedCount, soundOn, onToggleSound, musicOn, onToggleMusic, onBegin, onGardens }: Props) {
  return (
    <section className={'menu' + (leaving ? ' menu--leaving' : '')} aria-labelledby="menu-title" inert={leaving}>
      <div className="menu__center">
        <h1 id="menu-title" className="menu__title">bloom.</h1>
        <p className="menu__sub">a little garden, one word at a time.</p>
        <button type="button" className="menu__begin" onClick={onBegin}>
          begin
        </button>
      </div>
      <nav className="menu__foot" aria-label="More">
        {savedCount > 0 && (
          <button type="button" className="quiet" onClick={onGardens}>
            your gardens
          </button>
        )}
        <MusicToggle on={musicOn} onToggle={onToggleMusic} />
        <SoundToggle on={soundOn} onToggle={onToggleSound} />
      </nav>
    </section>
  );
}
