// VEYNS Admin: the entrance animation for every admin screen (Steps L2b, L2d, L2e and L2f).
// When another screen is opened, its panels (cards, tables, toolbars) fade in and slide down ONE AFTER ANOTHER, top to bottom, left to right
// (the same `animate-fade-up` the Sales Analytics cards use). Panels that arrive a moment later (a list that was still loading) get the same
// treatment for the first few seconds. It never remounts anything, so no screen loses what it typed or reloads its data: it only adds the
// animation class to what is already on the page and takes it off again when it has finished.
// Skipped when the person asked their device for less motion.
import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

const MAX_STEP_MS = 110; // pause between one panel and the next
const MAX_TOTAL_MS = 1400; // the whole screen never takes longer than this to arrive (many panels get a shorter pause, never the same one)
const MAX_BLOCKS = 40;
const LATE_WINDOW_MS = 3000; // panels that show up within this time after opening the screen (loaded data) are animated too
const BIG_CARD = 0.6; // a card taller than this share of the window that holds several cards is looked inside
const CARD_TAGS = new Set(['DIV', 'SECTION', 'ARTICLE', 'ASIDE']);

const visible = (e: Element): e is HTMLElement => e instanceof HTMLElement && e.getClientRects().length > 0;
// Things that float over the screen (dialogs, the chat button) are never part of the entrance.
const kidsOf = (e: Element): HTMLElement[] => Array.from(e.children).filter((c): c is HTMLElement => visible(c) && getComputedStyle(c).position !== 'fixed');
const tokens = (e: Element): string[] => (typeof e.className === 'string' ? e.className.split(/\s+/) : []);

// A "card": a box with rounded corners and its own background, like every panel of the admin screens.
export function isCard(e: HTMLElement): boolean {
  if (!CARD_TAGS.has(e.tagName)) return false;
  const t = tokens(e);
  if (!t.some((c) => c === 'rounded-xl' || c === 'rounded-2xl' || c === 'rounded-3xl')) return false;
  if (!t.some((c) => c.startsWith('bg-'))) return false;
  if (getComputedStyle(e).position === 'fixed') return false;
  return e.getBoundingClientRect().height >= 36;
}

// The outermost cards inside `root`, so a card's own inside (rows, chips, small boxes) comes in together with it.
// A card that is as big as the screen and holds several cards is looked inside, so its cards arrive one by one.
export function topCards(root: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walk = (parent: HTMLElement): void => {
    kidsOf(parent).forEach((kid) => {
      if (isCard(kid)) {
        const inner = topCards(kid);
        const big = kid.getBoundingClientRect().height > BIG_CARD * window.innerHeight;
        if (big && inner.length >= 2) out.push(...inner);
        else out.push(kid);
      } else walk(kid);
    });
  };
  walk(root);
  return out;
}

// The screen's own loose blocks (title row, search and filter row) that are not cards: a block is kept only when it holds no card and is not inside one.
function looseBlocks(root: HTMLElement, cards: HTMLElement[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walk = (parent: HTMLElement, depth: number): void => {
    kidsOf(parent).forEach((kid) => {
      const inner = kidsOf(kid);
      const isDiv = kid.tagName === 'DIV';
      if (cards.some((c) => c === kid || kid.contains(c))) {
        if (isDiv && depth < 3) walk(kid, depth + 1); // a wrapper that holds cards: look for loose blocks beside them
        return;
      }
      if (cards.some((c) => c.contains(kid))) return;
      if (isDiv && inner.length === 1 && depth < 3) walk(kid, depth + 1);
      else if (isDiv && inner.length >= 2 && depth === 0) walk(kid, 1); // the screen's own wrapper: its blocks are the loose blocks
      else out.push(kid);
    });
  };
  walk(root, 0);
  return out;
}

// Top to bottom, then left to right (rows closer than 12 px count as one row).
export function visualOrder(list: HTMLElement[]): HTMLElement[] {
  return [...list].sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const ta = Math.round(ra.top / 12);
    const tb = Math.round(rb.top / 12);
    return ta !== tb ? ta - tb : ra.left - rb.left;
  });
}

export function collectBlocks(root: HTMLElement): HTMLElement[] {
  const cards = topCards(root);
  return visualOrder([...cards, ...looseBlocks(root, cards)]);
}

export function useTabEntrance(container: RefObject<HTMLElement | null>, tab: string, skip: boolean = false): void {
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || skip) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animated = new WeakSet<Element>();
    const cleanups: Array<() => void> = [];
    const play = (list: HTMLElement[]): void => {
      const blocks = list.slice(0, MAX_BLOCKS);
      const step = Math.min(MAX_STEP_MS, MAX_TOTAL_MS / Math.max(blocks.length, 1));
      blocks.forEach((b, i) => {
        animated.add(b);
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
    };

    play(collectBlocks(el));

    // Panels that arrive a moment later (a list that was still loading): animate them too, in the same order, for a few seconds only.
    let observer: MutationObserver | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let frame = 0;
    const added = new Set<HTMLElement>();
    const flush = (): void => {
      frame = 0;
      const found: HTMLElement[] = [];
      added.forEach((n) => {
        if (!n.isConnected || !visible(n)) return;
        const list = isCard(n) ? [n] : topCards(n);
        list.forEach((c) => {
          let p: Element | null = c;
          while (p && p !== el) { if (animated.has(p)) return; p = p.parentElement; }
          found.push(c);
        });
      });
      added.clear();
      if (found.length > 0) play(visualOrder(Array.from(new Set(found))));
    };
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver((records) => {
        records.forEach((r) => r.addedNodes.forEach((n) => { if (n instanceof HTMLElement) added.add(n); }));
        if (!frame && added.size > 0) frame = requestAnimationFrame(flush);
      });
      observer.observe(el, { childList: true, subtree: true });
      timer = setTimeout(() => { observer?.disconnect(); observer = null; }, LATE_WINDOW_MS);
    }

    return () => {
      observer?.disconnect();
      if (timer) clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
      cleanups.forEach((fn) => fn());
    };
  }, [container, tab, skip]);
}
