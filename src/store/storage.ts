import type { GardenSnapshot } from '../garden/garden';

/** The only preferences left: everything else is the game's own design. */
export interface Settings {
  sound: boolean;
  music: boolean;
  volume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  music: true,
  volume: 0.5,
};

const SETTINGS_KEY = 'bloom.settings';
const GARDENS_KEY = 'bloom.gardens';

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
      music: typeof raw.music === 'boolean' ? raw.music : DEFAULT_SETTINGS.music,
      volume: typeof raw.volume === 'number' ? raw.volume : DEFAULT_SETTINGS.volume,
    };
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
  /** Present on gardens saved by earlier versions with several modes. */
  mode?: string;
  modeDetail?: string;
  theme?: string;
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
