// Tests for the Menu Manager gateway routes (Step 6H-2).
// Run from the project root:  npx tsx --test server/tests/adminMenu.test.ts
// Fake database client and fake identity lookup: no network, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../gateway/gateway.js';
import { adminMenuRoutes } from '../routes/adminMenu.js';
import type { Identity } from '../gateway/types.js';

const TOKENS: Record<string, Identity> = {
  'customer-token': { userId: 'u-customer', role: 'regular' },
  'employee-token': { userId: 'u-employee', role: 'employee' },
  'admin-token': { userId: 'u-admin', role: 'admin' },
};
const resolveIdentity = async (token: string) => TOKENS[token] || null;

type Reply = { data: any; error: any };

function harness(rpc?: (fn: string, args: any) => Reply) {
  const calls: [string, any][] = [];
  const client = {
    rpc: async (fn: string, args: any) => {
      calls.push([fn, args]);
      if (rpc) return rpc(fn, args);
      return { data: fn === 'admin_menu_item_set_available_for' ? 2 : fn === 'admin_menu_item_save_for' ? 'pork_sisig' : null, error: null };
    },
  };
  const gateway = createGateway({ routes: adminMenuRoutes(() => client), resolveIdentity, log: () => {} });
  return { gateway, calls };
}

function post(g: (req: any, res: any) => Promise<void>, path: string, token: string | null, body: any, method = 'POST') {
  const headers: Record<string, string> = { 'x-forwarded-for': '1.1.1.1' };
  if (token) headers.authorization = 'Bearer ' + token;
  const req = { method, url: '/api/' + path, headers, body };
  const out: { status: number; body: any } = { status: 0, body: undefined };
  const res = { setHeader() {}, status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; } };
  return g(req, res).then(() => out);
}

const item = {
  create: true, name: '  Pork   Sisig ', category: 'Rice Bowls', description: ' Crispy ', price: 109, discountPercent: 10,
  isAvailable: true, bestSeller: false, imageUrl: 'https://x.supabase.co/storage/v1/object/public/menu-images/a.webp',
  optionGroups: [{ id: 'g1', name: 'Egg', type: 'single', options: [{ id: 'o1', name: 'Boiled', price: 15 }] }], isExtra: false, offerInPopup: true,
};
const BODIES: Record<string, any> = {
  'admin-menu-item-save': item,
  'admin-menu-item-availability': { ids: ['a', 'b'], available: false },
  'admin-menu-item-delete': { id: 'pork_sisig' },
};
const PATHS = Object.keys(BODIES);

test('who may call: no token 401, customer 403, GET 405; the database is never called', async () => {
  const h = harness();
  for (const p of PATHS) {
    assert.equal((await post(h.gateway, p, null, BODIES[p])).status, 401);
    assert.equal((await post(h.gateway, p, 'customer-token', BODIES[p])).status, 403);
    assert.equal((await post(h.gateway, p, 'admin-token', undefined, 'GET')).status, 405);
  }
  assert.equal(h.calls.length, 0);
});

test('staff: an employee and an admin may both use every route', async () => {
  for (const token of ['employee-token', 'admin-token']) {
    const h = harness();
    for (const p of PATHS) assert.ok([200, 201].includes((await post(h.gateway, p, token, BODIES[p])).status), p);
    assert.equal(h.calls.length, PATHS.length);
  }
});

test('the user id comes from the token, never from the body', async () => {
  const h = harness();
  for (const p of PATHS) await post(h.gateway, p, 'employee-token', { ...BODIES[p], p_uid: 'u-evil', uid: 'u-evil' });
  assert.equal(h.calls.length, PATHS.length);
  for (const [, args] of h.calls) assert.equal(args.p_uid, 'u-employee');
});

test('save: a new item answers 201 and clean values go to the database', async () => {
  const h = harness();
  const r = await post(h.gateway, 'admin-menu-item-save', 'admin-token', item);
  assert.equal(r.status, 201);
  assert.deepEqual(r.body, { ok: true, id: 'pork_sisig' });
  assert.deepEqual(h.calls[0], ['admin_menu_item_save_for', {
    p_uid: 'u-admin', p_id: null, p_create: true, p_name: 'Pork Sisig', p_category: 'Rice Bowls', p_description: 'Crispy', p_price: 109,
    p_discount_percent: 10, p_is_available: true, p_best_seller: false, p_image_url: item.imageUrl, p_option_groups: item.optionGroups,
    p_is_extra: false, p_offer_in_popup: true,
  }]);
});

test('save: an edit answers 200, needs an id, and defaults are applied', async () => {
  const h = harness();
  const r = await post(h.gateway, 'admin-menu-item-save', 'admin-token', { create: false, id: ' pork_sisig ', name: 'Pork Sisig', category: 'Sides', price: 50 });
  assert.equal(r.status, 200);
  const a = h.calls[0][1];
  assert.equal(a.p_id, 'pork_sisig');
  assert.equal(a.p_create, false);
  assert.equal(a.p_discount_percent, 0);
  assert.equal(a.p_is_available, true);
  assert.equal(a.p_best_seller, false);
  assert.equal(a.p_image_url, null);
  assert.deepEqual(a.p_option_groups, []);
  assert.equal(a.p_description, '');
  const noId = await post(h.gateway, 'admin-menu-item-save', 'admin-token', { create: false, name: 'X', category: 'Sides', price: 5 });
  assert.equal(noId.status, 400);
  assert.equal(noId.body.code, 'invalid_id');
});

