// @ts-nocheck
// HomePage — the landing page of the store. Step 14 order, top to bottom:
// 1 welcome ("Hi, nickname!"), 2 hero image marquee ("a unique experience"), 3 loyalty card, 'The usual?' (only when earned),
// 4 Popular dishes (added in Step 14C), 5 testimonials ("What our customers say"), 6 thank-you screen. The footer stays in StorePage.
// The menu is no longer on this page: it is its own page (see StorePage).
// Step 9C: while the store is shown, the page snaps one section at a time (see home-page.css).
import React, { useEffect } from 'react';
import './home-page.css';
import { WelcomeSection } from '@/components/store/welcome-section';
import { HeroMarquee } from '@/components/store/hero-marquee';
import { TestimonialsMarquee } from '@/components/store/testimonials-marquee';
import { LoyaltyCardSection } from '@/components/store/loyalty-card-section';
import { TheUsual } from '@/components/store/the-usual';
import { ThankYouSection } from '@/components/store/thank-you-section';
import { PopularDishes } from '@/components/store/popular-dishes';

export function HomePage({ currentUser, orderHistory, onReviewOrder, onOpenSignUp, onOpenMenu }: { currentUser?: any; orderHistory?: any[]; onReviewOrder?: () => void; onOpenSignUp?: () => void; onOpenMenu?: () => void }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('veyns-snap-page');
    return () => root.classList.remove('veyns-snap-page');
  }, []);

  return (
    <>
      <WelcomeSection currentUser={currentUser} />
      {/* onExploreMenu: the hero's "Explore menu" button should open the Menu page (wired in the next step, see the .md). */}
      <HeroMarquee onExploreMenu={onOpenMenu} />
      {/* Step 12: the real loyalty card (front and back) with a flip button; guests see the front and a sign-up line. */}
      <LoyaltyCardSection currentUser={currentUser} orderHistory={orderHistory || []} onOpenSignUp={onOpenSignUp} />
      {/* Step 10: shows only for a signed-in customer with 3+ orders and an item in 2+ of them. */}
      <TheUsual orderHistory={orderHistory || []} currentUser={currentUser} onReviewOrder={onReviewOrder} />
      {/* Step 14C: dishes whose reviews average 4 stars or more (hidden when none qualify). */}
      <PopularDishes onOpenMenu={onOpenMenu} />
      <TestimonialsMarquee />
      <ThankYouSection />
    </>
  );
}
