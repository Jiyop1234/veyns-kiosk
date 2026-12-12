// @ts-nocheck
// dish-ratings — Step 15. Average star rating and number of reviews per dish, from the published reviews and their dish tags.
// Reads reviews with fetchFeedbackPage, exactly like the Feedback page (the browser may not read the tag table directly: that gave a 403).
// A dish is matched by NAME (the tag text on a review equals the menu item's name). The result is kept for a few minutes so
// opening many dishes does not reload the reviews every time.
import { fetchFeedbackPage } from '@/lib/feedback';

export type DishRating = { average: number; count: number };

const MAX_PAGES = 10;            // pages of reviews read (newest first)
const KEEP_MS = 5 * 60 * 1000;   // how long the result is reused

export const dishKey = (name: any) => String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();

let cache: { at: number; promise: Promise<Record<string, DishRating>> } | null = null;

async function load(): Promise<Record<string, DishRating>> {
  const posts: any[] = [];
  let cursor: any = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const args: any = { rating: null, status: 'published' };
    if (cursor) args.cursor = cursor;
    const { rows, hasMore } = await fetchFeedbackPage(args);
    const page = rows || [];
    posts.push(...page);
    if (!hasMore || page.length === 0) break;
    const last = page[page.length - 1];
    cursor = { created_at: last.created_at, id: last.id };
  }
  const sums: Record<string, { sum: number; count: number }> = {};
  posts.forEach((post: any) => {
    const rating = Number(post.rating);
    if (!rating) return;
    const seen = new Set<string>(); // a post counts once per dish
    (post.feedback_post_items || []).forEach((t: any) => {
      const key = dishKey(t.item_name_snapshot);
      if (!key || seen.has(key)) return;
      seen.add(key);
      if (!sums[key]) sums[key] = { sum: 0, count: 0 };
      sums[key].sum += rating;
      sums[key].count += 1;
    });
  });
  const out: Record<string, DishRating> = {};
  Object.keys(sums).forEach((k) => { out[k] = { average: sums[k].sum / sums[k].count, count: sums[k].count }; });
  return out;
}

export function loadDishRatings(): Promise<Record<string, DishRating>> {
  if (cache && Date.now() - cache.at < KEEP_MS) return cache.promise;
  const promise = load().catch((e) => {
    console.warn('[dish-ratings] could not load reviews', e);
    cache = null; // try again next time
    return {};
  });
  cache = { at: Date.now(), promise };
  return promise;
}
