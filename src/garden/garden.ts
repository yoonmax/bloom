import { mulberry32, range, hashString, type Rng } from '../engine/rng';
import { spring, stepSpring, type Spring, noise1, clamp01 } from './motion';
import { makeGenome, plantColors, type Genome, type PlantColors, type PlantRecord, type Species } from './plants';
import { PALETTES, type PaletteId, type ThemeName } from './palette';

export type Density = 'sparse' | 'balanced' | 'lush';
export type StylePref = 'auto' | Species;

export interface Rect { left: number; top: number; right: number; bottom: number }

export interface Plant {
  rec: PlantRecord;
  genome: Genome;
  colors: PlantColors | null;
  grow: Spring;
  bloom: Spring;
  kick: Spring;
  bloomQueued: boolean;
  /** 1 = alive; fades to 0 when the garden recycles its oldest plants. */
  life: Spring;
  bloomedAt: number;
  /** Spawn order, used to retire the oldest plants first. */
  born: number;
  /** Garden time at which a replayed plant starts growing. */
  startAt?: number;
}

export interface Tuft {
  x: number;
  depth: number;
  blades: { a: number; len: number; w: number; bend: number; shade: number }[];
  threshold: number;
  grow: Spring;
}

export interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  seed: number;
}

export interface GardenSnapshot {
  seed: number;
  /** Seed for the ground grass; stays constant across resets of a live garden. */
  tuftSeed?: number;
  palette: PaletteId;
  plants: PlantRecord[];
  keys: number;
}

const DENSITY: Record<Density, number> = { sparse: 0.65, balanced: 1, lush: 1.45 };
const MAX_MOTES = 48;

/**
 * Garden state: layout, growth springs and ambient particles.
 * Rendering lives in renderer.ts; this class never touches the DOM.
 */
export class Garden {
  plants: Plant[] = [];
  tufts: Tuft[] = [];
  motes: Mote[] = [];
  W = 1;
  H = 1;
  protect: Rect | null = null;
  keys = 0;
  streak = 0;
  warmth: Spring = spring(0, 6, 1);
  time = 0;
  reduced = false;
  density: Density = 'balanced';
  style: StylePref = 'auto';
  theme: ThemeName = 'light';
  private rng: Rng;
  private byWord = new Map<number, Plant>();
  private moteTimer = 0;
  private bornCounter = 0;

  readonly tuftSeed: number;

  constructor(public seed: number, public palette: PaletteId = 'meadow', tuftSeed = seed) {
    this.rng = mulberry32(seed);
    this.tuftSeed = tuftSeed;
    this.makeTufts();
  }

