// Tests for the Users gateway routes (Step 6G-2).
// Run from the project root:  npx tsx --test server/tests/adminUsers.test.ts
// Fake database client and fake identity lookup: no network, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../gateway/gateway.js';
import { adminUsersRoutes } from '../routes/adminUsers.js';
import type { Identity } from '../gateway/types.js';

const TOKENS: Record<string, Identity> = {
  'customer-token': { userId: 'u-customer', role: 'regular' },
  'employee-token': { userId: 'u-employee', role: 'employee' },
  'admin-token': { userId: 'u-admin', role: 'admin' },
};
const resolveIdentity = async (token: string) => TOKENS[token] || null;

type Reply = { data: any; error: any };
const ID = '11111111-2222-3333-4444-555555555555';

function harness(rpc?: (fn: string, args: any) => Reply) {
  const calls: [string, any][] = [];
  const client = {
    rpc: async (fn: string, args: any) => { calls.push([fn, args]); return rpc ? rpc(fn, args) : { data: { success: true }, error: null }; },
  };
  const gateway = createGateway({ routes: adminUsersRoutes(() => client), resolveIdentity, log: () => {} });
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

const BODIES: Record<string, any> = {
  'admin-customer-rename': { profileId: ID, name: ' New   Name ' },
  'admin-loyalty-adjust-stamps': { userId: ID, delta: 3 },
  'admin-loyalty-remove-stamp': { userId: ID, newCum: 4 },
  'admin-loyalty-set-state': { userId: ID, action: 'B2', reason: ' moved up ' },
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
    for (const p of PATHS) assert.equal((await post(h.gateway, p, token, BODIES[p])).status, 200, p);
    assert.equal(h.calls.length, PATHS.length);
  }
});

test('the user id comes from the token, never from the body', async () => {
  const h = harness();
  for (const p of PATHS) await post(h.gateway, p, 'employee-token', { ...BODIES[p], p_uid: 'u-evil', uid: 'u-evil' });
  assert.equal(h.calls.length, PATHS.length);
  for (const [, args] of h.calls) assert.equal(args.p_uid, 'u-employee');
});

test('clean values go to the right database functions', async () => {
  const h = harness();
  for (const p of PATHS) await post(h.gateway, p, 'admin-token', BODIES[p]);
  assert.deepEqual(h.calls[0], ['admin_customer_rename_for', { p_uid: 'u-admin', p_profile_id: ID, p_name: 'New Name' }]);
  assert.deepEqual(h.calls[1], ['admin_adjust_stamps_for', { p_uid: 'u-admin', p_user_id: ID, p_delta: 3, p_reason: null }]);
  assert.deepEqual(h.calls[2], ['admin_remove_stamp_to_for', { p_uid: 'u-admin', p_user_id: ID, p_new_cum: 4, p_reason: null }]);
  assert.deepEqual(h.calls[3], ['admin_set_loyalty_state_for', { p_uid: 'u-admin', p_user_id: ID, p_action: 'B2', p_reason: 'moved up' }]);
});

test('loyalty routes pass the database result on (success false stays a normal answer)', async () => {
  const h = harness(() => ({ data: { success: false, message: 'Stamps are paused while the customer is PLATINUM.' }, error: null }));
  const r = await post(h.gateway, 'admin-loyalty-adjust-stamps', 'admin-token', BODIES['admin-loyalty-adjust-stamps']);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, result: { success: false, message: 'Stamps are paused while the customer is PLATINUM.' } });
});

