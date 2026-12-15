import type { Settings } from '../store/storage';
import { Segmented } from './Segmented';
import { PALETTES, type PaletteId } from '../garden/palette';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="srow">
      <div className="srow__text">
        <span className="srow__title">{title}</span>
        {hint && <span className="srow__hint">{hint}</span>}
      </div>
      <div className="srow__control">{children}</div>
    </div>
  );
}

export function PaletteSwatches({ value, onChange }: { value: PaletteId; onChange: (p: PaletteId) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Palette">
      {(Object.keys(PALETTES) as PaletteId[]).map((id) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className="swatch" onClick={() => onChange(id)} title={PALETTES[id].name}>
          <span className="swatch__dots" aria-hidden="true">
            {PALETTES[id].flowers.slice(0, 4).map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </span>
          <span className="swatch__name">{PALETTES[id].name}</span>
        </button>
      ))}
    </div>
  );
}

export function SettingsView({ settings: s, onChange }: Props) {
  return (
    <section className="settings" aria-labelledby="settings-title">
      <h1 id="settings-title" className="page-title">Settings</h1>
      <p className="page-sub">Saved in this browser. The defaults are a good place to start.</p>

      <h2 className="settings__group">Look</h2>
      <Row title="Theme">
        <Segmented label="Theme" value={s.theme} onChange={(theme) => onChange({ theme })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
      </Row>
      <Row title="Palette" hint="Colours for every flower, including the garden you are growing now">
        <PaletteSwatches value={s.palette} onChange={(palette) => onChange({ palette })} />
      </Row>
      <Row title="Garden density" hint="How many plants share the ground before the oldest make room">
        <Segmented label="Garden density" value={s.density} onChange={(density) => onChange({ density })} options={[{ value: 'sparse', label: 'Sparse' }, { value: 'balanced', label: 'Balanced' }, { value: 'lush', label: 'Lush' }]} />
      </Row>
      <Row title="Text size">
        <Segmented label="Text size" value={s.fontSize} onChange={(fontSize) => onChange({ fontSize })} options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]} />
      </Row>
      <Row title="Caret">
        <Segmented label="Caret style" value={s.caret} onChange={(caret) => onChange({ caret })} options={[{ value: 'line', label: 'Line' }, { value: 'seed', label: 'Seed' }, { value: 'underline', label: 'Underline' }]} />
      </Row>

      <h2 className="settings__group">Typing</h2>
      <Row title="Text" hint="Zen and Sprint use this">
        <Segmented label="Text" value={s.content} onChange={(content) => onChange({ content })} options={[{ value: 'words', label: 'Words' }, { value: 'passages', label: 'Passages' }]} />
      </Row>
      <Row title="Sprint length">
        <Segmented label="Sprint length" value={s.sprint} onChange={(sprint) => onChange({ sprint })} options={[{ value: 15, label: '15s' }, { value: 30, label: '30s' }, { value: 60, label: '60s' }, { value: 120, label: '120s' }]} />
      </Row>

      <h2 className="settings__group">Sound and motion</h2>
      <Row title="Sound">
        <Segmented label="Sound" value={s.sound ? 'on' : 'off'} onChange={(v) => onChange({ sound: v === 'on' })} options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
      </Row>
      <Row title="Volume">
        <input className="range" type="range" min={0} max={1} step={0.05} value={s.volume} disabled={!s.sound} onChange={(e) => onChange({ volume: Number(e.target.value) })} aria-label="Volume" style={{ ['--v' as string]: `${s.volume * 100}%` }} />
      </Row>
      <Row title="Motion" hint="Reduced keeps growth but removes swaying, pollen and camera moves">
        <Segmented label="Motion" value={s.motion} onChange={(motion) => onChange({ motion })} options={[{ value: 'system', label: 'System' }, { value: 'full', label: 'Full' }, { value: 'reduced', label: 'Reduced' }]} />
      </Row>

      <h2 className="settings__group">How scores work</h2>
      <div className="settings__about">
        <p><strong>wpm</strong> counts the characters of words you typed correctly, plus their spaces, divided by five, per minute. Words with mistakes left in them don’t count.</p>
        <p><strong>Accuracy</strong> is correct keystrokes out of all keystrokes. A mistake you fix still counts against it.</p>
        <p>In Zen and Garden, pauses longer than three seconds stop the clock.</p>
        <p className="settings__keys"><kbd>Tab</kbd> restart <kbd>Esc</kbd> finish a session <kbd>Ctrl</kbd>/<kbd>⌥</kbd> + <kbd>Backspace</kbd> delete a word</p>
      </div>
    </section>
  );
}
