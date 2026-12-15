import { mulberry32, range, type Rng } from '../engine/rng';
import { clamp01, easeOutCubic, lerp, smooth, span } from './motion';
import { mix, rgba, PALETTE, SCENE } from './palette';

export type Species = 'daisy' | 'tulip' | 'cosmos' | 'poppy' | 'wild' | 'bell' | 'ranunculus';

export const SPECIES_LABEL: Record<Species, string> = {
  daisy: 'Daisy',
  tulip: 'Tulip',
  cosmos: 'Cosmos',
  poppy: 'Poppy',
  wild: 'Wildflower',
  bell: 'Bellflower',
  ranunculus: 'Ranunculus',
};

/** The serialisable description of one plant. Everything else is derived from `seed`. */
export interface PlantRecord {
  species: Species;
  seed: number;
  /** Root position across the garden, 0–1. */
  x: number;
  /** 0 = front row, 1 = furthest back. */
  depth: number;
  /** Stem height as a fraction of garden height. */
  height: number;
  /** Index into the palette's flower colours. */
  color: number;
  perfect: boolean;
  rare: boolean;
  /** The title-screen flower: fuller foliage and a second bud. */
  hero?: boolean;
}

export interface Pose {
  grow: number;
  bloom: number;
  /** Horizontal bend of the stem tip, in stem-heights. */
  sway: number;
  /** Fast secondary motion from keystrokes (-1..1). */
  kick: number;
  time: number;
}

interface Leaf {
  t: number;
  side: number;
  angle: number;
  len: number;
  wid: number;
  curl: number;
  phase: number;
}

interface Petal {
  theta: number;
  delay: number;
  len: number;
  wid: number;
  jitter: number;
}

export interface Genome {
  bend1: number;
  bend2: number;
  lean: number;
  stemW: number;
  leaves: Leaf[];
  petals: Petal[];
  /** Petal draw order (back to front). */
  order: number[];
  tilt: number;
  radius: number;
  disc: number;
  rows: number;
  branch: { t: number; angle: number; len: number; radius: number } | null;
  bells: { t: number; size: number; delay: number; phase: number }[];
  florets: { angle: number; len: number; size: number; delay: number; color: number; petals: number }[];
  nod: number;
  swayFreq: number;
  swayPhase: number;
  arch: number;
}

/** Three tones per petal surface: base (in the flower's shadow), body, and the lit tip. */
type Tone = [string, string, string];

export interface PlantColors {
  stem: string;
  stemLight: string;
  leafLit: string;
  leafShade: string;
  vein: string;
  /** Petal tones for back, side and front-facing petals. */
  petal: [Tone, Tone, Tone];
  edge: string;
  center: string;
  centerDark: string;
  centerLight: string;
  bud: string;
  budTip: string;
  florets: string[];
  glow: string;
}

