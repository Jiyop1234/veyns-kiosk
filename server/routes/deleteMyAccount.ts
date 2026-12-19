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
// Step 19 A4: the database function also returns the storage paths of the customer's feedback photos (it deletes only the photo ROWS). Right after the data cleanup, this route removes those FILES from the private bucket feedback-images with the service key.
//   It is best effort: a failed file delete is only logged and never stops the account deletion; files left behind are the "orphans" that the dashboard's clean-up button already finds (feedback_orphan_images).
// Server environment: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (used by server/db/client.ts).
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult, ValidationResult } from '../gateway/types.js';

const bad = (msg: string): ValidationResult => ({ ok: false, error: msg });

// Step 19 A4: where the feedback photo files live, and what a valid file name looks like (the same shape the upload rule in the database allows).
const PHOTO_BUCKET = 'feedback-images';
const PHOTO_PATH = /^posts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const MAX_PHOTO_FILES = 200;   // safety cap for one deletion
const PHOTO_CHUNK = 100;       // files removed per storage call

// The paths the database function returned, checked one by one: only strings of the exact allowed shape, no duplicates, at most MAX_PHOTO_FILES.
export function pickPhotoPaths(data: unknown): string[] {
  const raw = data && typeof data === 'object' ? (data as Record<string, unknown>).feedback_photo_paths : null;
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const p of raw) {
    if (typeof p === 'string' && PHOTO_PATH.test(p) && !out.includes(p)) out.push(p);
    if (out.length >= MAX_PHOTO_FILES) break;
  }
  return out;
}

// Removes the files. Never throws: the account deletion must not fail because of a photo file.
async function removePhotoFiles(admin: any, paths: string[], requestId: string): Promise<void> {
  for (let i = 0; i < paths.length; i += PHOTO_CHUNK) {
    try {
      const { error } = await admin.storage.from(PHOTO_BUCKET).remove(paths.slice(i, i + PHOTO_CHUNK));
      if (error) console.error(`delete-my-account ${requestId}: photo file delete failed: ${String((error as any).message || '').slice(0, 200)}`);
    } catch (e: any) {
      console.error(`delete-my-account ${requestId}: photo file delete failed: ${String(e?.message || '').slice(0, 200)}`);
    }
  }
}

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
  const { data, error } = await admin.rpc('delete_my_account_for', { p_uid: caller.userId });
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

  // 1b. Step 19 A4: remove the customer's feedback photo FILES now. The database rows are already gone, so this is the only moment the paths are known.
  //     (If the login delete below fails, the customer cannot sign in again, so the files must not wait for a second try.)
  await removePhotoFiles(admin, pickPhotoPaths(data), ctx.requestId);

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
