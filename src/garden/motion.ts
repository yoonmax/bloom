/** Damped spring integrated with semi-implicit Euler at a fixed sub-step. */
export interface Spring {
  x: number;
  v: number;
  target: number;
  /** stiffness */
  k: number;
  /** damping coefficient */
  c: number;
}

export function spring(x: number, stiffness: number, dampingRatio: number): Spring {
  return { x, v: 0, target: x, k: stiffness, c: 2 * Math.sqrt(stiffness) * dampingRatio };
}

const STEP = 1 / 240;

export function stepSpring(s: Spring, dt: number) {
  let t = Math.min(dt, 0.1);
  while (t > 1e-6) {
    const h = Math.min(STEP, t);
    const a = -s.k * (s.x - s.target) - s.c * s.v;
    s.v += a * h;
    s.x += s.v * h;
    t -= h;
  }
  if (Math.abs(s.x - s.target) < 1e-4 && Math.abs(s.v) < 1e-4) {
    s.x = s.target;
    s.v = 0;
  }
}

export const settled = (s: Spring) => s.x === s.target && s.v === 0;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
export const easeInOutSine = (x: number) => -(Math.cos(Math.PI * clamp01(x)) - 1) / 2;
/** Map x from [a,b] to [0,1], clamped. */
export const span = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));

/** Smooth 1D value noise in [-1, 1]; cheap and allocation-free. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i + seed * 57.13), hash1(i + 1 + seed * 57.13), u);
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}