test('bad input is refused with 400 before the database is called', async () => {
  const h = harness();
  const bad: [string, any, string][] = [
    ['admin-menu-item-save', { ...item, create: 'yes' }, 'invalid_create'],
    ['admin-menu-item-save', { ...item, name: '   ' }, 'invalid_name'],
    ['admin-menu-item-save', { ...item, name: 'x'.repeat(121) }, 'invalid_name'],
    ['admin-menu-item-save', { ...item, category: '' }, 'invalid_category'],
    ['admin-menu-item-save', { ...item, price: -1 }, 'invalid_price'],
    ['admin-menu-item-save', { ...item, price: 100001 }, 'invalid_price'],
    ['admin-menu-item-save', { ...item, price: '109' }, 'invalid_price'],
    ['admin-menu-item-save', { ...item, price: null }, 'invalid_price'],
    ['admin-menu-item-save', { ...item, discountPercent: 101 }, 'invalid_discount'],
    ['admin-menu-item-save', { ...item, discountPercent: -5 }, 'invalid_discount'],
    ['admin-menu-item-save', { ...item, isAvailable: 'no' }, 'invalid_available'],
    ['admin-menu-item-save', { ...item, imageUrl: 'javascript:alert(1)' }, 'invalid_image'],
    ['admin-menu-item-save', { ...item, imageUrl: 'http://insecure.example/a.png' }, 'invalid_image'],
    ['admin-menu-item-save', { ...item, optionGroups: 'nope' }, 'invalid_option_groups'],
    ['admin-menu-item-save', { ...item, optionGroups: Array.from({ length: 26 }, (_, i) => ({ id: 'g' + i })) }, 'invalid_option_groups'],
    ['admin-menu-item-save', { ...item, description: 'x'.repeat(1001) }, 'invalid_description'],
    ['admin-menu-item-availability', { ids: [], available: true }, 'invalid_ids'],
    ['admin-menu-item-availability', { ids: 'a', available: true }, 'invalid_ids'],
    ['admin-menu-item-availability', { ids: Array.from({ length: 201 }, (_, i) => 'i' + i), available: true }, 'invalid_ids'],
    ['admin-menu-item-availability', { ids: ['a'], available: 'yes' }, 'invalid_available'],
    ['admin-menu-item-delete', {}, 'invalid_id'],
    ['admin-menu-item-delete', { id: '' }, 'invalid_id'],
  ];
  for (const [p, body, code] of bad) {
    const r = await post(h.gateway, p, 'admin-token', body);
    assert.equal(r.status, 400, p + ' ' + code);
    assert.equal(r.body.code, code);
  }
  assert.equal(h.calls.length, 0);
});

test('availability: success reports how many changed; none changed is 404', async () => {
  const ok = harness();
  const r = await post(ok.gateway, 'admin-menu-item-availability', 'admin-token', { ids: [' a ', 'b'], available: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, changed: 2 });
  assert.deepEqual(ok.calls[0], ['admin_menu_item_set_available_for', { p_uid: 'u-admin', p_ids: ['a', 'b'], p_available: true }]);
  const none = harness(() => ({ data: 0, error: null }));
  assert.equal((await post(none.gateway, 'admin-menu-item-availability', 'admin-token', { ids: ['gone'], available: true })).status, 404);
});

test('database answers: readable messages kept, in-use delete 409, not found 404, forbidden 403, signed out 401, raw hidden', async () => {
  const run = async (path: string, error: any) => {
    const h = harness(() => ({ data: null, error }));
    return post(h.gateway, path, 'admin-token', BODIES[path]);
  };
  const S = 'admin-menu-item-save';
  const dup = await run(S, { code: '23505', message: 'A menu item with this name already exists. Edit that item instead, or use a different name.' });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'item_exists');
  assert.ok(JSON.stringify(dup.body).includes('already exists'));
  const opt = await run(S, { code: 'P0001', message: 'MENU_OPTION_CONFIG_ERROR: group g1 needs a name' });
  assert.equal(opt.status, 400);
  assert.equal(opt.body.code, 'invalid_option_groups');
  assert.ok(JSON.stringify(opt.body).includes('group g1 needs a name'));
  const rule = await run(S, { code: '23514', message: 'new row violates check constraint "menu_items_price_range"' });
  assert.equal(rule.status, 400);
  assert.ok(!JSON.stringify(rule.body).includes('menu_items_price_range'));
  const raw = await run(S, { code: '23505', message: 'duplicate key value violates unique constraint "menu_items_pkey"' });
  assert.equal(raw.status, 400);
  assert.ok(!JSON.stringify(raw.body).includes('menu_items_pkey'));
  assert.equal((await run(S, { code: 'P0002', message: 'This menu item no longer exists.' })).status, 404);
  assert.equal((await run(S, { code: '42501', message: 'Unauthorized' })).status, 403);
  assert.equal((await run(S, { code: '28000', message: 'not signed in' })).status, 401);
  const inUse = await run('admin-menu-item-delete', { code: '23503', message: 'update or delete on table "menu_items" violates foreign key constraint "x_fkey"' });
  assert.equal(inUse.status, 409);
  assert.equal(inUse.body.code, 'item_in_use');
  assert.ok(!JSON.stringify(inUse.body).includes('x_fkey'));
  const generic = await run(S, { code: 'XX000', message: 'connection to server at 10.0.0.1 failed' });
  assert.equal(generic.status, 500);
  assert.equal(generic.body.code, 'menu_failed');
  assert.ok(!JSON.stringify(generic.body).includes('10.0.0.1'));
});

test('rate limit: the 61st call in a minute is 429', async () => {
  const h = harness();
  let last = 0;
  for (let i = 0; i < 61; i++) last = (await post(h.gateway, 'admin-menu-item-delete', 'admin-token', { id: '' })).status;
  assert.equal(last, 429);
});