export function makeGenome(rec: PlantRecord): Genome {
  const r: Rng = mulberry32(rec.seed);
  const g: Genome = {
    bend1: range(r, -0.32, 0.32),
    bend2: range(r, -0.28, 0.28),
    lean: range(r, -0.12, 0.12),
    stemW: 2,
    leaves: [],
    petals: [],
    order: [],
    tilt: range(r, 0.95, 1.25),
    radius: 16,
    disc: 0.26,
    rows: 0,
    branch: null,
    bells: [],
    florets: [],
    nod: 0,
    swayFreq: range(r, 0.16, 0.3),
    swayPhase: r() * 100,
    arch: r() < 0.5 ? -1 : 1,
  };
  const extra = rec.perfect ? 1 : 0;

  const radial = (n: number, len: number, wid: number, stagger: 'random' | 'spiral') => {
    const start = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      g.petals.push({
        theta: start + (i / n) * Math.PI * 2 + range(r, -0.07, 0.07),
        delay: stagger === 'random' ? range(r, 0, 0.3) : (i / n) * 0.3 + range(r, 0, 0.05),
        len: len * range(r, 0.9, 1.07),
        wid: wid * range(r, 0.86, 1.1),
        jitter: range(r, -1, 1),
      });
    }
    g.order = g.petals.map((_, i) => i).sort((a, b) => Math.sin(g.petals[a].theta) - Math.sin(g.petals[b].theta));
  };

  const broadLeaves = (n: number, t0: number, gap: [number, number], len: [number, number], wid: [number, number]) => {
    for (let i = 0; i < n; i++) {
      g.leaves.push({ t: t0 + i * range(r, gap[0], gap[1]), side: (i % 2 ? 1 : -1) * g.arch, angle: range(r, 0.55, 0.95), len: range(r, len[0], len[1]), wid: range(r, wid[0], wid[1]), curl: range(r, 0.15, 0.4), phase: r() * 10 });
    }
  };

  switch (rec.species) {
    case 'daisy': {
      g.radius = range(r, 18, 24) * (rec.perfect ? 1.08 : 1);
      g.stemW = range(r, 1.5, 1.9);
      g.disc = 0.27;
      radial(Math.round(range(r, 16, 21)) + extra * 4, 1, 0.16, 'random');
      broadLeaves(2 + Math.floor(r() * 2), 0.06, [0.12, 0.19], [16, 24], [0.2, 0.26]);
      break;
    }
    case 'tulip': {
      g.radius = range(r, 26, 33) * (rec.perfect ? 1.06 : 1);
      g.stemW = range(r, 2.3, 2.8);
      g.bend1 *= 0.4;
      g.bend2 *= 0.4;
      g.lean *= 0.6;
      g.leaves.push({ t: 0.02, side: -1, angle: range(r, 0.16, 0.3), len: range(r, 0.42, 0.6), wid: range(r, 7, 9.5), curl: range(r, 0.5, 0.9), phase: r() * 10 });
      g.leaves.push({ t: 0.05, side: 1, angle: range(r, 0.2, 0.38), len: range(r, 0.34, 0.5), wid: range(r, 6, 8.5), curl: range(r, 0.6, 1.0), phase: r() * 10 });
      break;
    }
    case 'cosmos': {
      g.radius = range(r, 20, 27) * (rec.perfect ? 1.08 : 1);
      g.stemW = range(r, 1.15, 1.45);
      g.disc = 0.21;
      radial(8, 1, 0.47, 'spiral');
      if (rec.hero) {
        // Rooted beside the title and leaning in over it.
        g.radius = 27;
        g.stemW = 1.5;
        g.tilt = 1.08;
        g.bend1 = 0.2 * g.arch;
        g.bend2 = 0.02 * g.arch;
        g.lean = -0.16 * g.arch;
        broadLeaves(3, 0.12, [0.15, 0.19], [20, 27], [0.22, 0.27]);
      } else {
        for (let i = 0; i < 3; i++) {
          g.leaves.push({ t: 0.18 + i * 0.17, side: i % 2 ? 1 : -1, angle: range(r, 0.6, 1.0), len: range(r, 14, 20), wid: 0, curl: range(r, 0.1, 0.3), phase: r() * 10 });
        }
      }
      g.branch = rec.hero
        ? { t: 0.5, angle: g.arch * 0.5, len: 0.3, radius: 0.5 }
        : { t: range(r, 0.45, 0.6), angle: -g.arch * range(r, 0.35, 0.55), len: range(r, 0.3, 0.4), radius: 0.66 };
      break;
    }
    case 'poppy': {
      g.radius = range(r, 25, 32) * (rec.perfect ? 1.08 : 1);
      g.stemW = range(r, 1.35, 1.7);
      g.bend1 = range(r, -0.45, 0.45);
      g.disc = 0.2;
      g.tilt = range(r, 0.85, 1.1);
      radial(4 + extra * 2, 1, 0.9, 'random');
      for (const p of g.petals) p.delay *= 0.6;
      g.nod = range(r, 2.3, 2.7) * (r() < 0.5 ? -1 : 1);
      broadLeaves(3, 0.03, [0.04, 0.06], [15, 22], [0.28, 0.36]);
      break;
    }
    case 'wild': {
      g.stemW = range(r, 1.0, 1.25);
      const n = 3 + Math.floor(r() * 3) + extra;
      for (let i = 0; i < n; i++) {
        const a = lerp(-0.9, 0.9, n === 1 ? 0.5 : i / (n - 1)) + range(r, -0.15, 0.15);
        g.florets.push({ angle: a, len: range(r, 9, 17), size: range(r, 3.8, 5.4), delay: i * 0.1 + range(r, 0, 0.12), color: Math.floor(r() * 6), petals: 5 + Math.floor(r() * 2) });
      }
      g.leaves.push({ t: 0.05, side: -1, angle: 0.8, len: range(r, 9, 13), wid: 0.24, curl: 0.3, phase: r() * 10 });
      g.leaves.push({ t: 0.12, side: 1, angle: 0.7, len: range(r, 8, 12), wid: 0.24, curl: 0.3, phase: r() * 10 });
      break;
    }
    case 'bell': {
      g.stemW = range(r, 1.15, 1.4);
      const n = 4 + Math.floor(r() * 3) + extra;
      for (let i = 0; i < n; i++) {
        g.bells.push({ t: lerp(0.5, 0.97, i / (n - 1)), size: range(r, 4.8, 6.4) * lerp(1, 0.7, i / n), delay: (i / n) * 0.45, phase: r() * 10 });
      }
      g.leaves.push({ t: 0.0, side: -g.arch, angle: 0.25, len: range(r, 0.35, 0.5), wid: range(r, 7, 10), curl: 0.8, phase: r() * 10 });
      g.leaves.push({ t: 0.02, side: g.arch, angle: 0.4, len: range(r, 0.28, 0.4), wid: range(r, 6, 8.5), curl: 1, phase: r() * 10 });
      break;
    }
    case 'ranunculus': {
      g.radius = range(r, 20, 26);
      g.stemW = range(r, 1.7, 2.1);
      g.rows = 4;
      g.tilt = range(r, 1.05, 1.3);
      for (let row = 0; row < g.rows; row++) {
        const n = 9 - row;
        const start = r() * Math.PI * 2;
        for (let i = 0; i < n; i++) {
          g.petals.push({
            theta: start + (i / n) * Math.PI * 2,
            delay: row * 0.15 + range(r, 0, 0.07),
            len: lerp(1, 0.4, row / g.rows),
            wid: lerp(0.62, 0.42, row / g.rows),
            jitter: row,
          });
        }
      }
      g.order = g.petals.map((_, i) => i);
      broadLeaves(2, 0.1, [0.16, 0.2], [15, 21], [0.26, 0.32]);
      break;
    }
  }
  // Heads and foliage drawn a little larger than life so each bloom reads at a glance.
  // One shared scale keeps every species in proportion with the others.
  const HEAD = 1.32;
  g.radius *= HEAD;
  g.stemW *= 1.18;
  for (const f of g.florets) {
    f.size *= HEAD;
    f.len *= 1.22;
  }
  for (const b of g.bells) b.size *= HEAD;
  for (const l of g.leaves) {
    if (l.len > 1) l.len *= 1.2; // absolute lengths in px; fractions of the stem scale already
    if (l.wid > 1) l.wid *= 1.2;
  }
  return g;
}

const SHADOW = '#1B1A22';
const LIGHT = '#FFFFFF';

export function plantColors(rec: PlantRecord): PlantColors {
  // Back rows dissolve into the dusk: lower contrast reads as distance.
  const haze = rec.hero ? 0 : rec.depth * SCENE.haze;
  const r = mulberry32(rec.seed ^ 0x9e3779b9);
  const base = PALETTE.flowers[rec.color % PALETTE.flowers.length];
  const stemBase = PALETTE.stems[Math.floor(r() * PALETTE.stems.length)];
  const center = PALETTE.centers[Math.floor(r() * PALETTE.centers.length)];
  const fade = (c: string) => mix(c, SCENE.bottom, haze);
  const tone = (lift: number): Tone => [
    fade(mix(base, SHADOW, 0.42 - lift * 0.12)),
    fade(mix(base, lift > 0 ? LIGHT : SHADOW, Math.abs(lift) * 0.08)),
    fade(mix(base, LIGHT, 0.2 + lift * 0.12)),
  ];
  return {
    stem: fade(stemBase),
    stemLight: fade(mix(stemBase, SCENE.sage, 0.45)),
    leafLit: fade(mix(stemBase, SCENE.sage, 0.28)),
    leafShade: fade(mix(stemBase, SHADOW, 0.28)),
    vein: fade(mix(stemBase, SCENE.sage, 0.6)),
    petal: [tone(-1), tone(0), tone(1)],
    edge: rgba('#0A0F0D', 0.22 * (1 - haze)),
    center: fade(center),
    centerDark: fade(mix(center, SHADOW, 0.45)),
    centerLight: fade(mix(center, LIGHT, 0.35)),
    bud: fade(mix(stemBase, SCENE.sage, 0.15)),
    budTip: fade(mix(base, SHADOW, 0.2)),
    florets: PALETTE.flowers.map((f) => fade(f)),
    glow: rgba(base, 0.09 * (1 - haze)),
  };
}

