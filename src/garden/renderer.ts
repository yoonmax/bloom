import { drawBlade, drawPlant, type DrawOpts } from './plants';
import { SCENE, mix, hexToRgb, PALETTE } from './palette';
import type { Garden, Plant, Tuft } from './garden';
import { clamp01, lerp, smooth } from './motion';

export interface View {
  /** Zoom around the bottom centre; < 1 pulls the camera back. */
  scale: number;
  /** Vertical offset in px (negative lifts the garden). */
  offsetY: number;
}

export interface RenderOptions {
  width: number;
  height: number;
  /** Paint the dusk sky (exports); the live canvas sits over a CSS backdrop instead. */
  background: boolean;
  view?: View;
  detail?: number;
}

/** Stem height of the title flower as a fraction of the screen height. */
const HERO_REACH = 0.6;

const TUFT_COLORS = PALETTE.stems.flatMap((s) => [mix(s, SCENE.bottom, 0.35), mix(s, SCENE.bottom, 0.55)]);
const TUFT_LIT = PALETTE.stems.flatMap((s) => [mix(s, SCENE.bottom, 0.15), mix(s, SCENE.bottom, 0.4)]);

/**
 * The dusk backdrop, painted per pixel with a little noise so the very gentle gradient
 * never bands. Cached by size.
 */
const bgCache = new Map<string, HTMLCanvasElement>();

export function backdrop(w: number, h: number): HTMLCanvasElement {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  const key = w + 'x' + h;
  const hit = bgCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const top = hexToRgb(SCENE.top);
  const bot = hexToRgb(SCENE.bottom);
  const glow = hexToRgb(SCENE.sage);
  const gx = w * 0.5, gy = h * 0.92, gr = Math.max(w, h) * 0.62;
  let seed = 1234567;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1 || 1);
    const br = top[0] + (bot[0] - top[0]) * t;
    const bg = top[1] + (bot[1] - top[1]) * t;
    const bb = top[2] + (bot[2] - top[2]) * t;
    const vy = (y / h) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const dx = x - gx, dy = (y - gy) * 1.6;
      const g = Math.exp(-(dx * dx + dy * dy) / (gr * gr)) * 0.05;
      const vx = (x / w) * 2 - 1;
      const v = 1 - 0.16 * Math.min(1, vx * vx * 0.6 + vy * vy * 0.4);
      const n = rnd() - 0.5;
      const i = (y * w + x) * 4;
      d[i] = (br + (glow[0] - br) * g) * v + n;
      d[i + 1] = (bg + (glow[1] - bg) * g) * v + n;
      d[i + 2] = (bb + (glow[2] - bb) * g) * v + n;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (bgCache.size >= 4) bgCache.delete(bgCache.keys().next().value!);
  bgCache.set(key, canvas);
  return canvas;
}

