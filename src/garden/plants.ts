import { mulberry32, range, type Rng } from '../engine/rng';
import { clamp01, easeOutCubic, lerp, smooth, span } from './motion';
import { mix, rgba, SCENE, stemFor, themed, type Palette, type ThemeName } from './palette';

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
  shade: number;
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
  florets: { angle: number; len: number; size: number; delay: number; color: number }[];
  nod: number;
  swayFreq: number;
  swayPhase: number;
  arch: number;
}

export interface PlantColors {
  stem: string;
  stemDark: string;
  leaf: string;
  leafLight: string;
  vein: string;
  petal: [string, string, string];
  outline: string;
  center: string;
  centerDark: string;
  bud: string;
  florets: string[];
  glow: string;
}

export function makeGenome(rec: PlantRecord): Genome {
  const r: Rng = mulberry32(rec.seed);
  const g: Genome = {
    bend1: range(r, -0.35, 0.35),
    bend2: range(r, -0.3, 0.3),
    lean: range(r, -0.14, 0.14),
    stemW: 2.2,
    leaves: [],
    petals: [],
    order: [],
    tilt: range(r, 0.95, 1.3),
    radius: 16,
    disc: 0.26,
    rows: 0,
    branch: null,
    bells: [],
    florets: [],
    nod: 0,
    swayFreq: range(r, 0.18, 0.34),
    swayPhase: r() * 100,
    arch: r() < 0.5 ? -1 : 1,
  };
  const extra = rec.perfect ? 1 : 0;

  const radial = (n: number, len: number, wid: number, stagger: 'random' | 'spiral') => {
    const start = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      g.petals.push({
        theta: start + (i / n) * Math.PI * 2 + range(r, -0.08, 0.08),
        delay: stagger === 'random' ? range(r, 0, 0.32) : (i / n) * 0.34 + range(r, 0, 0.05),
        len: len * range(r, 0.88, 1.08),
        wid: wid * range(r, 0.85, 1.1),
        jitter: range(r, -1, 1),
        shade: r(),
      });
    }
    g.order = g.petals.map((_, i) => i).sort((a, b) => Math.sin(g.petals[a].theta) - Math.sin(g.petals[b].theta));
  };

  switch (rec.species) {
    case 'daisy': {
      g.radius = range(r, 16, 22) * (rec.perfect ? 1.1 : 1);
      g.stemW = range(r, 1.8, 2.3);
      g.disc = 0.27;
      radial(Math.round(range(r, 15, 20)) + extra * 5, 1, 0.17, 'random');
      const n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++) {
        g.leaves.push({ t: 0.06 + i * range(r, 0.12, 0.2), side: i % 2 ? 1 : -1, angle: range(r, 0.55, 0.95), len: range(r, 17, 25), wid: range(r, 0.2, 0.26), curl: range(r, 0.1, 0.35), phase: r() * 10 });
      }
      break;
    }
    case 'tulip': {
      g.radius = range(r, 23, 30) * (rec.perfect ? 1.08 : 1);
      g.stemW = range(r, 2.8, 3.4);
      g.bend1 *= 0.4;
      g.bend2 *= 0.4;
      g.lean *= 0.6;
      g.leaves.push({ t: 0.02, side: -1, angle: range(r, 0.18, 0.32), len: range(r, 0.42, 0.6), wid: range(r, 7, 9.5), curl: range(r, 0.5, 0.9), phase: r() * 10 });
      g.leaves.push({ t: 0.05, side: 1, angle: range(r, 0.22, 0.4), len: range(r, 0.34, 0.5), wid: range(r, 6, 8.5), curl: range(r, 0.6, 1.0), phase: r() * 10 });
      break;
    }
    case 'cosmos': {
      g.radius = range(r, 18, 24) * (rec.perfect ? 1.1 : 1);
      g.stemW = range(r, 1.3, 1.7);
      g.disc = 0.22;
      radial(8, 1, 0.46, 'spiral');
      for (let i = 0; i < 3; i++) {
        g.leaves.push({ t: 0.18 + i * 0.17, side: i % 2 ? 1 : -1, angle: range(r, 0.6, 1.0), len: range(r, 14, 20), wid: 0, curl: range(r, 0.1, 0.3), phase: r() * 10 });
      }
      g.branch = { t: range(r, 0.45, 0.6), angle: g.arch * range(r, 0.35, 0.6), len: range(r, 0.32, 0.42), radius: 0.68 };
      break;
    }
    case 'poppy': {
      g.radius = range(r, 22, 29) * (rec.perfect ? 1.1 : 1);
      g.stemW = range(r, 1.6, 2.0);
      g.bend1 = range(r, -0.5, 0.5);
      g.disc = 0.2;
      g.tilt = range(r, 0.85, 1.1);
      radial(4 + extra * 2, 1, 0.92, 'random');
      for (const p of g.petals) p.delay *= 0.6;
      g.nod = range(r, 2.3, 2.7) * (r() < 0.5 ? -1 : 1);
      for (let i = 0; i < 3; i++) {
        g.leaves.push({ t: 0.03 + i * 0.05, side: i % 2 ? 1 : -1, angle: range(r, 0.7, 1.15), len: range(r, 16, 24), wid: range(r, 0.3, 0.38), curl: range(r, 0.3, 0.6), phase: r() * 10 });
      }
      break;
    }
    case 'wild': {
      g.stemW = range(r, 1.1, 1.4);
      const n = 3 + Math.floor(r() * 3) + extra;
      for (let i = 0; i < n; i++) {
        const a = lerp(-0.9, 0.9, n === 1 ? 0.5 : i / (n - 1)) + range(r, -0.15, 0.15);
        g.florets.push({ angle: a, len: range(r, 9, 17), size: range(r, 3.2, 4.6), delay: i * 0.1 + range(r, 0, 0.12), color: Math.floor(r() * 6) });
      }
      g.leaves.push({ t: 0.05, side: -1, angle: 0.8, len: range(r, 9, 13), wid: 0.24, curl: 0.3, phase: r() * 10 });
      g.leaves.push({ t: 0.12, side: 1, angle: 0.7, len: range(r, 8, 12), wid: 0.24, curl: 0.3, phase: r() * 10 });
      break;
    }
    case 'bell': {
      g.stemW = range(r, 1.3, 1.6);
      const n = 4 + Math.floor(r() * 3) + extra;
      for (let i = 0; i < n; i++) {
        g.bells.push({ t: lerp(0.5, 0.97, i / (n - 1)), size: range(r, 4.2, 5.6) * lerp(1, 0.7, i / n), delay: (i / n) * 0.45, phase: r() * 10 });
      }
      g.leaves.push({ t: 0.0, side: -g.arch, angle: 0.25, len: range(r, 0.35, 0.5), wid: range(r, 8, 11), curl: 0.8, phase: r() * 10 });
      g.leaves.push({ t: 0.02, side: g.arch, angle: 0.4, len: range(r, 0.28, 0.4), wid: range(r, 7, 9), curl: 1, phase: r() * 10 });
      break;
    }
    case 'ranunculus': {
      g.radius = range(r, 18, 23);
      g.stemW = range(r, 2.0, 2.4);
      g.rows = 4;
      g.tilt = range(r, 1.05, 1.3);
      for (let row = 0; row < g.rows; row++) {
        const n = 9 - row;
        const start = r() * Math.PI * 2;
        for (let i = 0; i < n; i++) {
          g.petals.push({
            theta: start + (i / n) * Math.PI * 2,
            delay: row * 0.16 + range(r, 0, 0.08),
            len: lerp(1, 0.4, row / g.rows),
            wid: lerp(0.62, 0.42, row / g.rows),
            jitter: row,
            shade: r(),
          });
        }
      }
      g.order = g.petals.map((_, i) => i);
      for (let i = 0; i < 2; i++) {
        g.leaves.push({ t: 0.1 + i * 0.18, side: i % 2 ? 1 : -1, angle: range(r, 0.6, 0.9), len: range(r, 15, 21), wid: 0.3, curl: 0.3, phase: r() * 10 });
      }
      break;
    }
  }
  return g;
}

