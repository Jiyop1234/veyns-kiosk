// Gateway routes: Users screen writes (Step 6G-2). Staff (employee or admin).
// The gateway already did: token check, STAFF role check, rate limit, body size and JSON check, timeout, safe errors.
// These routes only check the shape of the input and call the service-only database functions from 6G-1A.
// The user id comes from the verified token, NEVER from the request body. The loyalty rules (and the staff check) stay in the database.
//
// POST /api/admin-customer-rename       body: profileId, name                 -> 200 { ok }
// POST /api/admin-loyalty-adjust-stamps body: userId, delta, reason?          -> 200 { ok, result }  (result = the database's { success, ... })
// POST /api/admin-loyalty-remove-stamp  body: userId, newCum, reason?         -> 200 { ok, result }
// POST /api/admin-loyalty-set-state     body: userId, action, reason          -> 200 { ok, result }
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIONS = ['CLEAR', 'PLATINUM', 'DIAMOND', 'B1', 'B2', 'B3', 'B4'];

export function adminUsersRoutes(getClient: () => any): RouteDef[] {
  const common = {
    method: 'POST' as const,
    access: 'staff' as const,
    timeoutMs: 9000,
    maxBodyBytes: 4000,
    rateLimit: { max: 60, windowSeconds: 60 },
  };
  return [
    { ...common, path: '/admin-customer-rename', handle: (ctx) => rename(ctx, getClient()) },
    { ...common, path: '/admin-loyalty-adjust-stamps', handle: (ctx) => adjustStamps(ctx, getClient()) },
    { ...common, path: '/admin-loyalty-remove-stamp', handle: (ctx) => removeStamp(ctx, getClient()) },
    { ...common, path: '/admin-loyalty-set-state', handle: (ctx) => setState(ctx, getClient()) },
  ];
}

function bad(message: string, code: string): never {
  throw new HttpError(400, message, code);
}

function readUuid(value: unknown, message: string, code: string): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!UUID_RE.test(v)) bad(message, code);
  return v;
}

function readInt(value: unknown, min: number, max: number, message: string, code: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) bad(message, code);
  return value as number;
}

// missing / null / empty -> null; otherwise trimmed text up to `max` characters.
function readOptionalReason(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > max) bad(`The reason can be up to ${max} characters.`, 'invalid_reason');
  return (value as string).trim().replace(/\s+/g, ' ') || null;
}

// Turns a database refusal into a safe answer. Raw database wording and anything unexpected is not shown.
// `ownMessages`: the nickname function and its nickname rule raise short readable messages; those are passed on.
function fail(error: any, what: string, ownMessages = false): never {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  if (code === '28000') throw new HttpError(401, 'Please sign in again.', 'not_signed_in');
  if (code === '42501' || /unauthori[sz]ed|permission denied/i.test(msg)) {
    if (code === '42501' && ownMessages && /administrator/i.test(msg)) throw new HttpError(403, msg.slice(0, 200), 'forbidden');
    console.error('admin-users: refused by the database:', code, msg);
    throw new HttpError(403, 'Only staff can do this.', 'forbidden');
  }
  if (code === 'P0002') throw new HttpError(404, msg.slice(0, 200) || 'This customer account no longer exists.', 'not_found');
  if (ownMessages && ['22023', 'P0001', '23505'].includes(code) && msg && !/^duplicate key|violates/i.test(msg)) {
    throw new HttpError(400, msg.slice(0, 200), 'rejected');
  }
  if (['P0001', '22023', '22P02', '22003', '23514', '23502', '23503', '23505'].includes(code)) {
    console.error('admin-users: rejected:', code, msg);
    throw new HttpError(400, 'The values were not accepted. Please check them and try again.', 'rejected');
  }
  console.error('admin-users: database error:', code, msg);
  throw new HttpError(500, `${what} Nothing was changed. Please try again.`, 'users_failed');
}

async function rename(ctx: RouteContext, db: any): Promise<RouteResult> {
  const profileId = readUuid(ctx.body.profileId, 'Choose a customer account.', 'invalid_profile');
  const name = typeof ctx.body.name === 'string' ? ctx.body.name.trim().replace(/\s+/g, ' ') : '';
  if (!name) bad('Nickname cannot be blank.', 'invalid_name');
  if (name.length > 80) bad('The nickname can be up to 80 characters.', 'invalid_name');
  const { error } = await db.rpc('admin_customer_rename_for', { p_uid: ctx.identity!.userId, p_profile_id: profileId, p_name: name });
  if (error) fail(error, 'The nickname could not be saved.', true);
  return { status: 200, body: { ok: true } };
}

async function adjustStamps(ctx: RouteContext, db: any): Promise<RouteResult> {
  const userId = readUuid(ctx.body.userId, 'Choose a customer account.', 'invalid_user');
  const delta = readInt(ctx.body.delta, -35, 35, 'The stamp amount must be a whole number from -35 to 35.', 'invalid_delta');
  if (delta === 0) bad('Enter a non-zero stamp amount.', 'invalid_delta');
  const reason = readOptionalReason(ctx.body.reason, 200);
  const { data, error } = await db.rpc('admin_adjust_stamps_for', { p_uid: ctx.identity!.userId, p_user_id: userId, p_delta: delta, p_reason: reason });
  if (error) fail(error, 'The stamps could not be changed.');
  return { status: 200, body: { ok: true, result: data } };
}

async function removeStamp(ctx: RouteContext, db: any): Promise<RouteResult> {
  const userId = readUuid(ctx.body.userId, 'Choose a customer account.', 'invalid_user');
  const newCum = readInt(ctx.body.newCum, 1, 35, 'The new stamp total must be a whole number from 1 to 35.', 'invalid_new_total');
  const reason = readOptionalReason(ctx.body.reason, 200);
  const { data, error } = await db.rpc('admin_remove_stamp_to_for', { p_uid: ctx.identity!.userId, p_user_id: userId, p_new_cum: newCum, p_reason: reason });
  if (error) fail(error, 'The stamp could not be removed.');
  return { status: 200, body: { ok: true, result: data } };
}

async function setState(ctx: RouteContext, db: any): Promise<RouteResult> {
  const userId = readUuid(ctx.body.userId, 'Choose a customer account.', 'invalid_user');
  const action = typeof ctx.body.action === 'string' ? ctx.body.action.trim() : '';
  if (!ACTIONS.includes(action)) bad('Choose a valid tier or milestone block.', 'invalid_action');
  const reason = readOptionalReason(ctx.body.reason, 200);
  if (!reason) bad('A reason is required for every tier / block change.', 'invalid_reason');
  const { data, error } = await db.rpc('admin_set_loyalty_state_for', { p_uid: ctx.identity!.userId, p_user_id: userId, p_action: action, p_reason: reason });
  if (error) fail(error, 'The change could not be saved.');
  return { status: 200, body: { ok: true, result: data } };
}
