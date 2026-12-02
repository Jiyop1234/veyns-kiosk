// Gateway routes: Vouchers (promos) writes (Step 6E-2). Staff (employee or admin).
// The gateway already did: token check, STAFF role check, rate limit, body size and JSON check, timeout, safe errors.
// These routes only check the shape of the input and call the service-only database functions from 6E-1A
// (admin_promo_*_for). The user id comes from the verified token, NEVER from the request body.
// The database stays the source of truth for the rules (code format, discount limits, dates, usage limits).
//
// POST /api/admin-promo-save         body: code, create, type, discountValue, targetType, visibility, usageLimit?, perPersonLimit?,
//                                          name?, description?, minPurchase?, expiresAt?, startDate?, expiryDurationMs?   -> 201 new / 200 edit { ok, id }
// POST /api/admin-promo-set-enabled  body: code, enabled                                                               -> 200 { ok }
// POST /api/admin-promo-delete       body: code                                                                        -> 200 { ok }
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const TYPES = ['percentage', 'peso'];
const TARGETS = ['subtotal', 'delivery'];
const VISIBILITIES = ['public', 'hidden'];
const MAX_CODE = 60;

export function adminPromoRoutes(getClient: () => any): RouteDef[] {
  const common = {
    method: 'POST' as const,
    access: 'staff' as const, // vouchers are staff level (the old browser write rule was staff level too)
    timeoutMs: 9000,
    maxBodyBytes: 10000,
    rateLimit: { max: 60, windowSeconds: 60 },
  };
  return [
    { ...common, path: '/admin-promo-save', handle: (ctx) => savePromo(ctx, getClient()) },
    { ...common, path: '/admin-promo-set-enabled', handle: (ctx) => setEnabled(ctx, getClient()) },
    { ...common, path: '/admin-promo-delete', handle: (ctx) => deletePromo(ctx, getClient()) },
  ];
}

function bad(message: string, code: string): never {
  throw new HttpError(400, message, code);
}

function readCode(value: unknown): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v || v.length > MAX_CODE) bad('Enter the voucher code.', 'invalid_code');
  return v;
}

function readChoice(value: unknown, allowed: string[], message: string, code: string): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!allowed.includes(v)) bad(message, code);
  return v;
}

function readNumber(value: unknown, min: number, max: number, message: string, code: string, minExclusive = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value > max || (minExclusive ? value <= min : value < min)) bad(message, code);
  return value as number;
}

// null / missing -> null; otherwise a whole number from min to max.
function readOptionalInt(value: unknown, min: number, max: number, message: string, code: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) bad(message, code);
  return value as number;
}

// null / missing / empty -> null; otherwise a valid date written as text, sent on as an ISO string.
function readOptionalDate(value: unknown, message: string, code: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const raw = typeof value === 'string' ? value.trim() : '';
  const ms = raw.length > 0 && raw.length <= 40 ? Date.parse(raw) : NaN;
  if (Number.isNaN(ms)) bad(message, code);
  return new Date(ms).toISOString();
}

function readOptionalText(value: unknown, max: number, message: string, code: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > max) bad(message, code);
  return (value as string).trim().replace(/\s+/g, ' ') || null;
}

// Turns a database refusal into a safe answer. The promo functions raise their own readable messages for rule
// problems (those are passed on, shortened); raw database wording and anything unexpected is not shown.
function fail(error: any): never {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  if (code === '28000') throw new HttpError(401, 'Please sign in again.', 'not_signed_in');
  if (code === '42501' || /unauthori[sz]ed|permission denied/i.test(msg)) {
    console.error('admin-promo: refused by the database:', code, msg);
    throw new HttpError(403, 'Only staff can change vouchers.', 'forbidden');
  }
  if (code === 'P0002') throw new HttpError(404, msg.slice(0, 200) || 'This voucher no longer exists.', 'promo_not_found');
  if (['22023', '23505'].includes(code) && !/^duplicate key|violates/i.test(msg)) {
    throw new HttpError(400, msg.slice(0, 300) || 'The voucher was not accepted.', 'promo_rejected');
  }
  if (['P0001', '22023', '22P02', '22003', '23514', '23502', '23503', '23505'].includes(code)) {
    console.error('admin-promo: rejected:', code, msg);
    throw new HttpError(400, 'The values were not accepted. Please check them and try again.', 'promo_rejected');
  }
  console.error('admin-promo: database error:', code, msg);
  throw new HttpError(500, 'The voucher could not be saved. Nothing was changed. Please try again.', 'promo_failed');
}

async function savePromo(ctx: RouteContext, db: any): Promise<RouteResult> {
  const b = ctx.body;
  const create = b.create;
  if (typeof create !== 'boolean') bad('Say whether this is a new voucher or an edit.', 'invalid_create');
  const args = {
    p_uid: ctx.identity!.userId,
    p_code: readCode(b.code),
    p_create: create,
    p_type: readChoice(b.type, TYPES, 'Choose the discount type (percentage or peso).', 'invalid_type'),
    p_discount_value: readNumber(b.discountValue, 0, 1_000_000, 'Discount value must be greater than zero.', 'invalid_discount', true),
    p_target_type: readChoice(b.targetType, TARGETS, 'Choose where the discount applies (food or delivery).', 'invalid_target'),
    p_visibility: readChoice(b.visibility, VISIBILITIES, 'Choose the visibility (public or hidden).', 'invalid_visibility'),
    p_usage_limit: readOptionalInt(b.usageLimit, 1, 1_000_000, 'Maximum redemptions must be a whole number of 1 or more.', 'invalid_usage_limit'),
    p_per_person_limit: readOptionalInt(b.perPersonLimit, 1, 1000, 'Uses per account must be a whole number of 1 or more.', 'invalid_per_person_limit'),
    p_name: readOptionalText(b.name, 80, 'The promotion name can be up to 80 characters.', 'invalid_name'),
    p_description: readOptionalText(b.description, 300, 'The description can be up to 300 characters.', 'invalid_description'),
    p_min_purchase: b.minPurchase === undefined || b.minPurchase === null ? 0 : readNumber(b.minPurchase, 0, 1_000_000, 'Minimum purchase must be zero or more.', 'invalid_min_purchase'),
    p_expires_at: readOptionalDate(b.expiresAt, 'The expiration date/time is not valid.', 'invalid_expires_at'),
    p_start_date: readOptionalDate(b.startDate, 'The start date/time is not valid.', 'invalid_start_date'),
    p_expiry_duration_ms: readOptionalInt(b.expiryDurationMs, 0, 31_536_000_000, 'The expiry time is not valid.', 'invalid_expiry_duration'),
  };
  const { data, error } = await db.rpc('admin_promo_save_for', args);
  if (error) fail(error);
  return { status: create ? 201 : 200, body: { ok: true, id: data } };
}

async function setEnabled(ctx: RouteContext, db: any): Promise<RouteResult> {
  const code = readCode(ctx.body.code);
  if (typeof ctx.body.enabled !== 'boolean') bad('Say whether to turn the voucher on or off.', 'invalid_enabled');
  const { error } = await db.rpc('admin_promo_set_enabled_for', { p_uid: ctx.identity!.userId, p_code: code, p_enabled: ctx.body.enabled });
  if (error) fail(error);
  return { status: 200, body: { ok: true } };
}

async function deletePromo(ctx: RouteContext, db: any): Promise<RouteResult> {
  const code = readCode(ctx.body.code);
  const { error } = await db.rpc('admin_promo_delete_for', { p_uid: ctx.identity!.userId, p_code: code });
  if (error) fail(error);
  return { status: 200, body: { ok: true } };
}
