// @ts-nocheck
// WelcomeSection — the first screen of the store (Step 8A, replaces welcome-modal.tsx).
// 'Hi, [nickname]!' and 'Welcome back.' on the plain page background. It stays on the page (no timer,
// no box). The hero image marquee sits below it and only shows once the customer scrolls down.
// Step 8E: a see-through, shining 'Scroll down' text sits above the arrow (styles in home-page.css).
// Step 8F: the section is exactly one screen minus the header (no scrolling to see 'Scroll down'), and the arrow shines instead of bouncing.
// Step 22B: on phones the 'Scroll down' cue sits above the floating bottom bar (6rem + the phone's safe area from the bottom) instead of 16px from the bottom, where the bar covered it. From tablet width up (md:) it stays at 16px, as before.
// Step 29: no more 'Hi, Foodie!' flash after login: the greeting uses the nickname AuthGate already loaded (currentUser.name) and only falls back to the profile call, then to 'Foodie', after a longer wait.
// Step 20B: text follows the spacing / typography / design rules (8-16-24 spacing, one 16 margin, tight big headings, spaced small labels, three contrast levels); fonts come from index.css (SF Pro, SF Compact, New York, SF Mono).
import React, { useEffect, useState } from 'react';
import { fetchMyProfile } from '@/lib/my-profile';

// Step 29: the safety wait is longer (4 s, was 1.5 s). The greeting must never show the fallback name 'Foodie' to a signed-in customer just because the profile call was slow.
const NAME_WAIT_MS = 4000;

// Step 29: the nickname the app already knows (AuthGate puts profiles.name into currentUser.name right after login). 'Valued Customer' is only AuthGate's placeholder, so it does not count.
const knownName = (user: any) => {
  const n = typeof user?.name === 'string' ? user.name.trim() : '';
  return n && n !== 'Valued Customer' ? n : '';
};

export function WelcomeSection({ currentUser }: { currentUser?: any }) {
  const isGuest = !currentUser || currentUser.type === 'guest';
  // Step 29: start with the real nickname when it is already known, so 'Hi, Foodie!' is never drawn for a signed-in customer.
  const [name, setName] = useState(() => (isGuest ? 'Foodie' : knownName(currentUser) || 'Foodie'));
  const [ready, setReady] = useState(isGuest);

  // The nickname is profiles.name. Step 5D: it comes from /api/my-profile (own row only, chosen by the login token).
  useEffect(() => {
    if (isGuest) {
      setName('Foodie');
      setReady(true);
      return;
    }
    const known = knownName(currentUser);
    if (known) {
      // Step 29: the nickname is already here (no extra request, no wrong name first). It also follows a nickname change.
      setName(known);
      setReady(true);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => live && setReady(true), NAME_WAIT_MS);
    (async () => {
      try {
        const prof = await fetchMyProfile();
        const found = prof?.name;
        if (live && typeof found === 'string' && found.trim()) setName(found.trim());
      } catch {
        /* keep the fallback */
      } finally {
        if (live) setReady(true);
      }
    })();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [isGuest, currentUser]);

  const scrollDown = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('home-hero')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <section aria-label='Welcome' className='veyns-welcome relative flex flex-col items-center justify-center px-4 text-center'>
      {/* Fades in from the middle and floats up once, then stays. */}
      <div
        className={`transition-all duration-700 ease-out motion-reduce:transition-none ${
          ready ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0'
        }`}
      >
        <h1 className='font-display text-5xl font-bold leading-[1.05] tracking-[-0.03em] text-white sm:text-7xl'>Hi, {name}!</h1>
        <p className='mt-2 text-xl font-medium leading-snug text-lime-400 sm:text-2xl'>{isGuest ? 'Welcome to VEYNS.' : 'Welcome back.'}</p>
      </div>

      <button
        type='button'
        onClick={scrollDown}
        aria-label='Scroll down to the menu'
        className='absolute bottom-[calc(6rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-1 px-4 py-2 text-emerald-300/70 md:bottom-4 transition-colors hover:text-lime-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white'
      >
        <span className='veyns-shine-text font-compact text-xs font-semibold uppercase tracking-[0.12em] sm:text-sm'>Scroll down</span>
        <span aria-hidden='true' className='veyns-shine-arrow' />
      </button>
    </section>
  );
}