// ——— geometry ———

const N = 16;
const px = new Float32Array(N + 1);
const py = new Float32Array(N + 1);

/** Sample the stem spine into px/py and return the number of points. */
function spine(g: Genome, h: number, s: number, sway: number, tipBend = 0, archDir = 0): number {
  const x0 = 0, y0 = 0;
  let x1 = g.bend1 * h * 0.3, y1 = -h * 0.36;
  let x2 = g.bend2 * h * 0.3 + g.lean * h * 0.5, y2 = -h * 0.72;
  let x3 = g.lean * h, y3 = -h;
  if (archDir !== 0) {
    // Arching stem (bellflower): rises, then bows over.
    x1 = archDir * h * 0.05; y1 = -h * 0.62;
    x2 = archDir * h * 0.42; y2 = -h * 1.02;
    x3 = archDir * h * 0.72; y3 = -h * 0.8;
  }
  if (tipBend !== 0) {
    // Rotate the final control segment around P2: a nodding head.
    const dx = x3 - x2, dy = y3 - y2;
    const c = Math.cos(tipBend), sn = Math.sin(tipBend);
    x3 = x2 + dx * c - dy * sn;
    y3 = y2 + dx * sn + dy * c;
  }
  for (let k = 0; k <= N; k++) {
    const t = (k / N) * s;
    const mt = 1 - t;
    const a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t;
    const bendAmt = Math.pow(t, 1.7) * sway * h;
    px[k] = a * x0 + b * x1 + c * x2 + d * x3 + bendAmt;
    py[k] = a * y0 + b * y1 + c * y2 + d * y3 + Math.abs(bendAmt) * 0.12 * t;
  }
  return N + 1;
}

function pointAt(t: number, s: number): [number, number, number] {
  // t is absolute along the full stem; s is the grown fraction.
  const f = s <= 0 ? 0 : Math.min(1, t / s) * N;
  const i = Math.min(N - 1, Math.floor(f));
  const u = f - i;
  const x = px[i] + (px[i + 1] - px[i]) * u;
  const y = py[i] + (py[i + 1] - py[i]) * u;
  const ang = Math.atan2(px[i + 1] - px[i], -(py[i + 1] - py[i]));
  return [x, y, ang];
}

/** Tapered stem ribbon with a thin lit edge, so it reads as round rather than flat. */
function drawStem(ctx: CanvasRenderingContext2D, n: number, w0: number, w1: number, col: PlantColors, detail: number) {
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const k2 = Math.min(n - 1, k + 1), k0 = Math.max(0, k - 1);
    let nx = -(py[k2] - py[k0]), ny = px[k2] - px[k0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    const w = lerp(w0, w1, k / (n - 1)) / 2;
    if (k === 0) ctx.moveTo(px[k] + nx * w, py[k] + ny * w);
    else ctx.lineTo(px[k] + nx * w, py[k] + ny * w);
  }
  for (let k = n - 1; k >= 0; k--) {
    const k2 = Math.min(n - 1, k + 1), k0 = Math.max(0, k - 1);
    let nx = -(py[k2] - py[k0]), ny = px[k2] - px[k0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    const w = lerp(w0, w1, k / (n - 1)) / 2;
    ctx.lineTo(px[k] - nx * w, py[k] - ny * w);
  }
  ctx.closePath();
  ctx.fillStyle = col.stem;
  ctx.fill();
  if (detail > 0.5 && w0 > 1.6) {
    ctx.beginPath();
    for (let k = 1; k < n; k++) {
      const k2 = Math.min(n - 1, k + 1), k0 = k - 1;
      let nx = -(py[k2] - py[k0]), ny = px[k2] - px[k0];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l; ny /= l;
      const w = lerp(w0, w1, k / (n - 1)) * 0.22;
      if (k === 1) ctx.moveTo(px[k] - nx * w, py[k] - ny * w);
      else ctx.lineTo(px[k] - nx * w, py[k] - ny * w);
    }
    ctx.strokeStyle = col.stemLight;
    ctx.lineWidth = Math.max(0.5, w0 * 0.22);
    ctx.lineCap = 'round';
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.55;
    ctx.stroke();
    ctx.globalAlpha = a;
  }
}

/**
 * A leaf: base at (x,y), pointing along `ang` (0 = up), unfolding by `u` (0–1).
 * Drawn as two halves either side of the midrib — one lit, one in shade — so it
 * reads as a gently folded blade rather than a flat cut-out.
 */
function drawLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, wid: number, curl: number, u: number, col: PlantColors) {
  if (u <= 0.001) return;
  const L = len * easeOutCubic(u);
  // Width opens after length: the leaf unrolls as it unfolds.
  const W = wid * len * smooth(span(u, 0.12, 1));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const cx = curl * L * 0.3 * Math.sign(ang || 1);
  const mx = cx * 0.35 + W * 0.06, my = -L * 0.5;
  const litLeft = ang < 0;
  // left half
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-W * 1.0, -L * 0.22, -W * 0.85 + cx * 0.5, -L * 0.72, cx, -L);
  ctx.quadraticCurveTo(mx, my, 0, 0);
  ctx.fillStyle = litLeft ? col.leafLit : col.leafShade;
  ctx.fill();
  // right half
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(mx, my, cx, -L);
  ctx.bezierCurveTo(W * 0.85 + cx * 0.5, -L * 0.74, W * 1.05, -L * 0.24, 0, 0);
  ctx.fillStyle = litLeft ? col.leafShade : col.leafLit;
  ctx.fill();
  if (W > 1.6) {
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.04);
    ctx.quadraticCurveTo(mx, my, cx * 0.94, -L * 0.93);
    ctx.strokeStyle = col.vein;
    ctx.lineWidth = Math.max(0.45, W * 0.07);
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.45;
    ctx.stroke();
    ctx.globalAlpha = a;
  }
  ctx.restore();
}