function lightness(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return Math.max(0, (l - 0.75) / 0.25);
}

export function plantColors(rec: PlantRecord, palette: Palette, theme: ThemeName): PlantColors {
  const scene = SCENE[theme];
  const haze = rec.depth * scene.haze;
  const r = mulberry32(rec.seed ^ 0x9e3779b9);
  const base = themed(palette.flowers[rec.color % palette.flowers.length], theme);
  const stemBase = stemFor(palette.stems[Math.floor(r() * palette.stems.length)], theme);
  const center = themed(palette.centers[Math.floor(r() * palette.centers.length)], theme);
  const fade = (c: string) => mix(c, scene.bg, haze);
  const darkInk = theme === 'dark' ? '#0E1210' : '#3A4A3C';
  const petalBack = fade(mix(base, darkInk, theme === 'dark' ? 0.2 : 0.1));
  const petalFront = fade(mix(base, '#FFFFFF', theme === 'dark' ? 0.06 : 0.22));
  return {
    stem: fade(stemBase),
    stemDark: fade(mix(stemBase, darkInk, 0.25)),
    leaf: fade(mix(stemBase, theme === 'dark' ? '#0E1210' : '#FFFFFF', 0.06)),
    leafLight: fade(mix(stemBase, '#FFFFFF', theme === 'dark' ? 0.12 : 0.3)),
    vein: fade(mix(stemBase, '#FFFFFF', theme === 'dark' ? 0.2 : 0.42)),
    petal: [petalBack, fade(base), petalFront],
    outline: rgba(mix(base, darkInk, theme === 'dark' ? 0.55 : 0.5), theme === 'dark' ? 0.35 : (0.26 + 0.3 * lightness(base)) * (1 - haze)),
    center: fade(center),
    centerDark: fade(mix(center, darkInk, 0.35)),
    bud: fade(mix(stemBase, base, 0.18)),
    florets: palette.flowers.map((f) => fade(themed(f, theme))),
    glow: rgba(base, 0.16),
  };
}

