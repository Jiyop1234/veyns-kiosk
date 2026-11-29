// Tests for the Vouchers (promos) gateway routes (Step 6E-2).
// Run from the project root:  npx tsx --test server/tests/adminPromo.test.ts
// Fake database client and fake identity lookup: no network, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../gateway/gateway.js';
import { adminPromoRoutes } from '../routes/adminPromo.js';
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
    rpc: async (fn: string, args: any) => { calls.push([fn, args]); return rpc ? rpc(fn, args) : { data: 'NEWCODE', error: null }; },
  };
  const gateway = createGateway({ routes: adminPromoRoutes(() => client), resolveIdentity, log: () => {} });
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

const promo = {
  code: ' NEWYEAR ', create: true, type: 'percentage', discountValue: 10, targetType: 'subtotal', visibility: 'public',
  usageLimit: 50, perPersonLimit: 1, name: '  New   Year ', description: ' Big sale ', minPurchase: 300,
  expiresAt: '2026-12-31T23:59:00+08:00', startDate: '2026-12-01T00:00:00+08:00', expiryDurationMs: 0,
};
const BODIES: Record<string, any> = {
  'admin-promo-save': promo,
  'admin-promo-set-enabled': { code: 'NEWYEAR', enabled: false },
  'admin-promo-delete': { code: 'NEWYEAR' },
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
  for (const p of PATHS) await post(h.gateway, p, 'employee-token', { ...BODIES[p], p_uid: 'u-evil', userId: 'u-evil', uid: 'u-evil' });
  assert.equal(h.calls.length, PATHS.length);
  for (const [, args] of h.calls) assert.equal(args.p_uid, 'u-employee');
});

test('save: a new voucher answers 201 and clean values go to the database; usage_count is never sent', async () => {
  const h = harness();
  const r = await post(h.gateway, 'admin-promo-save', 'admin-token', promo);
  assert.equal(r.status, 201);
  assert.deepEqual(r.body, { ok: true, id: 'NEWCODE' });
  assert.deepEqual(h.calls[0], ['admin_promo_save_for', {
    p_uid: 'u-admin', p_code: 'NEWYEAR', p_create: true, p_type: 'percentage', p_discount_value: 10, p_target_type: 'subtotal',
    p_visibility: 'public', p_usage_limit: 50, p_per_person_limit: 1, p_name: 'New Year', p_description: 'Big sale', p_min_purchase: 300,
    p_expires_at: '2026-12-31T15:59:00.000Z', p_start_date: '2026-11-30T16:00:00.000Z', p_expiry_duration_ms: 0,
  }]);
  assert.ok(!('p_usage_count' in h.calls[0][1]));
});

test('save: an edit answers 200; optional fields become null; defaults are applied', async () => {
  const h = harness();
  const r = await post(h.gateway, 'admin-promo-save', 'admin-token', { code: 'NEWYEAR', create: false, type: 'peso', discountValue: 50, targetType: 'delivery', visibility: 'hidden' });
  assert.equal(r.status, 200);
  const a = h.calls[0][1];
  assert.equal(a.p_create, false);
  assert.equal(a.p_usage_limit, null);
  assert.equal(a.p_per_person_limit, null);
  assert.equal(a.p_name, null);
  assert.equal(a.p_description, null);
  assert.equal(a.p_min_purchase, 0);
  assert.equal(a.p_expires_at, null);
  assert.equal(a.p_start_date, null);
  assert.equal(a.p_expiry_duration_ms, null);
});