const bl = new Float32Array(9 * 4);

/** A long blade leaf (tulip, bellflower, grass) rising from the base and arching outward. */
export function drawBlade(ctx: CanvasRenderingContext2D, x: number, y: number, a0: number, len: number, wid: number, bend: number, u: number, fill: string, sway = 0, lit?: string) {
  if (u <= 0.001) return;
  const L = len * easeOutCubic(u);
  const W = wid * (0.45 + 0.55 * smooth(u));
  const M = 8;
  let cx = x, cy = y, a = a0;
  for (let i = 0; i <= M; i++) {
    const t = i / M;
    const w = W * (1 - t) * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6 + 0.35) * Math.PI * 0.5));
    const nx = Math.cos(a), ny = Math.sin(a);
    bl[i * 4] = cx - nx * w * 0.5;
    bl[i * 4 + 1] = cy - ny * w * 0.5;
    bl[i * 4 + 2] = cx + nx * w * 0.5;
    bl[i * 4 + 3] = cy + ny * w * 0.5;
    const step = L / M;
    cx += Math.sin(a) * step;
    cy -= Math.cos(a) * step;
    a += ((bend * Math.sign(a0 || 1) * t * 0.55 + sway * 0.4) / M) * 2;
  }
  ctx.beginPath();
  ctx.moveTo(bl[0], bl[1]);
  for (let i = 1; i <= M; i++) ctx.lineTo(bl[i * 4], bl[i * 4 + 1]);
  for (let i = M; i >= 0; i--) ctx.lineTo(bl[i * 4 + 2], bl[i * 4 + 3]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lit) {
    // Lit half: from the left edge to the centre line.
    ctx.beginPath();
    ctx.moveTo(bl[0], bl[1]);
    for (let i = 1; i <= M; i++) ctx.lineTo(bl[i * 4], bl[i * 4 + 1]);
    for (let i = M; i >= 0; i--) ctx.lineTo((bl[i * 4] + bl[i * 4 + 2]) / 2, (bl[i * 4 + 1] + bl[i * 4 + 3]) / 2);
    ctx.closePath();
    ctx.fillStyle = lit;
    ctx.fill();
  }
}

// ——— flower projection ———

interface Frame { ux: number; uy: number; vx: number; vy: number; vz: number; nx: number; ny: number; nz: number }
const F: Frame = { ux: 0, uy: 0, vx: 0, vy: 0, vz: 0, nx: 0, ny: 0, nz: 0 };

/** Flower frame: face tilted toward the viewer by `tilt`, rotated in-plane by `alpha`. */
function setFrame(tilt: number, alpha: number) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha), st = Math.sin(tilt), ct = Math.cos(tilt);
  F.ux = ca; F.uy = sa;
  F.vx = -st * sa; F.vy = st * ca; F.vz = ct;
  F.nx = ct * sa; F.ny = -ct * ca; F.nz = st;
}

type PetalShape = 'oval' | 'notched' | 'round';

/** Base and tip of the last petal path, for its gradient. */
let pbx = 0, pby = 0, ptx = 0, pty = 0;

function petalPath(ctx: CanvasRenderingContext2D, theta: number, fold: number, inner: number, len: number, wid: number, shape: PetalShape, jitter: number) {
  const cf = Math.cos(fold), sf = Math.sin(fold);
  const ct = Math.cos(theta), st = Math.sin(theta);
  // direction (projected) and tangent (projected)
  const dx = cf * (ct * F.ux + st * F.vx) + sf * F.nx;
  const dy = cf * (ct * F.uy + st * F.vy) + sf * F.ny;
  const tx = -st * F.ux + ct * F.vx;
  const ty = -st * F.uy + ct * F.vy;
  const bx = dx * inner, by = dy * inner;
  const P = (a: number, b: number): [number, number] => [bx + dx * len * a + tx * wid * b, by + dy * len * a + ty * wid * b];
  pbx = bx; pby = by;
  ptx = bx + dx * len; pty = by + dy * len;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  if (shape === 'notched') {
    const j = jitter * 0.06;
    const p1 = P(0.22, 0.5), p2 = P(0.8, 1.02 + j), t1 = P(0.99, 0.64), t2 = P(0.94, 0.3), t3 = P(1.02, j), t4 = P(0.94, -0.3), t5 = P(0.98, -0.64), q2 = P(0.8, -1.0 + j), q1 = P(0.22, -0.5);
    ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], t1[0], t1[1]);
    ctx.quadraticCurveTo(...P(0.97, 0.46), t2[0], t2[1]);
    ctx.quadraticCurveTo(...P(1.0, 0.15), t3[0], t3[1]);
    ctx.quadraticCurveTo(...P(1.0, -0.15), t4[0], t4[1]);
    ctx.quadraticCurveTo(...P(0.97, -0.46), t5[0], t5[1]);
    ctx.bezierCurveTo(q2[0], q2[1], q1[0], q1[1], bx, by);
  } else if (shape === 'round') {
    const j = jitter * 0.12;
    const a1 = P(0.05, 0.9 + j), a2 = P(0.95, 1.15), tip = P(1.0, j), b2 = P(0.95, -1.12 + j), b1 = P(0.05, -0.85);
    ctx.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], tip[0], tip[1]);
    ctx.bezierCurveTo(b2[0], b2[1], b1[0], b1[1], bx, by);
  } else {
    // Slender, slightly asymmetric ray petal with a softly rounded tip.
    const j = jitter * 0.1;
    const a1 = P(0.25, 1.0 + j), a2 = P(0.9, 0.95), tip = P(1.0, j * 0.6), b2 = P(0.9, -0.9), b1 = P(0.25, -1.0 + j);
    ctx.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], tip[0], tip[1]);
    ctx.bezierCurveTo(b2[0], b2[1], b1[0], b1[1], bx, by);
  }
  ctx.closePath();
}