// ——— geometry ———

const N = 14;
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

function drawStem(ctx: CanvasRenderingContext2D, n: number, w0: number, w1: number, color: string) {
  // Tapered ribbon: left edge up, right edge down.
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
  ctx.fillStyle = color;
  ctx.fill();
}

/** A leaf: base at (x,y), pointing along `ang` (0 = up), unfolding by `u` (0–1). */
function drawLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, wid: number, curl: number, u: number, col: PlantColors) {
  if (u <= 0.001) return;
  const L = len * easeOutCubic(u);
  const W = wid * len * smooth(span(u, 0.15, 1));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // Leaf points up (-y). Curl bends the tip sideways under its own weight.
  const cx = curl * L * 0.28 * Math.sign(ang || 1);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(W * 1.05, -L * 0.25, W * 0.85 + cx * 0.5, -L * 0.75, cx, -L);
  ctx.bezierCurveTo(-W * 0.6 + cx * 0.5, -L * 0.72, -W * 0.85, -L * 0.28, 0, 0);
  ctx.fillStyle = col.leaf;
  ctx.fill();
  if (W > 1.4) {
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.05);
    ctx.quadraticCurveTo(W * 0.15 + cx * 0.3, -L * 0.55, cx * 0.92, -L * 0.94);
    ctx.strokeStyle = col.vein;
    ctx.lineWidth = Math.max(0.5, W * 0.09);
    ctx.globalAlpha *= 0.55;
    ctx.stroke();
  }
  ctx.restore();
}