test('save: bad input is refused with 400 before the database is called', async () => {
  const h = harness();
  const bad: [any, string][] = [
    [{ ...promo, code: '' }, 'invalid_code'],
    [{ ...promo, code: 'x'.repeat(61) }, 'invalid_code'],
    [{ ...promo, create: 'yes' }, 'invalid_create'],
    [{ ...promo, type: 'free' }, 'invalid_type'],
    [{ ...promo, discountValue: 0 }, 'invalid_discount'],
    [{ ...promo, discountValue: -5 }, 'invalid_discount'],
    [{ ...promo, discountValue: '10' }, 'invalid_discount'],
    [{ ...promo, targetType: 'everything' }, 'invalid_target'],
    [{ ...promo, visibility: 'secret' }, 'invalid_visibility'],
    [{ ...promo, usageLimit: 0 }, 'invalid_usage_limit'],
    [{ ...promo, usageLimit: 2.5 }, 'invalid_usage_limit'],
    [{ ...promo, perPersonLimit: -1 }, 'invalid_per_person_limit'],
    [{ ...promo, name: 'x'.repeat(81) }, 'invalid_name'],
    [{ ...promo, description: 'x'.repeat(301) }, 'invalid_description'],
    [{ ...promo, minPurchase: -1 }, 'invalid_min_purchase'],
    [{ ...promo, expiresAt: 'soon' }, 'invalid_expires_at'],
    [{ ...promo, startDate: 'later' }, 'invalid_start_date'],
    [{ ...promo, expiryDurationMs: -1 }, 'invalid_expiry_duration'],
  ];
  for (const [body, code] of bad) {
    const r = await post(h.gateway, 'admin-promo-save', 'admin-token', body);
    assert.equal(r.status, 400, code);
    assert.equal(r.body.code, code);
  }
  assert.equal(h.calls.length, 0);
});

test('set enabled and delete: success calls their functions; bad input refused', async () => {
  const h = harness();
  assert.equal((await post(h.gateway, 'admin-promo-set-enabled', 'admin-token', { code: ' NEWYEAR ', enabled: true })).status, 200);
  assert.equal((await post(h.gateway, 'admin-promo-delete', 'admin-token', { code: 'NEWYEAR' })).status, 200);
  assert.deepEqual(h.calls[0], ['admin_promo_set_enabled_for', { p_uid: 'u-admin', p_code: 'NEWYEAR', p_enabled: true }]);
  assert.deepEqual(h.calls[1], ['admin_promo_delete_for', { p_uid: 'u-admin', p_code: 'NEWYEAR' }]);
  for (const [p, body] of [['admin-promo-set-enabled', { code: 'A' }], ['admin-promo-set-enabled', { code: 'A', enabled: 'no' }], ['admin-promo-set-enabled', { enabled: true }],
    ['admin-promo-delete', {}], ['admin-promo-delete', { code: '' }]] as [string, any][]) {
    assert.equal((await post(h.gateway, p, 'admin-token', body)).status, 400, p);
  }
  assert.equal(h.calls.length, 2);
});

test('database answers: rule message kept, not found 404, forbidden 403, signed out 401, raw or unexpected hidden', async () => {
  const run = async (error: any) => {
    const h = harness(() => ({ data: null, error }));
    return post(h.gateway, 'admin-promo-save', 'admin-token', promo);
  };
  const rule = await run({ code: '22023', message: 'A percentage discount cannot exceed 100%.' });
  assert.equal(rule.status, 400);
  assert.equal(rule.body.code, 'promo_rejected');
  assert.ok(JSON.stringify(rule.body).includes('exceed 100'));
  const dup = await run({ code: '23505', message: 'A promo with the code "NEWYEAR" already exists. Use Edit on that promo instead.' });
  assert.equal(dup.status, 400);
  assert.ok(JSON.stringify(dup.body).includes('already exists'));
  const raw = await run({ code: '23505', message: 'duplicate key value violates unique constraint "promos_pkey"' });
  assert.equal(raw.status, 400);
  assert.ok(!JSON.stringify(raw.body).includes('promos_pkey'));
  assert.equal((await run({ code: 'P0002', message: 'This voucher no longer exists.' })).status, 404);
  assert.equal((await run({ code: '23514', message: 'check constraint "promos_schedule_check"' })).status, 400);
  assert.equal((await run({ code: '42501', message: 'Unauthorized' })).status, 403);
  assert.equal((await run({ code: '28000', message: 'not signed in' })).status, 401);
  const generic = await run({ code: 'XX000', message: 'connection to server at 10.0.0.1 failed' });
  assert.equal(generic.status, 500);
  assert.equal(generic.body.code, 'promo_failed');
  assert.ok(!JSON.stringify(generic.body).includes('10.0.0.1'));
});

test('rate limit: the 61st call in a minute is 429', async () => {
  const h = harness();
  let last = 0;
  for (let i = 0; i < 61; i++) last = (await post(h.gateway, 'admin-promo-delete', 'admin-token', { code: '' })).status;
  assert.equal(last, 429);
});
