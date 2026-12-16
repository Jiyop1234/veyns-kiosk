// @ts-nocheck
// Step 21: all three landing-page section headings (A unique experience, Popular dishes, What our customers say) now share ONE style: title = font-display, text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-5xl; subtitle = text-sm sm:text-base, text-emerald-100/70, leading-relaxed, 8 below the title. Keep them identical if you edit one.
// PopularDishes — Step 14C. The "Popular dishes" section of the Home page (between the loyalty card and the testimonials).
// A dish shows here when the average star rating of the published reviews that tag it is 4.0 or higher.
// Data: published reviews with their dish tags (the tag's name text), read with fetchFeedbackPage from '@/lib/feedback', the same way the Feedback page reads them,
// matched by name to menu_items (photo, price). Extras (sauces, add-ons) are left out, and so are dishes that are switched off in the menu.
// Step 14C-3: the first version read feedback_post_items straight from the browser; the server answered 403 (not allowed), so it now uses the Feedback page's own reader. Nothing new in the database.
// The section is hidden completely when no dish qualifies yet or the request fails.
// Step 14C-2: it now writes what it found to the browser console (lines starting with [PopularDishes]) so an empty section can be explained.
// Step 22: the dish cards have no outline and no panel colour at rest (they sit on the page background); the lime outline shows only on hover, press or keyboard focus.
// Step 20B: text follows the spacing / typography / design rules (8-16-24 spacing, one 16 margin, tight big headings, spaced small labels, three contrast levels); fonts come from index.css (SF Pro, SF Compact, New York, SF Mono).
import React, { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchFeedbackPage } from '@/lib/feedback';
import { menuImages } from '@/lib/menu-images';

const MIN_AVERAGE = 4;     // a dish needs this average rating or higher
const MIN_REVIEWS = 1;     // ...from at least this many reviews (raise to 3 so one lucky review cannot decide)
const MAX_DISHES = 4;      // how many dishes the section shows
const MAX_PAGES = 10;      // how many pages of reviews are read for the averages (newest first)

// Reads published reviews page by page, exactly like the Feedback page's "Load more".
async function loadPublishedPosts() {
  const all: any[] = [];
  let cursor: any = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const args: any = { rating: null, status: 'published' };
    if (cursor) args.cursor = cursor;
    const { rows, hasMore } = await fetchFeedbackPage(args);
    const page = rows || [];
    all.push(...page);
    if (!hasMore || page.length === 0) break;
    const last = page[page.length - 1];
    cursor = { created_at: last.created_at, id: last.id };
  }
  return all;
}

// Plain price (99, or 99.50 when it has cents), same style as the menu cards.
const plain = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

const norm = (s: any) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

export function PopularDishes({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const [dishes, setDishes] = useState<any[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [posts, menuRes] = await Promise.all([
          loadPublishedPosts(),
          supabase
            .from('menu_items')
            .select('id, name, category, price, discount_percent, is_available, is_extra, image_url'),
        ]);
        if (menuRes.error || !menuRes.data) {
          console.warn('[PopularDishes] menu request failed', menuRes.error);
          return;
        }
        const taggedPosts = posts.filter((p: any) => (p.feedback_post_items || []).length > 0);
        console.info('[PopularDishes] published posts:', posts.length, '| with dish tags:', taggedPosts.length, '| menu items:', menuRes.data.length);
        console.info('[PopularDishes] sample tag row:', taggedPosts[0]?.feedback_post_items?.[0]);

        // Only real dishes: not extras, not switched off.
        const byName: Record<string, any> = {};
        menuRes.data.forEach((m: any) => {
          if (m.is_extra || m.is_available === false) return;
          byName[norm(m.name)] = m;
        });

        // Add up the stars for each dish (a post counts once per dish, even if the dish is tagged twice).
        const stats: Record<string, { item: any; sum: number; count: number }> = {};
        posts.forEach((post: any) => {
          const rating = Number(post.rating);
          if (!rating) return;
          const seen = new Set<string>();
          (post.feedback_post_items || []).forEach((t: any) => {
            const item = byName[norm(t.item_name_snapshot)];
            if (!item || seen.has(item.id)) return;
            seen.add(item.id);
            if (!stats[item.id]) stats[item.id] = { item, sum: 0, count: 0 };
            stats[item.id].sum += rating;
            stats[item.id].count += 1;
          });
        });

        const list = Object.values(stats)
          .map((s) => ({ ...s.item, average: s.sum / s.count, reviews: s.count }))
          .filter((d) => d.average >= MIN_AVERAGE && d.reviews >= MIN_REVIEWS)
          .sort((a, b) => b.average - a.average || b.reviews - a.reviews || String(a.name).localeCompare(String(b.name)))
          .slice(0, MAX_DISHES);
        console.info('[PopularDishes] dishes counted:', Object.values(stats).map((x: any) => `${x.item.name} ${ (x.sum / x.count).toFixed(1)} (${x.count})`), '| shown:', list.length);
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