/** Fill the current petal path with a base-to-tip gradient (or a flat tone at low detail). */
function fillPetal(ctx: CanvasRenderingContext2D, tone: Tone, col: PlantColors, detail: number, stroke = true) {
  if (detail > 0.5) {
    const gr = ctx.createLinearGradient(pbx, pby, ptx, pty);
    gr.addColorStop(0, tone[0]);
    gr.addColorStop(0.45, tone[1]);
    gr.addColorStop(1, tone[2]);
    ctx.fillStyle = gr;
  } else ctx.fillStyle = tone[1];
  ctx.fill();
  if (stroke && detail > 0.5) {
    ctx.strokeStyle = col.edge;
    ctx.stroke();
  }
}

function toneFor(col: PlantColors, theta: number): Tone {
  const s = Math.sin(theta);
  return col.petal[s > 0.25 ? 2 : s < -0.35 ? 0 : 1];
}

function drawDisc(ctx: CanvasRenderingContext2D, r: number, tilt: number, alpha: number, col: PlantColors, detail: number, lift = 0.15, dark = false) {
  if (r <= 0.2) return;
  ctx.save();
  ctx.translate(F.nx * r * lift, F.ny * r * lift);
  ctx.rotate(alpha);
  const ry = r * Math.max(0.25, Math.sin(tilt));
  ctx.beginPath();
  ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2);
  if (detail > 0.5) {
    const gr = ctx.createRadialGradient(-r * 0.25, -ry * 0.35, r * 0.05, 0, 0, r);
    gr.addColorStop(0, dark ? col.centerDark : col.centerLight);
    gr.addColorStop(0.55, dark ? mix(col.centerDark, '#000000', 0.3) : col.center);
    gr.addColorStop(1, dark ? mix(col.centerDark, '#000000', 0.5) : col.centerDark);
    ctx.fillStyle = gr;
  } else ctx.fillStyle = dark ? col.centerDark : col.center;
  ctx.fill();
  ctx.restore();
}

/** A faint luminous halo behind an open flower: dusk light caught in the petals. */
function halo(ctx: CanvasRenderingContext2D, R: number, amt: number, col: PlantColors) {
  if (amt <= 0.02) return;
  const gr = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.9);
  gr.addColorStop(0, col.glow);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * amt;
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = a;
}

// ——— species renderers ———

export interface DrawOpts {
  ctx: CanvasRenderingContext2D;
  unit: number;
  detail: number;
}

/**
 * Draw one plant. The canvas is already translated to the root and scaled for depth.
 * `h` is the stem height in pixels.
 */
export function drawPlant(o: DrawOpts, rec: PlantRecord, g: Genome, col: PlantColors, h: number, pose: Pose) {
  const grow = clamp01(pose.grow);
  if (grow <= 0.001) return;
  const bloom = Math.max(0, pose.bloom);
  // The stem elongates along its own curve; height also eases in so young shoots stay low.
  const s = 0.03 + 0.97 * smooth(grow);
  const hEff = h * (0.5 + 0.5 * s);
  const sway = pose.sway + pose.kick * 0.03;
  o.ctx.lineJoin = 'round';
  o.ctx.lineWidth = 0.6;

  switch (rec.species) {
    case 'daisy':
    case 'cosmos':
    case 'ranunculus':
      return radialFlower(o, rec, g, col, hEff, s, grow, bloom, sway, pose);
    case 'poppy':
      return poppy(o, g, col, hEff, s, grow, bloom, sway, pose);
    case 'tulip':
      return tulip(o, g, col, h, hEff, s, grow, bloom, sway, pose);
    case 'wild':
      return wild(o, g, col, hEff, s, grow, bloom, sway, pose);
    case 'bell':
      return bell(o, g, col, h, hEff, s, grow, bloom, sway, pose);
  }
}

function leavesAlong(o: DrawOpts, g: Genome, col: PlantColors, s: number, pose: Pose) {
  for (const lf of g.leaves) {
    if (s <= lf.t) continue;
    const u = span(s, lf.t + 0.02, lf.t + 0.34);
    const [x, y, ang] = pointAt(lf.t, s);
    const flutter = Math.sin(pose.time * 1.1 + lf.phase) * 0.035 + pose.kick * 0.05 * lf.side;
    // Unfold: starts pressed against the stem, swings out to its resting angle.
    const a = ang + lf.side * lerp(0.08, lf.angle, easeOutCubic(span(u, 0.0, 0.9))) + flutter;
    if (lf.wid === 0) threadLeaf(o.ctx, x, y, a, lf.len * o.unit, u, col);
    else drawLeaf(o.ctx, x, y, a, lf.len * o.unit, lf.wid, lf.curl * lf.side, u, col);
  }
}

/** Feathery cosmos foliage: a midrib with thread-like pinnae. */
function threadLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, u: number, col: PlantColors) {
  if (u <= 0.001) return;
  const L = len * easeOutCubic(u);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.strokeStyle = col.leafLit;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(L * 0.1, -L * 0.5, L * 0.18, -L);
  const open = smooth(span(u, 0.25, 1));
  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    const bx = L * 0.1 * t * 1.6, by = -L * t;
    const pl = L * 0.36 * (1 - t * 0.5) * open;
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + pl * 0.6, by - pl * 0.1, bx + pl, by - pl * 0.55);
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - pl * 0.6, by - pl * 0.05, bx - pl * 0.9, by - pl * 0.6);
  }
  ctx.stroke();
  ctx.restore();
}

