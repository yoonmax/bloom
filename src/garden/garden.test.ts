import { describe, it, expect } from 'vitest';
import { Garden } from './garden';

const grow = (g: Garden, words: string[]) => {
  words.forEach((w, i) => {
    for (let c = 0; c < w.length; c++) g.onChar(i, w, true, (c + 1) / w.length);
    g.onSubmit(i, w, true, i + 1);
  });
  for (let t = 0; t < 120; t++) g.update(1 / 60);
};

describe('Garden', () => {
  it('is deterministic for the same seed and words', () => {
    const a = new Garden(1234); a.setSize(1440, 900);
    const b = new Garden(1234); b.setSize(1440, 900);
    const words = ['moss', 'fern', 'the', 'quiet', 'meadow', 'blossom'];
    grow(a, words); grow(b, words);
    expect(a.snapshot().plants).toEqual(b.snapshot().plants);
  });

  it('round-trips through a snapshot', () => {
    const a = new Garden(99); a.setSize(1200, 800);
    grow(a, ['a', 'garden', 'grows', 'from', 'words']);
    const snap = JSON.parse(JSON.stringify(a.snapshot()));
    const b = Garden.fromSnapshot(snap);
    expect(b.snapshot().plants).toEqual(snap.plants);
    expect(b.plants.every((p) => p.grow.x === 1 && p.bloom.x === 1)).toBe(true);
  });

  it('keeps flowers below the protected text area', () => {
    const g = new Garden(7); g.setSize(1440, 900);
    g.protect = { left: 290, top: 150, right: 1150, bottom: 450 };
    grow(g, Array.from({ length: 40 }, (_, i) => 'word' + i));
    for (const p of g.plants) {
      const x = p.rec.x * g.W;
      if (x > 290 - 30 && x < 1150 + 30) {
        const top = g.rootY(p.rec.depth) - p.rec.height * g.H * (1 - p.rec.depth * 0.38);
        expect(top).toBeGreaterThan(450);
      }
    }
  });

  it('never grows beyond its capacity', () => {
    const g = new Garden(3); g.setSize(800, 600);
    grow(g, Array.from({ length: 300 }, (_, i) => 'w' + i));
    for (let t = 0; t < 600; t++) g.update(1 / 60);
    expect(g.plants.length).toBeLessThanOrEqual(g.capacity + 2);
  });
});