test('bad input is refused with 400 before the database is called', async () => {
  const h = harness();
  const bad: [string, any, string][] = [
    ['admin-customer-rename', { profileId: 'nope', name: 'A' }, 'invalid_profile'],
    ['admin-customer-rename', { profileId: ID, name: '   ' }, 'invalid_name'],
    ['admin-customer-rename', { profileId: ID, name: 'x'.repeat(81) }, 'invalid_name'],
    ['admin-customer-rename', { profileId: ID }, 'invalid_name'],
    ['admin-loyalty-adjust-stamps', { userId: 'x', delta: 1 }, 'invalid_user'],
    ['admin-loyalty-adjust-stamps', { userId: ID, delta: 0 }, 'invalid_delta'],
    ['admin-loyalty-adjust-stamps', { userId: ID, delta: 1.5 }, 'invalid_delta'],
    ['admin-loyalty-adjust-stamps', { userId: ID, delta: 99 }, 'invalid_delta'],
    ['admin-loyalty-adjust-stamps', { userId: ID, delta: '2' }, 'invalid_delta'],
    ['admin-loyalty-adjust-stamps', { userId: ID, delta: 1, reason: 'x'.repeat(201) }, 'invalid_reason'],
    ['admin-loyalty-remove-stamp', { userId: ID, newCum: 0 }, 'invalid_new_total'],
    ['admin-loyalty-remove-stamp', { userId: ID, newCum: 36 }, 'invalid_new_total'],
    ['admin-loyalty-set-state', { userId: ID, action: 'GOLD', reason: 'x' }, 'invalid_action'],
    ['admin-loyalty-set-state', { userId: ID, action: 'B1' }, 'invalid_reason'],
    ['admin-loyalty-set-state', { userId: ID, action: 'B1', reason: '   ' }, 'invalid_reason'],
  ];
  for (const [p, body, code] of bad) {
    const r = await post(h.gateway, p, 'admin-token', body);
    assert.equal(r.status, 400, p + ' ' + code);
    assert.equal(r.body.code, code);
  }
  assert.equal(h.calls.length, 0);
});

test('database answers (loyalty): Unauthorized 403, signed out 401, raw or unexpected hidden', async () => {
  const run = async (error: any) => {
    const h = harness(() => ({ data: null, error }));
    return post(h.gateway, 'admin-loyalty-set-state', 'admin-token', BODIES['admin-loyalty-set-state']);
  };
  assert.equal((await run({ code: 'P0001', message: 'Unauthorized' })).status, 403);
  assert.equal((await run({ code: '28000', message: 'not signed in' })).status, 401);
  const raw = await run({ code: '23514', message: 'check constraint "profiles_tier_check"' });
  assert.equal(raw.status, 400);
  assert.ok(!JSON.stringify(raw.body).includes('profiles_tier_check'));
  const generic = await run({ code: 'XX000', message: 'connection to server at 10.0.0.1 failed' });
  assert.equal(generic.status, 500);
  assert.equal(generic.body.code, 'users_failed');
  assert.ok(!JSON.stringify(generic.body).includes('10.0.0.1'));
});

test('database answers (nickname): readable rule messages kept, not found 404, raw hidden', async () => {
  const run = async (error: any) => {
    const h = harness(() => ({ data: null, error }));
    return post(h.gateway, 'admin-customer-rename', 'admin-token', BODIES['admin-customer-rename']);
  };
  const taken = await run({ code: 'P0001', message: 'That nickname is already taken.' });
  assert.equal(taken.status, 400);
  assert.ok(JSON.stringify(taken.body).includes('already taken'));
  const admin = await run({ code: '42501', message: 'Administrator accounts cannot be renamed here.' });
  assert.equal(admin.status, 403);
  assert.ok(JSON.stringify(admin.body).includes('Administrator accounts'));
  assert.equal((await run({ code: 'P0002', message: 'This customer account no longer exists.' })).status, 404);
  const raw = await run({ code: '23505', message: 'duplicate key value violates unique constraint "x_key"' });
  assert.equal(raw.status, 400);
  assert.ok(!JSON.stringify(raw.body).includes('x_key'));
  assert.equal((await run({ code: '42501', message: 'Unauthorized' })).status, 403);
});

test('rate limit: the 61st call in a minute is 429', async () => {
  const h = harness();
  let last = 0;
  for (let i = 0; i < 61; i++) last = (await post(h.gateway, 'admin-customer-rename', 'admin-token', { profileId: 'bad', name: 'A' })).status;
  assert.equal(last, 429);
});
