// Gateway route: a signed-in customer deletes their OWN account (Step 30C).
// POST /api/delete-my-account, body: { confirm: "DELETE" }  ->  200 { ok: true }
// The gateway already did: token check, "signed in with a profile" check, rate limit, body size and JSON check, timeout, safe errors.
// This file does two things only:
//   1. check that the customer typed DELETE (the browser checks too; this is the server's own check);
//   2. call the service-only database function public.delete_my_account_for(p_uid) (written in Step 30B; it cleans the customer's data
//      and refuses staff accounts), and then delete the login itself with the service key.
// The account to delete comes from the verified token (ctx.identity.userId), NEVER from the body, so nobody can delete someone else.
// If the database function does not exist yet, nothing is deleted and the customer gets a safe message.
// Step 30G: the database function's two refusals (staff account, order still open) are shown as plain sentences instead of codes, and the login delete is tried twice before giving up.
// Server environment: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (used by server/db/client.ts).
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult, ValidationResult } from '../gateway/types.js';

const bad = (msg: string): ValidationResult => ({ ok: false, error: msg });

// What the customer reads when delete_my_account_for refuses on purpose (it raises these exact codes).
function friendlyRefusal(msg: string): string {
  if (msg.includes('staff_account_not_deletable')) return 'Staff accounts cannot be deleted from here.';
  if (msg.includes('active_orders')) return 'You still have an order in progress. Please wait until it is completed or cancelled, then try again.';
  return 'Your account could not be deleted.';
}

export function validateDeleteMyAccount(body: Record<string, unknown>): ValidationResult {
  if (body.confirm !== 'DELETE') return bad('Type DELETE to confirm.');
  return { ok: true, value: {} };
}

export function deleteMyAccountRoute(getClient: () => any): RouteDef {
  return {
    method: 'POST',
    path: '/delete-my-account',
    access: 'customer',                         // any signed-in user with a profile; the database function refuses staff accounts
    timeoutMs: 9000,                            // just under the Free plan limit of about 10 s
    maxBodyBytes: 1000,                         // the body is only { confirm: "DELETE" }
    rateLimit: { max: 5, windowSeconds: 600 },  // deleting is rare; keeps repeated tries small
    validate: validateDeleteMyAccount,
    handle: (ctx) => handle(ctx, getClient()),
  };
}

async function handle(ctx: RouteContext, admin: any): Promise<RouteResult> {
  const caller = ctx.identity!; // 'customer' route: the gateway guarantees a verified identity

  // 1. Clean the customer's data in the database (the function is safe to run again if a later step fails).
  const { error } = await admin.rpc('delete_my_account_for', { p_uid: caller.userId });
  if (error) {
    const code = String(error.code || '');
    const msg = String(error.message || '');
    // P0001 = a message the database function raised on purpose for the customer (for example: staff accounts cannot be deleted here).
    if (code === 'P0001') throw new HttpError(400, friendlyRefusal(msg), 'rejected');
    // 42883 / PGRST202 = the database function is not installed yet (Step 30B not run): nothing was deleted.
    if (code === '42883' || code === 'PGRST202') {
      console.error(`delete-my-account ${ctx.requestId}: delete_my_account_for is not installed`);
      throw new HttpError(503, 'Account deletion is not available yet. Nothing was deleted.', 'not_available');
    }
    console.error(`delete-my-account ${ctx.requestId}: database error ${code}: ${msg.slice(0, 200)}`);
    throw new HttpError(500, 'Your account could not be deleted. Nothing was changed. Please try again.', 'delete_failed');
  }

  // 2. Delete the login itself. A login that is already gone counts as done.
  //    Tried twice: once the data is cleaned the profile is gone, so the customer could not sign in to try again by hand.
  let authError: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await admin.auth.admin.deleteUser(caller.userId);
    authError = result.error;
    if (!authError || Number((authError as any).status || 0) === 404) break;
  }
  if (authError) {
    const status = Number((authError as any).status || 0);
    const text = String((authError as any).message || '');
    if (status !== 404 && !/not found/i.test(text)) {
      console.error(`delete-my-account ${ctx.requestId}: login delete failed: ${status} ${text.slice(0, 200)}`);
      throw new HttpError(500, 'Your data was removed but your login could not be. Please try again.', 'delete_failed');
    }
  }
  return { status: 200, body: { ok: true } };
}