export function renderGarden(ctx: CanvasRenderingContext2D, g: Garden, opt: RenderOptions) {
  const { width: W, height: H } = opt;
  const view = opt.view ?? { scale: 1, offsetY: 0 };
  const detail = opt.detail ?? 1;

  if (opt.background) {
    const t = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop(ctx.canvas.width, ctx.canvas.height), 0, 0);
    ctx.setTransform(t);
  } else {
    ctx.clearRect(0, 0, W, H);
  }

  ctx.save();
  ctx.translate(W / 2, H + view.offsetY);
  ctx.scale(view.scale, view.scale);
  ctx.translate(-W / 2, -H);

  // Ground: a soft dark bank rather than a hard line.
  const gh = g.groundH;
  ctx.beginPath();
  ctx.moveTo(-W, H * 2);
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const x = -W * 0.5 + (i / steps) * W * 2;
    const y = H - gh + Math.sin(i * 1.7 + (g.seed % 7)) * 2 + Math.sin(i * 0.45 + 1) * 3.5;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W * 2, H * 2);
  ctx.closePath();
  const ground = ctx.createLinearGradient(0, H - gh - 6, 0, H);
  ground.addColorStop(0, 'rgba(13,20,18,0)');
  ground.addColorStop(0.35, 'rgba(13,20,18,0.75)');
  ground.addColorStop(1, SCENE.ground);
  ctx.fillStyle = ground;
  ctx.fill();

  const o: DrawOpts = { ctx, unit: g.unit, detail };
  const sortedTufts = g.tufts.filter((t) => t.grow.x > 0.01).sort((a, b) => b.depth - a.depth);
  let ti = 0;
  let hero: Plant | null = null;

  for (const p of g.plants) {
    while (ti < sortedTufts.length && sortedTufts[ti].depth >= p.rec.depth) drawTuft(ctx, g, sortedTufts[ti++], detail);
    if (p.heroT && p.heroT.x > 0.001) {
      hero = p;
      continue;
    }
    drawOne(o, g, p, W, H, 0);
  }
  while (ti < sortedTufts.length) drawTuft(ctx, g, sortedTufts[ti++], detail);
  if (hero) drawOne(o, g, hero, W, H, hero.heroT!.x);

  // Pollen: a few warm motes with a faint bloom of light.
  if (g.motes.length) {
    ctx.fillStyle = SCENE.pollen;
    for (const m of g.motes) {
      const a = Math.min(1, m.life / 0.8) * Math.min(1, (m.max - m.life) / 1.4);
      ctx.globalAlpha = a * 0.85;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
      if (detail > 0.5) {
        const r = m.size * 4;
        const gr = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
        gr.addColorStop(0, 'rgba(243,226,179,0.22)');
        gr.addColorStop(1, 'rgba(243,226,179,0)');
        ctx.globalAlpha = a;
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = SCENE.pollen;
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Draw one plant; `hero` (0–1) blends it from its title-screen pose into the garden. */
function drawOne(o: DrawOpts, g: Garden, p: Plant, W: number, H: number, hero: number) {
  const { ctx } = o;
  const life = p.life.x;
  if (life < 0.005 || p.grow.x < 0.001) return;
  let s = 1 - p.rec.depth * 0.38;
  let x = p.rec.x * W;
  let y = g.rootY(p.rec.depth);
  if (hero > 0) {
    const k = smooth(hero);
    // Small screens get a relatively larger title flower.
    const heroScale = (HERO_REACH / p.rec.height) * Math.max(1, 0.9 / g.unit);
    s = lerp(s, heroScale, k);
    // Beside the title rather than through it.
    x = lerp(x, W * 0.5 + p.genome.arch * Math.min(W * 0.16, H * 0.3), k);
    y = lerp(y, H + 8, k);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.globalAlpha = clamp01(life);
  if (life < 1 && p.life.target === 0) {
    // Retiring plants settle gently into the ground.
    const k = 0.85 + 0.15 * life;
    ctx.scale(k, k);
  }
  const heightPx = (p.rec.height * g.heightScale * H) / (hero > 0 ? lerp(1, Math.max(1, 0.9 / g.unit), smooth(hero)) : 1);
  drawPlant(o, p.rec, p.genome, g.colorsOf(p), heightPx, {
    grow: p.grow.x,
    bloom: p.bloom.x,
    // A growing shoot leans a little into its own momentum.
    sway: g.swayOf(p) + (g.reduced ? 0 : p.grow.v * 0.012 * p.genome.arch),
    kick: p.kick.x,
    time: g.time,
  });
  ctx.restore();
}

function drawTuft(ctx: CanvasRenderingContext2D, g: Garden, t: Tuft, detail: number) {
  const s = 1 - t.depth * 0.38;
  const x = t.x * g.W;
  const y = g.rootY(t.depth) + 2;
  const u = g.unit;
  const sw = g.reduced ? 0 : Math.sin(g.time * 0.42 - t.x * 6) * 0.05 + Math.sin(g.time * 1.1 + t.x * 40) * 0.02;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  for (const b of t.blades) {
    const i = Math.floor(b.shade * TUFT_COLORS.length) % TUFT_COLORS.length;
    drawBlade(ctx, 0, 0, b.a, b.len * u * 1.1, b.w * u, b.bend, t.grow.x, TUFT_COLORS[i], sw, detail > 0.5 && t.depth < 0.6 ? TUFT_LIT[i] : undefined);
  }
  ctx.restore();
}
