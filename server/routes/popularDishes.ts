// Gateway route: the Popular dishes list (Step 19, gate B3a; B4a adds the "rated" mode).
//   GET /api/popular-dishes?days=30&limit=8             (both optional)  -> public.get_popular_dishes(p_days, p_limit)   "most ordered"
//   GET /api/popular-dishes?mode=rated&limit=4          (limit optional) -> public.get_popular_rated_dishes(...)         "rated 4 stars and above"
// Without mode the answer is exactly what it was before (most ordered). mode can only be "ordered" or "rated"; anything else is refused.
// Open to everyone (the menu is public). The gateway already did: global rate limit, timeout, safe errors.
// This route does three things only:
//   1. read and check the optional numbers (days 1 to 365, limit 1 to 20; anything else is refused) and the optional mode;
//   2. call the database function with the SERVICE key (it returns totals only, never who ordered or who wrote a review);
//   3. keep the answer in memory for 60 seconds, so a busy page does not hit the database on every view
//      (the Supabase quota is tight). A new order or review shows up in the list within about a minute.
// Answers, best first (an empty list is a normal answer):
//   ordered: { ok: true, dishes: [{ id, name, bowls, orders }] }
//   rated:   { ok: true, dishes: [{ id, name, average, reviews }] }
// The "rated" rule is set HERE (MIN_AVERAGE and MIN_REVIEWS below): raise MIN_REVIEWS to 3 so one lucky review cannot decide.
// "rated" ignores days (a rating does not expire).
// Server environment: SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY (used by server/db/client.ts).
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const DEFAULT_DAYS = 30;
const DEFAULT_LIMIT = 8;
const CACHE_MS = 60_000;
const CACHE_MAX_KEYS = 50;
const MIN_AVERAGE = 4;   // "rated" mode: a dish needs this average rating or higher
const MIN_REVIEWS = 1;   // "rated" mode: ...from at least this many published reviews

interface Dish {
  id: string;
  name: string;
  bowls: number;
  orders: number;
}

interface RatedDish {
  id: string;
  name: string;
  average: number;
  reviews: number;
}

type Mode = 'ordered' | 'rated';

const cache = new Map<string, { at: number; dishes: Dish[] | RatedDish[] }>();

// Whole numbers only, inside the allowed range. Missing = default. Returns null when the value is not acceptable.
function wholeNumber(raw: string | undefined, fallback: number, min: number, max: number): number | null {
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d{1,4}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

export function parsePopularQuery(query: Record<string, string>): { days: number; limit: number } | null {
  const days = wholeNumber(query.days, DEFAULT_DAYS, 1, 365);
  const limit = wholeNumber(query.limit, DEFAULT_LIMIT, 1, 20);
  if (days === null || limit === null) return null;
  return { days, limit };
}

// Missing = "ordered" (the old behaviour). Only the two known words are accepted.
export function parsePopularMode(raw: string | undefined): Mode | null {
  if (raw === undefined || raw === '') return 'ordered';
  return raw === 'ordered' || raw === 'rated' ? raw : null;
}

// Keep only the four fields the screen shows.
export function pickDishes(data: unknown): Dish[] | null {
  if (!Array.isArray(data)) return null;
  const out: Dish[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') return null;
    const r = row as Record<string, unknown>;
    if (typeof r.item_id !== 'string' || typeof r.item_name !== 'string') return null;
    out.push({
      id: r.item_id.slice(0, 100),
      name: r.item_name.slice(0, 200),
      bowls: Number(r.bowls) || 0,
      orders: Number(r.orders_count) || 0,
    });
  }
  return out;
}

// Same idea for the rated list: id, name, average (0 to 5) and number of reviews.
export function pickRatedDishes(data: unknown): RatedDish[] | null {
  if (!Array.isArray(data)) return null;
  const out: RatedDish[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') return null;
    const r = row as Record<string, unknown>;
    if (typeof r.item_id !== 'string' || typeof r.item_name !== 'string') return null;
    const average = Number(r.average);
    if (!Number.isFinite(average) || average < 0 || average > 5) return null;
    out.push({
      id: r.item_id.slice(0, 100),
      name: r.item_name.slice(0, 200),
      average,
      reviews: Number(r.reviews) || 0,
    });
  }
  return out;
}

export function popularDishesRoute(getClient: () => any): RouteDef {
  return {
    method: 'GET',
    path: '/popular-dishes',
    access: 'public',
    rateLimit: { max: 60, windowSeconds: 60 }, // per caller IP
    handle: (ctx) => handle(ctx, getClient()),
  };
}

async function handle(ctx: RouteContext, admin: any): Promise<RouteResult> {
  const q = parsePopularQuery(ctx.query);
  const mode = parsePopularMode(ctx.query.mode);
  if (!q || !mode) throw new HttpError(400, 'Invalid request.');

  const key = mode === 'rated' ? `rated:${q.limit}` : `${q.days}:${q.limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return { status: 200, body: { ok: true, dishes: hit.dishes } };
  }

  const { data, error } = mode === 'rated'
    ? await admin.rpc('get_popular_rated_dishes', { p_min_avg: MIN_AVERAGE, p_min_reviews: MIN_REVIEWS, p_limit: q.limit })
    : await admin.rpc('get_popular_dishes', { p_days: q.days, p_limit: q.limit });
  if (error) {
    console.error(`popular-dishes ${ctx.requestId}: database error ${String(error.code || '')}: ${String(error.message || '').slice(0, 200)}`);
    throw new HttpError(500, 'Popular dishes could not be loaded. Please try again.');
  }
  const dishes = mode === 'rated' ? pickRatedDishes(data) : pickDishes(data);
  if (!dishes) {
    console.error(`popular-dishes ${ctx.requestId}: the database function returned an unexpected answer`);
    throw new HttpError(500, 'Popular dishes could not be loaded. Please try again.');
  }

  if (cache.size >= CACHE_MAX_KEYS) cache.clear();
  cache.set(key, { at: Date.now(), dishes });
  return { status: 200, body: { ok: true, dishes } };
}
