// VEYNS Admin: the entrance animation for every admin screen (Steps L2b to L2i).
// When another screen is opened, its panels (cards, tables, toolbars) fade in and slide down ONE AFTER ANOTHER, top to bottom, left to right
// (the same `animate-fade-up` the Sales Analytics cards use).
// The screen stays invisible until it has finished loading (no new panel for a moment and no spinner left, at most a second and a half), so the
// whole screen arrives in one clean order: the top first, then left to right. A panel that still shows up later waits for the ones already
// queued, so it can never jump ahead of the panels above it.
// It never remounts anything, so no screen loses what it typed or reloads its data: it only adds the animation class to what is already on the
// page and takes it off again when it has finished. Skipped when the person asked their device for less motion.
import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

const MAX_STEP_MS = 110; // pause between one panel and the next
const MAX_TOTAL_MS = 1400; // the whole screen never takes longer than this to arrive (many panels get a shorter pause, never the same one)
const MAX_BLOCKS = 40;
const SETTLE_MS = 150; // the screen is ready when no new panel has appeared for this long
const SETTLE_MAX_MS = 500; // ...or when this much time has passed, if nothing on the screen says it is still loading
const LOADING_MAX_MS = 1500; // a screen that says it is still loading (spinner, skeleton) is waited for at most this long
const POLL_MS = 50;
const LOADING_SELECTOR = '.animate-spin, [aria-busy="true"]'; // a spinner, or anything marked busy
const LATE_WINDOW_MS = 3000; // panels that show up within this time after opening the screen (loaded data) are animated too
const BIG_CARD = 0.6; // a card taller than this share of the window that holds several cards: the card, then the cards inside it
const PIECES_CARD = 0.45; // a card taller than this share of the window: the card, then its own pieces (header, text, reply box) one by one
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

// 2 to 8 cards side by side on one row (like the four Global actions tiles).
export function isTileRow(list: HTMLElement[]): boolean {
  if (list.length < 2 || list.length > 8) return false;
  const tops = list.map((c) => c.getBoundingClientRect().top);
  return Math.max(...tops) - Math.min(...tops) < 12;
}

// The pieces a tall card is made of, top to bottom: its direct parts (a wrapper that holds only one part is looked through, and so is a scrolling
// part), as long as there are between 2 and 8 of them. A long list of rows is not split.
export function piecesOf(card: HTMLElement): HTMLElement[] {
  let kids = kidsOf(card);
  if (kids.length === 1 && kids[0].tagName === 'DIV') kids = kidsOf(kids[0]);
  if (kids.length < 2 || kids.length > 8) return [];
  const out: HTMLElement[] = [];
  kids.forEach((k) => {
    const inner = kidsOf(k);
    if (tokens(k).includes('overflow-y-auto') && inner.length >= 2 && inner.length <= 8) out.push(...inner);
    else out.push(k);
  });
  return out;
}