function radialFlower(o: DrawOpts, rec: PlantRecord, g: Genome, col: PlantColors, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit } = o;
  const n = spine(g, h, s, sway);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.45, col, o.detail);
  leavesAlong(o, g, col, s, pose);

  if (g.branch && s > g.branch.t) {
    branchFlower(o, rec, g, col, h, s, bloom, pose);
    spine(g, h, s, sway); // restore spine buffers for the main head
  }

  const [tx, ty, tAng] = pointAt(s, s);
  const bud = span(grow, 0.62, 1);
  if (bud <= 0) return;
  ctx.save();
  ctx.translate(tx, ty);
  head(o, rec, g, col, g.radius * unit, bud, bloom, tAng + pose.kick * 0.04);
  ctx.restore();
}

/** Petal opening for a staggered petal: exactly 1 once the bloom settles, a breath beyond while it overshoots. */
const openOf = (bloom: number, delay: number, dur = 0.62) => Math.min(1, Math.max(0, (bloom - delay) / dur)) + Math.max(0, bloom - 1) * 1.4;

function bud(ctx: CanvasRenderingContext2D, R: number, alpha: number, amt: number, col: PlantColors, detail: number) {
  // Closed bud: a green calyx cradling a teardrop of colour.
  const r = R * 0.26 * easeOutCubic(amt);
  if (r < 0.3) return;
  ctx.save();
  ctx.rotate(alpha);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.5);
  ctx.bezierCurveTo(r * 1.1, r * 0.2, r * 0.75, -r * 1.2, 0, -r * 1.65);
  ctx.bezierCurveTo(-r * 0.75, -r * 1.2, -r * 1.1, r * 0.2, 0, r * 0.5);
  if (detail > 0.5) {
    const gr = ctx.createLinearGradient(0, r * 0.5, 0, -r * 1.65);
    gr.addColorStop(0, col.bud);
    gr.addColorStop(0.55, col.bud);
    gr.addColorStop(1, col.budTip);
    ctx.fillStyle = gr;
  } else ctx.fillStyle = col.bud;
  ctx.fill();
  // sepals
  ctx.beginPath();
  ctx.moveTo(-r * 0.95, -r * 0.1);
  ctx.quadraticCurveTo(-r * 0.2, r * 0.3, 0, r * 0.55);
  ctx.quadraticCurveTo(r * 0.2, r * 0.3, r * 0.95, -r * 0.1);
  ctx.quadraticCurveTo(r * 0.3, r * 0.75, 0, r * 0.75);
  ctx.quadraticCurveTo(-r * 0.3, r * 0.75, -r * 0.95, -r * 0.1);
  ctx.fillStyle = col.leafShade;
  ctx.fill();
  ctx.restore();
}

