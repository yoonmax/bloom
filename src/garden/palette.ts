/**
 * One palette: a garden at dusk. Petals are pale and slightly luminous against a deep
 * green-black, so the flowers and the white lettering carry all of the contrast.
 */
export interface Palette {
  flowers: string[];
  centers: string[];
  stems: string[];
}

export const PALETTE: Palette = {
  // rose, lavender, cream, apricot, mist blue, moon white
  flowers: ['#DCA8B4', '#CFC5E4', '#EAE1CE', '#E6BBA6', '#B8CCDD', '#F1EEE8'],
  centers: ['#E2C27A', '#D2A962', '#9C8160'],
  stems: ['#5E7B67', '#6B8A73', '#56715E', '#77957E'],
};

export const SCENE = {
  top: '#151D20',
  bottom: '#111A17',
  ground: '#0D1412',
  ink: '#F5F6F3',
  sage: '#A8C4AD',
  rose: '#DCA8B4',
  pollen: '#F3E2B3',
  /** How much the back rows dissolve into the dusk (0–1). */
  haze: 0.4,
};

type RGB = [number, number, number];
const cache = new Map<string, RGB>();

export function hexToRgb(hex: string): RGB {
  let c = cache.get(hex);
  if (c) return c;
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (cache.size < 4096) cache.set(hex, c);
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
