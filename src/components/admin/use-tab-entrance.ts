// VEYNS Admin: the entrance animation for every admin screen (Step L2b).
// When another screen is opened, the blocks of the new screen fade in and slide down one after another (the same `animate-fade-up`
// the Sales Analytics cards use, 40 ms apart). It never remounts anything, so no screen loses what it typed or reloads its data:
// it only adds the animation class to what is already on the page and takes it off again when it has finished.
// Skipped when the person asked their device for less motion.
import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

const STEP_MS = 40;
const MAX_BLOCKS = 12;

export function useTabEntrance(container: RefObject<HTMLElement | null>, tab: string, skip: boolean = false): void {
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || skip) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const blocks = Array.from(el.children).filter((c): c is HTMLElement => c instanceof HTMLElement && c.getClientRects().length > 0).slice(0, MAX_BLOCKS);
    const cleanups: Array<() => void> = [];
    blocks.forEach((b, i) => {
      b.classList.remove('animate-fade-up');
      void b.offsetWidth; // restart the animation if it is already running
      b.style.animationDelay = `${i * STEP_MS}ms`;
      b.style.animationFillMode = 'both';
      b.classList.add('animate-fade-up');
      const done = (): void => {
        b.classList.remove('animate-fade-up');
        b.style.animationDelay = '';
        b.style.animationFillMode = '';
      };
      // animationend also bubbles up from things inside the block, so only react to the block's own
      const onEnd = (e: AnimationEvent): void => { if (e.target === b) { b.removeEventListener('animationend', onEnd); done(); } };
      b.addEventListener('animationend', onEnd);
      cleanups.push(() => { b.removeEventListener('animationend', onEnd); done(); });
    });
    return () => cleanups.forEach((fn) => fn());
  }, [container, tab, skip]);
}
