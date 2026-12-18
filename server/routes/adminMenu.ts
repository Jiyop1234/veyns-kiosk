// Gateway routes: Menu Manager writes to the menu rows (Step 6H-2). Staff (employee or admin), the same level the old browser rule had.
// The gateway already did: token check, STAFF role check, rate limit, body size and JSON check, timeout, safe errors.
// These routes only check the shape of the input and call the service-only database functions from 6H-1A.
// The user id comes from the verified token, NEVER from the request body. The database holds the final rules
// (price, discount, name, category, option groups). Photos (storage bucket menu-images) are NOT handled here (planned as 6H-S).
//
// POST /api/admin-menu-item-save          body: create, id? (edit), name, category, description?, price, discountPercent?, isAvailable?, bestSeller?,
//                                               imageUrl?, optionGroups?, isExtra?, offerInPopup?              -> 201 new / 200 edit { ok, id }
// POST /api/admin-menu-item-availability  body: ids (1 to 200), available                                      -> 200 { ok, changed }
// POST /api/admin-menu-item-delete        body: id                                                             -> 200 { ok }
// POST /api/admin-menu-category-save      body: id? (null = new), name                                         -> 201 new / 200 rename { ok, id }  (Step M-CAT-1)
// POST /api/admin-menu-category-delete    body: id                                                             -> 200 { ok }
// POST /api/admin-menu-category-move      body: id, direction ('up' | 'down')                                  -> 200 { ok }
import { HttpError } from '../gateway/errors.js';
import type { RouteContext, RouteDef, RouteResult } from '../gateway/types.js';

const MAX_ID = 120;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_GROUPS_JSON = 60000; // characters of option-group JSON

export function adminMenuRoutes(getClient: () => any): RouteDef[] {
  const common = {
    method: 'POST' as const,
    access: 'staff' as const,
    timeoutMs: 9000,
    maxBodyBytes: 100000,
    rateLimit: { max: 60, windowSeconds: 60 },
  };
  return [
    { ...common, path: '/admin-menu-item-save', handle: (ctx) => saveItem(ctx, getClient()) },
    { ...common, path: '/admin-menu-item-availability', handle: (ctx) => setAvailability(ctx, getClient()) },
    { ...common, path: '/admin-menu-item-delete', handle: (ctx) => deleteItem(ctx, getClient()) },
    { ...common, path: '/admin-menu-category-save', handle: (ctx) => saveCategory(ctx, getClient()) },
    { ...common, path: '/admin-menu-category-delete', handle: (ctx) => deleteCategory(ctx, getClient()) },
    { ...common, path: '/admin-menu-category-move', handle: (ctx) => moveCategory(ctx, getClient()) },
  ];
}

function bad(message: string, code: string): never {
  throw new HttpError(400, message, code);
}

function readId(value: unknown, message: string, code: string): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v || v.length > MAX_ID) bad(message, code);
  return v;
}

function readUuid(value: unknown, message: string, code: string): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!UUID_RE.test(v)) bad(message, code);
  return v;
}

function readNumber(value: unknown, min: number, max: number, message: string, code: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) bad(message, code);
  return value as number;
}

function readBool(value: unknown, fallback: boolean, message: string, code: string): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'boolean') bad(message, code);
  return value as boolean;
}

function readText(value: unknown, max: number, message: string, code: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max) bad(message, code);
  return (value as string).trim();
}

// A picture link is empty (keep / none), one of OUR links or another https link, or a bundled picture path starting with "/".
function readImageUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 600 || !/^(https:\/\/|\/)/.test(value) || /\s/.test(value)) {
    bad('The photo link is not valid.', 'invalid_image');
  }
  return value as string;
}

function readGroups(value: unknown): any[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 25) bad('Option groups must be a list of up to 25 groups.', 'invalid_option_groups');
  let size = 0;
  try { size = JSON.stringify(value).length; } catch { bad('Option groups are not valid.', 'invalid_option_groups'); }
  if (size > MAX_GROUPS_JSON) bad('The option groups are too large.', 'invalid_option_groups');
  return value as any[];
}

// Turns a database refusal into a safe answer. The functions and the option-group rule raise short readable messages (passed on);
// raw database wording and anything unexpected is not shown.
function fail(error: any, what: string, isDelete = false): never {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  if (code === '28000') throw new HttpError(401, 'Please sign in again.', 'not_signed_in');
  if (code === '42501' || /unauthori[sz]ed|permission denied/i.test(msg)) {
    console.error('admin-menu: refused by the database:', code, msg);
    throw new HttpError(403, 'Only staff can change the menu.', 'forbidden');
  }
  if (code === 'P0002') throw new HttpError(404, msg.slice(0, 200) || 'This menu item no longer exists.', 'item_not_found');
  if (code === 'P0001' && /^MENU_OPTION_CONFIG_ERROR:/.test(msg)) {
    throw new HttpError(400, ('The add-on setup is not valid: ' + msg.replace(/^MENU_OPTION_CONFIG_ERROR:\s*/, '')).slice(0, 300), 'invalid_option_groups');
  }
  if (code === '23503' && isDelete) {
    throw new HttpError(409, 'This item is still used by other records (for example a recipe), so it cannot be deleted. Hide it instead.', 'item_in_use');
  }
  if (['22023', '23505'].includes(code) && msg && !/^duplicate key|violates/i.test(msg)) {
    throw new HttpError(code === '23505' ? 409 : 400, msg.slice(0, 300), code === '23505' ? 'item_exists' : 'item_rejected');
  }
  if (['P0001', '22023', '22P02', '22003', '23514', '23502', '23503', '23505'].includes(code)) {
    console.error('admin-menu: rejected:', code, msg);
    throw new HttpError(400, 'The values were not accepted. Check the price (0 to 100,000), discount (0 to 100%) and name, then try again.', 'item_rejected');
  }
  console.error('admin-menu: database error:', code, msg);
  throw new HttpError(500, `${what} Nothing was changed. Please try again.`, 'menu_failed');
}

