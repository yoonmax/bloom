import type { TypingEngine, WordState } from '../engine/typing';

/**
 * The typing line: one horizontal stream of words drawn imperatively, so a keystroke
 * never re-renders React.
 *
 * Every word owns one element for its whole life (stable identity) and sits at a
 * measured position on an endless horizontal track. The camera eases so the active
 * word stays centred. A word's opacity is its state (active, upcoming, typed; eased by
 * its smoothed "rank") times a fade by its distance from the centre. The fade is the
 * same on both sides, so the line reaches equally far left and right: upcoming words
 * are readable well before they arrive, and typed words settle to a dim trail that
 * drifts all the way to the left edge before it dissolves.
 */

interface WordEl {
  i: number;
  el: HTMLSpanElement;
  letters: HTMLSpanElement[];
  /** Laid-out position on the track (target) and the eased, drawn position. */
  tx: number;
  x: number;
  vx: number;
  /** Smoothed rank: index minus the active index. */
  r: number;
  vr: number;
  w: number;
  typed: string;
  submitted: boolean;
  active: boolean;
}

/** Brightness of upcoming words and of the trail of typed words, before the edge fade. */
const AHEAD_LEVEL = 0.5;
const BEHIND_LEVEL = 0.26;
/** Fraction of the half-width over which words fade out toward each edge (tighter on a phone). */
const FADE_SPAN = 0.62;
const FADE_SPAN_NARROW = 0.4;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** State brightness by smoothed rank: typed trail, the active word, upcoming words. */
function levelAt(r: number): number {
  if (r >= 1) return AHEAD_LEVEL;
  if (r <= -1) return BEHIND_LEVEL;
  return r >= 0 ? 1 + (AHEAD_LEVEL - 1) * smooth(r) : 1 + (BEHIND_LEVEL - 1) * smooth(-r);
}

