// Gateway route: the Home page's Popular dishes (dishes rated 4 stars or more) (Step 19, gate B4a).
//   GET /api/top-rated-dishes?limit=4&minReviews=1   (both optional)  -> public.get_top_rated_dishes(4, minReviews, limit)
// Open to everyone (it is the public Home page). The gateway already did: global rate limit, timeout, safe errors.
// This route does three things only:
//   1. read and check the two optional numbers (limit 1 to 12, minReviews 1 to 50; anything else is refused);
//   2. call the database function with the SERVICE key (it returns dish, price, photo, average and review count only);
//   3. keep the answer in memory for 5 minutes, so the Home page does not hit the database on every visit
//      (the Supabase quota is tight). A new review shows up in the list within about five minutes.
// The minimum average (4 stars) is fixed here on purpose; it is the promise in the section's subtitle.
// Answer: { ok: true, dishes: [{ id, name, price, discount_percent, image_url, average, reviews }] }, best first.
// An empty list is a normal answer (the section then hides itself).
// Server environment: SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY (used by server/db/client.ts).
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const MIN_AVERAGE = 4;
const DEFAULT_LIMIT = 4;
const DEFAULT_MIN_REVIEWS = 1;
const CACHE_MS = 300_000;
const CACHE_MAX_KEYS = 50;

interface TopDish {
  id: string;
  name: string;
  price: number;
  discount_percent: number;
  image_url: string | null;
  average: number;
  reviews: number;
}

const cache = new Map<string, { at: number; dishes: TopDish[] }>();

// Whole numbers only, inside the allowed range. Missing = default. Returns null when the value is not acceptable.
function wholeNumber(raw: string | undefined, fallback: number, min: number, max: number): number | null {
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d{1,3}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

export function parseTopRatedQuery(query: Record<string, string>): { limit: number; minReviews: number } | null {
  const limit = wholeNumber(query.limit, DEFAULT_LIMIT, 1, 12);
  const minReviews = wholeNumber(query.minReviews, DEFAULT_MIN_REVIEWS, 1, 50);
  if (limit === null || minReviews === null) return null;
  return { limit, minReviews };
}

// Keep only the fields the section shows.
export function pickTopDishes(data: unknown): TopDish[] | null {
  if (!Array.isArray(data)) return null;
  const out: TopDish[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') return null;
    const r = row as Record<string, unknown>;
    if (typeof r.item_id !== 'string' || typeof r.item_name !== 'string') return null;
    out.push({
      id: r.item_id.slice(0, 100),
      name: r.item_name.slice(0, 200),
      price: Number(r.price) || 0,
      discount_percent: Number(r.discount_percent) || 0,
      image_url: typeof r.image_url === 'string' && r.image_url ? r.image_url.slice(0, 500) : null,
      average: Number(r.average) || 0,
      reviews: Number(r.reviews) || 0,
    });
  }
  return out;
}

export function topRatedDishesRoute(getClient: () => any): RouteDef {
  return {
    method: 'GET',
    path: '/top-rated-dishes',
    access: 'public',
    rateLimit: { max: 60, windowSeconds: 60 }, // per caller IP
    handle: (ctx) => handle(ctx, getClient()),
  };
}

async function handle(ctx: RouteContext, admin: any): Promise<RouteResult> {
  const q = parseTopRatedQuery(ctx.query);
  if (!q) throw new HttpError(400, 'Invalid request.');

  const key = `${q.limit}:${q.minReviews}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return { status: 200, body: { ok: true, dishes: hit.dishes } };
  }

  const { data, error } = await admin.rpc('get_top_rated_dishes', {
    p_min_average: MIN_AVERAGE,
    p_min_reviews: q.minReviews,
    p_limit: q.limit,
  });
  if (error) {
    console.error(`top-rated-dishes ${ctx.requestId}: database error ${String(error.code || '')}: ${String(error.message || '').slice(0, 200)}`);
    throw new HttpError(500, 'Popular dishes could not be loaded. Please try again.');
  }
  const dishes = pickTopDishes(data);
  if (!dishes) {
    console.error(`top-rated-dishes ${ctx.requestId}: the database function returned an unexpected answer`);
    throw new HttpError(500, 'Popular dishes could not be loaded. Please try again.');
  }

  if (cache.size >= CACHE_MAX_KEYS) cache.clear();
  cache.set(key, { at: Date.now(), dishes });
  return { status: 200, body: { ok: true, dishes } };
}