// The outermost cards inside `root`, so a card's own inside (rows, chips, small boxes) comes in together with it.
// A tall card also brings its own pieces, and a card that holds several cards (a big one, or a row of tiles) brings those too:
// the card fades in first, then its parts one after another.
export function topCards(root: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walk = (parent: HTMLElement): void => {
    kidsOf(parent).forEach((kid) => {
      if (!isCard(kid)) { walk(kid); return; }
      const height = kid.getBoundingClientRect().height;
      const inner = topCards(kid);
      const parts: HTMLElement[] = [];
      if ((height > BIG_CARD * window.innerHeight && inner.length >= 2) || isTileRow(inner)) parts.push(...inner);
      if (height > PIECES_CARD * window.innerHeight) parts.push(...piecesOf(kid));
      out.push(kid, ...Array.from(new Set(parts)));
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

// Is the screen ready to be shown? `waited` = ms since it opened, `sinceCard` = ms since the last panel appeared, `loading` = a spinner or skeleton is on it.
export function readyToShow(waited: number, sinceCard: number, loading: boolean): boolean {
  if (waited >= LOADING_MAX_MS) return true;
  if (loading) return false;
  return sinceCard >= SETTLE_MS || waited >= SETTLE_MAX_MS;
}

// A panel that shows up after the screen was shown waits until the panels already queued have started, so it never jumps ahead of them.
export function lateWaitMs(queueEndsAt: number, now: number): number {
  return Math.max(0, queueEndsAt - now);
}

export function useTabEntrance(container: RefObject<HTMLElement | null>, tab: string, skip: boolean = false): void {
  useLayoutEffect(() => {
    const el = container.current;
    if (!el || skip) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animated = new WeakSet<Element>();
    const cleanups: Array<() => void> = [];
    let queueEndsAt = 0; // when the last queued panel starts (performance.now() time)
    const play = (list: HTMLElement[], base: number = 0): void => {
      const blocks = list.slice(0, MAX_BLOCKS);
      const step = Math.min(MAX_STEP_MS, MAX_TOTAL_MS / Math.max(blocks.length, 1));
      if (blocks.length > 0) queueEndsAt = performance.now() + base + (blocks.length - 1) * step;
      blocks.forEach((b, i) => {
        animated.add(b);
        b.classList.remove('animate-fade-up');
        void b.offsetWidth; // restart the animation if it is already running
        b.style.animationDelay = `${Math.round(base + i * step)}ms`;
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

    // 1) Wait until the screen has settled (its panels stop appearing), keeping it invisible meanwhile, then play everything in one order.
    // 2) Afterwards, panels that still show up (up to a few seconds later) are animated too.
    const hasCard = (n: HTMLElement): boolean => isCard(n) || topCards(n).length > 0;
    let observer: MutationObserver | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let lateTimer: ReturnType<typeof setTimeout> | null = null;
    let endTimer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const added = new Set<HTMLElement>();

    const flushLate = (): void => {
      lateTimer = null;
      const found: HTMLElement[] = [];
      added.forEach((n) => {
        if (!n.isConnected || !visible(n)) return;
        const list = isCard(n) ? [n] : topCards(n);
        list.forEach((c) => {
          let p: Element | null = c;
          while (p && p !== el) { if (p.classList.contains('animate-fade-up')) return; p = p.parentElement; } // inside a panel that is still fading in: it comes with it
          found.push(c);
        });
      });
      added.clear();
      if (found.length > 0) play(visualOrder(Array.from(new Set(found))), lateWaitMs(queueEndsAt, performance.now()));
    };

    const settle = (): void => {
      if (settled) return;
      settled = true;
      if (poll) clearInterval(poll);
      try {
        play(collectBlocks(el));
      } finally {
        el.style.opacity = ''; // show the screen again (its panels are already at the start of their animation)
      }
    };

    el.style.opacity = '0';
    const openedAt = performance.now();
    let lastCardAt = openedAt;
    poll = setInterval(() => {
      const now = performance.now();
      if (readyToShow(now - openedAt, now - lastCardAt, el.querySelector(LOADING_SELECTOR) !== null)) settle();
    }, POLL_MS);

    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver((records) => {
        let cardArrived = false;
        records.forEach((r) => r.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement) || !n.isConnected || !visible(n)) return;
          if (!hasCard(n)) return;
          cardArrived = true;
          added.add(n);
        }));
        if (!cardArrived) return;
        if (!settled) {
          // still loading: the screen is not shown yet; wait for it to go quiet again
          added.clear();
          lastCardAt = performance.now();
        } else if (!lateTimer) {
          lateTimer = setTimeout(flushLate, SETTLE_MS);
        }
      });
      observer.observe(el, { childList: true, subtree: true });
      endTimer = setTimeout(() => { observer?.disconnect(); observer = null; }, LATE_WINDOW_MS);
    }

    return () => {
      observer?.disconnect();
      if (poll) clearInterval(poll);
      [lateTimer, endTimer].forEach((t) => { if (t) clearTimeout(t); });
      el.style.opacity = '';
      cleanups.forEach((fn) => fn());
    };
  }, [container, tab, skip]);
}
