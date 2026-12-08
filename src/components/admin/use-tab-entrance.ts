// VEYNS Admin: the entrance animation for every admin screen (Steps L2b and L2d).
// When another screen is opened, its panels fade in and slide down ONE AFTER ANOTHER (the same `animate-fade-up` the Sales Analytics
// cards use), top to bottom, with a clear pause between them. It never remounts anything, so no screen loses what it typed or reloads
// its data: it only adds the animation class to what is already on the page and takes it off again when it has finished.
// Skipped when the person asked their device for less motion.
import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

const STEP_MS = 110; // pause between one panel and the next
const MAX_DELAY_MS = 800; // a screen with many blocks never makes the last one wait longer than this
const MAX_BLOCKS = 16;

const visible = (e: Element): e is HTMLElement => e instanceof HTMLElement && e.getClientRects().length > 0;

// The "panels" of a screen: the screen's own blocks (title row, cards, tables). A wrapper that only groups several blocks is looked
// inside, and so is a grid, so each card of a grid arrives on its own. Looking goes two levels deep and no further, so a card's inside never splits up.
export function collectBlocks(root: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const add = (parent: HTMLElement, depth: number): void => {
    const kids = Array.from(parent.children).filter(visible);
    kids.forEach((kid) => {
      const inner = Array.from(kid.children).filter(visible);
      const groups = depth < 2 && kid.tagName === 'DIV' && inner.length >= 2;
      const isGrid = depth < 3 && kid.tagName === 'DIV' && inner.length >= 2 && getComputedStyle(kid).display === 'grid';
      if (groups || isGrid) add(kid, depth + 1);
      else out.push(kid);
    });
  };
  add(root, 0);
  return out;
}

export function useTabEntrance(container: RefObject<HTMLElement | null>, tab: string, skip: boolean = false): void {
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || skip) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const blocks = collectBlocks(el).slice(0, MAX_BLOCKS);
    const cleanups: Array<() => void> = [];
    blocks.forEach((b, i) => {
      b.classList.remove('animate-fade-up');
      void b.offsetWidth; // restart the animation if it is already running
      b.style.animationDelay = `${Math.min(i * STEP_MS, MAX_DELAY_MS)}ms`;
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
