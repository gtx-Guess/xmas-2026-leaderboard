import { useEffect, useState, type RefObject } from 'react';

const SPEED_DOWN = 32; // px per second, slow enough to read names as they pass
const SPEED_UP = 160; // glide back to the top a lot faster
const PAUSE_MS = 5000; // rest at the top and at the bottom

/**
 * Slowly scrolls `content` inside `viewport` (overflow hidden) when it doesn't fit:
 * pause at top, glide down, pause at bottom, glide back up, repeat. Uses a compositor-only
 * transform animation (Web Animations API), so it costs almost nothing over a long evening.
 * Returns whether the content currently overflows.
 */
export function useAutoScroll(viewport: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>) {
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const vp = viewport.current;
    const el = content.current;
    if (!vp || !el) return;
    let anim: Animation | null = null;
    let distance = 0;

    const update = () => {
      const next = Math.max(0, Math.round(el.offsetHeight - vp.clientHeight));
      if (Math.abs(next - distance) < 2 && (anim !== null) === next > 0) return;
      distance = next;
      anim?.cancel();
      anim = null;
      setOverflowing(distance > 0);
      if (distance <= 0) return;
      const down = (distance / SPEED_DOWN) * 1000;
      const up = (distance / SPEED_UP) * 1000;
      const total = PAUSE_MS + down + PAUSE_MS + up;
      const at = (ms: number) => ms / total;
      const end = `translate3d(0, ${-distance}px, 0)`;
      anim = el.animate(
        [
          { transform: 'translate3d(0, 0, 0)', offset: 0 },
          { transform: 'translate3d(0, 0, 0)', offset: at(PAUSE_MS), easing: 'ease-in-out' },
          { transform: end, offset: at(PAUSE_MS + down) },
          { transform: end, offset: at(PAUSE_MS + down + PAUSE_MS), easing: 'ease-in-out' },
          { transform: 'translate3d(0, 0, 0)', offset: 1 },
        ],
        { duration: total, iterations: Infinity },
      );
    };

    const ro = new ResizeObserver(update);
    ro.observe(vp);
    ro.observe(el);
    update();
    return () => {
      ro.disconnect();
      anim?.cancel();
    };
  }, [viewport, content]);

  return overflowing;
}
