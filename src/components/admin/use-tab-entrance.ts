// VEYNS Admin: the entrance animation for every admin screen (Steps L2b, L2d and L2e).
// When another screen is opened, its panels fade in and slide down ONE AFTER ANOTHER (the same `animate-fade-up` the Sales Analytics
// cards use), top to bottom, with a clear pause between them. It never remounts anything, so no screen loses what it typed or reloads
// its data: it only adds the animation class to what is already on the page and takes it off again when it has finished.
// Skipped when the person asked their device for less motion.
import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

const MAX_STEP_MS = 110; // pause between one panel and the next
const MAX_TOTAL_MS = 1400; // the whole screen never takes longer than this to arrive (so many blocks get a shorter pause, never the same one)
const MAX_BLOCKS = 24;
const MAX_GRID_CARDS = 8;

const visible = (e: Element): e is HTMLElement => e instanceof HTMLElement && e.getClientRects().length > 0;
const kidsOf = (e: Element): HTMLElement[] => Array.from(e.children).filter(visible);

// The "panels" of a screen, top to bottom: the blocks that sit directly in the screen (title row, search row, cards, table).
//  - The screen's own wrapper (a div that holds several blocks) is looked inside.
//  - A wrapper with only one block in it is looked through.
//  - A grid of a few cards is looked inside, so each card arrives on its own.
// Nothing deeper is split, so a panel's own inside (its header, rows, buttons) comes in together with the panel.
export function collectBlocks(root: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walk = (parent: HTMLElement, depth: number): void => {
    kidsOf(parent).forEach((kid) => {
      const inner = kidsOf(kid);
      const isDiv = kid.tagName === 'DIV';
      if (isDiv && inner.length === 1 && depth < 3) walk(kid, depth + 1); // only wraps one thing: look through it
      else if (isDiv && inner.length >= 2 && depth === 0) walk(kid, 1); // the screen's own wrapper
      else if (isDiv && inner.length >= 2 && inner.length <= MAX_GRID_CARDS && depth <= 2 && getComputedStyle(kid).display === 'grid') walk(kid, depth + 1);
      else out.push(kid);
    });
  };
  walk(root, 0);
  return out;
}

export function useTabEntrance(container: RefObject<HTMLElement | null>, tab: string, skip: boolean = false): void {
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || skip) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const blocks = collectBlocks(el).slice(0, MAX_BLOCKS);
    const step = Math.min(MAX_STEP_MS, MAX_TOTAL_MS / Math.max(blocks.length, 1));
    const cleanups: Array<() => void> = [];
    blocks.forEach((b, i) => {
      b.classList.remove('animate-fade-up');
      void b.offsetWidth; // restart the animation if it is already running
      b.style.animationDelay = `${Math.round(i * step)}ms`;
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