/** A long blade leaf (tulip, bellflower, grass) rising from the base and arching outward. */
export function drawBlade(ctx: CanvasRenderingContext2D, x: number, y: number, a0: number, len: number, wid: number, bend: number, u: number, fill: string, sway = 0) {
  if (u <= 0.001) return;
  const L = len * easeOutCubic(u);
  const W = wid * (0.45 + 0.55 * smooth(u));
  const M = 7;
  let cx = x, cy = y, a = a0;
  const lx: number[] = [], ly: number[] = [], rx: number[] = [], ry: number[] = [];
  for (let i = 0; i <= M; i++) {
    const t = i / M;
    const w = W * (1 - t) * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6 + 0.35) * Math.PI * 0.5));
    const nx = Math.cos(a), ny = Math.sin(a);
    lx.push(cx - nx * w * 0.5); ly.push(cy - ny * w * 0.5);
    rx.push(cx + nx * w * 0.5); ry.push(cy + ny * w * 0.5);
    const step = L / M;
    cx += Math.sin(a) * step;
    cy -= Math.cos(a) * step;
    a += (bend * Math.sign(a0 || 1) * t * 0.55 + sway * 0.4) / M * 2;
  }
  ctx.beginPath();
  ctx.moveTo(lx[0], ly[0]);
  for (let i = 1; i <= M; i++) ctx.lineTo(lx[i], ly[i]);
  for (let i = M; i >= 0; i--) ctx.lineTo(rx[i], ry[i]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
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

type PetalShape = 'oval' | 'notched' | 'round' | 'cup';

function drawPetal(ctx: CanvasRenderingContext2D, theta: number, fold: number, inner: number, len: number, wid: number, shape: PetalShape, jitter: number) {
  const cf = Math.cos(fold), sf = Math.sin(fold);
  const ct = Math.cos(theta), st = Math.sin(theta);
  // direction (projected) and tangent (projected)
  const dx = cf * (ct * F.ux + st * F.vx) + sf * F.nx;
  const dy = cf * (ct * F.uy + st * F.vy) + sf * F.ny;
  const tx = -st * F.ux + ct * F.vx;
  const ty = -st * F.uy + ct * F.vy;
  const bx = dx * inner, by = dy * inner;
  const P = (a: number, b: number): [number, number] => [bx + dx * len * a + tx * wid * b, by + dy * len * a + ty * wid * b];
  ctx.beginPath();
  ctx.moveTo(bx, by);
  if (shape === 'notched') {
    const p1 = P(0.25, 0.55), p2 = P(0.82, 1.0), t1 = P(1.0, 0.62), t2 = P(0.93, 0.28), t3 = P(1.02, 0), t4 = P(0.93, -0.3), t5 = P(0.99, -0.64), q2 = P(0.82, -1.0), q1 = P(0.25, -0.55);
    ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], t1[0], t1[1]);
    ctx.lineTo(t2[0], t2[1]); ctx.lineTo(t3[0], t3[1]); ctx.lineTo(t4[0], t4[1]); ctx.lineTo(t5[0], t5[1]);
    ctx.bezierCurveTo(q2[0], q2[1], q1[0], q1[1], bx, by);
  } else if (shape === 'round') {
    const j = jitter * 0.12;
    const a1 = P(0.05, 0.9 + j), a2 = P(0.95, 1.15), tip = P(1.0, j), b2 = P(0.95, -1.12 + j), b1 = P(0.05, -0.85);
    ctx.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], tip[0], tip[1]);
    ctx.bezierCurveTo(b2[0], b2[1], b1[0], b1[1], bx, by);
  } else {
    const a1 = P(0.3, 1.0), a2 = P(0.92, 0.75), tip = P(1.0, 0), b2 = P(0.92, -0.75), b1 = P(0.3, -1.0);
    ctx.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], tip[0], tip[1]);
    ctx.bezierCurveTo(b2[0], b2[1], b1[0], b1[1], bx, by);
  }
  ctx.closePath();
}

function drawDisc(ctx: CanvasRenderingContext2D, r: number, tilt: number, alpha: number, fill: string, dark: string, lift = 0.15) {
  if (r <= 0.2) return;
  ctx.save();
  ctx.translate(F.nx * r * lift, F.ny * r * lift);
  ctx.rotate(alpha);
  const ry = r * Math.max(0.25, Math.sin(tilt));
  ctx.beginPath();
  ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-r * 0.08, -ry * 0.1, r * 0.82, ry * 0.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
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
  const { unit } = o;
  const grow = clamp01(pose.grow);
  if (grow <= 0.001) return;
  const bloom = Math.max(0, pose.bloom);
  const s = 0.03 + 0.97 * smooth(grow);
  const hEff = h * (0.5 + 0.5 * s);
  const sway = pose.sway + pose.kick * 0.035;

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
      return wild(o, g, col, hEff, s, grow, bloom, sway, pose, unit);
    case 'bell':
      return bell(o, g, col, h, hEff, s, grow, bloom, sway, pose);
  }
}

