// Gateway route: a signed-in customer hearts or un-hearts a dish (Step 19, gate B3b).
//   POST /api/favorite   body: { menuItemId, favorite: true | false }   -> public.favorite_set_for
// The gateway already did: token check, "signed in with a profile" check, global rate limit, body size and JSON check,
// timeout, safe errors. This route does two things only:
//   1. validate the body to the two fields the database function reads (anything else is dropped);
//   2. call the service-only database function (made in B2) with the SERVICE key. The customer id comes from the
//      verified token (ctx.identity.userId), never from the body.
// The rules (max 100 favorites, suspended accounts refused, unknown dish refused, double taps harmless) stay inside
// the database function. The browser READS its own favorites straight from the favorites table (row rule: own rows only);
// it never writes to it.
// Answer: { ok: true, favorite: true | false, count: <how many favorites the customer has now> }.
// Server environment: SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY (used by server/db/client.ts).
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult, ValidationResult } from '../gateway/types.js';

const bad = (msg: string): ValidationResult => ({ ok: false, error: msg });

export function validateFavorite(body: Record<string, unknown>): ValidationResult {
  const id = body.menuItemId;
  if (typeof id !== 'string' || id.trim().length === 0 || id.length > 100) return bad('Invalid dish.');
  if (typeof body.favorite !== 'boolean') return bad('Invalid request.');
  return { ok: true, value: { menuItemId: id, favorite: body.favorite } };
}

// Keep only the two fields the screen needs.
export function pickFavoriteResult(data: unknown): { favorite: boolean; count: number } | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (typeof d.favorite !== 'boolean' || typeof d.count !== 'number') return null;
  return { favorite: d.favorite, count: d.count };
}

export function favoriteRoute(getClient: () => any): RouteDef {
  return {
    method: 'POST',
    path: '/favorite',
    access: 'customer',                          // any signed-in user with a profile
    timeoutMs: 9000,
    maxBodyBytes: 1_000,
    rateLimit: { max: 30, windowSeconds: 60 },   // per caller IP (a heart is a quick tap)
    validate: validateFavorite,
    handle: (ctx) => handle(ctx, getClient()),
  };
}

async function handle(ctx: RouteContext, admin: any): Promise<RouteResult> {
  const caller = ctx.identity!; // 'customer' route: the gateway guarantees a verified identity
  const b = ctx.body as Record<string, any>;

  const { data, error } = await admin.rpc('favorite_set_for', {
    p_uid: caller.userId,
    p_menu_item_id: b.menuItemId,
    p_favorite: b.favorite,
  });
  if (error) {
    const code = String(error.code || '');
    const msg = String(error.message || '');
    // The database function raises its customer messages with these codes (see STEP-19-B2).
    if (code === '28000') throw new HttpError(401, 'Sign in required.');
    if (code === '42501') throw new HttpError(403, msg.slice(0, 300) || 'This account cannot save favorites.');
    if (code === 'P0002') throw new HttpError(404, msg.slice(0, 300) || 'This dish is no longer on the menu.');
    if (code === '22023') throw new HttpError(400, msg.slice(0, 300) || 'The favorite could not be saved.');
    // anything else: log a short line (no ids, no body) and give a safe answer
    console.error(`favorite ${ctx.requestId}: database error ${code}: ${msg.slice(0, 200)}`);
    throw new HttpError(500, 'Your favorite could not be saved. Please try again.');
  }
  const result = pickFavoriteResult(data);
  if (!result) {
    console.error(`favorite ${ctx.requestId}: the database function returned an unexpected answer`);
    throw new HttpError(500, 'Your favorite could not be saved. Please try again.');
  }
  return { status: 200, body: { ok: true, ...result } };
}
