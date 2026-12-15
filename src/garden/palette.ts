export type PaletteId = 'meadow' | 'spring' | 'dusk' | 'autumn' | 'frost';
export type ThemeName = 'light' | 'dark';

export interface Palette {
  id: PaletteId;
  name: string;
  flowers: string[];
  centers: string[];
  stems: string[];
}

export const PALETTES: Record<PaletteId, Palette> = {
  meadow: {
    id: 'meadow',
    name: 'Meadow',
    flowers: ['#E8B8BD', '#D9D0E9', '#FBF8F1', '#E8D6A3', '#C9DDEA', '#EFC4B2'],
    centers: ['#E2C46E', '#D9B45A', '#8C7A4A'],
    stems: ['#79967B', '#8DA88A', '#6F8B70', '#9BB497'],
  },
  spring: {
    id: 'spring',
    name: 'Spring',
    flowers: ['#F2C6D0', '#FFF6DE', '#F4DE8E', '#E6D2F0', '#F7D9C4', '#DCE9C4'],
    centers: ['#EAC75E', '#D8A64A'],
    stems: ['#86A57F', '#9CBB8E', '#7B9A72'],
  },
  dusk: {
    id: 'dusk',
    name: 'Dusk',
    flowers: ['#C98B99', '#A893C2', '#E4A98F', '#F1D5C9', '#B7A6D6', '#8E7BA8'],
    centers: ['#E0B65E', '#6E5A6E'],
    stems: ['#6D8770', '#5E7863', '#7C9479'],
  },
  autumn: {
    id: 'autumn',
    name: 'Autumn',
    flowers: ['#E3B66B', '#D99A78', '#C9A0A0', '#EAD8B0', '#BF9566', '#E8C9A0'],
    centers: ['#7A5A3A', '#B98A3E'],
    stems: ['#8A9670', '#9C9A6A', '#7D8A66'],
  },
  frost: {
    id: 'frost',
    name: 'Frost',
    flowers: ['#BFD7E6', '#E4ECF2', '#FFFFFF', '#CBC5E4', '#A9C4D9', '#E9E1F0'],
    centers: ['#E2D29A', '#B9C6D6'],
    stems: ['#7F9A8E', '#91AAA0', '#6E8A80'],
  },
};

export interface SceneColors {
  bg: string;
  ground: string;
  groundEdge: string;
  ink: string;
  pollen: string;
  /** How much distant plants blend toward the background (0–1). */
  haze: number;
}

export const SCENE: Record<ThemeName, SceneColors> = {
  light: { bg: '#FAF9F6', ground: '#F1EEE6', groundEdge: '#E7E2D6', ink: '#303630', pollen: '#E6CB7A', haze: 0.42 },
  dark: { bg: '#161B18', ground: '#1B221E', groundEdge: '#232C27', ink: '#E7EAE4', pollen: '#F1DC9A', haze: 0.5 },
};

type RGB = [number, number, number];
const cache = new Map<string, RGB>();

export function hexToRgb(hex: string): RGB {
  let c = cache.get(hex);
  if (c) return c;
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (cache.size < 2048) cache.set(hex, c);
  return c;
}

export function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const r = Math.round(A[0] + (B[0] - A[0]) * t);
  const g = Math.round(A[1] + (B[1] - A[1]) * t);
  const bl = Math.round(A[2] + (B[2] - A[2]) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Flower colour adjusted for the theme: lifted and slightly luminous on dark. */
export function themed(hex: string, theme: ThemeName): string {
  return theme === 'dark' ? mix(hex, '#FFFFFF', 0.04) : hex;
}

export function stemFor(hex: string, theme: ThemeName): string {
  return theme === 'dark' ? mix(hex, '#161B18', 0.32) : hex;
}