  /** Start a new garden in place: current plants settle away while the new one begins. */
  reset(seed: number) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    for (const p of this.plants) {
      p.life.target = 0;
      p.bloomQueued = false;
      p.startAt = undefined;
    }
    this.byWord.clear();
    this.keys = 0;
    this.streak = 0;
    this.warmth.target = 0;
  }

  /** Multiplies stem heights when a saved garden is shown on its own (no text to avoid). */
  heightScale = 1;

  /** Fixed drawing scale for offscreen renders (thumbnails); null = derive from size. */
  fixedUnit: number | null = null;

  get unit(): number {
    if (this.fixedUnit !== null) return this.fixedUnit;
    return Math.max(0.62, Math.min(this.W, this.H * 1.4) / 1000);
  }

  get capacity(): number {
    return Math.round(Math.max(24, Math.min(150, (this.W / (24 * this.unit)) * DENSITY[this.density])));
  }

  get groundH(): number {
    return Math.max(28, Math.min(72, this.H * 0.065));
  }

  setSize(W: number, H: number) {
    this.W = Math.max(1, W);
    this.H = Math.max(1, H);
  }

  setTheme(theme: ThemeName) {
    if (theme === this.theme) return;
    this.theme = theme;
    for (const p of this.plants) p.colors = null;
  }

  setPalette(id: PaletteId) {
    if (id === this.palette) return;
    this.palette = id;
    for (const p of this.plants) p.colors = null;
  }

  colorsOf(p: Plant): PlantColors {
    if (!p.colors) p.colors = plantColors(p.rec, PALETTES[this.palette], this.theme);
    return p.colors;
  }

  private makeTufts() {
    const r = mulberry32(this.tuftSeed ^ 0x51ed270b);
    const n = 70;
    for (let i = 0; i < n; i++) {
      const blades = [];
      const m = 3 + Math.floor(r() * 4);
      for (let j = 0; j < m; j++) {
        blades.push({ a: range(r, -0.5, 0.5), len: range(r, 8, 22), w: range(r, 1.6, 2.6), bend: range(r, 0.2, 0.9), shade: r() });
      }
      this.tufts.push({ x: (i + range(r, -0.4, 0.4)) / n, depth: r(), blades, threshold: r() * 260, grow: spring(0, 40, 1) });
    }
  }

  // ——— gameplay hooks ———

  /** A character was typed in word `wordIndex`. `progress` is the correct fraction of the word. */
  onChar(wordIndex: number, word: string, correct: boolean, progress: number) {
    let p = this.byWord.get(wordIndex);
    if (!p) {
      p = this.spawn(word, wordIndex);
      this.byWord.set(wordIndex, p);
    }
    if (correct) {
      this.keys++;
      p.grow.target = Math.max(p.grow.target, 0.14 + 0.62 * clamp01(progress));
      p.kick.v += 2.2;
    } else {
      // A gentle shiver, never a reset.
      p.kick.v -= 3.5;
    }
  }

  onSubmit(wordIndex: number, word: string, perfect: boolean, streak: number) {
    this.streak = streak;
    let p = this.byWord.get(wordIndex);
    if (!p) {
      p = this.spawn(word, wordIndex);
      this.byWord.set(wordIndex, p);
    }
    p.grow.target = 1;
    p.bloomQueued = true;
    if (perfect && !p.rec.perfect) {
      p.rec.perfect = true;
      p.genome = makeGenome(p.rec);
    }
    this.warmth.target = clamp01(this.plants.length / 60) * 0.6 + clamp01(streak / 30) * 0.4;
  }

  onStreakBroken() {
    this.streak = 0;
  }

  forgetWord(wordIndex: number) {
    this.byWord.delete(wordIndex);
  }

  private chooseSpecies(word: string, r: Rng): Species {
    if (this.style !== 'auto') return this.style;
    const len = word.length;
    const s = this.streak;
    const w: [Species, number][] = [
      ['wild', len <= 3 ? 5 : 1.2],
      ['daisy', len <= 6 ? 3 : 1.5],
      ['tulip', len >= 4 ? 2.2 : 0.6],
      ['cosmos', len >= 5 ? 2 + (s > 10 ? 1.5 : 0) : 0.6],
      ['poppy', len >= 6 ? 2 + (s > 15 ? 1.5 : 0) : 0.4],
      ['bell', s >= 8 ? 1.6 : 0],
    ];
    const total = w.reduce((a, [, x]) => a + x, 0);
    let t = r() * total;
    for (const [sp, x] of w) {
      t -= x;
      if (t <= 0) return sp;
    }
    return 'daisy';
  }

  private naturalHeight(species: Species, len: number, r: Rng): number {
    const base: Record<Species, [number, number]> = {
      daisy: [0.17, 0.32],
      tulip: [0.19, 0.3],
      cosmos: [0.27, 0.46],
      poppy: [0.23, 0.4],
      wild: [0.08, 0.15],
      bell: [0.15, 0.23],
      ranunculus: [0.2, 0.32],
    };
    const [a, b] = base[species];
    return range(r, a, b) * (0.85 + Math.min(10, len) * 0.025);
  }

  /** Available stem height (px) at a root x, keeping flowers clear of the text and header. */
  private headroom(xPx: number, rootY: number): number {
    const top = 84;
    const free = rootY - top;
    if (!this.protect) return free;
    const m = 28 * this.unit;
    const { left, right, bottom } = this.protect;
    if (xPx > left - m && xPx < right + m) return Math.max(0, rootY - bottom - m);
    return free;
  }

  rootY(depth: number): number {
    return this.H - this.groundH * (0.18 + 0.72 * depth);
  }

  private spawn(word: string, wordIndex: number): Plant {
    const seed = hashString(word + ':' + wordIndex) ^ this.seed;
    const r = mulberry32(seed);
    let species = this.chooseSpecies(word, r);
    const rare = this.style === 'auto' && (this.streak > 0 && this.streak % 25 === 24 ? true : r() < 0.012);
    if (rare) species = 'ranunculus';

    // Best-candidate sampling: blue-noise spacing reads as composed rather than scattered.
    const natural = this.naturalHeight(species, word.length, r);
    const minH = species === 'wild' ? 0.045 : 0.09;
    let best = { x: 0.5, depth: 0.5, height: natural, score: -Infinity };
    const alive = this.plants.filter((p) => p.life.target > 0);
    const ideal = (this.W / this.capacity) * 1.6;
    const early = Math.max(0, 1 - alive.length / 14);
    for (let i = 0; i < 32; i++) {
      // Half the candidates are free, half drift beside an existing plant: drifts, not a grid.
      let x: number;
      if (alive.length > 2 && i % 2 === 1) {
        const n = alive[Math.floor(r() * alive.length)];
        x = n.rec.x + (r() < 0.5 ? -1 : 1) * range(r, 0.6, 1.6) * (ideal / this.W);
      } else x = 0.03 + r() * 0.94;
      if (x < 0.02 || x > 0.98) continue;
      const depth = Math.pow(r(), 0.85);
      const scale = 1 - depth * 0.38;
      const xPx = x * this.W;
      const room = this.headroom(xPx, this.rootY(depth)) / this.H / scale;
      if (room < minH * 0.8) continue;
      const height = Math.min(natural, room * 0.92);
      let d = Infinity;
      for (const p of alive) {
        const dx = (p.rec.x - x) * this.W;
        const dd = (p.rec.depth - depth) * 70;
        d = Math.min(d, Math.hypot(dx, dd));
      }
      const fit = height / natural;
      const spacing = d === Infinity ? ideal : d < ideal * 0.35 ? -200 : d < ideal ? -(ideal - d) * 0.6 : Math.min(d - ideal, ideal) * 0.3;
      const centre = early * (1 - Math.abs(x - 0.5) * 2) * ideal * 1.2;
      const score = spacing + centre + fit * ideal * 0.6 + r() * ideal * 0.3;
      if (score > best.score) best = { x, depth, height, score };
    }
    if (best.score === -Infinity) {
      // Nowhere tall enough: tuck a small wildflower into the front row.
      species = 'wild';
      best = { x: 0.03 + r() * 0.94, depth: r() * 0.3, height: 0.05, score: 0 };
    }

    const rec: PlantRecord = {
      species,
      seed,
      x: best.x,
      depth: best.depth,
      height: Math.max(minH * 0.6, best.height),
      color: Math.floor(r() * 6),
      perfect: false,
      rare,
    };
    const plant = this.makePlant(rec);
    this.plants.push(plant);
    this.plants.sort((a, b) => b.rec.depth - a.rec.depth);
    this.recycle();
    return plant;
  }

  makePlant(rec: PlantRecord, grown = false): Plant {
    const p: Plant = {
      rec,
      genome: makeGenome(rec),
      colors: null,
      grow: spring(grown ? 1 : 0, 70, 1),
      bloom: spring(grown ? 1 : 0, 34, 0.62),
      kick: spring(0, 160, 0.32),
      bloomQueued: false,
      life: spring(grown ? 1 : 0, 30, 1),
      bloomedAt: grown ? -10 : Infinity,
      born: this.bornCounter++,
    };
    p.life.target = 1;
    if (this.reduced) {
      p.bloom.c = 2 * Math.sqrt(p.bloom.k);
    }
    return p;
  }

  private recycle() {
    const alive = this.plants.filter((p) => p.life.target > 0);
    const over = alive.length - this.capacity;
    if (over <= 0) return;
    // Retire the oldest plants first, preferring ones that have finished blooming.
    const oldest = alive.sort((a, b) => (a.bloomedAt < Infinity ? 0 : 1) - (b.bloomedAt < Infinity ? 0 : 1) || a.born - b.born);
    for (let i = 0; i < over; i++) oldest[i].life.target = 0;
  }

  // ——— simulation ———

  update(dt: number) {
    this.time += dt;
    stepSpring(this.warmth, dt);
    for (const t of this.tufts) {
      t.grow.target = clamp01((this.keys - t.threshold) / 24);
      stepSpring(t.grow, dt);
    }
    let removed = false;
    let needsRecycle = false;
    for (const p of this.plants) {
      if (p.startAt !== undefined && this.time >= p.startAt) {
        p.startAt = undefined;
        p.grow.target = 1;
        p.bloomQueued = true;
      }
      stepSpring(p.grow, dt);
      if (p.bloomQueued && p.grow.x > 0.84) {
        p.bloom.target = 1;
        p.bloomQueued = false;
        p.bloomedAt = this.time;
        needsRecycle = true;
      }
      stepSpring(p.bloom, dt);
      stepSpring(p.kick, dt);
      stepSpring(p.life, dt);
      if (p.life.target === 0 && p.life.x < 0.01) removed = true;
      if (!this.reduced && p.bloomedAt < Infinity && this.time - p.bloomedAt < 0.9 && p.bloom.x > 0.85 && this.motes.length < MAX_MOTES && (p.rec.perfect || this.streak >= 5) && this.rng() < dt * 3) {
        this.emitMote(p);
      }
    }
    if (removed) this.plants = this.plants.filter((p) => !(p.life.target === 0 && p.life.x < 0.01));
    if (needsRecycle) this.recycle();

    // Occasional drifting pollen from established flowers.
    if (!this.reduced) {
      this.moteTimer -= dt;
      const rate = 2.6 - Math.min(1.8, this.streak / 20);
      if (this.moteTimer <= 0 && this.plants.length > 3) {
        this.moteTimer = rate * (0.6 + this.rng() * 0.8);
        const bloomed = this.plants.filter((p) => p.bloom.x > 0.9 && p.rec.species !== 'wild');
        if (bloomed.length && this.motes.length < MAX_MOTES) this.emitMote(bloomed[Math.floor(this.rng() * bloomed.length)]);
      }
    }
    for (const m of this.motes) {
      m.life += dt;
      const n = noise1(m.seed + this.time * 0.4, 3);
      m.vx += n * 6 * dt;
      m.vy -= 2 * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
    }
    if (this.motes.length) this.motes = this.motes.filter((m) => m.life < m.max);
  }

  private emitMote(p: Plant) {
    const scale = 1 - p.rec.depth * 0.38;
    const h = p.rec.height * this.heightScale * this.H * scale;
    this.motes.push({
      x: p.rec.x * this.W + range(this.rng, -6, 6),
      y: this.rootY(p.rec.depth) - h + range(this.rng, -4, 10),
      vx: range(this.rng, -6, 6),
      vy: range(this.rng, -14, -6),
      life: 0,
      max: range(this.rng, 3.5, 6),
      size: range(this.rng, 0.9, 1.8) * this.unit,
      seed: this.rng() * 100,
    });
  }

  /** Breeze: a slow wave travelling across the garden plus each plant's own phase. */
  swayOf(p: Plant): number {
    if (this.reduced) return 0;
    const t = this.time;
    const xp = p.rec.x * 6;
    const breeze = Math.sin(t * 0.42 - xp) * 0.55 + Math.sin(t * 0.17 + xp * 0.6) * 0.45;
    const own = noise1(t * p.genome.swayFreq + p.genome.swayPhase, 1);
    return (breeze * 0.022 + own * 0.016) * (0.6 + 0.4 * p.bloom.x);
  }

  /** Highest point (px) reached by any living flower, including its head. */
  topmost(): number {
    let top = this.H;
    for (const p of this.plants) {
      if (p.life.target === 0 || p.grow.target === 0) continue;
      const s = 1 - p.rec.depth * 0.38;
      const head = (p.genome.radius || 10) * this.unit * 1.4;
      top = Math.min(top, this.rootY(p.rec.depth) - (p.rec.height * this.heightScale * this.H + head) * s);
    }
    return top;
  }

  /** True while anything is still visibly moving toward a target. */
  get busy(): boolean {
    return this.plants.some((p) => p.grow.x !== p.grow.target || p.bloom.x !== p.bloom.target || p.life.x !== p.life.target);
  }

  // ——— persistence ———

  snapshot(): GardenSnapshot {
    return {
      seed: this.seed,
      tuftSeed: this.tuftSeed,
      palette: this.palette,
      plants: this.plants.filter((p) => p.life.target > 0 && p.grow.target > 0).map((p) => ({ ...p.rec })),
      keys: this.keys,
    };
  }

  static fromSnapshot(s: GardenSnapshot, opts: { grown?: boolean } = {}): Garden {
    const g = new Garden(s.seed, s.palette, s.tuftSeed ?? s.seed);
    g.keys = s.keys;
    g.plants = s.plants.map((rec) => g.makePlant({ ...rec }, opts.grown ?? true));
    g.plants.sort((a, b) => b.rec.depth - a.rec.depth);
    g.warmth.x = g.warmth.target = Math.min(1, g.plants.length / 60) * 0.6;
    // Plants were kept short under the typing text; standing alone they can reach up.
    const tallest = s.plants.reduce((m, p) => Math.max(m, p.height), 0.01);
    g.heightScale = Math.max(1, Math.min(1.7, 0.56 / tallest));
    if (opts.grown ?? true) {
      for (const t of g.tufts) {
        t.grow.x = t.grow.target = clamp01((g.keys - t.threshold) / 24);
      }
    }
    return g;
  }

  /** Replay growth: every plant grows and blooms again, compressed in time. */
  replay(duration = 2.4) {
    const order = [...this.plants].sort((a, b) => a.rec.x - b.rec.x);
    order.forEach((p, i) => {
      p.grow.x = p.grow.v = p.grow.target = 0;
      p.bloom.x = p.bloom.v = p.bloom.target = 0;
      p.bloomQueued = false;
      p.bloomedAt = Infinity;
      p.startAt = this.time + 0.15 + (i / Math.max(1, order.length)) * duration;
    });
  }
}