/** Edge fade by signed distance from the centre, as a fraction of the half-width. Symmetric. */
function edgeAt(d: number, span: number): number {
  const t = (1 - Math.abs(d)) / span;
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/** Exact critically damped step toward `target` (stable for any dt, never overshoots). */
function crit(o: { x: number; v: number }, target: number, omega: number, dt: number) {
  const d = o.x - target;
  const e = Math.exp(-omega * dt);
  const k = (o.v + omega * d) * dt;
  o.x = target + (d + k) * e;
  o.v = (o.v - omega * k) * e;
}

/** Upcoming words are laid out until they pass the right edge (within these bounds). */
const AHEAD_MIN = 2;
const AHEAD_MAX = 16;
/** Glide speed of the line (rad/s). ~0.45 s to settle. */
const OMEGA = 10.5;
/** The caret follows each keystroke much faster than the line moves. */
const CARET_OMEGA = 44;

export class WordStream {
  private words: WordEl[] = [];
  private cam = { x: 0, v: 0 };
  private camTarget = 0;
  private caret = { x: 0, v: 0 };
  private caretTarget = 0;
  private raf = 0;
  private last = 0;
  private gap = 16;
  /** Half the visible width of the line, in px: how far words reach on each side. */
  private reach = 470;
  /** Last word index laid out ahead. */
  private hi = 0;
  private active = -1;
  private engine: TypingEngine | null = null;
  reduced = false;

  constructor(
    private track: HTMLElement,
    private caretEl: HTMLElement,
    private announce?: (word: string) => void,
  ) {}

  /** Start over with a new engine. `enter` lets the first words drift in from the right. */
  reset(engine: TypingEngine, enter = false) {
    for (const w of this.words) w.el.remove();
    this.words = [];
    this.engine = engine;
    this.active = -1;
    this.cam.x = this.cam.v = 0;
    this.measureGap();
    this.sync(true);
    if (enter && !this.reduced) {
      for (const w of this.words) {
        w.r += 1.4;
        w.x += this.gap * 3;
      }
      this.caret.x += this.gap * 3;
    }
    this.apply();
    this.kick();
  }

  private measureGap() {
    const fs = parseFloat(getComputedStyle(this.track).fontSize) || 40;
    this.gap = fs * 0.44;
    this.reach = (this.track.parentElement?.clientWidth || 940) / 2;
  }

  /** Re-measure every word (fonts loaded, viewport resized). */
  remeasure() {
    if (!this.engine) return;
    this.measureGap();
    for (const w of this.words) w.w = w.el.offsetWidth;
    this.layout(true);
    this.updateCaretTarget();
    this.snap();
  }

  /** Bring the line up to date with the engine after any input. */
  sync(instant = false) {
    const e = this.engine;
    if (!e) return;
    const a = e.index;
    // The previous word (so stepping back always has somewhere to land), the active
    // word, then upcoming words until they run past the right edge.
    for (let i = Math.max(0, a - 1); i <= a && i < e.words.length; i++) this.ensure(i);
    const cur = this.words.find((w) => w.i === a);
    const centre = cur ? cur.tx + cur.w / 2 : 0;
    let hi = a;
    for (let i = a + 1; i < e.words.length && i <= a + AHEAD_MAX; i++) {
      this.ensure(i);
      hi = i;
      const w = this.words.find((x) => x.i === i)!;
      if (i >= a + AHEAD_MIN && w.tx - centre > this.reach * 1.05) break;
    }
    this.hi = hi;

    // Letters and widths of words whose state changed (normally just the active one).
    let widthChanged = false;
    for (const w of this.words) {
      const ws = e.words[w.i];
      const isActive = w.i === a;
      if (!ws) continue;
      if (ws.typed !== w.typed || ws.submitted !== w.submitted || isActive !== w.active) {
        if (isActive !== w.active) {
          w.active = isActive;
          w.el.classList.toggle('on', isActive);
        }
        const before = w.letters.length;
        this.paint(w, ws);
        if (w.letters.length !== before) {
          w.w = w.el.offsetWidth;
          widthChanged = true;
        }
      }
    }
    if (widthChanged) this.layout(false);

    if (a !== this.active) {
      this.active = a;
      const cur = e.words[a];
      if (cur) this.announce?.(cur.target);
    }
    const aw = this.words.find((w) => w.i === a);
    if (aw) this.camTarget = -(aw.tx + aw.w / 2);
    this.updateCaretTarget();
    if (instant) this.snap();
    this.kick();
  }

  private updateCaretTarget() {
    const e = this.engine;
    if (!e) return;
    const aw = this.words.find((w) => w.i === e.index);
    if (!aw) return;
    const k = e.words[e.index].typed.length;
    let off = 0;
    if (k < aw.letters.length) off = aw.letters[k].offsetLeft;
    else if (aw.letters.length) {
      const l = aw.letters[aw.letters.length - 1];
      off = l.offsetLeft + l.offsetWidth;
    }
    this.caretTarget = aw.tx + off;
  }

  /** Create the element for word `i` if needed, placed on the track beside its neighbour. */
  private ensure(i: number) {
    const e = this.engine!;
    let pos = this.words.findIndex((w) => w.i >= i);
    if (pos !== -1 && this.words[pos].i === i) return;
    if (pos === -1) pos = this.words.length;
    const el = document.createElement('span');
    el.className = 'sw';
    const w: WordEl = { i, el, letters: [], tx: 0, x: 0, vx: 0, r: i - e.index, vr: 0, w: 0, typed: '\u0000', submitted: false, active: false };
    this.track.insertBefore(el, this.caretEl);
    this.paint(w, e.words[i]);
    w.w = el.offsetWidth;
    const prev = this.words[pos - 1];
    const next = this.words[pos];
    if (prev) w.tx = prev.tx + prev.w + this.gap;
    else if (next) w.tx = next.tx - this.gap - w.w;
    else w.tx = 0;
    w.x = w.tx;
    this.words.splice(pos, 0, w);
  }

  /** Re-chain positions after a width change. The first word is the anchor. */
  private layout(all: boolean) {
    for (let k = 1; k < this.words.length; k++) {
      const p = this.words[k - 1];
      const tx = p.tx + p.w + this.gap;
      const w = this.words[k];
      if (all) w.x += tx - w.tx;
      w.tx = tx;
    }
  }

  /** Update one word's letters in place, reusing spans. */
  private paint(w: WordEl, ws: WordState) {
    const { target, typed } = ws;
    const n = Math.max(target.length, typed.length);
    while (w.letters.length < n) {
      const s = document.createElement('span');
      w.el.appendChild(s);
      w.letters.push(s);
    }
    while (w.letters.length > n) w.letters.pop()!.remove();
    for (let k = 0; k < n; k++) {
      const s = w.letters[k];
      const ch = k < target.length ? target[k] : typed[k];
      if (s.textContent !== ch) s.textContent = ch;
      let cls = 'ch';
      if (k < typed.length) cls += k >= target.length ? ' x' : typed[k] === target[k] ? ' ok' : ' bad';
      else if (ws.submitted) cls += ' miss';
      if (s.className !== cls) s.className = cls;
    }
    w.typed = typed;
    w.submitted = ws.submitted;
  }

  private snap() {
    const e = this.engine;
    this.cam.x = this.camTarget;
    this.cam.v = 0;
    this.caret.x = this.caretTarget;
    this.caret.v = 0;
    for (const w of this.words) {
      w.x = w.tx;
      w.vx = 0;
      if (e) w.r = w.i - e.index;
      w.vr = 0;
    }
    this.apply();
  }

  private kick() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const e = this.engine;
    if (!e) return;
    if (this.reduced) {
      this.snap();
      this.prune();
      return;
    }
    const tmp = { x: 0, v: 0 };
    let moving = false;
    crit(this.cam, this.camTarget, OMEGA, dt);
    crit(this.caret, this.caretTarget, CARET_OMEGA, dt);
    moving ||= Math.abs(this.cam.x - this.camTarget) > 0.05 || Math.abs(this.cam.v) > 0.05;
    moving ||= Math.abs(this.caret.x - this.caretTarget) > 0.05 || Math.abs(this.caret.v) > 0.05;
    for (const w of this.words) {
      tmp.x = w.x; tmp.v = w.vx;
      crit(tmp, w.tx, OMEGA * 1.3, dt);
      w.x = tmp.x; w.vx = tmp.v;
      const rt = w.i - e.index;
      tmp.x = w.r; tmp.v = w.vr;
      crit(tmp, rt, OMEGA, dt);
      w.r = tmp.x; w.vr = tmp.v;
      moving ||= Math.abs(w.x - w.tx) > 0.05 || Math.abs(w.r - rt) > 0.002;
    }
    this.apply();
    this.prune();
    if (moving) this.raf = requestAnimationFrame(this.frame);
    else this.snap();
  };

  /** Drop words that have drifted past the left edge (or past the right after stepping back). */
  private prune() {
    const e = this.engine!;
    const a = e.index;
    let removed = false;
    this.words = this.words.filter((w) => {
      const left = this.cam.x + w.x;
      const gone = (w.i < a - 1 && left + w.w < -this.reach) || (w.i > this.hi && left > this.reach);
      if (gone) {
        w.el.remove();
        removed = true;
      }
      return !gone;
    });
    if (removed) this.rebase();
  }

  /** Keep track coordinates small over very long sessions. */
  private rebase() {
    const first = this.words[0];
    if (!first || Math.abs(first.tx) < 20000) return;
    const d = first.tx;
    for (const w of this.words) {
      w.tx -= d;
      w.x -= d;
    }
    this.cam.x += d;
    this.camTarget += d;
    this.caret.x -= d;
    this.caretTarget -= d;
  }

  private apply() {
    const span = this.reach < 320 ? FADE_SPAN_NARROW : FADE_SPAN;
    this.track.style.transform = `translate3d(${this.cam.x.toFixed(2)}px,0,0)`;
    for (const w of this.words) {
      w.el.style.transform = `translate3d(${w.x.toFixed(2)}px,0,0)`;
      const d = (this.cam.x + w.x + w.w / 2) / this.reach;
      const o = levelAt(w.r) * edgeAt(d, span);
      w.el.style.opacity = o.toFixed(3);
      w.el.style.visibility = o < 0.002 ? 'hidden' : '';
    }
    this.caretEl.style.transform = `translate3d(${this.caret.x.toFixed(2)}px,0,0)`;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const w of this.words) w.el.remove();
    this.words = [];
  }
}
