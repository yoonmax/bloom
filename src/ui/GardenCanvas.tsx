import { useEffect, useRef } from 'react';
import type { Garden } from '../garden/garden';
import { renderGarden } from '../garden/renderer';
import { spring, stepSpring } from '../garden/motion';

interface Props {
  garden: Garden;
  /** Camera pulled back for the results reveal. */
  pulled?: boolean;
  /** When pulled back, keep every flower below this y (px), e.g. the bottom of the results. */
  clearBelow?: number;
  className?: string;
  label?: string;
}

/**
 * Owns one requestAnimationFrame loop for a garden. Rendering is fully decoupled from
 * React: props are read through refs so typing never re-renders this component.
 */
export function GardenCanvas({ garden, pulled = false, clearBelow, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pulledRef = useRef(pulled);
  pulledRef.current = pulled;
  const clearRef = useRef(clearBelow);
  clearRef.current = clearBelow;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    let raf = 0;
    let last = performance.now();
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0;
    let H = 0;
    let detail = 1;
    let slowFrames = 0;
    // The camera eases back slowly at the end of a session: a long exhale.
    const zoom = spring(1, 9, 1);
    const lift = spring(0, 9, 1);

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width;
      H = r.height;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      garden.setSize(W, H);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const frame = (now: number) => {
      const dtMs = now - last;
      last = now;
      const dt = Math.min(0.05, dtMs / 1000);
      garden.update(dt);
      let z = 0.93;
      if (pulledRef.current && clearRef.current !== undefined) {
        // Pull back just far enough that the tallest flower clears the results.
        const top = garden.topmost();
        const room = H - clearRef.current - 12;
        if (H - top > 1) z = Math.max(0.6, Math.min(0.96, room / (H - top)));
      }
      zoom.target = pulledRef.current ? z : 1;
      lift.target = 0;
      if (garden.reduced) {
        zoom.x = zoom.target;
        lift.x = lift.target;
      }
      stepSpring(zoom, dt);
      stepSpring(lift, dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderGarden(ctx, garden, { width: W, height: H, background: true, view: { scale: zoom.x, offsetY: lift.x }, detail });

      // Adaptive detail: if frames are consistently slow, lower resolution, then detail.
      if (dtMs > 24 && dtMs < 200) slowFrames++;
      else slowFrames = Math.max(0, slowFrames - 0.5);
      if (slowFrames > 90) {
        slowFrames = 0;
        if (dpr > 1.25) {
          dpr = 1.25;
          resize();
        } else if (detail > 0.4) detail = 0.4;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [garden]);

  return <canvas ref={ref} className={className} role="img" aria-label={label ?? 'Your garden'} />;
}