function leavesAlong(o: DrawOpts, g: Genome, col: PlantColors, s: number, pose: Pose, unit: number) {
  for (const lf of g.leaves) {
    if (s <= lf.t) continue;
    const u = span(s, lf.t + 0.02, lf.t + 0.32);
    const [x, y, ang] = pointAt(lf.t, s);
    const flutter = Math.sin(pose.time * 1.3 + lf.phase) * 0.04 + pose.kick * 0.06 * lf.side;
    // Unfold: starts pressed against the stem, swings out to its resting angle.
    const a = ang + lf.side * lerp(0.12, lf.angle, easeOutCubic(span(u, 0.0, 0.85))) + flutter;
    if (lf.wid === 0) threadLeaf(o.ctx, x, y, a, lf.len * unit, u, col);
    else drawLeaf(o.ctx, x, y, a, lf.len * unit, lf.wid, lf.curl * lf.side, u, col);
  }
}

/** Feathery cosmos foliage: a midrib with thread-like pinnae. */
function threadLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, u: number, col: PlantColors) {
  if (u <= 0.001) return;
  const L = len * easeOutCubic(u);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.strokeStyle = col.leaf;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.9;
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
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.5, col.stem);
  leavesAlong(o, g, col, s, pose, unit);

  if (g.branch && s > g.branch.t) {
    branchFlower(o, rec, g, col, h, s, bloom, pose);
    spine(g, h, s, sway); // restore spine buffers for the main head
  }

  const [tx, ty, tAng] = pointAt(s, s);
  const bud = span(grow, 0.68, 1);
  if (bud <= 0) return;
  ctx.save();
  ctx.translate(tx, ty);
  head(o, rec, g, col, g.radius * unit, bud, bloom, tAng + pose.kick * 0.05);
  ctx.restore();
}