function head(o: DrawOpts, rec: PlantRecord, g: Genome, col: PlantColors, R: number, budAmt: number, bloom: number, alpha: number) {
  const { ctx, detail } = o;
  const openAmt = smooth(span(bloom, 0.05, 0.7));
  const tilt = lerp(0.25, g.tilt, openAmt);
  setFrame(tilt, alpha);

  if (detail > 0.5 && bloom > 0.3) halo(ctx, R, smooth(span(bloom, 0.3, 1)) * (rec.rare ? 1.6 : 1), col);
  // The bud recedes as the petals take over.
  const budVis = 1 - smooth(span(bloom, 0.15, 0.55));
  if (budVis > 0.01) {
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * budVis;
    bud(ctx, R, alpha, budAmt, col, detail);
    ctx.globalAlpha = a;
  }
  if (bloom <= 0.001) return;

  const shape: PetalShape = rec.species === 'cosmos' ? 'notched' : rec.species === 'ranunculus' ? 'round' : 'oval';
  const isRan = rec.species === 'ranunculus';
  const inner = R * (isRan ? 0.04 : g.disc * 0.65);
  for (const i of g.order) {
    const p = g.petals[i];
    const open = openOf(bloom, p.delay);
    if (open <= 0) continue;
    const o1 = Math.min(1, open);
    // Petals begin folded up toward the viewer (a closed bud) and lower into place.
    const fold = isRan ? lerp(1.35, lerp(0.95, 0.15, 1 - p.jitter / 4), easeOutCubic(o1)) : lerp(1.4, rec.species === 'cosmos' ? 0.14 : 0.06, easeOutCubic(o1));
    const len = R * p.len * (0.3 + 0.7 * open) * budAmt;
    const wid = R * p.wid * (0.5 + 0.5 * o1) * budAmt;
    petalPath(ctx, p.theta, fold, inner, len, wid, shape, p.jitter);
    const tone = isRan ? col.petal[Math.min(2, Math.max(0, Math.floor(p.jitter) - 1)) as 0 | 1 | 2] : toneFor(col, p.theta);
    fillPetal(ctx, tone, col, detail);
    if (detail > 0.5 && rec.species === 'daisy' && len > 9) {
      // a hairline crease down the middle of each ray
      ctx.beginPath();
      ctx.moveTo(lerp(pbx, ptx, 0.18), lerp(pby, pty, 0.18));
      ctx.lineTo(lerp(pbx, ptx, 0.78), lerp(pby, pty, 0.78));
      ctx.strokeStyle = col.edge;
      ctx.stroke();
    }
  }

  if (!isRan) {
    const discR = R * g.disc * (0.45 + 0.55 * smooth(span(bloom, 0.1, 0.9))) * budAmt;
    drawDisc(ctx, discR, tilt, alpha, col, detail);
    if (detail > 0.5 && bloom > 0.45) {
      // Florets in a phyllotactic spiral.
      ctx.save();
      ctx.translate(F.nx * discR * 0.15, F.ny * discR * 0.15);
      ctx.rotate(alpha);
      ctx.fillStyle = col.centerDark;
      const a = ctx.globalAlpha;
      ctx.globalAlpha = a * 0.55 * smooth(span(bloom, 0.45, 1));
      const ry = Math.max(0.25, Math.sin(tilt));
      const m = rec.species === 'daisy' ? 13 : 8;
      for (let k = 1; k < m; k++) {
        const ang = k * 2.39996;
        const rr = discR * 0.78 * Math.sqrt(k / m);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * rr, Math.sin(ang) * rr * ry, Math.max(0.35, discR * 0.075), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = a;
      ctx.restore();
    }
  }
}

function branchFlower(o: DrawOpts, rec: PlantRecord, g: Genome, col: PlantColors, h: number, s: number, bloom: number, pose: Pose) {
  const b = g.branch!;
  const { ctx, unit } = o;
  const [bx, by, bAng] = pointAt(b.t, s);
  const bs = span(s, b.t, 1);
  const len = h * b.len * smooth(bs);
  if (len < 1) return;
  const a = bAng + b.angle * smooth(bs) + pose.sway * 0.6;
  const ex = bx + Math.sin(a) * len, ey = by - Math.cos(a) * len;
  const mx = bx + Math.sin(bAng + b.angle * 0.3) * len * 0.5, my = by - Math.cos(bAng + b.angle * 0.3) * len * 0.5;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.quadraticCurveTo(mx, my, ex, ey);
  ctx.strokeStyle = col.stem;
  ctx.lineWidth = g.stemW * unit * 0.55;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineWidth = 0.6;
  const sub = rec.hero ? 0 : span(bloom, 0.25, 1.1);
  const budAmt = span(bs, 0.5, 1);
  if (budAmt <= 0) return;
  ctx.save();
  ctx.translate(ex, ey);
  head(o, rec, g, col, g.radius * unit * b.radius, budAmt, sub, a);
  ctx.restore();
}

function poppy(o: DrawOpts, g: Genome, col: PlantColors, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit, detail } = o;
  // The bud nods while growing, lifts its head when the word completes, then opens.
  const lift = smooth(span(bloom, 0, 0.45));
  const nod = lerp(g.nod * smooth(span(s, 0.5, 1)), g.nod * 0.04, lift);
  const n = spine(g, h, s, sway, nod * 0.55);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.7, col, detail);
  leavesAlong(o, g, col, s, pose);
  const [tx, ty, tAng] = pointAt(s, s);
  const budAmt = span(grow, 0.58, 1);
  if (budAmt <= 0) return;
  const R = g.radius * unit;
  const headAng = tAng + nod * 0.45;
  ctx.save();
  ctx.translate(tx, ty);
  const sepal = 1 - smooth(span(bloom, 0.3, 0.65));
  if (sepal > 0.01) {
    ctx.save();
    ctx.rotate(headAng);
    ctx.globalAlpha *= sepal;
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.3 * budAmt, R * 0.2 * budAmt, R * 0.33 * budAmt, 0, 0, Math.PI * 2);
    ctx.fillStyle = col.bud;
    ctx.fill();
    ctx.restore();
  }
  const open = span(bloom, 0.25, 1.2);
  if (open > 0) {
    const tilt = lerp(0.3, g.tilt, smooth(open));
    setFrame(tilt, headAng);
    if (detail > 0.5) halo(ctx, R, smooth(open), col);
    // Poppy petals are tissue-thin: let the dusk show through a little.
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.93;
    for (const i of g.order) {
      const p = g.petals[i];
      const po = openOf(open, p.delay, 0.7);
      if (po <= 0) continue;
      const fold = lerp(1.35, 0.42 + p.jitter * 0.08, easeOutCubic(Math.min(1, po)));
      petalPath(ctx, p.theta, fold, R * 0.08, R * p.len * (0.4 + 0.6 * po), R * p.wid * (0.5 + 0.5 * Math.min(1, po)), 'round', p.jitter);
      fillPetal(ctx, toneFor(col, p.theta), col, detail);
    }
    ctx.globalAlpha = a;
    const c = smooth(span(open, 0.35, 1));
    drawDisc(ctx, R * g.disc * c, tilt, headAng, col, detail, 0.5, true);
    if (detail > 0.5 && c > 0.3) {
      const st = smooth(span(open, 0.6, 1));
      ctx.fillStyle = col.centerDark;
      const ry = Math.max(0.3, Math.sin(tilt));
      ctx.save();
      ctx.rotate(headAng);
      ctx.globalAlpha *= 0.75;
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const rr = R * g.disc * (1.2 + 0.5 * st);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * rr, Math.sin(ang) * rr * ry, 0.75 * unit * st, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function tulipPetal(ctx: CanvasRenderingContext2D, w: number, hgt: number, tip: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(w * 1.05, -hgt * 0.04, w * 0.98, -hgt * 0.74, tip, -hgt);
  ctx.bezierCurveTo(-w * 0.98 + tip, -hgt * 0.74, -w * 1.05, -hgt * 0.04, 0, 0);
  ctx.closePath();
}

function tulip(o: DrawOpts, g: Genome, col: PlantColors, hFull: number, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit, detail } = o;
  for (const lf of g.leaves) {
    const u = span(grow, 0.0, 0.7);
    drawBlade(ctx, 0, 0, lf.side * lf.angle + Math.sin(pose.time * 0.8 + lf.phase) * 0.02, hFull * lf.len, lf.wid * unit, lf.curl, u, col.leafShade, sway * 0.5, detail > 0.5 ? col.leafLit : undefined);
  }
  const n = spine(g, h, s, sway);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.8, col, detail);
  const [tx, ty, tAng] = pointAt(s, s);
  const budAmt = span(grow, 0.55, 1);
  if (budAmt <= 0) return;
  const R = g.radius * unit;
  const open = Math.max(0, bloom);
  const hgt = R * (0.6 + 0.4 * Math.min(1.08, open)) * easeOutCubic(budAmt);
  const w = hgt * 0.36;
  const rot = 0.05 + 0.2 * open;
  // A green bud that ripens into colour as it opens.
  const ripe = smooth(span(open, 0, 0.8));
  const tone = (t: Tone): [string, string] => [mix(col.bud, t[0], ripe), mix(col.bud, t[2], ripe)];
  const paint = (t: Tone, top: number) => {
    const [lo, hi] = tone(t);
    if (detail > 0.5) {
      const gr = ctx.createLinearGradient(0, 0, 0, -top);
      gr.addColorStop(0, lo);
      gr.addColorStop(1, hi);
      ctx.fillStyle = gr;
    } else ctx.fillStyle = hi;
    ctx.fill();
  };
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(tAng + pose.kick * 0.05);
  if (detail > 0.5 && open > 0.3) {
    ctx.save();
    ctx.translate(0, -hgt * 0.55);
    halo(ctx, R * 0.85, smooth(span(open, 0.3, 1)) * 0.8, col);
    ctx.restore();
  }
  ctx.strokeStyle = col.edge;
  // back petal
  ctx.save();
  ctx.scale(0.9, 1);
  tulipPetal(ctx, w, hgt * 0.96, 0);
  paint(col.petal[0], hgt);
  ctx.restore();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * w * 0.22, 0);
    ctx.rotate(side * rot);
    tulipPetal(ctx, w * 0.95, hgt, side * w * 0.12);
    paint(side < 0 ? col.petal[1] : col.petal[0], hgt);
    if (detail > 0.5) ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.scale(0.78, 0.94);
  tulipPetal(ctx, w, hgt, 0);
  paint(col.petal[2], hgt);
  if (detail > 0.5) {
    ctx.stroke();
    // a soft highlight down the front petal
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, -hgt * 0.2);
    ctx.quadraticCurveTo(-w * 0.3, -hgt * 0.6, -w * 0.08, -hgt * 0.86);
    ctx.strokeStyle = rgba('#FFFFFF', 0.12 * ripe);
    ctx.lineWidth = w * 0.18;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineWidth = 0.6;
  }
  ctx.restore();
  ctx.restore();
}

