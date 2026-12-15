import type { GardenSnapshot, Density, StylePref } from '../garden/garden';
import type { PaletteId } from '../garden/palette';
import type { ContentKind } from '../engine/words';

export type ThemePref = 'system' | 'light' | 'dark';
export type MotionPref = 'system' | 'full' | 'reduced';
export type FontSize = 'small' | 'medium' | 'large';
export type CaretStyle = 'line' | 'seed' | 'underline';
export type Mode = 'zen' | 'sprint' | 'garden';

export interface Settings {
  theme: ThemePref;
  sound: boolean;
  volume: number;
  motion: MotionPref;
  fontSize: FontSize;
  caret: CaretStyle;
  mode: Mode;
  sprint: 15 | 30 | 60 | 120;
  content: ContentKind;
  palette: PaletteId;
  density: Density;
  style: StylePref;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  sound: true,
  volume: 0.45,
  motion: 'system',
  fontSize: 'medium',
  caret: 'line',
  mode: 'zen',
  sprint: 30,
  content: 'words',
  palette: 'meadow',
  density: 'balanced',
  style: 'auto',
};

const SETTINGS_KEY = 'bloom.settings';
const GARDENS_KEY = 'bloom.gardens';

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return { ...DEFAULT_SETTINGS, ...raw };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage full or unavailable: settings stay in memory */
  }
}

export interface SessionStats {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  correctChars: number;
  incorrectChars: number;
  correctedErrors: number;
  wordsCompleted: number;
  longestStreak: number;
  elapsedMs: number;
}

export interface SavedGarden {
  id: string;
  name: string;
  createdAt: number;
  mode: Mode;
  modeDetail?: string;
  theme: 'light' | 'dark';
  stats: SessionStats;
  garden: GardenSnapshot;
}

export function loadGardens(): SavedGarden[] {
  try {
    const list = JSON.parse(localStorage.getItem(GARDENS_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function storeGardens(list: SavedGarden[]): boolean {
  try {
    localStorage.setItem(GARDENS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Short, quiet names for new gardens, picked from the garden's own plants. */
export function nameFor(snapshot: GardenSnapshot, date = new Date()): string {
  const counts = new Map<string, number>();
  for (const p of snapshot.plants) counts.set(p.species, (counts.get(p.species) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'meadow';
  const words: Record<string, string> = {
    daisy: 'Daisy field',
    tulip: 'Tulip row',
    cosmos: 'Cosmos drift',
    poppy: 'Poppy bank',
    wild: 'Wild meadow',
    bell: 'Bell hollow',
    ranunculus: 'Rare bloom',
    meadow: 'Quiet meadow',
  };
  const month = date.toLocaleString('en', { month: 'long' });
  return `${words[top]}, ${month} ${date.getDate()}`;
}