function head(o: DrawOpts, rec: PlantRecord, g: Genome, col: PlantColors, R: number, bud: number, bloom: number, alpha: number) {
  const { ctx } = o;
  const tilt = lerp(0.25, g.tilt, smooth(span(bloom, 0.05, 0.7)));
  setFrame(tilt, alpha);
  const budR = R * 0.24 * easeOutCubic(bud);

  // Calyx / bud
  ctx.beginPath();
  ctx.ellipse(F.nx * budR * -0.2, F.ny * budR * -0.2, budR * 0.95, budR * 1.15, alpha, 0, Math.PI * 2);
  ctx.fillStyle = col.bud;
  ctx.fill();

  const shape: PetalShape = rec.species === 'cosmos' ? 'notched' : rec.species === 'ranunculus' ? 'round' : 'oval';
  const isRan = rec.species === 'ranunculus';
  if (isRan && bloom > 0.4) {
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.25, 0, Math.PI * 2);
    const gr = ctx.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 1.25);
    gr.addColorStop(0, col.glow);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.globalAlpha *= smooth(span(bloom, 0.4, 1));
    ctx.fill();
    ctx.globalAlpha /= Math.max(0.001, smooth(span(bloom, 0.4, 1)));
  }

  ctx.lineWidth = 0.6;
  ctx.strokeStyle = col.outline;
  const inner = R * (isRan ? 0.05 : g.disc * 0.7);
  for (const i of g.order) {
    const p = g.petals[i];
    const raw = (bloom - p.delay) / 0.62;
    const open = Math.max(0, Math.min(1.15, raw));
    if (raw <= -0.2 && bud < 1) continue;
    const o1 = Math.min(1, open);
    const fold = isRan ? lerp(1.35, lerp(0.95, 0.15, 1 - p.jitter / 4), o1) : lerp(1.45, rec.species === 'cosmos' ? 0.12 : 0.05, easeOutCubic(o1));
    const len = R * p.len * (0.32 + 0.68 * open) * bud;
    const wid = R * p.wid * (0.55 + 0.45 * Math.min(1, open)) * bud;
    drawPetal(ctx, p.theta, fold, inner, len, wid, shape, p.jitter);
    const shade = Math.sin(p.theta) > 0.2 ? 2 : Math.sin(p.theta) < -0.35 ? 0 : 1;
    ctx.fillStyle = col.petal[isRan ? Math.min(2, Math.max(0, 2 - Math.floor(p.jitter))) as 0 | 1 | 2 : shade];
    ctx.fill();
    if (o.detail > 0.5) ctx.stroke();
  }

  if (!isRan) {
    const discR = R * g.disc * (0.45 + 0.55 * smooth(span(bloom, 0.1, 0.9))) * bud;
    drawDisc(ctx, discR, tilt, alpha, col.center, col.centerDark);
    if (rec.species === 'daisy' && o.detail > 0.5 && bloom > 0.5) {
      // fine florets in the centre
      ctx.save();
      ctx.rotate(alpha);
      ctx.fillStyle = col.centerDark;
      ctx.globalAlpha *= 0.5 * smooth(span(bloom, 0.5, 1));
      const ry = Math.max(0.25, Math.sin(tilt));
      for (let k = 0; k < 7; k++) {
        const a = k * 2.399;
        const rr = discR * 0.55 * Math.sqrt(k / 7);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * ry + discR * 0.1, Math.max(0.4, discR * 0.09), 0, Math.PI * 2);
        ctx.fill();
      }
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
  ctx.lineWidth = g.stemW * unit * 0.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  const sub = span(bloom, 0.25, 1.1);
  const budAmt = span(bs, 0.5, 1);
  if (budAmt <= 0) return;
  ctx.save();
  ctx.translate(ex, ey);
  head(o, rec, g, col, g.radius * unit * b.radius, budAmt, sub * 1.0, a);
  ctx.restore();
}

function poppy(o: DrawOpts, g: Genome, col: PlantColors, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit } = o;
  // The bud nods while growing, lifts its head when the word completes, then opens.
  const lift = smooth(span(bloom, 0, 0.45));
  const nod = lerp(g.nod * smooth(span(s, 0.5, 1)), g.nod * 0.04, lift);
  const n = spine(g, h, s, sway, nod * 0.55);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.7, col.stem);
  leavesAlong(o, g, col, s, pose, unit);
  const [tx, ty, tAng] = pointAt(s, s);
  const bud = span(grow, 0.62, 1);
  if (bud <= 0) return;
  const R = g.radius * unit;
  const headAng = tAng + nod * 0.45;
  ctx.save();
  ctx.translate(tx, ty);
  // Hairy bud: fades as the sepals fall away.
  const sepal = 1 - smooth(span(bloom, 0.3, 0.65));
  if (sepal > 0.01) {
    ctx.save();
    ctx.rotate(headAng);
    ctx.globalAlpha *= sepal;
    ctx.beginPath();
    ctx.ellipse(0, -R * 0.3 * bud, R * 0.22 * bud, R * 0.34 * bud, 0, 0, Math.PI * 2);
    ctx.fillStyle = col.bud;
    ctx.fill();
    ctx.strokeStyle = col.stemDark;
    ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.restore();
  }
  const open = span(bloom, 0.25, 1);
  if (open > 0) {
    const tilt = lerp(0.3, g.tilt, smooth(open));
    setFrame(tilt, headAng);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = col.outline;
    for (const i of g.order) {
      const p = g.petals[i];
      const po = Math.max(0, Math.min(1.12, (open - p.delay) / 0.7 + 0.08));
      if (po <= 0) continue;
      const fold = lerp(1.35, 0.42 + p.jitter * 0.08, easeOutCubic(Math.min(1, po)));
      drawPetal(ctx, p.theta, fold, R * 0.08, R * p.len * (0.4 + 0.6 * po), R * p.wid * (0.5 + 0.5 * Math.min(1, po)), 'round', p.jitter);
      const sn = Math.sin(p.theta);
      ctx.fillStyle = col.petal[sn > 0.2 ? 2 : sn < -0.3 ? 0 : 1];
      ctx.fill();
      ctx.stroke();
    }
    // Seed head and stamens
    const c = smooth(span(open, 0.35, 1));
    drawDisc(ctx, R * g.disc * c, tilt, headAng, col.centerDark, mix(col.centerDark, '#000000', 0.25), 0.5);
    if (o.detail > 0.5 && c > 0.3) {
      const st = smooth(span(open, 0.6, 1));
      ctx.fillStyle = col.centerDark;
      ctx.globalAlpha *= 0.7;
      const ry = Math.max(0.3, Math.sin(tilt));
      ctx.save();
      ctx.rotate(headAng);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const rr = R * g.disc * (1.2 + 0.5 * st);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * ry, 0.8 * unit * st, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha /= 0.7;
    }
  }
  ctx.restore();
}