async function saveItem(ctx: RouteContext, db: any): Promise<RouteResult> {
  const b = ctx.body;
  if (typeof b.create !== 'boolean') bad('Say whether this is a new item or an edit.', 'invalid_create');
  const create = b.create as boolean;
  const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 120) bad('The item name must be 1 to 120 characters.', 'invalid_name');
  const category = typeof b.category === 'string' ? b.category.trim() : '';
  if (!category || category.length > 60) bad('Choose a category.', 'invalid_category');
  const isExtra = readBool(b.isExtra, false, 'Say whether this is an extra.', 'invalid_extra');
  const args = {
    p_uid: ctx.identity!.userId,
    p_id: create ? null : readId(b.id, 'Choose the menu item to edit.', 'invalid_id'),
    p_create: create,
    p_name: name,
    p_category: category,
    p_description: readText(b.description, 1000, 'The description can be up to 1000 characters.', 'invalid_description'),
    p_price: readNumber(b.price, 0, 100000, 'The price must be from 0 to 100,000.', 'invalid_price'),
    p_discount_percent: b.discountPercent === undefined || b.discountPercent === null ? 0 : readNumber(b.discountPercent, 0, 100, 'The discount must be from 0 to 100%.', 'invalid_discount'),
    p_is_available: readBool(b.isAvailable, true, 'Available must be on or off.', 'invalid_available'),
    p_best_seller: readBool(b.bestSeller, false, 'Best seller must be on or off.', 'invalid_best_seller'),
    p_image_url: readImageUrl(b.imageUrl),
    p_option_groups: readGroups(b.optionGroups),
    p_is_extra: isExtra,
    p_offer_in_popup: readBool(b.offerInPopup, false, 'The popup option must be on or off.', 'invalid_popup'),
  };
  const { data, error } = await db.rpc('admin_menu_item_save_for', args);
  if (error) fail(error, 'The menu item could not be saved.');
  return { status: create ? 201 : 200, body: { ok: true, id: data } };
}

async function setAvailability(ctx: RouteContext, db: any): Promise<RouteResult> {
  const raw = ctx.body.ids;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 200) bad('Choose 1 to 200 menu items.', 'invalid_ids');
  const ids = (raw as unknown[]).map((v) => readId(v, 'A menu item id is not valid.', 'invalid_ids'));
  if (typeof ctx.body.available !== 'boolean') bad('Say whether to show or hide the items.', 'invalid_available');
  const { data, error } = await db.rpc('admin_menu_item_set_available_for', { p_uid: ctx.identity!.userId, p_ids: ids, p_available: ctx.body.available });
  if (error) fail(error, 'The menu could not be updated.');
  const changed = Number(data) || 0;
  if (changed === 0) throw new HttpError(404, 'These menu items no longer exist.', 'item_not_found');
  return { status: 200, body: { ok: true, changed } };
}

async function deleteItem(ctx: RouteContext, db: any): Promise<RouteResult> {
  const id = readId(ctx.body.id, 'Choose the menu item to delete.', 'invalid_id');
  const { error } = await db.rpc('admin_menu_item_delete_for', { p_uid: ctx.identity!.userId, p_id: id });
  if (error) fail(error, 'The menu item could not be deleted.', true);
  return { status: 200, body: { ok: true } };
}

// Step M-CAT-1: menu categories. The database functions hold the rules (name length, duplicate names, built-in names, "still used by items").
async function saveCategory(ctx: RouteContext, db: any): Promise<RouteResult> {
  const b = ctx.body;
  const isNew = b.id === undefined || b.id === null;
  const id = isNew ? null : readUuid(b.id, 'Choose a valid category.', 'invalid_id');
  const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 30) bad('Type the category name (up to 30 characters).', 'invalid_name');
  const { data, error } = await db.rpc('admin_menu_category_save_for', { p_uid: ctx.identity!.userId, p_id: id, p_name: name });
  if (error) fail(error, 'The category could not be saved.');
  return { status: isNew ? 201 : 200, body: { ok: true, id: data } };
}

async function deleteCategory(ctx: RouteContext, db: any): Promise<RouteResult> {
  const id = readUuid(ctx.body.id, 'Choose a valid category.', 'invalid_id');
  const { error } = await db.rpc('admin_menu_category_delete_for', { p_uid: ctx.identity!.userId, p_id: id });
  if (error) fail(error, 'The category could not be deleted.');
  return { status: 200, body: { ok: true } };
}

async function moveCategory(ctx: RouteContext, db: any): Promise<RouteResult> {
  const id = readUuid(ctx.body.id, 'Choose a valid category.', 'invalid_id');
  const direction = ctx.body.direction;
  if (direction !== 'up' && direction !== 'down') bad('Choose up or down.', 'invalid_direction');
  const { error } = await db.rpc('admin_menu_category_move_for', { p_uid: ctx.identity!.userId, p_id: id, p_direction: direction });
  if (error) fail(error, 'The category order could not be changed.');
  return { status: 200, body: { ok: true } };
}
