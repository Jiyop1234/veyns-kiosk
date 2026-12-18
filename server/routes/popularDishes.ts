// Gateway route: the Popular dishes list (Step 19, gate B3a).
//   GET /api/popular-dishes?days=30&limit=8   (both optional)  -> public.get_popular_dishes(p_days, p_limit)
// Open to everyone (the menu is public). The gateway already did: global rate limit, timeout, safe errors.
// This route does three things only:
//   1. read and check the two optional numbers (days 1 to 365, limit 1 to 20; anything else is refused);
//   2. call the database function with the SERVICE key (it returns totals only, never who ordered);
//   3. keep the answer in memory for 60 seconds, so a busy menu page does not hit the database on every view
//      (the Supabase quota is tight). A new order shows up in the list within about a minute.
// Answer: { ok: true, dishes: [{ id, name, bowls, orders }] }, best first. An empty list is a normal answer.
// Server environment: SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY (used by server/db/client.ts).
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const DEFAULT_DAYS = 30;
const DEFAULT_LIMIT = 8;
const CACHE_MS = 60_000;
const CACHE_MAX_KEYS = 50;

interface Dish {
  id: string;
  name: string;
  bowls: number;
  orders: number;
}

const cache = new Map<string, { at: number; dishes: Dish[] }>();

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
  if (!q) throw new HttpError(400, 'Invalid request.');

  const key = `${q.days}:${q.limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return { status: 200, body: { ok: true, dishes: hit.dishes } };
  }

  const { data, error } = await admin.rpc('get_popular_dishes', { p_days: q.days, p_limit: q.limit });
  if (error) {
    console.error(`popular-dishes ${ctx.requestId}: database error ${String(error.code || '')}: ${String(error.message || '').slice(0, 200)}`);
    throw new HttpError(500, 'Popular dishes could not be loaded. Please try again.');
  }
  const dishes = pickDishes(data);
  if (!dishes) {
    console.error(`popular-dishes ${ctx.requestId}: the database function returned an unexpected answer`);
    throw new HttpError(500, 'Popular dishes could not be loaded. Please try again.');
  }

  if (cache.size >= CACHE_MAX_KEYS) cache.clear();
  cache.set(key, { at: Date.now(), dishes });
  return { status: 200, body: { ok: true, dishes } };
}