function tulipPetal(ctx: CanvasRenderingContext2D, w: number, hgt: number, tip: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(w * 1.05, -hgt * 0.04, w * 0.95, -hgt * 0.78, tip, -hgt);
  ctx.bezierCurveTo(-w * 0.95 + tip, -hgt * 0.78, -w * 1.05, -hgt * 0.04, 0, 0);
  ctx.closePath();
}

function tulip(o: DrawOpts, g: Genome, col: PlantColors, hFull: number, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit } = o;
  for (const lf of g.leaves) {
    const u = span(grow, 0.0, 0.7);
    drawBlade(ctx, 0, 0, lf.side * lf.angle + Math.sin(pose.time * 0.9 + lf.phase) * 0.02, hFull * lf.len, lf.wid * unit, lf.curl, u, lf.side < 0 ? col.leaf : col.leafLight, sway * 0.5);
  }
  const n = spine(g, h, s, sway);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.8, col.stem);
  const [tx, ty, tAng] = pointAt(s, s);
  const bud = span(grow, 0.6, 1);
  if (bud <= 0) return;
  const R = g.radius * unit;
  const open = Math.max(0, bloom);
  const hgt = R * (0.62 + 0.38 * Math.min(1.1, open)) * easeOutCubic(bud);
  const w = hgt * 0.36;
  const rot = 0.06 + 0.2 * open;
  // A green bud that ripens into colour as it opens.
  const ripe = smooth(span(open, 0, 0.8));
  const c0 = mix(col.bud, col.petal[0], ripe);
  const c1 = mix(col.bud, col.petal[1], ripe);
  const c2 = mix(col.bud, col.petal[2], ripe);
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(tAng + pose.kick * 0.06);
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = col.outline;
  // back petal
  ctx.save();
  ctx.scale(0.9, 1);
  tulipPetal(ctx, w, hgt * 0.96, 0);
  ctx.fillStyle = c0;
  ctx.fill();
  ctx.restore();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * w * 0.22, 0);
    ctx.rotate(side * rot);
    tulipPetal(ctx, w * 0.95, hgt, side * w * 0.12);
    ctx.fillStyle = side < 0 ? c1 : c0;
    ctx.fill();
    if (o.detail > 0.5) ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.scale(0.78, 0.94);
  tulipPetal(ctx, w, hgt, 0);
  ctx.fillStyle = c2;
  ctx.fill();
  if (o.detail > 0.5) ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function wild(o: DrawOpts, g: Genome, col: PlantColors, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose, unit: number) {
  const { ctx } = o;
  const n = spine(g, h, s, sway);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.6, col.stem);
  leavesAlong(o, g, col, s, pose, unit);
  const [tx, ty, tAng] = pointAt(s, s);
  const ped = span(grow, 0.5, 1);
  if (ped <= 0) return;
  ctx.lineCap = 'round';
  for (const f of g.florets) {
    const a = tAng + f.angle * smooth(ped) + Math.sin(pose.time * 1.7 + f.delay * 20) * 0.03;
    const L = f.len * unit * easeOutCubic(ped);
    const ex = tx + Math.sin(a) * L, ey = ty - Math.cos(a) * L;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.sin(a * 0.5) * L * 0.5, ty - L * 0.6, ex, ey);
    ctx.strokeStyle = col.stem;
    ctx.lineWidth = Math.max(0.6, g.stemW * unit * 0.5);
    ctx.stroke();
    const raw = (bloom - f.delay) / 0.45;
    const op = Math.max(0, Math.min(1.18, raw));
    const r = f.size * unit;
    if (op <= 0) {
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.35 * ped, 0, Math.PI * 2);
      ctx.fillStyle = col.bud;
      ctx.fill();
      continue;
    }
    ctx.fillStyle = col.florets[f.color % col.florets.length];
    for (let k = 0; k < 5; k++) {
      const pa = a + (k / 5) * Math.PI * 2;
      const pr = r * 0.62 * op;
      ctx.beginPath();
      ctx.ellipse(ex + Math.sin(pa) * pr, ey - Math.cos(pa) * pr * 0.8, r * 0.55 * Math.min(1, op), r * 0.42 * Math.min(1, op), pa, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.28 * Math.min(1, op), 0, Math.PI * 2);
    ctx.fillStyle = col.center;
    ctx.fill();
  }
}

