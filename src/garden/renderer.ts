import { drawBlade, drawPlant, type DrawOpts } from './plants';
import { SCENE, mix, stemFor, PALETTES } from './palette';
import type { Garden, Tuft } from './garden';
import { clamp01 } from './motion';

export interface View {
  /** Zoom around the bottom centre; < 1 pulls the camera back. */
  scale: number;
  /** Vertical offset in px (negative lifts the garden). */
  offsetY: number;
}

export interface RenderOptions {
  width: number;
  height: number;
  background: boolean;
  view?: View;
  detail?: number;
}

const tuftColors = new Map<string, string[]>();

function tuftPalette(g: Garden): string[] {
  const key = g.palette + g.theme;
  let c = tuftColors.get(key);
  if (!c) {
    const scene = SCENE[g.theme];
    c = PALETTES[g.palette].stems.flatMap((s) => {
      const base = stemFor(s, g.theme);
      return [mix(base, scene.bg, 0.15), mix(base, scene.bg, 0.4)];
    });
    tuftColors.set(key, c);
  }
  return c;
}

export function renderGarden(ctx: CanvasRenderingContext2D, g: Garden, opt: RenderOptions) {
  const { width: W, height: H } = opt;
  const scene = SCENE[g.theme];
  const view = opt.view ?? { scale: 1, offsetY: 0 };
  const detail = opt.detail ?? 1;

  if (opt.background) {
    ctx.fillStyle = scene.bg;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.clearRect(0, 0, W, H);
  }

  ctx.save();
  ctx.translate(W / 2, H + view.offsetY);
  ctx.scale(view.scale, view.scale);
  ctx.translate(-W / 2, -H);

  // Ground bed
  const gh = g.groundH;
  ctx.beginPath();
  ctx.moveTo(-W, H + H);
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const x = -W * 0.5 + (i / steps) * W * 2;
    const y = H - gh + Math.sin(i * 1.7 + g.seed % 7) * 2.2 + Math.sin(i * 0.45 + 1) * 3;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W * 2, H + H);
  ctx.closePath();
  // Ambient warmth: the ground takes on a little sunlight as the garden matures.
  ctx.fillStyle = g.warmth.x > 0.02 ? mix(scene.ground, g.theme === 'dark' ? '#232820' : '#F0E8D4', g.warmth.x * 0.5) : scene.ground;
  ctx.fill();
  ctx.strokeStyle = scene.groundEdge;
  ctx.lineWidth = 1;
  ctx.stroke();

  const o: DrawOpts = { ctx, unit: g.unit, detail };
  const tufts = g.tufts;
  const tc = tuftPalette(g);
  let ti = 0;
  // Tufts are sorted by depth on the fly (they are few): back to front, interleaved with plants.
  const sortedTufts = tufts.filter((t) => t.grow.x > 0.01).sort((a, b) => b.depth - a.depth);

  for (const p of g.plants) {
    while (ti < sortedTufts.length && sortedTufts[ti].depth >= p.rec.depth) drawTuft(ctx, g, sortedTufts[ti++], tc);
    const life = p.life.x;
    if (life < 0.005 || p.grow.x < 0.001) continue;
    const s = 1 - p.rec.depth * 0.38;
    const x = p.rec.x * W;
    const y = g.rootY(p.rec.depth);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.globalAlpha = clamp01(life);
    if (life < 1 && p.life.target === 0) {
      // Retiring plants settle gently into the ground.
      const k = 0.85 + 0.15 * life;
      ctx.scale(k, k);
    }
    drawPlant(o, p.rec, p.genome, g.colorsOf(p), p.rec.height * g.heightScale * H, {
      grow: p.grow.x,
      bloom: p.bloom.x,
      sway: g.swayOf(p),
      kick: p.kick.x,
      time: g.time,
    });
    ctx.restore();
  }
  while (ti < sortedTufts.length) drawTuft(ctx, g, sortedTufts[ti++], tc);

  // Pollen
  if (g.motes.length) {
    ctx.fillStyle = scene.pollen;
    for (const m of g.motes) {
      const a = Math.min(1, m.life / 0.6) * Math.min(1, (m.max - m.life) / 1.2);
      ctx.globalAlpha = a * (g.theme === 'dark' ? 0.9 : 0.75);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
      if (g.theme === 'dark') {
        ctx.globalAlpha = a * 0.18;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawTuft(ctx: CanvasRenderingContext2D, g: Garden, t: Tuft, colors: string[]) {
  const s = 1 - t.depth * 0.38;
  const x = t.x * g.W;
  const y = g.rootY(t.depth) + 2;
  const u = g.unit;
  const sw = g.reduced ? 0 : Math.sin(g.time * 0.42 - t.x * 6) * 0.05 + Math.sin(g.time * 1.1 + t.x * 40) * 0.02;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  for (const b of t.blades) {
    const col = colors[Math.floor(b.shade * colors.length) % colors.length];
    drawBlade(ctx, 0, 0, b.a, b.len * u * 1.1, b.w * u, b.bend, t.grow.x, col, sw);
  }
  ctx.restore();
}
