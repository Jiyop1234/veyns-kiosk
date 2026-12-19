// @ts-nocheck
// Step 21: all three landing-page section headings (A unique experience, Popular dishes, What our customers say) now share ONE style: title = font-display, text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-5xl; subtitle = text-sm sm:text-base, text-emerald-100/70, leading-relaxed, 8 below the title. Keep them identical if you edit one.
// PopularDishes — Step 14C. The "Popular dishes" section of the Home page (between the loyalty card and the testimonials).
// A dish shows here when the average star rating of the published reviews that tag it is 4.0 or higher.
// Step 19 B4a: the averages are now worked out in the database (public.get_popular_rated_dishes) and arrive through
// GET /api/popular-dishes?mode=rated (one small request, answered from a 60-second server memory) instead of this file reading
// up to 10 pages of reviews on every Home page load. The rule (4.0 or higher, at least 1 review) lives on the server in
// server/routes/popularDishes.ts (MIN_AVERAGE, MIN_REVIEWS). Extras and dishes switched off are already left out by the database.
// This file then reads only those dishes from menu_items (photo, price, discount) and keeps the server's order (best first).
// The section is hidden completely when no dish qualifies yet or the request fails.
// Step 22: the dish cards have no outline and no panel colour at rest (they sit on the page background); the lime outline shows only on hover, press or keyboard focus.
// Step 20B: text follows the spacing / typography / design rules (8-16-24 spacing, one 16 margin, tight big headings, spaced small labels, three contrast levels); fonts come from index.css (SF Pro, SF Compact, New York, SF Mono).
import React, { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchRatedDishes } from '@/lib/popular-dishes';
import { menuImages } from '@/lib/menu-images';

const MAX_DISHES = 4;      // how many dishes the section shows

// Plain price (99, or 99.50 when it has cents), same style as the menu cards.
const plain = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export function PopularDishes({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const [dishes, setDishes] = useState<any[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rated = await fetchRatedDishes(MAX_DISHES);
        if (rated.length === 0) return;
        const { data, error } = await supabase
          .from('menu_items')
          .select('id, name, category, price, discount_percent, is_available, is_extra, image_url')
          .in('id', rated.map((r) => r.id));
        if (error || !data) {
          console.warn('[PopularDishes] menu request failed', error);
          return;
        }

        // Only real dishes: not extras, not switched off.
        const byId: Record<string, any> = {};
        data.forEach((m: any) => {
          if (m.is_extra || m.is_available === false) return;
          byId[m.id] = m;
        });

        // Keep the server's order (best first) and attach the average and review count.
        const list = rated
          .filter((r) => byId[r.id])
          .map((r) => ({ ...byId[r.id], average: r.average, reviews: r.reviews }));
        if (alive) setDishes(list);
      } catch (e) {
        console.error('Popular dishes load failed:', e);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (dishes.length === 0) return null;

  return (
    <section aria-labelledby="popular-dishes-title" className="veyns-fullscreen px-4 py-12">
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-6 text-center">
          <h2 id="popular-dishes-title" className="font-display text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-5xl">Popular dishes</h2>
          <p className="mt-2 text-sm leading-relaxed text-emerald-100/70 sm:text-base">Rated 4 stars and above by our customers</p>
        </div>

        <div className="flex flex-wrap justify-center gap-4">
          {dishes.map((d) => {
            const src = d.image_url || menuImages[d.id];
            const disc = Number(d.discount_percent || 0);
            const price = Number(d.price) * (1 - disc / 100);
            return (
              <button
                key={d.id}
                type="button"
                onClick={onOpenMenu}
                className="group flex w-[calc(50%-0.5rem)] flex-col rounded-3xl border border-transparent bg-transparent p-2 text-left lg:w-[calc(25%-0.75rem)] transition-colors hover:border-lime-400/60 active:border-lime-400/60 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400 sm:p-4"
                aria-label={`${d.name}, rated ${d.average.toFixed(1)} out of 5. Open the menu`}
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#061e17] sm:rounded-lg">
                  {src ? (
                    <img src={src} alt={d.name} width={512} height={512} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#0d2e26] font-display text-sm font-bold text-[#d4af37]">VEYNS</div>
                  )}
                </div>
                <div className="mt-2 flex items-start justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold leading-tight tracking-[-0.01em] text-white sm:text-base">{d.name}</h3>
                  <span className="shrink-0 font-mono text-sm font-bold text-lime-400 sm:text-base">{plain(price)}</span>
                </div>
                <div className="mt-2 flex items-center gap-1 text-xs text-emerald-100/70">
                  <Star className="h-3.5 w-3.5 fill-[#d4af37] text-[#d4af37]" aria-hidden="true" />
                  <span className="font-mono font-bold text-white">{d.average.toFixed(1)}</span>
                  <span>({d.reviews} review{d.reviews === 1 ? '' : 's'})</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onOpenMenu}
            className="min-h-12 rounded-full bg-lime-400 px-8 font-compact text-sm font-bold text-black transition-colors hover:bg-lime-300 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
          >
            See full menu
          </button>
        </div>
      </div>
    </section>
  );
}