function bell(o: DrawOpts, g: Genome, col: PlantColors, hFull: number, h: number, s: number, grow: number, bloom: number, sway: number, pose: Pose) {
  const { ctx, unit } = o;
  for (const lf of g.leaves) {
    drawBlade(ctx, 0, 0, lf.side * lf.angle, hFull * lf.len, lf.wid * unit, lf.curl, span(grow, 0, 0.6), lf.side < 0 ? col.leaf : col.leafLight, sway * 0.4);
  }
  const n = spine(g, h * 0.85, s, sway * 0.7, 0, g.arch);
  drawStem(ctx, n, g.stemW * unit, g.stemW * unit * 0.55, col.stem);
  ctx.lineCap = 'round';
  for (const b of g.bells) {
    if (s < b.t) continue;
    const [x, y] = pointAt(b.t, s);
    const appear = span(s, b.t, Math.min(1, b.t + 0.25));
    // Bells hang under gravity with a slow pendulum of their own.
    const swing = Math.sin(pose.time * 1.6 + b.phase) * 0.12 + pose.kick * 0.25 + sway * 2;
    const pl = 6 * unit * appear;
    const bx = x + Math.sin(swing) * pl, by = y + Math.cos(swing) * pl;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + g.arch * pl * 0.4, y + pl * 0.2, bx, by);
    ctx.strokeStyle = col.stem;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    const op = Math.max(0, Math.min(1.12, (bloom - b.delay) / 0.5));
    const sz = b.size * unit * (0.45 + 0.55 * op) * appear;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-swing);
    ctx.beginPath();
    const flare = 0.75 + 0.45 * Math.min(1, op);
    ctx.moveTo(-sz * 0.5, 0);
    ctx.bezierCurveTo(-sz * 0.62, sz * 0.7, -sz * 0.7 * flare, sz * 1.0, -sz * 0.78 * flare, sz * 1.25);
    // scalloped rim
    const tips = 5;
    for (let k = 0; k < tips; k++) {
      const x0 = lerp(-sz * 0.78 * flare, sz * 0.78 * flare, (k + 0.5) / tips);
      const x1 = lerp(-sz * 0.78 * flare, sz * 0.78 * flare, (k + 1) / tips);
      ctx.quadraticCurveTo(x0, sz * (1.05 + 0.1 * op), x1, sz * 1.25);
    }
    ctx.bezierCurveTo(sz * 0.7 * flare, sz * 1.0, sz * 0.62, sz * 0.7, sz * 0.5, 0);
    ctx.quadraticCurveTo(0, -sz * 0.25, -sz * 0.5, 0);
    ctx.fillStyle = op > 0 ? mix(col.bud, col.petal[2], smooth(op)) : col.bud;
    ctx.fill();
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = col.outline;
    ctx.stroke();
    ctx.restore();
  }
}