function wild(o: DrawOpts, g: Genome, col: PlantColors, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit, detail } = o;
  const n = spine(g, h, s, sway);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.6, col, detail);
  leavesAlong(o, g, col, s, pose);
  const [tx, ty, tAng] = pointAt(s, s);
  const ped = span(grow, 0.5, 1);
  if (ped <= 0) return;
  ctx.lineCap = 'round';
  for (const f of g.florets) {
    const a = tAng + f.angle * smooth(ped) + Math.sin(pose.time * 1.5 + f.delay * 20) * 0.03;
    const L = f.len * unit * easeOutCubic(ped);
    const ex = tx + Math.sin(a) * L, ey = ty - Math.cos(a) * L;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.sin(a * 0.5) * L * 0.5, ty - L * 0.6, ex, ey);
    ctx.strokeStyle = col.stem;
    ctx.lineWidth = Math.max(0.55, g.stemW * unit * 0.5);
    ctx.stroke();
    const op = openOf(bloom, f.delay, 0.45);
    const r = f.size * unit;
    if (op <= 0) {
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.32 * ped, 0, Math.PI * 2);
      ctx.fillStyle = col.bud;
      ctx.fill();
      continue;
    }
    const c = col.florets[f.color % col.florets.length];
    const o1 = Math.min(1, op);
    for (let k = 0; k < f.petals; k++) {
      const pa = a + (k / f.petals) * Math.PI * 2;
      const pr = r * 0.6 * op;
      ctx.beginPath();
      ctx.ellipse(ex + Math.sin(pa) * pr, ey - Math.cos(pa) * pr * 0.8, r * 0.52 * o1, r * 0.38 * o1, pa, 0, Math.PI * 2);
      // upper petals catch more light
      ctx.fillStyle = detail > 0.5 && Math.cos(pa) < 0 ? mix(c, '#1B1A22', 0.18) : c;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.26 * o1, 0, Math.PI * 2);
    ctx.fillStyle = col.center;
    ctx.fill();
  }
}

function bell(o: DrawOpts, g: Genome, col: PlantColors, hFull: number, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit, detail } = o;
  for (const lf of g.leaves) {
    drawBlade(ctx, 0, 0, lf.side * lf.angle, hFull * lf.len, lf.wid * unit, lf.curl, span(grow, 0, 0.6), col.leafShade, sway * 0.4, detail > 0.5 ? col.leafLit : undefined);
  }
  const n = spine(g, h * 0.85, s, sway * 0.7, 0, g.arch);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.55, col, detail);
  ctx.lineCap = 'round';
  for (const b of g.bells) {
    if (s < b.t) continue;
    const [x, y] = pointAt(b.t, s);
    const appear = span(s, b.t, Math.min(1, b.t + 0.25));
    // Bells hang under gravity with a slow pendulum of their own.
    const swing = Math.sin(pose.time * 1.4 + b.phase) * 0.1 + pose.kick * 0.22 + sway * 2;
    const pl = 6 * unit * appear;
    const bx = x + Math.sin(swing) * pl, by = y + Math.cos(swing) * pl;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + g.arch * pl * 0.4, y + pl * 0.2, bx, by);
    ctx.strokeStyle = col.stem;
    ctx.lineWidth = 0.75;
    ctx.stroke();
    const op = openOf(bloom, b.delay, 0.5);
    const sz = b.size * unit * (0.45 + 0.55 * op) * appear;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-swing);
    ctx.beginPath();
    const flare = 0.75 + 0.45 * Math.min(1, op);
    ctx.moveTo(-sz * 0.5, 0);
    ctx.bezierCurveTo(-sz * 0.62, sz * 0.7, -sz * 0.7 * flare, sz * 1.0, -sz * 0.78 * flare, sz * 1.25);
    const tips = 5;
    for (let k = 0; k < tips; k++) {
      const x0 = lerp(-sz * 0.78 * flare, sz * 0.78 * flare, (k + 0.5) / tips);
      const x1 = lerp(-sz * 0.78 * flare, sz * 0.78 * flare, (k + 1) / tips);
      ctx.quadraticCurveTo(x0, sz * (1.05 + 0.1 * op), x1, sz * 1.25);
    }
    ctx.bezierCurveTo(sz * 0.7 * flare, sz * 1.0, sz * 0.62, sz * 0.7, sz * 0.5, 0);
    ctx.quadraticCurveTo(0, -sz * 0.25, -sz * 0.5, 0);
    const ripe = smooth(Math.min(1, op));
    if (detail > 0.5) {
      const gr = ctx.createLinearGradient(0, 0, 0, sz * 1.25);
      gr.addColorStop(0, mix(col.bud, col.petal[1][0], ripe));
      gr.addColorStop(1, mix(col.bud, col.petal[2][2], ripe));
      ctx.fillStyle = gr;
    } else ctx.fillStyle = mix(col.bud, col.petal[1][1], ripe);
    ctx.fill();
    ctx.restore();
  }
}
