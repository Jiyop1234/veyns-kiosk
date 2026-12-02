// Tests for the Menu Manager photo gateway routes (Step 6H-S).
// Run from the project root:  npx tsx --test server/tests/adminMenuPhoto.test.ts
// Fake storage / database client and fake identity lookup: no network, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGateway } from '../gateway/gateway.js';
import { adminMenuPhotoRoutes } from '../routes/adminMenuPhoto.js';
import type { Identity } from '../gateway/types.js';

const TOKENS: Record<string, Identity> = {
  'customer-token': { userId: 'u-customer', role: 'regular' },
  'employee-token': { userId: 'u-employee', role: 'employee' },
  'admin-token': { userId: 'u-admin', role: 'admin' },
};
const resolveIdentity = async (token: string) => TOKENS[token] || null;

type Opts = { slipError?: any; usedRows?: any[]; checkError?: any; removeError?: any };

function harness(o: Opts = {}) {
  const calls: { kind: string; args: any[] }[] = [];
  const client = {
    storage: {
      from: (bucket: string) => ({
        createSignedUploadUrl: async (path: string) => {
          calls.push({ kind: 'slip', args: [bucket, path] });
          return o.slipError ? { data: null, error: o.slipError } : { data: { token: 'tok-123', path, signedUrl: 'https://x/slip' }, error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${bucket}/${path}` } }),
        remove: async (paths: string[]) => {
          calls.push({ kind: 'remove', args: [bucket, paths] });
          return { data: null, error: o.removeError || null };
        },
      }),
    },
    from: (table: string) => ({
      select: () => ({
        like: (col: string, pattern: string) => ({
          limit: async () => {
            calls.push({ kind: 'check', args: [table, col, pattern] });
            return { data: o.checkError ? null : o.usedRows || [], error: o.checkError || null };
          },
        }),
      }),
    }),
  };
  const gateway = createGateway({ routes: adminMenuPhotoRoutes(() => client), resolveIdentity, log: () => {} });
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

const OURS = 'https://x.supabase.co/storage/v1/object/public/menu-images/abc_123.webp';
const BODIES: Record<string, any> = {
  'admin-menu-photo-upload-slip': { ext: 'webp' },
  'admin-menu-photo-remove': { url: OURS },
};
const PATHS = Object.keys(BODIES);

test('who may call: no token 401, customer 403, GET 405; storage and database are never touched', async () => {
  const h = harness();
  for (const p of PATHS) {
    assert.equal((await post(h.gateway, p, null, BODIES[p])).status, 401);
    assert.equal((await post(h.gateway, p, 'customer-token', BODIES[p])).status, 403);
    assert.equal((await post(h.gateway, p, 'admin-token', undefined, 'GET')).status, 405);
  }
  assert.equal(h.calls.length, 0);
});

test('staff: an employee and an admin may both use both routes', async () => {
  for (const token of ['employee-token', 'admin-token']) {
    const h = harness();
    for (const p of PATHS) assert.equal((await post(h.gateway, p, token, BODIES[p])).status, 200, p);
  }
});

test('upload slip: the server chooses a new safe file name in the menu-images bucket and gives the token and public link', async () => {
  const h = harness();
  const r = await post(h.gateway, 'admin-menu-photo-upload-slip', 'admin-token', { ext: 'jpg', path: 'evil.png', name: 'evil.png' });
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.match(r.body.path, /^[0-9a-f]{16}_\d+\.jpg$/);
  assert.equal(r.body.token, 'tok-123');
  assert.equal(r.body.url, `https://x.supabase.co/storage/v1/object/public/menu-images/${r.body.path}`);
  assert.deepEqual(h.calls[0], { kind: 'slip', args: ['menu-images', r.body.path] });
  const r2 = await post(h.gateway, 'admin-menu-photo-upload-slip', 'admin-token', { ext: 'webp' });
  assert.notEqual(r2.body.path, r.body.path);
  assert.match(r2.body.path, /\.webp$/);
});

test('upload slip: only webp or jpg is accepted; a storage failure gives a safe 500', async () => {
  const h = harness();
  for (const ext of ['png', 'gif', 'WEBP', '', 'webp/../x', 5, null, undefined]) {
    const r = await post(h.gateway, 'admin-menu-photo-upload-slip', 'admin-token', { ext });
    assert.equal(r.status, 400, String(ext));
    assert.equal(r.body.code, 'invalid_ext');
  }
  assert.equal(h.calls.length, 0);
  const f = harness({ slipError: { message: 'connection to 10.0.0.1 refused' } });
  const r = await post(f.gateway, 'admin-menu-photo-upload-slip', 'admin-token', { ext: 'webp' });
  assert.equal(r.status, 500);
  assert.equal(r.body.code, 'photo_slip_failed');
  assert.ok(!JSON.stringify(r.body).includes('10.0.0.1'));
});

test('remove: an unused photo of ours is removed, using the file name only', async () => {
  const h = harness({ usedRows: [] });
  const r = await post(h.gateway, 'admin-menu-photo-remove', 'admin-token', { url: OURS + '?v=2' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, removed: true });
  assert.deepEqual(h.calls.map((c) => c.kind), ['check', 'remove']);
  assert.deepEqual(h.calls[1].args, ['menu-images', ['abc_123.webp']]);
});

test('remove: a photo that a menu item still uses, or a failed check, is never removed', async () => {
  const used = harness({ usedRows: [{ id: 'pork_sisig' }] });
  const r = await post(used.gateway, 'admin-menu-photo-remove', 'admin-token', { url: OURS });
  assert.deepEqual(r.body, { ok: true, removed: false });
  assert.ok(!used.calls.some((c) => c.kind === 'remove'));
  const unsure = harness({ checkError: { message: 'timeout' } });
  const r2 = await post(unsure.gateway, 'admin-menu-photo-remove', 'admin-token', { url: OURS });
  assert.deepEqual(r2.body, { ok: true, removed: false });
  assert.ok(!unsure.calls.some((c) => c.kind === 'remove'));
});

test('remove: links that are not one of our files are ignored without touching storage or the database', async () => {
  const h = harness();
  const ignored = [
    '/assets/pork.png',
    'https://other.example/pic.png',
    'https://x.supabase.co/storage/v1/object/public/feedback-images/a.webp',
    'https://x.supabase.co/storage/v1/object/public/menu-images/../secret.webp',
    'https://x.supabase.co/storage/v1/object/public/menu-images/a/b.webp',
    'https://x.supabase.co/storage/v1/object/public/menu-images/.hidden',
    'https://x.supabase.co/storage/v1/object/public/menu-images/a%20b.webp',
    'https://x.supabase.co/storage/v1/object/public/menu-images/',
  ];
  for (const url of ignored) {
    const r = await post(h.gateway, 'admin-menu-photo-remove', 'admin-token', { url });
    assert.equal(r.status, 200, url);
    assert.deepEqual(r.body, { ok: true, removed: false }, url);
  }
  assert.equal(h.calls.length, 0);
});

test('remove: bad input is 400, and a storage failure gives a safe 500', async () => {
  const h = harness();
  for (const url of [undefined, null, '', 5, 'x'.repeat(601)]) {
    const r = await post(h.gateway, 'admin-menu-photo-remove', 'admin-token', { url });
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'invalid_url');
  }
  assert.equal(h.calls.length, 0);
  const f = harness({ usedRows: [], removeError: { message: 'bucket host 10.0.0.1 down' } });
  const r = await post(f.gateway, 'admin-menu-photo-remove', 'admin-token', { url: OURS });
  assert.equal(r.status, 500);
  assert.equal(r.body.code, 'photo_remove_failed');
  assert.ok(!JSON.stringify(r.body).includes('10.0.0.1'));
});

test('rate limit: the 31st call in a minute is 429', async () => {
  const h = harness();
  let last = 0;
  for (let i = 0; i < 31; i++) last = (await post(h.gateway, 'admin-menu-photo-remove', 'admin-token', { url: '/assets/x.png' })).status;
  assert.equal(last, 429);
});
