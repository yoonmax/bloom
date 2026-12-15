import { Garden, type GardenSnapshot } from '../garden/garden';
import { renderGarden } from '../garden/renderer';
import { SCENE } from '../garden/palette';
import type { SessionStats } from '../store/storage';

export interface ExportOptions {
  snapshot: GardenSnapshot;
  width?: number;
  height?: number;
  title?: string;
  stats?: SessionStats | null;
}

/** Render a clean, high-resolution composition of a garden (no browser UI). */
export async function renderGardenImage(o: ExportOptions): Promise<HTMLCanvasElement> {
  const W = o.width ?? 2880;
  const H = o.height ?? 1800;
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const g = Garden.fromSnapshot(o.snapshot, { grown: true });
  g.reduced = true;
  g.setSize(W, H);
  g.time = 12.3;
  renderGarden(ctx, g, { width: W, height: H, background: true, detail: 1 });

  const pad = Math.round(W * 0.045);
  ctx.textBaseline = 'alphabetic';
  // Wordmark
  ctx.fillStyle = SCENE.ink;
  ctx.font = `460 ${Math.round(W * 0.022)}px "Fraunces Variable", Georgia, serif`;
  ctx.fillText('bloom.', pad, pad + W * 0.02);

  if (o.title || o.stats) {
    ctx.textAlign = 'right';
    ctx.fillStyle = SCENE.ink;
    if (o.title) {
      ctx.globalAlpha = 0.85;
      ctx.font = `600 ${Math.round(W * 0.011)}px "Quicksand Variable", system-ui, sans-serif`;
      ctx.fillText(o.title, W - pad, pad + W * 0.012);
    }
    if (o.stats && o.stats.wordsCompleted > 0) {
      ctx.globalAlpha = 0.5;
      ctx.font = `600 ${Math.round(W * 0.0085)}px "Quicksand Variable", system-ui, sans-serif`;
      const line = `${Math.round(o.stats.wpm)} wpm      ${Math.round(o.stats.accuracy)}% accuracy      ${o.snapshot.plants.length} flowers`;
      ctx.fillText(line, W - pad, pad + W * 0.012 + W * 0.016);
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'left';
  }
  return canvas;
}

export async function gardenBlob(o: ExportOptions): Promise<Blob> {
  const c = await renderGardenImage(o);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), 'image/png'));
}

export async function downloadGarden(o: ExportOptions, filename = 'bloom-garden.png') {
  const blob = await gardenBlob(o);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Small preview for the collection grid. */
export function renderThumb(snapshot: GardenSnapshot, w = 480, h = 300): string {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const g = Garden.fromSnapshot(snapshot, { grown: true });
  g.reduced = true;
  g.setSize(w, h);
  g.fixedUnit = Math.min(w, h * 1.4) / 1000;
  renderGarden(ctx, g, { width: w, height: h, background: true, detail: 0.6 });
  return canvas.toDataURL('image/png');
}
